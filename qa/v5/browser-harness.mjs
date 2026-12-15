import {createServer} from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createV5QaSocialServer} from '../../src/v5/social/room-membership-store.js';
import {isSignalingEndpoint} from '../../src/v5/social/social-route-policy.js';
import {createSqliteGuardStore} from './sqlite-guard-store.mjs';
import {createPostgresWireFixture} from './postgres-wire-fixture.mjs';
import {createDurableGuardAuthority} from '../../src/v5/server/durable-guard-authority.js';
import {createResidentGuardAuthority} from '../../src/v5/server/resident-guard-authority.js';
import {createSqliteRoomRegistry} from './sqlite-room-registry.mjs';
import {roomWebsocketFixture} from './room-websocket-fixture.mjs';
import {clinicalContent,createServerClinicalContent} from '../../src/v5/server/content.js';
import {R10U_STAGING_RELEASE} from '../../src/v5/content/clinical-release.js';
import {localV2Content} from './local-v2-content.mjs';
import {createClinicalHttp,clinicalActorId} from '../../src/v5/server/clinical-http.js';
import {publicAccount} from '../../src/v5/server/account-gateway.js';
import {settleClinicalAccount} from '../../src/v5/server/clinical-reward.js';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {observeRtcBrowser} from './rtc-diagnostics.mjs';
import {COLLIDING_BROWSER_CLIENTS} from './presence-collision-fixture.mjs';

export async function browserHarness({apiLatency=0,durable=false,vercelRewriteFallback=false,accounts=null,browserArgs=[],now=()=>Date.now(),
 listenHost='127.0.0.1',listenPort=0,launchBrowser=true,localV2=false,r10u=false,postgresWire=null,postgresColdEvery=0,pauseWhenDisconnected=false,resident=false,streaming=false,assets='out-v5'}={}){
 if(r10u&&(!durable||localV2))throw Error('R10U QA needs isolated durable authority');
 if(localV2&&(!durable||accounts))throw Error('V2 local QA requires temporary durable store without accounts');
 const rtcDiagnostics=process.env.V5_QA_RTC_TRACE==='1',signalTrace=new Map();
 const collisionKeys=process.env.V5_QA_COLLIDING_CLIENTS==='1'?COLLIDING_BROWSER_CLIENTS:null;
 let contextIndex=0;
 const require=createRequire(import.meta.url);
 const {chromium,devices}=launchBrowser?require(process.env.PLAYWRIGHT_MODULE_PATH||
  (process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright')):{};
 const root=path.resolve(assets),requests=[];
 const recordRequest=entry=>{requests.push(entry);if(!launchBrowser&&requests.length>20000)requests.splice(0,1000);};
 const records=new Map(),social=accounts?.legacy||createV5QaSocialServer({get:async k=>records.get(k),set:async(k,v)=>records.set(k,structuredClone(v)),delete:async k=>records.delete(k)});
 const durableDir=durable?mkdtempSync(path.join(tmpdir(),'atria-durable-browser-')):null;
 const rawStore=durable?(streaming?createSqliteRoomRegistry(durableDir,now):createSqliteGuardStore(path.join(durableDir,'guards.sqlite'))):null;
 const persistence={reads:0,attempts:0,writes:0,conflicts:0,serializedBytes:0};
 const store=rawStore?{...rawStore,async read(id){persistence.reads++;return rawStore.read(id);},async compareAndSwap(id,etag,value){persistence.attempts++;const before=rawStore.serializedBytes?.()??0,result=await rawStore.compareAndSwap(id,etag,value);if(result){persistence.writes++;persistence.serializedBytes+=rawStore.serializedBytes?rawStore.serializedBytes()-before:Buffer.byteLength(JSON.stringify(value));}else persistence.conflicts++;return result;}}:null;
 const readContent=name=>JSON.parse(readFileSync(new URL('../../src/v5/content/'+name+'.json',import.meta.url),'utf8'));
 const content=durable?(localV2?localV2Content():r10u?createServerClinicalContent({release:R10U_STAGING_RELEASE}):clinicalContent):null;
 if(durable&&accounts)accounts.bindGuardStore(store);
 const wire=postgresWire?createPostgresWireFixture({mode:postgresWire,store,accounts,coldEvery:postgresColdEvery}):null;
 const residentRooms=new Map();
 function residentRoom(id){let authority=residentRooms.get(id);if(!authority){authority=createResidentGuardAuthority({roomId:id,store,content,now});residentRooms.set(id,authority);}return authority;}
 const residentAuthority={};
 for(const op of ['bootstrap','observe','transact'])residentAuthority[op]=input=>{
  return residentRoom(input.roomId)[op](input);
 };
 function clinicalRouteFor(identity){return createClinicalHttp({
  authority:resident?residentAuthority:createDurableGuardAuthority({store:wire?wire.storeFor(identity):identity?accounts.scopedGuardStore(identity):store,content,now,pauseWhenDisconnected}),
  enabled:true,readWardPage:accounts?.gate.readWardPage,probe:async()=>({durable:true,kind:'qa-sqlite-cas',schemaVersion:1}),
  resolveActor:accounts?async({body})=>{
   if(identity)return {...identity,id:identity.actorId};
   if(await accounts.backend.byActor(clinicalActorId(body.clientKey)))
    throw Object.assign(Error('account login required'),{status:401});
   return null;
  }:null,
  async memberProfile(member){
   const account=member.id===identity?.actorId?identity.account:accounts?await accounts.backend.byActor(member.id):null;
   if(identity&&!account)throw Object.assign(Error('Todos los médicos deben vincular su cuenta antes de esta guardia.'),{code:'invalid'});
   return account?{...member,name:account.name,sex:account.sex,scrubColor:account.scrub_color,level:publicAccount(account).level}:member;
  },
  async beforeTransact({roomId}){
   if(identity?.account.active_guard_id&&identity.account.active_guard_id!==roomId)
    throw Object.assign(Error('Tu cuenta ya tiene una guardia activa.'),{code:'busy'});
  },
  async afterTransact({roomId,result}){
   if(!identity)return null;
   if(resident&&!identity.account.active_guard_id)await accounts.backend.rpc('atria_v5_set_active_guard',{
    p_actor_id:identity.actorId,p_session_id:identity.sessionId,p_room_id:roomId});
   return publicAccount(await settleClinicalAccount(result,accounts.backend,identity,roomId));
  },
  async verifiedRoom(headers,roomId,actorId){
   const gateway=accounts?.gate||social;
   const me=await gateway.route({method:'GET',path:'/api/me',headers});
   if(me.status!==200||me.body.user.id!==actorId)return null;
   const result=await gateway.route({method:'GET',path:'/api/rooms/'+roomId+'/messages',headers,query:{after:0}});
   return result.status===200?result.body.room:null;
  }});}
 async function clinicalRoute(input){
  let identity=null;
  try{
   identity=accounts?await accounts.gate.authenticate(input.headers):null;
   if(streaming&&input.body.action==='socket')return {status:200,body:await sockets.ticket(input.headers,input.body.roomId)};
   const result=await clinicalRouteFor(identity)(input);
   if(streaming&&result.status===200)result.body.roomTransport='room-websocket';
   return {...result,cookies:identity?.cookies||result.cookies};
  }catch(error){return {status:error.status||400,body:{error:error.status===401?'Sesión vencida. Iniciá sesión.':'invalid clinical request'},cookies:error.cookies||identity?.cookies||[]};}
 }
 const types={'.js':'text/javascript','.json':'application/json','.html':'text/html','.css':'text/css','.webp':'image/webp','.png':'image/png','.avif':'image/avif','.m4a':'audio/mp4','.wav':'audio/wav'};
 const server=createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://localhost'),pathname=decodeURIComponent(url.pathname);
   if(r10u&&pathname==='/src/v5/app/main.js'){
    const original=readFileSync(path.join(root,'src/v5/app/main.js'),'utf8');
    const needle='loadContent(undefined,abort.signal)';if(!original.includes(needle))throw Error('QA bootstrap contract changed');
    const body=original.replace(needle,'loadContent(undefined,abort.signal,{release:'+JSON.stringify(R10U_STAGING_RELEASE)+'})');
    recordRequest({path:pathname,status:200});res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});res.end(body);return;
   }
   if(localV2&&(pathname==='/__qa/v2-cases.json'||pathname==='/src/v5/app/main.js')){
    const json=pathname.endsWith('.json');
    const body=json?JSON.stringify(content.cases):readFileSync(new URL('./local-v2-bootstrap.js',import.meta.url));
    recordRequest({path:pathname,status:200});res.writeHead(200,{'Content-Type':json?'application/json':'text/javascript','Cache-Control':'no-store'});res.end(body);return;
   }
   if(pathname.startsWith('/api/')){
    const startedAt=Date.now();
    let raw='';for await(const chunk of req){raw+=chunk;if(!launchBrowser&&raw.length>1048576){res.writeHead(413);res.end('request too large');return;}}if(apiLatency)await new Promise(r=>setTimeout(r,apiLatency));
    const fallback=vercelRewriteFallback&&pathname==='/api/lobby-sync';
    const input={method:req.method,path:fallback?'/api/social':pathname,
     query:{...Object.fromEntries(url.searchParams),...(fallback?{route:'lobby-sync'}:{})},
     headers:req.headers,body:raw?JSON.parse(raw):{}};
    // C5.a baseline tests keep the new server authority disabled; C5.b
    // acceptance has a separate durable backend, never this ephemeral fixture.
    const response=pathname==='/api/clinical'&&durable?await clinicalRoute(input):pathname==='/api/clinical'?
     (input.method==='POST'&&input.body.action==='capability'
      ?{status:200,body:{durable:false,kind:'qa-legacy-only',schemaVersion:1,clinicalEnabled:false}}
      :{status:503,body:{code:'recovery-client-not-enabled'}}):
     pathname.startsWith('/api/account/')&&accounts?await accounts.gate.route(input):
     pathname==='/api/account/session'?{status:200,body:{account:null,enabled:false}}:
     (isSignalingEndpoint({path:input.path,route:input.query.route})?await (accounts?.gate||social).signalRoute(input):await (accounts?.gate||social).route(input));
    recordRequest({path:pathname,status:response.status,startedAt,finishedAt:Date.now(),requestBytes:Buffer.byteLength(raw),responseBytes:Buffer.byteLength(JSON.stringify(response.body)),
     ...(pathname==='/api/clinical'?{action:input.body.action,epoch:response.body?.epoch}: {})});
    if(rtcDiagnostics&&(input.body.signal||input.query.signal)){
     const value=input.body.signal||response.body.signal,description=value?.description,
      trace={method:input.method,status:response.status,type:value?.type||input.query.signal,
       from:value?.fromPeerId||input.query.fromPeer,to:value?.toPeerId||input.query.toPeer,
       negotiationId:description?.negotiationId,sdpLength:description?.sdp?.length,
       candidates:description?.candidates?.length,error:response.body.error},
      key=[trace.method,trace.type,trace.from,trace.to].join(':'),encoded=JSON.stringify(trace);
     if(signalTrace.get(key)!==encoded){signalTrace.set(key,encoded);console.log('ATRIA_SIGNAL '+encoded);}
    }
    if(response.cookies?.length)res.setHeader('Set-Cookie',response.cookies);res.writeHead(response.status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(response.body));return;
   }
   const file=path.resolve(root,'.'+pathname+(pathname.endsWith('/')?'index.html':''));
   if(!file.startsWith(root+path.sep))throw Error('outside root');
   const bytes=await fs.readFile(file);recordRequest({path:pathname,status:200});
   res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);
  }catch{recordRequest({path:req.url,status:404});res.writeHead(404);res.end('not found');}
 });
 const sockets=streaming?roomWebsocketFixture({server,authorityFor:residentRoom,authenticate:headers=>accounts.gate.authenticate(headers),now}):null;
 try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(listenPort,listenHost,()=>{server.removeListener('error',reject);resolve();});});}
 catch(error){store?.close();if(durableDir)rmSync(durableDir,{recursive:true,force:true});throw error;}
 sockets?.setBase('http://'+listenHost+':'+server.address().port);
 const launch=async()=>{const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-timer-throttling',...browserArgs],
  ...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{})});
  if(collisionKeys){const create=browser.newContext.bind(browser);browser.newContext=async(...args)=>{
   const context=await create(...args),key=collisionKeys[contextIndex++];
   if(key)await context.addInitScript(value=>{
    if(!localStorage.getItem('atria.v5.social.client'))localStorage.setItem('atria.v5.social.client',value);
   },key);return context;
  };}
  return rtcDiagnostics?observeRtcBrowser(browser):browser;};
 let browser=null;
 try{if(launchBrowser)browser=await launch();}catch(error){await new Promise(r=>server.close(r));store?.close();if(durableDir)rmSync(durableDir,{recursive:true,force:true});throw error;}
 return {browser,devices,requests,persistence:()=>({...persistence}),postgresWire:()=>wire?.stats()??null,newBrowser:launchBrowser?launch:undefined,url:'http://'+listenHost+':'+server.address().port,
  streamStats:()=>sockets?.stats??null,
  async advanceResidentTime(){if(!streaming)return;for(const [roomId,authority] of residentRooms){await authority.tick();await sockets.tickPublish(roomId);}},
  // Read-only QA evidence and an injected server clock never write a clinical
  // checkpoint or move a doctor. The real runtime alone advances its state.
  readGuard:async roomId=>(await store?.read(roomId))?.value??null,
  close:async()=>{try{await browser?.close();sockets?.close();await Promise.all([...residentRooms.values()].map(a=>a.dispose()));await new Promise((resolve,reject)=>{server.close(error=>error?reject(error):resolve());if(!launchBrowser)server.closeAllConnections();});}finally{store?.close();if(durableDir)rmSync(durableDir,{recursive:true,force:true});}}};
}

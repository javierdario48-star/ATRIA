// Explicit live-provider acceptance. Use only isolated, newly generated QA
// accounts. Credentials stay outside the repository in a private directory.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile,rename,realpath,chmod} from 'node:fs/promises';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {Agent} from 'node:https';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createCooperativeLink} from '../../src/v5/social/cooperative-link.js';
import {createDurableCooperativeReplica} from '../../src/v5/social/durable-cooperative-replica.js';
import {createServerClinicalContent} from '../../src/v5/server/content.js';
import {createWorld} from '../../src/v5/app/world.js';
import {R10U_STAGING_RELEASE} from '../../src/v5/content/clinical-release.js';
import {createGuardViewReceiver} from '../../src/v5/core/guard-protocol.js';
const origin='https://night-shift-clinical-git-atria-50-r-62e8c4-javierdario4878-7324.vercel.app';
// Use the executor's existing network route, just as fetch/curl do. A raw ws
// client otherwise attempts unavailable direct DNS in managed environments.
// https://nodejs.org/download/release/latest-v24.x/docs/api/http.html#built-in-proxy-support
const socketAgent=new Agent({proxyEnv:process.env});
assert.equal(process.env.ATRIA_LIVE_RUNTIME_PROBE,'1','explicit live acceptance required');
const directory=process.env.ATRIA_LIVE_QA_DIRECTORY;
assert(directory&&path.isAbsolute(directory)&&!directory.startsWith(process.cwd()+path.sep),'private state must stay outside repository');
await mkdir(directory,{recursive:true,mode:0o700});
const repository=await realpath(fileURLToPath(new URL('../../',import.meta.url)));
const relative=path.relative(repository,await realpath(directory));
assert(relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative),'private state must not resolve inside the repository');
await chmod(directory,0o700);
const file=path.join(directory,'participants.json');
let state;try{state=JSON.parse(await readFile(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;state={version:1,origin,runId:randomBytes(4).toString('hex'),protection:{},bots:[]};}
assert.equal(state.origin,origin);assert.equal(state.version,1);
let saving=Promise.resolve();
function save(){saving=saving.catch(()=>{}).then(async()=>{await writeFile(file+'.tmp',JSON.stringify(state),{mode:0o600});await rename(file+'.tmp',file);});return saving;}
function cookies(response,jar){for(const raw of response.headers.getSetCookie()){
 const pair=raw.split(';')[0],at=pair.indexOf('=');if(at>0)jar[pair.slice(0,at)]=pair.slice(at+1);
}}
async function http(bot,pathname,options={}){
 const url=new URL(pathname,origin);assert.equal(url.origin,origin);
 const cookie={...state.protection,...bot.cookies};
 const headers=new Headers(options.headers);headers.set('Content-Type','application/json');headers.set('Origin',origin);
 headers.set('Cookie',Object.entries(cookie).map(([k,v])=>k+'='+v).join('; '));
 const r=await fetch(url,{...options,headers,redirect:'manual',signal:options.signal??AbortSignal.timeout(30000)});
 cookies(r,bot.cookies);await save();return r;
}
async function api(bot,pathname,body){
 const r=await http(bot,pathname,{method:body?'POST':'GET',...(body?{body:JSON.stringify(body)}:{})});const type=r.headers.get('content-type')||'';
 if(!type.includes('application/json'))throw Error('API '+pathname+' status '+r.status+' returned '+type);
 const value=await r.json();return {status:r.status,body:value};
}
if(process.env.ATRIA_PREVIEW_ACCESS_URL){
 let url=new URL(process.env.ATRIA_PREVIEW_ACCESS_URL);assert.equal(url.origin,origin);
 for(let n=0;n<5;n++){
  const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(30000),headers:{Cookie:Object.entries(state.protection).map(([k,v])=>k+'='+v).join('; ')}});
  cookies(r,state.protection);await r.text();await save();
  if(r.status===200)break;
  const next=r.headers.get('location');assert(next,'preview access did not return a redirect');url=new URL(next,url);assert.equal(url.origin,origin,'share-link access must stay on the deployment');
 }
}
const stage=process.argv[2]||'prepare';
const deploymentSha=process.env.ATRIA_LIVE_DEPLOYMENT_SHA;
assert(/^[0-9a-f]{40}$/.test(deploymentSha||''),'pass the verified deployed SHA explicitly');
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};};
class NoRtc{constructor(){this.connectionState='new';}createDataChannel(){return {readyState:'connecting',close(){}};}async createOffer(){return {type:'offer',sdp:'a=ice-ufrag:live-qa'};}async createAnswer(){return {type:'answer',sdp:'a=ice-ufrag:live-qa'};}async setLocalDescription(v){this.localDescription=v;}async setRemoteDescription(){}async addIceCandidate(){}close(){this.connectionState='closed';}}
async function clients(){
 const {WebSocket}=createRequire(import.meta.url)(process.env.ATRIA_WS_MODULE||'ws');
 const rows=[];
 for(const saved of state.bots){
  const b={...saved,packet:null,replica:null,local:memory(),session:memory(),sockets:[],wsBytes:{sent:0,received:0}};
  b.local.setItem('atria.v5.social.client',b.key);
  b.win={localStorage:b.local,sessionStorage:b.session,crypto,performance,location:{href:origin},RTCPeerConnection:NoRtc,
   fetch:(uri,options)=>http(saved,uri,options),WebSocket:class extends WebSocket{constructor(uri){
    assert.equal(new URL(uri).hostname,'atria.javierdario4878.workers.dev');super(uri,{origin,agent:socketAgent});b.sockets.push(this);
    this.on('close',(code,reason)=>{(b.socketEvents??=[]).push({kind:'close',code,reason:String(reason).slice(0,160),at:Date.now()});});
    this.on('error',error=>{(b.socketEvents??=[]).push({kind:'error',code:error.code??null,at:Date.now()});});
    const send=this.send.bind(this);this.send=(data,...rest)=>{b.wsBytes.sent+=Buffer.byteLength(data);return send(data,...rest);};
    const receiver=createGuardViewReceiver(state.resident?.roomId||'pending');
    // Read only the production protocol. This observer cannot mutate native
    // state and distinguishes an unsolicited terminal delta from a later poll.
    this.on('message',data=>{
     b.wsBytes.received+=data.length;
     try{const frame=JSON.parse(data);(b.frameKinds??={})[frame.kind]=((b.frameKinds??{})[frame.kind]||0)+1;
      if(['state','delta'].includes(frame.kind)){
       const value=receiver.accept(frame);
       if(value.clinical?.shift?.ended&&frame.requestId===null)
        b.terminalPush??={kind:frame.kind,seq:frame.seq,epoch:value.epoch};
      }
     }catch(error){b.frameObserverError=error.message;}
    });
   }}};
  b.link=createCooperativeLink({window:b.win,profile:{name:b.name,sex:'male',scrubColor:'navy'},streamingRoom:()=>b.replica});
  b.link.useAccount(b.account);await b.link.connect();rows.push(b);
 }
 return rows;
}
async function invite(bots){
 for(const b of bots)b.link.maintain(performance.now(),{x:450,y:700,dir:'S',moving:false,phase:'lobby',level:1});
 await Promise.all(bots.map(b=>b.link.flush()));
 const room=await bots[0].link.invite(bots.slice(1).map(b=>b.account.actorId),'coop',{scope:'specific',selection:'RESP-01'});
 for(const b of bots.slice(1))await b.link.join(room.id);return room.id;
}
function replicas(bots,roomId,errors){
 for(const b of bots)b.replica=createDurableCooperativeReplica({window:b.win,roomId,clientKey:b.key,actorId:b.account.actorId,storage:b.session,
  onSnapshot:p=>{b.packet=p;},onError:e=>{
   if(e.code==='unavailable'&&(Date.now()<(b.reconnectUntil??0)||stage==='guard'&&b.replica?.transportDiagnostics().closes>0)){b.expectedRecoveryErrors=(b.expectedRecoveryErrors||0)+1;return;}
   if(e.status!==409)errors.push({index:b.index,message:e.message,status:e.status,code:e.code});}});
}
async function dispose(bots){for(const b of bots){b.replica?.dispose();b.link.dispose();}await save();}
if(stage==='prepare'){
 const enabled=await api({cookies:{}},'/api/account/session');assert.equal(enabled.status,200);assert.equal(enabled.body.enabled,true);
 for(let i=state.bots.length;i<4;i++){
  const bot=state.pending?.index===i?state.pending:{index:i,name:'QA Runtime '+state.runId+' '+(i+1),username:'qa_rt_'+state.runId+'_'+i,
   key:'live-runtime-'+randomUUID()+randomUUID(),password:randomBytes(24).toString('base64url'),cookies:{}};
  // Save the pending identity before the write so an interrupted setup can be
  // reconciled instead of registering another account blindly.
  state.pending=bot;await save();
  const registered=await api(bot,'/api/account/register',{name:bot.name,username:bot.username,password:bot.password,clientKey:bot.key,
   sex:i===3?'female':'male',scrubColor:'navy',remember:false,newCharacter:true});
  assert.equal(registered.status,200,JSON.stringify({status:registered.status,error:registered.body.error}));
  bot.account=registered.body.account;state.bots.push(bot);delete state.pending;await save();
  console.log('ATRIA_LIVE_ACCOUNT '+JSON.stringify({index:i,created:true}));
 }
 for(const bot of state.bots){
  const me=await api(bot,'/api/account/session');assert.equal(me.status,200);assert.equal(me.body.account.actorId,bot.account.actorId);
  const capability=await api(bot,'/api/clinical',{action:'capability'});
  assert.equal(capability.status,200);assert.equal(capability.body.kind,'cloudflare-room-authority');assert.equal(capability.body.protocolVersion,1);
 }
 console.log('ATRIA_LIVE_PREPARED '+JSON.stringify({runId:state.runId,accounts:state.bots.length,verifiedAuth:true,signedVercelToCloudflare:true,syntheticAccounts:true,realProviders:true}));
}else if(stage==='legacy'){
 assert.equal(state.bots.length,4);assert(!state.legacy?.prepared,'legacy fixture already prepared; use transition instead');
 const bots=await clients(),errors=[];
 try{
  const roomId=state.legacy?.roomId??await invite(bots);state.legacy={roomId};await save();replicas(bots,roomId,errors);
  const first=await bots[0].replica.start('RESP-01','coop',{scope:'specific',selection:'RESP-01'});
  assert.equal(first.roomTransport,'legacy-http','this setup must run before resident activation');
  for(const b of bots.slice(1))await b.replica.sync();assert.deepEqual(errors,[]);
  state.legacy.prepared=true;await save();console.log('ATRIA_LIVE_LEGACY '+JSON.stringify({roomId,members:4,transport:first.roomTransport,realProviders:true}));
 }finally{await dispose(bots);}
}else if(stage==='transition'){
 assert(state.legacy?.prepared);const bots=await clients(),errors=[];
 try{
  replicas(bots,state.legacy.roomId,errors);
  for(const b of bots){const r=await b.replica.sync();assert.equal(r.roomTransport,'legacy-http','an existing guard must retain CAS after activation');}
  for(const b of bots){
   const turn=b.packet.clinical.shift.turn;const ack=await b.replica.shift({op:'leave',turnId:turn.id,requestId:randomUUID()});assert.equal(ack.status,'accepted');
   const result=await api(state.bots[b.index],'/api/account/release-guard',{roomId:state.legacy.roomId,expectedActorId:b.account.actorId});
   assert.equal(result.status,200,JSON.stringify({status:result.status,error:result.body.error,recovery:result.body.account?.guardRecovery?.status}));
   assert.equal(result.body.account.activeGuardId,null);await b.link.leave();
  }
  assert.deepEqual(errors,[]);state.legacy.released=true;await save();
  console.log('ATRIA_LIVE_TRANSITION '+JSON.stringify({oldGuardRetainedAuthority:true,oldGuardReleased:true,accounts:4,realProviders:true}));
 }finally{await dispose(bots);}
}else if(stage==='socket'){
 assert(state.resident?.roomId);const b=state.bots[0];
 const ticket=await api(b,'/api/clinical',{action:'socket',roomId:state.resident.roomId,clientKey:b.key,expectedActorId:b.account.actorId});
 assert.equal(ticket.status,200,JSON.stringify({status:ticket.status,error:ticket.body.error}));assert.equal(ticket.body.transport,'room-websocket');
 const {WebSocket}=createRequire(import.meta.url)(process.env.ATRIA_WS_MODULE||'ws');
 const result=await new Promise(resolve=>{
  const ws=new WebSocket(ticket.body.socket.url,{origin,agent:socketAgent});let done=false;
  const finish=row=>{if(done)return;done=true;clearTimeout(timer);resolve(row);try{ws.terminate();}catch{}};
  const timer=setTimeout(()=>finish({opened:false,error:'handshake-timeout'}),20000);
  ws.on('open',()=>finish({opened:true}));
  ws.on('error',e=>finish({opened:false,error:e.message.replace(/wss?:\/\/\S+/g,'[socket]'),code:e.code}));
  ws.on('unexpected-response',async(_,r)=>{let text='';for await(const chunk of r){if(text.length<1000)text+=chunk.toString();}
   let body;try{body=JSON.parse(text);}catch{}
   finish({opened:false,httpStatus:r.statusCode,server:r.headers.server,cloudflareResponse:!!r.headers['cf-ray'],error:body?.error,code:body?.code});
  });
 });
 await writeFile(path.join(directory,'socket-report.json'),JSON.stringify({sourceSha:deploymentSha,realProviders:true,physicalDevice:false,...result},null,2),{mode:0o600});
 console.log('ATRIA_LIVE_SOCKET '+JSON.stringify(result));if(!result.opened)process.exitCode=1;
}else if(stage==='guard'){
 assert(state.legacy?.released);assert(!state.resident?.finished,'completed run must not be repeated');
 // Preserve the interrupted attempt separately. Resuming the durable room
 // must not erase its evidence or claim an uninterrupted wall-clock run.
 try{const previous=await readFile(path.join(directory,'live-report.json'),'utf8');
  await writeFile(path.join(directory,'live-report-attempt-'+Date.now()+'.json'),previous,{mode:0o600,flag:'wx'});
 }catch(e){if(e.code!=='ENOENT')throw e;}
 const content=createServerClinicalContent({release:R10U_STAGING_RELEASE}),nav=createWorld(content,{id:'qa-navigation',name:'QA'}).navigation;
 const bots=await clients(),errors=[],jobs=new Set(),latencies=[],started=performance.now();
 const run={runId:state.runId,mode:'coop',players:4,sourceSha:deploymentSha,realProviders:true,physicalDevice:false,
  physicalClock:true,resumed:!!state.resident?.started,networkThrottle:false,browser:false,clinicalInputToAckMs:[],timeline:[],recoveries:[]};
 const enqueue=p=>{const x=Promise.resolve(p).catch(e=>errors.push({message:e.message,status:e.status,code:e.code})).finally(()=>jobs.delete(x));jobs.add(x);return x;};
 const post=(b,text,uid,id)=>{const at=performance.now();return enqueue(b.replica.post({id,text,targetPatientUid:uid}).then(ack=>{latencies.push(performance.now()-at);if(ack.status==='received')b.acks++;}));};
 try{
  const roomId=state.resident?.roomId??await invite(bots);state.resident={...state.resident,roomId};await save();run.roomId=roomId;replicas(bots,roomId,errors);
  if(!state.resident.started){const r=await bots[0].replica.start('RESP-01','coop',{scope:'specific',selection:'RESP-01'});assert.equal(r.roomTransport,'room-websocket');state.resident.started=true;await save();}
  else await bots[0].replica.sync();
  for(const b of bots.slice(1))await b.replica.sync();
  for(const b of bots)Object.assign(b,{focus:null,claimed:false,cursor:0,nextAction:0,nextReview:0,motionSeq:0,orders:0,acks:0});
  const scripted=['¿Tiene alergias?','¿Desde cuándo comenzó?','¿Qué antecedentes tiene?','¿Puede volver a control?','/signos','/monitor conectar','/examen general','/examen thorax inspection','/examen thorax auscultation','/diagnostico neumonia adquirida en la comunidad','Enfermera, hemograma','/estudio g_resp01_cxr','Enfermera amoxicilina 1000 mg oral','/reevaluar'];
  let nextLog=0,reconnected=!!state.resident.forcedGuestDisconnectAccepted,terminalDeadline=null;
  const deadline=Date.now()+26*60000;
  while(Date.now()<deadline){
   const at=performance.now(),elapsed=(at-started)/1000;
   for(const b of bots){const p=b.packet,shift=p?.clinical?.shift,d=p?.spatial?.doctors?.find(d=>d.id===b.account.actorId);if(!shift)continue;
    if(!shift.ended){
     const patient=shift.patients.filter(x=>!x.closed&&!x.departed).at(-1);
     if(patient&&patient.uid!==b.focus){if(b.focus)b.replica.cancelClaim(b.focus);b.focus=patient.uid;b.claimed=false;b.cursor=0;b.nextAction=at;b.nextReview=at+60000;b.actions=b.index===0?scripted:['Enfermera, hemograma'];const bed=content.beds.find(x=>x.id===patient.bedId);b.target=nav.center(...(nav.nearest(...bed.approach,8)||bed.approach));b.replica.motion([b.target.x,b.target.y],++b.motionSeq);}
     if(b.focus&&d&&!b.claimed&&!d.moving&&Math.hypot(d.x-b.target.x,d.y-b.target.y)<5){b.replica.claim(b.focus);b.claimed=true;}
     const selected=shift.confirmedFocusPatientUid===b.focus&&p.clinical.patient.uid===b.focus&&!p.clinical.patient.caseEnded;
     if(selected&&b.cursor<b.actions.length&&at>=b.nextAction){const text=b.actions[b.cursor],id=b.focus+':'+b.index+':'+b.cursor;post(b,text,b.focus,id);b.cursor++;b.nextAction=at+2000;if(text==='Enfermera, hemograma')b.orders++;}
     if(selected&&b.index===0&&b.cursor===b.actions.length&&at>=b.nextReview){const pt=p.clinical.patient;if(pt.liveVitals?.spo2<92&&!pt.procedures?.oxygen?.active)post(b,'Enfermera oxigeno 4 L/min',b.focus,b.focus+':oxygen:'+Math.floor(elapsed));else if(p.clinical.eligibleDestinations?.length)post(b,'/disposicion '+p.clinical.eligibleDestinations[0],b.focus,b.focus+':close:'+Math.floor(elapsed));else post(b,'/reevaluar',b.focus,b.focus+':review:'+Math.floor(elapsed));b.nextReview=at+15000;}
    }
    b.replica.maintain(at,{moving:!!d?.moving});
    b.link.maintain(at,{x:d?.x??450,y:d?.y??700,dir:d?.dir??'S',moving:!!d?.moving,walkPhase:0,phase:'guard',roomId,durable:true,level:1});
   }
   await Promise.all(bots.map(b=>b.link.flush()));
   if(!terminalDeadline&&bots.some(b=>b.packet?.clinical.shift?.remainingSeconds<=3))terminalDeadline=Date.now()+15000;
   if(terminalDeadline&&Date.now()>terminalDeadline&&bots.some(b=>!b.packet?.clinical.shift?.ended))
    throw Error('terminal guard state was not pushed before the native simulation stopped');
   // A deployment may restart every socket. Observe the production client's
   // bounded recovery rather than failing before it has a chance to reconnect.
   // This deadline cannot be extended by further errors or HTTP fallback.
   if(elapsed>45)for(const b of bots){
    if(!b.replica.isStreaming()){
     if(!b.outage){const detectedAt=Date.now(),started=b.socketEvents?.filter(e=>e.kind==='close').at(-1)?.at??detectedAt;b.outage={index:b.index,atSeconds:elapsed,started,detectedAt};b.reconnectUntil=started+20000;}
     if(Date.now()>=b.reconnectUntil)throw Error('resident socket did not recover within 20 seconds');
    }else if(b.outage){
     run.recoveries.push({...b.outage,durationMs:Date.now()-b.outage.started});b.outage=null;b.reconnectUntil=0;
    }
   }
   if(!reconnected&&elapsed>120){reconnected=true;const b=bots[3];b.reconnectUntil=Date.now()+20000;b.sockets.at(-1)?.terminate();run.forcedGuestDisconnect=true;}
   if(elapsed>=nextLog){nextLog=elapsed+60;
    const row={seconds:Math.floor(elapsed),clock:bots[0].packet?.clinical.shift?.elapsedSeconds,closed:bots[0].packet?.clinical.shift?.patients?.filter(p=>p.closed).length,
     bots:bots.map(b=>({index:b.index,cursor:b.cursor,orders:b.orders,acks:b.acks,transport:b.replica.transportDiagnostics(),streaming:b.replica.isStreaming(),wsBytes:b.wsBytes}))};
    run.timeline.push(row);console.log('ATRIA_LIVE_PROGRESS '+JSON.stringify(row));
    await writeFile(path.join(directory,'live-report.json'),JSON.stringify(run,null,2),{mode:0o600});
   }
   if(bots.every(b=>b.packet?.clinical.shift?.ended))break;
   await new Promise(resolve=>setTimeout(resolve,250));
  }
  assert(bots.every(b=>b.packet.clinical.shift.ended),'the terminal state must arrive without a final HTTP poll');
  assert(bots.every(b=>b.terminalPush?.kind==='delta'),'every doctor must receive the terminal transition as an unsolicited delta');
  assert(bots.every(b=>!b.frameObserverError),'the independent protocol observer must remain valid');
  await Promise.all([...jobs]);assert.deepEqual(errors,[]);
  run.final=bots.map(b=>({index:b.index,shift:b.packet.clinical.shift,account:b.packet.account,transport:b.replica.transportDiagnostics(),wsBytes:b.wsBytes,frameKinds:b.frameKinds,socketEvents:b.socketEvents??[],terminalPush:b.terminalPush}));
  assert(bots.every(b=>b.orders>0),'each real doctor must request a study');assert(state.resident.forcedGuestDisconnectAccepted||bots[3].replica.transportDiagnostics().opens>=2,'guest socket must reconnect');
  const ordered=latencies.sort((a,b)=>a-b),q=p=>ordered[Math.ceil(ordered.length*p)-1]??null;
  run.clinicalInputToAckMs={n:ordered.length,p50:q(.5),p95:q(.95),p99:q(.99)};run.realSeconds=(performance.now()-started)/1000;run.passed=true;state.resident.finished=true;await save();
  console.log('ATRIA_LIVE_GUARD '+JSON.stringify({passed:true,roomId,realSeconds:(performance.now()-started)/1000,latency:run.clinicalInputToAckMs,claims:bots[0].packet.claims?.length}));
 }catch(e){run.passed=false;run.error={message:e.message,code:e.code,status:e.status};run.errors=errors;
  run.failureTransport=bots.map(b=>({index:b.index,streaming:b.replica?.isStreaming(),transport:b.replica?.transportDiagnostics(),wsBytes:b.wsBytes,socketEvents:b.socketEvents??[]}));
  console.error('ATRIA_LIVE_FAIL '+JSON.stringify({...run.error,transport:run.failureTransport}));throw e;}
 finally{await writeFile(path.join(directory,'live-report.json'),JSON.stringify(run,null,2),{mode:0o600});await dispose(bots);}
}else if(stage==='verify-completed'){
 assert(state.resident?.started&&!state.resident.finished);
 const observations=[];
 for(const bot of state.bots){const result=await api(bot,'/api/clinical',{action:'observe',roomId:state.resident.roomId,clientKey:bot.key,expectedActorId:bot.account.actorId});
  assert.equal(result.status,200);assert(result.body.clinical.shift.ended);assert.equal(result.body.clinical.shift.elapsedSeconds,1440);
  observations.push({index:bot.index,clock:result.body.clinical.shift.elapsedSeconds,closed:result.body.clinical.shift.patients.filter(p=>p.closed).length});
 }
 state.resident.finished=true;state.resident.terminalPublicationAccepted=false;await save();
 const report={sourceSha:deploymentSha,realProviders:true,nativeGuardRecovered:true,terminalPublicationAccepted:false,observations};
 await writeFile(path.join(directory,'recovered-guard-report.json'),JSON.stringify(report,null,2),{mode:0o600});
 console.log('ATRIA_LIVE_NATIVE_RECOVERED '+JSON.stringify(report));
}else if(stage==='new-guard'){
 assert(state.resident?.released||state.newAcceptancePending,'release only the prior QA guard before a new acceptance run');
 if(!state.newAcceptancePending){(state.residentHistory??=[]).push(state.resident);delete state.resident;state.retiredDevices=[];state.newAcceptancePending=true;await save();}
 for(const bot of state.bots){const login=await api(bot,'/api/account/login',{username:bot.username,password:bot.password,remember:false});
  assert.equal(login.status,200);assert.equal(login.body.account.activeGuardId,null);bot.account=login.body.account;await save();
 }
 state.acceptanceBaseline=state.bots.map(bot=>({index:bot.index,xp:bot.account.xp,casesResolved:bot.account.casesResolved}));
 delete state.newAcceptancePending;await save();
 console.log('ATRIA_LIVE_NEW_ACCEPTANCE '+JSON.stringify({sourceSha:deploymentSha,accountsReused:4,previousGuardRetained:true}));
}else if(stage==='replay'){
 assert(state.resident?.finished,'finish the native guard before replay acceptance');
 assert(!state.resident.replayAccepted,'do not repeat accepted replay checks');
 const roomId=state.resident.roomId,host=state.bots[0],snapshots=[];
 const clinical=(bot,extra={})=>api(bot,'/api/clinical',{action:'observe',roomId,clientKey:bot.key,expectedActorId:bot.account.actorId,...extra});
 const current=await clinical(host);assert.equal(current.status,200);assert(current.body.clinical.shift.ended);
 const patients=current.body.clinical.shift.patients.filter(p=>p.closed);
 assert.equal(patients.length,6,'all six native admissions must have closed');
 for(const patient of patients){const response=await clinical(host,{targetPatientUid:patient.uid});
  assert.equal(response.status,200);assert.equal(response.body.clinical.patient.uid,patient.uid);snapshots.push(response.body.clinical);
 }
 const digest=views=>createHash('sha256').update(JSON.stringify(views.map(v=>v.patient))).digest('hex');
 const before=digest(snapshots),replays=[];
 for(const bot of state.bots){
  const commands=snapshots.map(view=>{
   const text=bot.index===0?'Enfermera amoxicilina 1000 mg oral':'Enfermera, hemograma';
   const row=view.room.transcript.find(row=>row.actorId===bot.account.actorId&&row.text===text);
   assert(row,'each replay must originate from a committed real command');
   return {id:row.id,text:row.text,targetPatientUid:row.patientUid};
  });
  const response=await api(bot,'/api/clinical',{action:'sync',roomId,clientKey:bot.key,expectedActorId:bot.account.actorId,commands});
  assert.equal(response.status,200);assert.equal(response.body.acknowledgements.length,commands.length);
  assert(response.body.acknowledgements.every(ack=>ack.status==='received'));
  replays.push({index:bot.index,commands:commands.length,kind:bot.index===0?'medication':'study'});
 }
 const afterViews=[];
 for(const patient of patients){const response=await clinical(host,{targetPatientUid:patient.uid});assert.equal(response.status,200);afterViews.push(response.body.clinical);}
 const after=digest(afterViews);assert.equal(after,before,'receipt replay must not change any native patient effects');
 const report={realProviders:true,physicalDevice:false,patients:patients.length,replays,beforePatientDigest:before,afterPatientDigest:after,passed:true};
 await writeFile(path.join(directory,'replay-report.json'),JSON.stringify(report,null,2),{mode:0o600});
 state.resident.replayAccepted=true;await save();console.log('ATRIA_LIVE_REPLAY '+JSON.stringify(report));
}else if(stage==='control-state'){
 assert(state.recoveryDevice);
 for(const [device,bot] of [['previous',state.bots[3]],['replacement',state.recoveryDevice]]){
  const session=await api(bot,'/api/account/session');
  const ticket=await api(bot,'/api/clinical',{action:'socket',roomId:state.resident.roomId,clientKey:bot.key,expectedActorId:bot.account.actorId});
  console.log('ATRIA_LIVE_CONTROL_STATE '+JSON.stringify({device,sessionStatus:session.status,ticketStatus:ticket.status,ticketError:ticket.body.error,ticketCode:ticket.body.code}));
 }
}else if(stage==='recovery'){
 assert(state.resident?.finished);assert(!state.resident.controlRecovered,'controller recovery already accepted');
 const roomId=state.resident.roomId,old=state.bots[3];
 // Save the new identity before logging in: a retry reuses this device rather
 // than changing the controller or creating another account unnecessarily.
 state.recoveryDevice??={...old,key:'live-recovery-'+randomUUID()+randomUUID(),cookies:{}};await save();
 const device=state.recoveryDevice;
 const existing=await api(device,'/api/account/session');
 if(existing.status===200&&existing.body.account?.actorId===old.account.actorId)device.account=existing.body.account;
 else{
  const login=await api(device,'/api/account/login',{username:old.username,password:old.password,remember:false});
  assert.equal(login.status,200);device.account=login.body.account;await save();
 }
 assert.equal(device.account.activeGuardId,roomId);
 const alreadyControls=await api(device,'/api/clinical',{action:'socket',roomId,clientKey:device.key,expectedActorId:old.account.actorId});
 if(alreadyControls.status!==200){
  assert([403,409].includes(alreadyControls.status),'classify authorization before attempting a controller transition');
  const taken=await api(device,'/api/account/take-control',{roomId,expectedActorId:old.account.actorId});
  assert.equal(taken.status,200);assert.equal(taken.body.account.actorId,old.account.actorId);
 }
 const stale=await api(old,'/api/clinical',{action:'socket',roomId,clientKey:old.key,expectedActorId:old.account.actorId});
 assert([403,409].includes(stale.status),'the previous authenticated device must lose clinical authority');
 const resumed=await api(device,'/api/clinical',{action:'sync',roomId,clientKey:device.key,expectedActorId:device.account.actorId});
 assert.equal(resumed.status,200);assert(resumed.body.clinical.shift.ended);assert.equal(resumed.body.roomTransport,'room-websocket');
 const authorized=await api(device,'/api/clinical',{action:'socket',roomId,clientKey:device.key,expectedActorId:device.account.actorId});
 assert.equal(authorized.status,200);
 const {WebSocket}=createRequire(import.meta.url)(process.env.ATRIA_WS_MODULE||'ws');
 async function connectTicket(){return new Promise((resolve,reject)=>{
  const ws=new WebSocket(authorized.body.socket.url,{origin,agent:socketAgent});
  const timer=setTimeout(()=>{ws.terminate();reject(Error('authorized socket verification timed out'));},20000);
  const done=value=>{clearTimeout(timer);resolve(value);try{ws.close(1000);}catch{}};
  ws.once('message',data=>{try{const frame=JSON.parse(data);assert.equal(frame.kind,'state');assert(createGuardViewReceiver(roomId).accept(frame).clinical.shift.ended);done({stateReceived:true});}catch(error){clearTimeout(timer);ws.terminate();reject(error);}});
  ws.once('unexpected-response',(_,response)=>{response.resume();done({status:response.statusCode});});
  ws.once('error',error=>{clearTimeout(timer);reject(Object.assign(Error('socket verification failed'),{code:error.code}));});
 });}
 const newSocket=await connectTicket();assert(newSocket.stateReceived,'the replacement device must receive the recovered native guard over its real socket');
 const reusedTicket=await connectTicket();assert.equal(reusedTicket.status,403,'a used socket capability must not open another connection');
 (state.retiredDevices??=[]).push(old);state.bots[3]=device;delete state.recoveryDevice;state.resident.controlRecovered=true;await save();
 const report={realProviders:true,sameAccount:true,newDeviceAuthorized:true,oldDeviceStatus:stale.status,newSocketStateReceived:newSocket.stateReceived,replayedTicketStatus:reusedTicket.status,nativeGuardPreserved:true,passed:true};
 await writeFile(path.join(directory,'controller-report.json'),JSON.stringify(report,null,2),{mode:0o600});
 console.log('ATRIA_LIVE_CONTROLLER '+JSON.stringify(report));
}else if(stage==='finish'||stage==='abort-completed'){
 assert(state.resident?.finished&&state.resident.replayAccepted);
 assert(state.resident.controlRecovered||stage==='abort-completed','a successful acceptance also requires controller recovery');
 assert(!state.resident.released,'completed cleanup must not be repeated');
 if(stage==='abort-completed'&&state.recoveryDevice){
  const device=state.recoveryDevice,authorized=await api(device,'/api/clinical',{action:'observe',roomId:state.resident.roomId,clientKey:device.key,expectedActorId:device.account.actorId});
  assert.equal(authorized.status,200,'cleanup may use only the currently authorized QA device');
  (state.retiredDevices??=[]).push(state.bots[3]);state.bots[3]=device;delete state.recoveryDevice;
  state.resident.failedAcceptanceRetained=true;await save();
 }
 const bots=await clients(),errors=[];
 try{
  replicas(bots,state.resident.roomId,errors);
  for(const bot of bots){
   const response=await bot.replica.sync(),turn=response.clinical.shift.turn;
   const ack=await bot.replica.shift({op:'leave',turnId:turn.id,requestId:randomUUID()});assert.equal(ack.status,'accepted');
   const result=await api(state.bots[bot.index],'/api/account/release-guard',{roomId:state.resident.roomId,expectedActorId:bot.account.actorId});
   assert.equal(result.status,200);assert.equal(result.body.account.activeGuardId,null);await bot.link.leave();
  }
  assert.deepEqual(errors,[]);
  // The QA client intentionally uses fresh browser memory on recovery. Its
  // social link may therefore have no selected room; retire those memberships
  // explicitly only after every clinical participant has been released.
  for(const roomId of [state.legacy.roomId,state.resident.roomId]){
   for(const bot of state.bots.slice(1)){
    const left=await api(bot,'/api/rooms/'+roomId+'/leave',{});assert([200,404,409].includes(left.status));
   }
   const cancelled=await api(state.bots[0],'/api/rooms/'+roomId+'/cancel',{});assert([200,404,409].includes(cancelled.status));
  }
  for(const bot of [...state.bots,...(state.retiredDevices??[])]){const logout=await api(bot,'/api/account/logout',{});assert.equal(logout.status,200);}
  state.retiredDevices=[];
  state.resident.released=true;await save();
  console.log('ATRIA_LIVE_RELEASED '+JSON.stringify({realProviders:true,accounts:4,nativeLeave:true,guardsReleased:true,sessionsLoggedOut:true,failedAcceptanceRetained:stage==='abort-completed'}));
 }finally{await dispose(bots);}
}else throw Error('unknown live probe stage');

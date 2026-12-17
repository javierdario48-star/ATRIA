import {createRequire} from 'node:module';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {accountGatewayFixture} from './account-fixture.mjs';
import {createAccountWireFixture} from './account-wire-fixture.mjs';
import {createSqliteGuardStore} from './sqlite-guard-store.mjs';
import {issueSession} from '../../cloudflare/access.js';

// Real workerd + production Worker, room class, SQLite and hibernating sockets.
// Only the outbound Auth/PostgREST service is an isolated synthetic boundary.
export async function roomWorkerdHarness({assets='out-v5',persist=null,https=false}={}){
 const require=createRequire(import.meta.url),{Miniflare,convertV4MiniflareOptions}=require(process.env.ATRIA_MINIFLARE_MODULE||'miniflare'),{build}=require(process.env.ATRIA_ESBUILD_MODULE||'esbuild');
 const fixture=accountGatewayFixture({accountWire:true}),remote=createSqliteGuardStore(':memory:');fixture.bindGuardStore(remote);
 const cache={get:async k=>fixture.data.get(k),set:async(k,v)=>fixture.data.set(k,v),delete:async k=>fixture.data.delete(k)};
 const wire=createAccountWireFixture({model:fixture.model,rows:fixture.rows,sessions:fixture.sessions,cache});
 const directory=persist??await mkdtemp(path.join(tmpdir(),'atria-workerd-'));
 const env={ATRIA_CLOUDFLARE_BETA_ENABLED:'1',ATRIA_RESIDENT_GUARDS_ENABLED:'1',SUPABASE_URL:'https://isolated.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_synthetic_only',
  ATRIA_BETA_INVITE_CODE:'synthetic_workerd_invitation_0123456789abcdef',ATRIA_GUARD_BRIDGE_SECRET:'synthetic_guard_bridge_secret_0123456789abcdef',ATRIA_GUARD_BRIDGE_ORIGINS:'https://vercel.example.test'};
 const output=await build({entryPoints:['cloudflare/worker.js'],bundle:true,format:'esm',platform:'neutral',target:'es2022',external:['node:*','cloudflare:*'],write:false});
 const owners=new Map(),controlPermits=new Map();
 const stats={requests:0,requestBytes:0,responseBytes:0,byPath:{}};
 let failAuthorization=false;
 async function outbound(request){
  const url=new URL(request.url),raw=await request.text(),body=raw?JSON.parse(raw):{},headers=Object.fromEntries(request.headers);
  headers.Authorization=request.headers.get('authorization');headers.Prefer=request.headers.get('prefer');
  let value,status=200;
  try{
   if(failAuthorization&&url.pathname==='/rest/v1/rpc/atria_v5_can_control_guard'){failAuthorization=false;throw Object.assign(Error('controlled provider failure'),{status:503});}
   if(url.pathname==='/rest/v1/atria_clinical_guards'){
    const row=await remote.read(url.searchParams.get('room_id').slice(3));value=row?[{revision:Number(row.etag),state:row.value}]:[];
   }else if(url.pathname.startsWith('/rest/v1/rpc/atria_guard_resident_')){
    const op=url.pathname.split('atria_guard_resident_')[1],id=body.p_room_id,prior=await remote.read(id);
    const forbidden=()=>{throw Object.assign(Error('synthetic resident authorization denied'),{status:403,code:'42501'});};
    const owned=()=>{if(!owners.has(id)||owners.get(id)!==body.p_owner_token)forbidden();};
    if(op==='reserve'){
     if(prior)value=null;
     else{
      if(!/^[0-9a-f]{64}$/.test(body.p_owner_token)||body.p_state?.authority?.id!==id||body.p_state?.runtime?.hostId!==body.p_actor_id)forbidden();
      const account=await fixture.model.byActor(body.p_actor_id),scoped=fixture.scopedGuardStore({actorId:body.p_actor_id,sessionId:body.p_session_id,account});
      const tag=await scoped.compareAndSwap(id,null,body.p_state);if(tag)owners.set(id,body.p_owner_token);value=tag===null?null:Number(tag);
     }
    }else if(op==='read'){owned();value=prior?{revision:Number(prior.etag),state:prior.value}:null;}
    else if(op==='project'){
     owned();if(prior?.value?.authority?.kind!=='room-do'||body.p_state?.authority?.id!==id)forbidden();
     if(JSON.stringify(prior.value)===JSON.stringify(body.p_state))value=Number(prior.etag);
     else{const tag=await remote.compareAndSwap(id,String(body.p_expected_revision),body.p_state);value=tag===null?null:Number(tag);}
    }else if(op==='admit'){
     if(!prior?.value?.runtime?.members?.some(m=>m.id===body.p_actor_id))forbidden();
     value=await fixture.model.rpc('atria_v5_set_active_guard',body);if(value!==true)forbidden();
    }else if(op==='control'){
     owned();const key=id+':'+body.p_actor_id;
     if(body.p_abort){if(controlPermits.get(key)?.permit===body.p_permit)controlPermits.delete(key);value=true;}
     else{
      const account=await fixture.model.byActor(body.p_actor_id);
      const live=[...fixture.sessions.values()].some(row=>row.userId===account?.auth_user_id&&row.sessionId===body.p_session_id);
      if(!live||account.active_guard_id!==id||body.p_operation!=='take-control'&&account.controller_session_id!==body.p_session_id)forbidden();
      controlPermits.set(key,{permit:body.p_permit,operation:body.p_operation,session:body.p_session_id});value=true;
     }
    }else throw Error('unknown resident RPC');
   }else if(/\/atria_(?:v5_)?guard_cas$/.test(url.pathname)){
    if(body.p_state?.authority?.kind==='room-do'||(await remote.read(body.p_room_id))?.value.authority?.kind==='room-do')throw Object.assign(Error('resident guard fence'),{status:403,code:'42501'});
    const account=body.p_actor_id&&await fixture.model.byActor(body.p_actor_id),identity=account?{actorId:body.p_actor_id,sessionId:body.p_session_id,account}:null;
    const store=identity?fixture.scopedGuardStore(identity):remote;
    const etag=await store.compareAndSwap(body.p_room_id,body.p_expected_revision===null?null:String(body.p_expected_revision),body.p_state);value=etag===null?null:Number(etag);
   }else{
    const response=await wire.fetch(url,{method:request.method,headers,body:raw||undefined});status=response.status;const text=await response.text();
    value=text?JSON.parse(text):null;
   }
  }catch(error){status=error.status||503;value={code:error.code||'synthetic-error'};}
  const result=value===null?'':JSON.stringify(value);stats.requests++;stats.requestBytes+=Buffer.byteLength(raw);stats.responseBytes+=Buffer.byteLength(result);stats.byPath[url.pathname]=(stats.byPath[url.pathname]||0)+1;
  return new Response(result||null,{status,headers:{'Content-Type':'application/json'}});
 }
 const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.avif':'image/avif','.png':'image/png','.m4a':'audio/mp4','.wav':'audio/wav'};
 const options={name:'atria-runtime',host:'127.0.0.1',port:0,https,modules:[{type:'ESModule',path:'atria-worker.mjs',contents:output.outputFiles[0].text}],
  compatibilityDate:'2025-09-01',compatibilityFlags:['nodejs_compat'],bindings:env,
  durableObjects:{ATRIA_SOCIAL:{className:'AtriaSocial',useSQLite:true},ATRIA_GUARDS:{className:'AtriaGuardRoom',useSQLite:true}},durableObjectsPersist:directory,
  outboundService:outbound,serviceBindings:{ASSETS:async request=>{
   const uri=new URL(request.url),relative=uri.pathname==='/'?'index.html':uri.pathname.slice(1),target=path.resolve(assets,relative);
   if(!target.startsWith(path.resolve(assets)+path.sep))return new Response('not found',{status:404});
   try{return new Response(await readFile(target),{headers:{'Content-Type':mime[path.extname(target)]||'application/octet-stream'}});}catch{return new Response('not found',{status:404});}
  }}};
 const mf=new Miniflare(convertV4MiniflareOptions?convertV4MiniflareOptions(options):options),url=(await mf.ready).origin,cookie=issueSession(env).split(';')[0];
 return {mf,url,env,cookie,newCookie:()=>issueSession(env).split(';')[0],fixture,remote,stats,failNextGuardAuthorization(){failAuthorization=true;},
  async close(){await mf.dispose();remote.close();if(!persist)await rm(directory,{recursive:true,force:true});}};
}

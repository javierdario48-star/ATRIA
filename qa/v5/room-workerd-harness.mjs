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
 const stats={requests:0,requestBytes:0,responseBytes:0,byPath:{}};
 async function outbound(request){
  const url=new URL(request.url),raw=await request.text(),body=raw?JSON.parse(raw):{},headers=Object.fromEntries(request.headers);
  headers.Authorization=request.headers.get('authorization');headers.Prefer=request.headers.get('prefer');
  let value,status=200;
  try{
   if(url.pathname==='/rest/v1/atria_clinical_guards'){
    const row=await remote.read(url.searchParams.get('room_id').slice(3));value=row?[{revision:Number(row.etag),state:row.value}]:[];
   }else if(/\/atria_(?:v5_)?guard_cas$/.test(url.pathname)){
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
 return {mf,url,env,cookie,newCookie:()=>issueSession(env).split(';')[0],fixture,remote,stats,
  async close(){await mf.dispose();remote.close();if(!persist)await rm(directory,{recursive:true,force:true});}};
}

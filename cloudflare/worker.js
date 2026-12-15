import {DurableObject} from 'cloudflare:workers';
import {ACTIVE_CLINICAL_RELEASE} from '../src/v5/content/clinical-release.js';
import {createSqlCache} from './cache.js';
import {createBetaServer} from './server.js';
import {betaConfigured,betaConfigChecks,isSameOrigin,json,readBody} from './http.js';
import {verifyGuardBridge} from '../src/v5/server/guard-bridge.js';
export {AtriaGuardRoom} from './guard-room.js';
import {gateConfigured,gatePage,sessionId,readInvite,codeMatches,issueSession} from './access.js';
import {createBudget,limitedResponse} from './budget.js';

const ENTRY=new Set(['/','/index','/index.html']);
const isApi=path=>path==='/api'||path.startsWith('/api/');
const ready=env=>gateConfigured(env)&&betaConfigured(env);
const unavailable=()=>json(503,{error:'ATRIA beta not configured'});
const denied=()=>json(401,{error:'Se requiere invitación de la beta.',code:'beta-access-required'});
const samePostOrigin=request=>request.headers.get('origin')===new URL(request.url).origin;
const redirect=cookie=>new Response(null,{status:303,headers:{Location:'/', 'Set-Cookie':cookie,'Cache-Control':'private, no-store'}});
const roomStub=(env,id)=>env.ATRIA_GUARDS.get(env.ATRIA_GUARDS.idFromName('guard:'+id));
async function admitGuardHttp(env,request,bridgeScope=null){
 const headers=new Headers(request.headers);headers.delete('x-atria-bridge-scope');
 if(bridgeScope)headers.set('x-atria-bridge-scope',bridgeScope);
 return env.ATRIA_SOCIAL.get(env.ATRIA_SOCIAL.idFromName('beta-social-v1')).fetch(
  new Request('https://admission.internal/__guard',{method:'POST',headers}));
}
const roomIdValid=id=>typeof id==='string'&&/^[-a-zA-Z0-9_]{1,100}$/.test(id);
const allowedBridgeOrigins=env=>String(env.ATRIA_GUARD_BRIDGE_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean);
function guardControl(env){return async({phase,identity,operation,roomId,token=null})=>{
 const response=await roomStub(env,roomId).fetch(new Request('https://guard.internal/__control',{method:'POST',body:JSON.stringify({phase,identity:{actorId:identity.actorId,sessionId:identity.sessionId},control:operation,roomId,token})}));
 if(!response.ok)throw Object.assign(Error('No se pudo verificar el control de la guardia.'),{status:503});return (await response.json()).token??null;
};}

// A single durable admission ledger protects all API calls before contacting
// Supabase. Account authentication and clinical authority remain independent.
export class AtriaSocial extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);
    this.env=env;
    this.budget=createBudget(ctx.storage);
    this.handle=ready(env)?createBetaServer(env,createSqlCache(ctx.storage.sql),{guardControl:guardControl(env)}):unavailable;
  }
  async fetch(request){
    const env=this.env,path=new URL(request.url).pathname;
    if(path==='/__guard'&&new URL(request.url).origin==='https://admission.internal'){
      if(!ready(env))return unavailable();
      const id=request.headers.get('x-atria-bridge-scope')??sessionId(request,env);
      if(!id)return denied();const quota=this.budget.take('api',id);
      return quota.allowed?json(200,{allowed:true}):limitedResponse(quota.retryAfter);
    }
    if(path==='/beta/access'){
      if(!gateConfigured(env))return unavailable();
      if(request.method!=='POST'||!samePostOrigin(request))return json(403,{error:'Origen no permitido'});
      const quota=this.budget.take('login');
      if(!quota.allowed)return limitedResponse(quota.retryAfter);
      const code=await readInvite(request);
      return codeMatches(env,code)?redirect(issueSession(env)):gatePage(401,'Código de invitación incorrecto.');
    }
    if(!isApi(path))return json(404,{error:'Not found'});
    if(!isSameOrigin(request))return json(403,{error:'Origen no permitido'});
    if(!ready(env))return unavailable();
    const id=sessionId(request,env);
    if(!id)return denied();
    const quota=this.budget.take('api',id);
    if(!quota.allowed)return limitedResponse(quota.retryAfter);
    return this.handle(request);
  }
}
export default {
  async fetch(request,env){
    const path=new URL(request.url).pathname;
    if(path==='/api/health'){
      const health={service:'atria-cloudflare-beta',configured:ready(env),storage:'postgres-cas',transport:'http',clinicalRelease:ACTIVE_CLINICAL_RELEASE,checkpointDelta:env.ATRIA_CHECKPOINT_DELTA_ENABLED==='1',accessProtected:gateConfigured(env)};
      if(new URL(request.url).searchParams.get('details')==='1')health.checks=betaConfigChecks(env);
      return json(200,health);
    }
    if(path==='/api/guard-bridge'){
      if(!ready(env))return unavailable();
      try{
        const verified=await verifyGuardBridge(request.clone(),{secret:env.ATRIA_GUARD_BRIDGE_SECRET,origins:allowedBridgeOrigins(env)});
        const body=verified.body,id=body.roomId??body.body?.roomId;
        if(body.body?.action==='capability')return json(200,{durable:true,clinicalEnabled:true,kind:'cloudflare-room-authority',schemaVersion:1,protocolVersion:1});
        if(!roomIdValid(id))return json(400,{error:'invalid guard room'});
        const admission=await admitGuardHttp(env,request,verified.origin+':'+String(body.identity?.actorId??'service'));
        if(!admission.ok)return admission;
        return await roomStub(env,id).fetch(request);
      }catch{return json(403,{error:'invalid guard bridge'});}
    }
    if(path.startsWith('/api/guard-socket/')){
      if(!ready(env))return unavailable();
      const id=path.slice('/api/guard-socket/'.length),origin=request.headers.get('origin');
      if(!roomIdValid(id)||request.headers.get('upgrade')?.toLowerCase()!=='websocket'||
        origin!==new URL(request.url).origin&&!allowedBridgeOrigins(env).includes(origin))return json(403,{error:'invalid guard socket origin'});
      try{return await roomStub(env,id).fetch(request);}catch{return unavailable();}
    }
    if(ENTRY.has(path)){
      if(!gateConfigured(env)&&env.ATRIA_CLOUDFLARE_BETA_ENABLED==='1')return unavailable();
      if(gateConfigured(env)&&!sessionId(request,env))return gatePage();
      const asset=await env.ASSETS.fetch(request);
      if(!gateConfigured(env))return asset;
      const headers=new Headers(asset.headers);
      headers.set('Cache-Control','private, no-store');
      return new Response(asset.body,{status:asset.status,statusText:asset.statusText,headers});
    }
    if(path==='/beta/access'){
      if(!gateConfigured(env))return unavailable();
      if(request.method==='GET')return gatePage();
      if(request.method!=='POST'||!samePostOrigin(request))return json(403,{error:'Origen no permitido'});
    }else if(isApi(path)){
      if(!isSameOrigin(request))return json(403,{error:'Origen no permitido'});
      if(gateConfigured(env)&&!sessionId(request,env))return denied();
      if(!ready(env))return unavailable();
    }else{
      // Public, cacheable client assets. All sensitive data/operations go through the gated API.
      return env.ASSETS.fetch(request);
    }
    try{
      if(path==='/api/clinical'&&request.method==='POST'){
        const body=await readBody(request.clone());
        if(roomIdValid(body.roomId)){
          const admission=await admitGuardHttp(env,request);if(!admission.ok)return admission;
          return await roomStub(env,body.roomId).fetch(request);
        }
      }
      const stub=env.ATRIA_SOCIAL.get(env.ATRIA_SOCIAL.idFromName('beta-social-v1'));
      return await stub.fetch(request);
    }catch{return json(503,{error:'Servicio no disponible'});}
  }
};

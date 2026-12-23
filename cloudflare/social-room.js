import {DurableObject} from 'cloudflare:workers';
import {createHash} from 'node:crypto';
import {createSqlCache} from './cache.js';
import {createBetaServer} from './server.js';
import {betaConfigured,isSameOrigin,json,readBody} from './http.js';
import {verifyGuardBridge} from '../src/v5/server/guard-bridge.js';
import {socialBridgeRequest} from '../src/v5/server/social-bridge.js';
import {gateConfigured,gatePage,sessionId,readInvite,codeMatches,issueSession} from './access.js';
import {createBudget,limitedResponse} from './budget.js';
import {createLobbySocket} from './lobby-socket.js';
const ready=env=>gateConfigured(env)&&betaConfigured(env);
const unavailable=()=>json(503,{error:'ATRIA beta not configured'});
const denied=()=>json(401,{error:'Se requiere invitación de la beta.',code:'beta-access-required'});
const origins=env=>String(env.ATRIA_GUARD_BRIDGE_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean);
const mutatesSocial=path=>/^\/api\/(?:friends(?:\/|$)|rooms(?:\/|$)|account\/(?:profile|login|logout)|resume$)/.test(path);
function guardControl(env){return async({phase,identity,operation,roomId,token=null})=>{
 const stub=env.ATRIA_GUARDS.get(env.ATRIA_GUARDS.idFromName('guard:'+roomId));
 const response=await stub.fetch(new Request('https://guard.internal/__control',{method:'POST',body:JSON.stringify({phase,identity:{actorId:identity.actorId,sessionId:identity.sessionId},control:operation,roomId,token})}));
 if(!response.ok)throw Object.assign(Error('No se pudo verificar el control de la guardia.'),{status:503});return (await response.json()).token??null;
};}

// Existing beta-social-v1 object and SQLite ledger. This is the single social
// owner for both protected frontends; clinical rooms remain separate objects.
export class AtriaSocial extends DurableObject {
 constructor(ctx,env){
  super(ctx,env);this.ctx=ctx;this.env=env;this.cache=createSqlCache(ctx.storage.sql);this.budget=createBudget(ctx.storage);
  this.handle=ready(env)?createBetaServer(env,this.cache,{guardControl:guardControl(env)}):unavailable;
  if(ready(env))this.lobby=createLobbySocket({ctx,cache:this.cache,gateway:this.handle.social,residentEnabled:()=>env.ATRIA_RESIDENT_GUARDS_ENABLED==='1',
   originAllowed:origin=>origin===env.ATRIA_PUBLIC_ORIGIN||origins(env).includes(origin)||origin===this.serviceOrigin});
 }
 async route(request,clientOrigin){
  const url=new URL(request.url);this.serviceOrigin=url.origin;
  if(url.pathname==='/api/lobby/socket'&&request.method==='POST')return this.lobby.ticket(Object.fromEntries(request.headers),await readBody(request),clientOrigin,url.origin);
  // Old HTTP clients and socket clients share the same ordered chat writer.
  if(url.pathname==='/api/lobby/chat'&&request.method==='POST'){
   const identity=await this.handle.social.realtimeIdentity(Object.fromEntries(request.headers));
   if(identity){const result=await this.lobby.chat(identity.actor,await readBody(request),{verified:true});return json(result.status,result.body,identity.cookies);}
  }
  let result=await this.handle(request);
  if(result.ok&&url.pathname.startsWith('/api/rooms')){
   const body=await result.clone().json();
   if(body.room){
    if(url.pathname==='/api/rooms'&&request.method==='POST'&&this.env.ATRIA_RESIDENT_GUARDS_ENABLED==='1')
     await this.cache.set('lobby-native-admission:'+body.room.id,true,{ttl:21600});
    body.room=await this.lobby.projectRoom(body.room);result=json(result.status,body,result.headers.getSetCookie());
   }
  }
  if(result.ok&&url.pathname.startsWith('/api/profiles/')){
   const body=await result.clone().json();if(body.profile)body.profile.status=this.lobby.status(body.profile.actorId)??body.profile.status;
   result=json(result.status,body,result.headers.getSetCookie());
  }
  if(result.ok&&url.pathname==='/api/account/profile')this.lobby.profile((await result.clone().json()).account);
  if(result.ok&&request.method!=='GET'&&mutatesSocial(url.pathname))this.lobby.changed();
  return result;
 }
 async fetch(request){
  const env=this.env,url=new URL(request.url),path=url.pathname;this.serviceOrigin=url.origin;
  try{
   if(path==='/__guard'&&url.origin==='https://admission.internal'){
    if(!ready(env))return unavailable();const id=request.headers.get('x-atria-bridge-scope')??sessionId(request,env);if(!id)return denied();
    const quota=this.budget.take('api',id);return quota.allowed?json(200,{allowed:true}):limitedResponse(quota.retryAfter);
   }
   if(path==='/beta/access'){
    if(!gateConfigured(env))return unavailable();
    if(request.method!=='POST'||request.headers.get('origin')!==url.origin)return json(403,{error:'Origen no permitido'});
    const quota=this.budget.take('login');if(!quota.allowed)return limitedResponse(quota.retryAfter);
    const code=await readInvite(request);return codeMatches(env,code)?new Response(null,{status:303,headers:{Location:'/', 'Set-Cookie':issueSession(env),'Cache-Control':'private, no-store'}}):gatePage(401,'Código de invitación incorrecto.');
   }
   if(!ready(env))return unavailable();
   if(path==='/__guard-presence'&&url.origin==='https://social.internal'){
    await this.lobby.guardPresence(await readBody(request));return json(200,{ok:true});
   }
   if(path==='/api/guard-bridge'){
    const verified=await verifyGuardBridge(request,{secret:env.ATRIA_GUARD_BRIDGE_SECRET,origins:origins(env)});
    if(verified.body.operation!=='social'||!this.cache.consumeNonce(verified.nonce,verified.expires))return json(403,{error:'invalid social bridge'});
    const input=socialBridgeRequest(verified.body.request),target=new URL(input.path,url.origin);
    for(const [key,value] of Object.entries(input.query))target.searchParams.set(key,String(value));
    const scope=createHash('sha256').update(input.headers.cookie||input.headers['x-forwarded-for']).digest('hex');
    const quota=this.budget.take('api',verified.origin+':'+scope);if(!quota.allowed)return limitedResponse(quota.retryAfter);
    return await this.route(new Request(target,{method:input.method,headers:{...input.headers,'Content-Type':'application/json'},
     ...(!['GET','HEAD'].includes(input.method)?{body:JSON.stringify(input.body)}:{})}),verified.origin);
   }
   if(path==='/api/lobby-socket')return await this.lobby.open(request);
   if(!path.startsWith('/api/'))return json(404,{error:'Not found'});
   if(!isSameOrigin(request))return json(403,{error:'Origen no permitido'});
   const id=sessionId(request,env);if(!id)return denied();
   const quota=this.budget.take('api',id);if(!quota.allowed)return limitedResponse(quota.retryAfter);
   return await this.route(request,url.origin);
  }catch(error){return json(error.status||({forbidden:403,invalid:400,busy:409})[error.code]||503,{error:'Servicio social no disponible',code:error.code||'unavailable'},error.cookies||[]);}
 }
 webSocketMessage(socket,message){return this.lobby.message(socket,message);}
 webSocketClose(socket,code,reason){this.lobby.close(socket,code,reason);}
 webSocketError(socket){this.lobby.close(socket,1011,'Reconnect lobby');}
}

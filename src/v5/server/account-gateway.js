import {createHash,randomUUID} from 'node:crypto';
import {clinicalActorId} from './clinical-http.js';
import {scrubAppearance,socialAppearance} from '../app/avatar-appearance.js';
import {avatarAssetSpec} from '../ui/avatar-creator.js';
import {presencePublisherKey,presenceRevocationKey,presenceStatus,wardRoomId} from '../social/presence-storage.js';

const COOKIE='__Host-atria_v5';
const fail=(status,message)=>Object.assign(Error(message),{status});
const reply=(status,body,cookies=[])=>({status,body,cookies});
const pathOf=x=>String(x||'').replace(/^\/?(?:api\/)?/,'').split('?')[0].replace(/^\//,'');
export function publicAccount(a){
 const xp=Number(a.xp)||0;
 return {actorId:a.actor_id,username:a.character_name_key?a.name:a.username,name:a.name,loginName:a.character_name_key?a.name:a.username,
  needsUniqueName:!a.character_name_key,sex:a.sex,scrubColor:a.scrub_color,
  avatar:a.avatar,xp,level:1+Math.floor(xp/200),nextLevelXP:200,xpInLevel:xp%200,
  casesResolved:Number(a.cases_resolved)||0,activeGuardId:a.active_guard_id||null,
  legacyProgressRetained:!!a.legacy_progress,
  legacyPracticeXP:a.legacy_progress?.unverified===true&&Number.isSafeInteger(a.legacy_progress.data?.xp)?Math.max(0,a.legacy_progress.data.xp):0};
}
function readCookie(headers){
 const raw=String(headers.cookie||headers.Cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='));
 if(!raw)return null;
 try{const value=JSON.parse(Buffer.from(raw.slice(COOKIE.length+1),'base64url').toString());
  if(typeof value.access_token!=='string'||typeof value.refresh_token!=='string')throw Error();return value;
 }catch{throw fail(401,'La sesión venció. Iniciá sesión nuevamente.');}
}
function sessionCookie(tokens){
 const value=tokens?Buffer.from(JSON.stringify({access_token:tokens.access_token,refresh_token:tokens.refresh_token,remember:tokens.remember!==false})).toString('base64url'):'';
 return COOKIE+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax'+(!tokens?'; Max-Age=0':tokens.remember===false?'':'; Max-Age=31536000');
}
function doctorName(value){
 const name=String(value??'').normalize('NFC').trim().replace(/\s+/g,' ');
 if(name.length<2||name.length>32||!/^\p{L}[\p{L}\p{M}\p{N} ._'’\-]+$/u.test(name))
  throw fail(400,'Elegí un nombre de 2 a 32 caracteres, con letras, números, espacios, puntos o guiones.');
 return name;
}
function appearance(body,previous={}){
 const name=previous.name&&(!Object.hasOwn(body,'name')||body.name===previous.name)?previous.name:doctorName(body.name??'Médico');
 const a=scrubAppearance(body.scrubColor??previous.scrub_color,body.sex??previous.sex);
 return {name,sex:a.sex,scrub_color:a.color,avatar:avatarAssetSpec(a).key};
}
/** Adapts verified Supabase sessions to the existing social owner. The private
 * bridge token never leaves the server or authenticates a browser. */
export function createAccountGateway({backend,legacy,storage,guardControl=null}){
 const publisherTTL=604800;
 // Write suppression only: never cache session verification or controller rights.
 const bridgeProjections=new Map();
 async function claimPublisher(identity){
  const publisher={sessionId:identity.sessionId,nonce:randomUUID()};
  await storage.set(presencePublisherKey(identity.actorId),publisher,{ttl:publisherTTL});return publisher;
 }
 const revoked=(actor,session)=>storage.get(presenceRevocationKey(actor,session));
 async function publishingSession(identity,{claim=false}={}){
  const {actorId,sessionId,account}=identity;
  const [publisher,retired]=await Promise.all([storage.get(presencePublisherKey(actorId)),revoked(actorId,sessionId)]);
  if(retired)return null;
  if(account.active_guard_id&&account.controller_session_id!==sessionId)return null;
  if(publisher?.sessionId===sessionId)return publisher;
  if(!claim)return null;
  if(publisher){
   if(!account.active_guard_id&&!await revoked(actorId,publisher.sessionId))return null;
   // Admission can change the controller while this request is in flight.
   const current=await backend.byAuth(account.auth_user_id);
   if(current?.active_guard_id&&current.controller_session_id!==sessionId)return null;
   if((await storage.get(presencePublisherKey(actorId)))?.nonce!==publisher.nonce)return null;
  }
  return claimPublisher(identity);
 }
 async function publishLogin(identity){
  if(!identity.account.active_guard_id)await claimPublisher(identity);
 }
 async function throttle(request,kind){
  const ip=String(request.headers?.['x-vercel-forwarded-for']||request.headers?.['x-forwarded-for']||'local').split(',')[0].trim();
  const key='atria-v5:auth-rate:'+kind+':'+createHash('sha256').update(ip).digest('hex');
  const now=Date.now(),period=kind==='register'?3600000:600000,limit=kind==='register'?5:12;
  const old=await storage.get(key),attempts=(Array.isArray(old)?old:[]).filter(t=>now-t<period);
  if(attempts.length>=limit)throw fail(429,'Demasiados intentos. Esperá unos minutos antes de reintentar.');
  await storage.set(key,[...attempts,now],{ttl:period/1000});
 }
 async function authenticate(headers={}){
  const tokens=readCookie(headers);if(!tokens)return null;
  let cookies=[];
  try{const verified=await backend.validateSession(tokens);
   verified.tokens={...verified.tokens,remember:tokens.remember!==false};
   cookies=verified.tokens.access_token!==tokens.access_token?[sessionCookie(verified.tokens)]:[];
   const account=await backend.byAuth(verified.userId);
   if(!account)throw fail(401,'Cuenta médica no disponible.');
   return {...verified,account,actorId:account.actor_id,cookies};
  }catch(error){error.cookies=error.refreshedTokens?[sessionCookie({...error.refreshedTokens,remember:tokens.remember!==false})]:cookies;throw error;}
 }
 async function socialHeaders(identity){
  const a=identity.account,token=a.social_token;
  const key='qa-v1:token:'+createHash('sha256').update(token).digest('hex');
  const projection={id:a.actor_id,handle:publicAccount(a).username,name:a.name,createdAt:a.created_at};
  const fingerprint=JSON.stringify(projection),now=Date.now(),prior=bridgeProjections.get(key);
  // Require the actual token mapping even on a memo hit. A missing or
  // changed mapping is refreshed only from the just-verified identity.
  if(prior?.fingerprint===fingerprint&&prior.until>now&&await storage.get(key)===a.actor_id)
   return {authorization:'Bearer '+token};
  await Promise.all([storage.set(key,a.actor_id,{ttl:60}),storage.set('qa-v1:user:'+a.actor_id,projection)]);
  bridgeProjections.delete(key);bridgeProjections.set(key,{fingerprint,until:now+15000});
  if(bridgeProjections.size>128)bridgeProjections.delete(bridgeProjections.keys().next().value);
  return {authorization:'Bearer '+token};
 }
 async function resolve(request){
  const identity=await authenticate(request.headers);
  if(identity){try{return {identity,headers:await socialHeaders(identity)};}
   catch(error){error.cookies=identity.cookies;throw error;}}
  const who=await legacy.route({method:'GET',path:'me',headers:request.headers});
  if(who.status===200&&await backend.byActor(who.body.user.id))throw fail(401,'Esta identidad requiere iniciar sesión con contraseña.');
  return {identity:null,headers:request.headers};
 }
 async function summary(identity,project=false){
  if(project){await backend.award(identity.actorId);identity.account=await backend.byAuth(identity.account.auth_user_id);}
  return publicAccount(identity.account);
 }
 async function guardRecovery(identity,operation='inspect',roomId=null){
  const activeRoom=identity.account.active_guard_id;
  const fenced=guardControl&&activeRoom&&['take-control','release'].includes(operation)&&(!roomId||roomId===activeRoom);
  let token=null,databaseAccepted=false,recovery;
  if(fenced)token=await guardControl({phase:'prepare',identity,operation,roomId:activeRoom});
  try{
   recovery=await backend.guardRecovery(identity.actorId,identity.sessionId,operation,roomId);
   databaseAccepted=operation==='take-control'?recovery?.status==='available':recovery?.status==='none';
   if(fenced)await guardControl({phase:databaseAccepted?'commit':'abort',identity,operation,roomId:activeRoom,token});
  }catch(error){
   if(fenced&&!databaseAccepted)await guardControl({phase:'abort',identity,operation,roomId:activeRoom,token}).catch(()=>{});
   throw error;
  }
  if(!recovery||!['none','available','changed','participating','unavailable'].includes(recovery.status))
   throw fail(503,'No se pudo comprobar tu guardia. Volvé a intentarlo.');
  identity.account=await backend.byAuth(identity.account.auth_user_id);
  if(!identity.account)throw fail(401,'La sesión venció. Iniciá sesión nuevamente.');
  return recovery;
 }
 async function route(request){
  const path=pathOf(request.path),method=String(request.method||'GET').toUpperCase(),body=request.body||{};
  let pendingCookies=[];
  try{
   if(path==='account/session'&&method==='GET'&&!readCookie(request.headers||{}))return reply(200,{account:null,enabled:true});
   if(path==='account/name-status'&&method==='POST'){
    const name=doctorName(body.name);return reply(200,await backend.nameStatus(name));
   }
   if(path==='account/register'&&method==='POST'){
    await throttle(request,'register');
    const username=body.username?String(body.username).trim().toLowerCase():'med_'+randomUUID().replace(/-/g,'').slice(0,20),password=body.password;
    if(!/^[a-z][a-z0-9_]{2,23}$/.test(username)||typeof password!=='string'||password.length<12||password.length>128)
     throw fail(400,'Usá una contraseña de 12–128 caracteres y un nombre válido.');
    const deviceActor=clinicalActorId(body.clientKey),claimed=await backend.byActor(deviceActor),look=appearance(body);
    if(claimed&&!body.newCharacter||await backend.byUsername(username))throw fail(409,'La identidad o el usuario ya tiene una cuenta. Iniciá sesión.');
    const actorId=claimed?'qa_'+randomUUID().replace(/-/g,'').slice(0,30):deviceActor;
    const legacyKey=claimed?randomUUID()+randomUUID():body.clientKey;
    if(!(await backend.nameStatus(look.name)).available)throw fail(409,'Ese nombre de médico ya está ocupado. Elegí otro.');
    const old=await storage.get('qa-v1:user:'+actorId),user=await backend.createIdentity(username,password);
    let account;
    try{account=await backend.insertAccount({auth_user_id:user.id,actor_id:actorId,username,...look,
     legacy_key:legacyKey,social_token:randomUUID()+'-'+randomUUID(),xp:0,cases_resolved:0,
     legacy_progress:!claimed&&body.legacyProgress&&typeof body.legacyProgress==='object'?{unverified:true,data:body.legacyProgress}:null,
     created_at:old?.createdAt?new Date(old.createdAt).toISOString():new Date().toISOString()});}
    catch(error){await backend.removeIdentity?.(user.id);throw error;}
    const tokens={...await backend.passwordSession(username,password),remember:body.remember!==false};pendingCookies=[sessionCookie(tokens)];
    const verified=await backend.validateSession(tokens);
    const identity={...verified,actorId,account};await socialHeaders(identity);
    await publishLogin(identity);
    return reply(200,{account:await summary(identity,true)},[sessionCookie(tokens)]);
   }
   if(path==='account/login'&&method==='POST'){
    await throttle(request,'login');
    const name=String(body.name??body.username??'').trim();
    if(name.length<2||name.length>32||typeof body.password!=='string'||body.password.length>128)throw fail(401,'Nombre o contraseña incorrectos.');
    const target=await backend.resolveLogin(name);
    if(!target)throw fail(401,'Nombre o contraseña incorrectos.');
    const tokens={...await backend.passwordSession(target.username,body.password),remember:body.remember!==false};pendingCookies=[sessionCookie(tokens)];
    const verified=await backend.validateSession(tokens),account=await backend.byAuth(verified.userId);
    if(!account)throw fail(401,'Usuario o contraseña incorrectos.');
    const identity={...verified,account,actorId:account.actor_id};
    await guardRecovery(identity);await socialHeaders(identity);
    await publishLogin(identity);
    return reply(200,{account:await summary(identity,true)},[sessionCookie(tokens)]);
   }
   if(path==='lobby/state'&&method==='POST')return signalRoute({...request,method,body:{presence:body}});
   const {identity,headers}=await resolve(request);
   pendingCookies=identity?.cookies||[];
   if(path.startsWith('account/')){
    if(!identity)throw fail(401,'Iniciá sesión para acceder a tu cuenta.');
    if(path==='account/session'&&method==='GET'){
     const recovery=await guardRecovery(identity);
     return reply(200,{account:{...await summary(identity,true),guardRecovery:recovery},enabled:true},identity.cookies);
    }
    if(path==='account/logout'&&method==='POST'){
     // Revoke this device, keeping the guard for explicit takeover on login.
     const token=guardControl&&identity.account.active_guard_id?await guardControl({phase:'prepare',identity,operation:'logout',roomId:identity.account.active_guard_id}):null;
     await backend.logout(identity.tokens);
     if(token)await guardControl({phase:'commit',identity,operation:'logout',roomId:identity.account.active_guard_id,token});
     // A delayed heartbeat or concurrent logout from another device must
     // leave the new publisher intact and cannot make this session live again.
     await storage.set(presenceRevocationKey(identity.actorId,identity.sessionId),true,{ttl:publisherTTL});
     return reply(200,{ok:true},[sessionCookie(null)]);
    }
    if(path==='account/profile'&&method==='POST'){
     identity.account=await backend.updateAccount(identity.account.auth_user_id,appearance(body,identity.account));
     await socialHeaders(identity);return reply(200,{account:await summary(identity)},identity.cookies);
    }
    if(path==='account/use-device'&&method==='POST'){
     if(identity.account.active_guard_id&&identity.account.controller_session_id!==identity.sessionId)throw fail(409,'Recuperá primero la guardia para usar este dispositivo.');
     await claimPublisher(identity);return reply(200,{ok:true},identity.cookies);
    }
    if(['account/release-guard','account/take-control'].includes(path)&&method==='POST'){
     const take=path.endsWith('take-control');
     if(body.expectedActorId!==undefined&&body.expectedActorId!==identity.actorId)
      throw fail(409,'La cuenta cambió. Comprobá nuevamente antes de continuar.');
     if(body.roomId!==undefined&&(typeof body.roomId!=='string'||!/^[-a-zA-Z0-9_]{1,100}$/.test(body.roomId)))
      throw fail(400,'La referencia de guardia no es válida.');
     const recovery=await guardRecovery(identity,take?'take-control':'release',body.roomId??null),
      account={...await summary(identity),guardRecovery:recovery};
     if(recovery.status==='unavailable')return reply(503,{account,error:'No se pudo comprobar tu guardia. Volvé a intentarlo.'},identity.cookies);
     if(recovery.status==='changed')return reply(409,{account,error:'Tu guardia cambió. Volvé a comprobarla antes de continuar.'},identity.cookies);
     if(recovery.status==='participating')return reply(409,{account,error:'Tu salida todavía no fue confirmada. Volvé a intentarlo.'},identity.cookies);
     if(take&&recovery.status!=='available')return reply(409,{account,error:'Ya no hay una guardia pendiente para retomar.'},identity.cookies);
     if(take)await claimPublisher(identity);
     return reply(200,{ok:true,account},identity.cookies);
    }
    throw fail(404,'Operación de cuenta inexistente.');
   }
   if(['register','resume'].includes(path)&&method==='POST'){
    if(identity)return reply(200,{user:{id:identity.actorId,name:identity.account.name,handle:publicAccount(identity.account).username},token:null,account:await summary(identity)},identity.cookies);
    if(await backend.byActor(clinicalActorId(body.clientKey)))throw fail(401,'Esta identidad requiere iniciar sesión con contraseña.');
   }
   if(path.startsWith('profiles/')&&method==='GET'){
    const viewer=identity?.actorId||(await legacy.route({method:'GET',path:'me',headers})).body?.user?.id;
    if(!viewer)throw fail(401,'Iniciá sesión para consultar perfiles.');
    const id=path.slice(9);if(!/^qa_[0-9a-f]{30}$/.test(id))throw fail(404,'Médico no encontrado.');
    const a=await backend.byActor(id);
    if(!a){const profile=await legacy.readPlayerProfile(id,viewer);
     if(!profile)throw fail(404,'Médico no encontrado.');return reply(200,{profile},identity?.cookies);}
    const [friends,live]=await Promise.all([storage.get('qa-v1:friends:'+id),legacy.currentPresence(id,{verified:true})]);
    const s=publicAccount(a);
    delete s.activeGuardId;delete s.legacyProgressRetained;delete s.legacyPracticeXP;
    return reply(200,{profile:{...s,verified:!!a,friendsCount:Array.isArray(friends)?friends.length:0,
     status:presenceStatus(live),self:viewer===id}},identity?.cookies);
   }
   if(identity&&path==='lobby/leave'&&method==='POST'){
    const publisher=await publishingSession(identity);
    if(!publisher)return reply(200,{ok:true,observer:true},identity.cookies);
    const result=await legacy.route({...request,headers},{publisher});
    return {...result,cookies:identity.cookies};
   }
   let query=request.query;
   if(path==='lobby'&&identity&&query?.roomId&&
     (identity.account.active_guard_id!==query.roomId||identity.account.controller_session_id!==identity.sessionId))
    query={...query,roomId:undefined};
   const result=await legacy.route({...request,headers,query});
   if(identity&&path==='lobby'&&String(query?.contacts)==='1'&&result.status===200){
    const me=await legacy.route({method:'GET',path:'me',headers});
    if(me.status===200)result.body.contacts={invites:me.body.invites||[],friends:me.body.friends||[],requests:me.body.requests||{incoming:[],outgoing:[]},account:publicAccount(identity.account)};
   }
   if(identity&&path==='me'&&result.status===200)result.body.account=await summary(identity);
   return {...result,cookies:identity?.cookies||[]};
  }catch(error){return reply(error.status||503,{error:error.status?error.message:'No se pudo acceder a la cuenta. Intentá nuevamente.'},
   path==='account/session'&&error.status===401?[sessionCookie(null)]:error.cookies||pendingCookies);}
 }
 async function signalRoute(request){
  let pendingCookies=[];
  try{const {identity,headers}=await resolve(request);pendingCookies=identity?.cookies||[];let body=request.body,scope;
   if(identity&&!(request.method==='GET'&&!request.query?.signal&&String(request.query?.roster)==='1')){
    const publisher=await publishingSession(identity,{claim:!!body?.presence});
    if(!publisher)return reply(200,{ok:true,observer:true,signal:null},identity.cookies);
    scope={publisher};
    if(body?.presence){
     const p=body.presence;
     const phase=p.phase==='guard'||(p.phase===undefined&&identity.account.active_guard_id)?'guard':'lobby';
     if(phase==='guard'&&p.roomId&&p.roomId!==identity.account.active_guard_id)
      return reply(200,{ok:true,stale:true},identity.cookies);
     scope={publisher,phase,wardId:phase==='guard'?wardRoomId(p.roomId):null};
     body={...body,presence:{...p,
      level:publicAccount(identity.account).level,color:socialAppearance(identity.account.scrub_color,identity.account.sex)}};
    }
   }
   return {...await legacy.signalRoute({...request,headers,body},scope),cookies:identity?.cookies||[]};
  }catch(error){return reply(error.status||503,{error:error.status?error.message:'Servicio social no disponible.'},error.cookies||pendingCookies);}
 }
 // This internal entry point is called only after fresh authentication and
 // durable room authorization. The relay independently verifies membership.
 async function readWardPage(identity,roomId,after){
  if(!identity?.account||identity.account.active_guard_id!==roomId||identity.account.controller_session_id!==identity.sessionId)return null;
  if(!Number.isSafeInteger(after)||after<0)return null;
  const headers=await socialHeaders(identity);
  const result=await legacy.route({method:'GET',path:'rooms/'+roomId+'/messages',headers,query:{after}});
  return result.status===200?result.body:null;
 }
 // Server-only invitation read after fresh account authentication (including
 // a signed server bridge). It never asks a different origin's browser for
 // its HttpOnly cookie and never accepts actor identity from a client body.
 async function verifiedInvitation(identity,roomId){
  if(!identity?.account||identity.account.actor_id!==identity.actorId||typeof roomId!=='string'||!/^[-a-zA-Z0-9_]{1,100}$/.test(roomId))return null;
  const headers=await socialHeaders(identity);
  const result=await legacy.route({method:'GET',path:'rooms/'+roomId+'/messages',headers,query:{after:0}});
  return result.status===200?result.body.room:null;
 }
 async function realtimeIdentity(headers){
  const identity=await authenticate(headers);if(!identity)return null;
  await socialHeaders(identity);const publisher=await publishingSession(identity,{claim:true}),a=identity.account;
  const claims=JSON.parse(Buffer.from(identity.tokens.access_token.split('.')[1],'base64url').toString());
  return {cookies:identity.cookies,actor:{actorId:identity.actorId,authUserId:a.auth_user_id,sessionId:identity.sessionId,
   socialToken:a.social_token,publisherNonce:publisher?.nonce??null,
   user:{id:identity.actorId,name:a.name,handle:publicAccount(a).username},
   appearance:{level:publicAccount(a).level,color:socialAppearance(a.scrub_color,a.sex)},
   until:Math.min(Date.now()+60000,claims.exp*1000)}};
 }
 const realtimeLegacy=actor=>legacy.forVerifiedUser?.(actor.user)??legacy;
 const realtimeHeaders=actor=>({authorization:'Bearer '+actor.socialToken});
 async function realtimeActive(actor){
  return await backend.rpc('atria_v5_session_active',{p_auth_user_id:actor.authUserId,p_session_id:actor.sessionId})===true;
 }
 async function realtimePublisher(actor){
  const current=await storage.get(presencePublisherKey(actor.actorId));
  return !!actor.publisherNonce&&current?.sessionId===actor.sessionId&&current.nonce===actor.publisherNonce&&
   !await revoked(actor.actorId,actor.sessionId);
 }
 async function realtimeRoute(actor,path,{body={},query={},method='GET'}={}){
  return realtimeLegacy(actor).route({method,path,body,query,headers:realtimeHeaders(actor)});
 }
 async function realtimePresence(actor,pose){
  if(!await realtimePublisher(actor))return false;
  return realtimeLegacy(actor).signalRoute({method:'POST',body:{presence:pose},headers:realtimeHeaders(actor)},
   {publisher:{sessionId:actor.sessionId,nonce:actor.publisherNonce},phase:pose.phase==='guard'?'guard':'lobby',wardId:pose.roomId||null,pageEpoch:pose.pageEpoch});
 }
 async function realtimeLeave(actor){
  if(!await realtimePublisher(actor))return;
  return realtimeLegacy(actor).route({method:'POST',path:'lobby/leave',headers:realtimeHeaders(actor),body:{}},
   {publisher:{sessionId:actor.sessionId,nonce:actor.publisherNonce},pageEpoch:actor.pageEpoch});
 }
 return Object.freeze({route,signalRoute,authenticate,socialHeaders,readWardPage,verifiedInvitation,
  realtimeIdentity,realtimeActive,realtimePublisher,realtimeRoute,realtimePresence,realtimeLeave});
}

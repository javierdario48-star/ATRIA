import {DurableObject} from 'cloudflare:workers';
import {randomUUID,randomBytes} from 'node:crypto';
import {createBetaServer} from './server.js';
import {createSqlCache} from './cache.js';
import {createSqliteRoomStore} from './room-store.js';
import {json,readBody} from './http.js';
import {createPostgresGuardStore} from '../src/v5/server/postgres-guard-store.js';
import {createDurableGuardAuthority} from '../src/v5/server/durable-guard-authority.js';
import {createResidentGuardAuthority} from '../src/v5/server/resident-guard-authority.js';
import {clinicalContent} from '../src/v5/server/content.js';
import {publicAccount} from '../src/v5/server/account-gateway.js';
import {settleClinicalAccount} from '../src/v5/server/clinical-reward.js';
import {createRoomProjection,applyAccountProjection} from './room-projection.js';
import {createGuardPublication} from '../src/v5/server/guard-publication.js';
import {createGuardPresence} from './guard-presence.js';
import {createGuardSpeech} from '../src/v5/server/guard-speech.js';
import {withRoomConversation} from '../src/v5/core/room-conversation.js';
import {createNavigation} from '../src/v5/engine/navigation.js';
import {verifyGuardBridge} from '../src/v5/server/guard-bridge.js';
import {createGuardViewStream,parseGuardRequest,guardFailureFrame,GUARD_MAX_BUFFERED_BYTES,GUARD_PROTOCOL_VERSION} from '../src/v5/core/guard-protocol.js';

const validRoom=id=>typeof id==='string'&&/^[-a-zA-Z0-9_]{1,100}$/.test(id);
const fail=(code,message)=>Object.assign(Error(message),{code});
const bridgeOrigins=env=>String(env.ATRIA_GUARD_BRIDGE_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean);
const errorResponse=e=>json(({forbidden:403,fenced:409,busy:409,missing:404,exists:409,invalid:400})[e.code]||e.status||503,
 {error:e.code?e.message:'Servicio de guardia no disponible.',code:e.code||'unavailable'});

/** The DO name is guard:<roomId>. Social admission remains a separate owner.
 * No raw browser identity, patient mutation or clock enters this class.
 */
export class AtriaGuardRoom extends DurableObject {
 constructor(ctx,env){
  super(ctx,env);this.ctx=ctx;this.env=env;this.streams=new Map();this.accounts=new Map();this.lastViews=new Map();this.publication=createGuardPublication();
  this.ready=ctx.blockConcurrencyWhile(async()=>{const id=await ctx.storage.get('atriaRoomId');if(id)this.configure(id);});
 }
 configure(id){
  if(!validRoom(id)||this.roomId&&this.roomId!==id)throw fail('forbidden','wrong room authority');
  if(this.roomId)return;
  this.roomId=id;this.store=createSqliteRoomStore(this.ctx.storage,{roomId:id});
  this.presence=createGuardPresence({ctx:this.ctx,env:this.env,roomId:id,controller:actor=>this.store.getMeta('controller:'+actor),
   profile:actor=>this.accounts.get(actor)?.public??this.ctx.getWebSockets().find(s=>s.deserializeAttachment()?.actorId===actor)?.deserializeAttachment()?.profile});
  this.speech=createGuardSpeech({store:this.store,roomId:id,navigation:createNavigation(clinicalContent.map)});
  this.ownerToken=this.store.getMeta('projection-owner');
  if(!this.ownerToken){this.ownerToken=randomBytes(32).toString('hex');this.store.setMeta('projection-owner',this.ownerToken);}
  this.remote=createPostgresGuardStore({url:this.env.SUPABASE_URL,secretKey:this.env.SUPABASE_SECRET_KEY});
  this.http=createBetaServer(this.env,createSqlCache(this.ctx.storage.sql),{
   authorityFor:(identity,scoped)=>Object.fromEntries(['bootstrap','transact','observe'].map(op=>[op,input=>this.dispatch(identity,scoped,op,input)])),
   socketTicket:(identity,body,origin)=>this.ticket(identity,body,origin),
   roomTransport:()=>this.lane==='resident'?'room-websocket':'legacy-http',
   settle:async({result,identity,backend})=>{
    if(this.lane==='legacy')return publicAccount(await settleClinicalAccount(result,backend,identity,id));
    const projection=this.store.getMeta('account-projection:'+identity.actorId);applyAccountProjection(result,projection);
    return projection?.account??publicAccount(identity.account);
   }
  });
  this.projection=createRoomProjection({store:this.store,remote:this.remote,backend:this.http.backend,roomId:id,ownerToken:this.ownerToken,authority:()=>this.resident()});
 }
 async initialize(id){await this.ready;if(!this.roomId){this.configure(id);await this.ctx.storage.put('atriaRoomId',id);}if(id!==this.roomId)throw fail('forbidden','wrong room');}
 async resolveLane(){
  if(this.lane)return this.lane;
  const known=this.store.getMeta('lane');if(known)return this.lane=known;
  const local=await this.store.read(this.roomId),remote=local?null:await this.remote.read(this.roomId);
  this.lane=local||remote?.value.authority?.kind==='room-do'?'resident':remote?'legacy':this.env.ATRIA_RESIDENT_GUARDS_ENABLED==='1'?'resident':'legacy';
  this.store.setMeta('lane',this.lane);return this.lane;
 }
 resident(){
  if(this.authority)return this.authority;
  this.authority=createResidentGuardAuthority({roomId:this.roomId,store:this.store,content:clinicalContent,
   // Admission is supplied by the authenticated bootstrap, never captured
   // from whichever observer first caused this room object to be constructed.
   admit:async()=>{throw fail('forbidden','verified room admission required');},
   restore:async()=>{if(!await this.remote.read(this.roomId))return null;const saved=await this.remote.readResident(this.roomId,this.ownerToken);return saved?.value.authority?.kind==='room-do'?saved.value:null;},
   onCommit:()=>{this.ctx.waitUntil(this.schedule());}});
  return this.authority;
 }
 async grant(identity){
  if(!identity?.account||!identity.actorId||!identity.sessionId)throw fail('forbidden','verified medical account required');
  const key='controller:'+identity.actorId,known=this.store.getMeta(key);
  if(known?.locked||known&&known.sessionId!==identity.sessionId)throw fail('forbidden','Recuperá el control de la guardia en tu cuenta.');
  if(identity.account.active_guard_id&&identity.account.active_guard_id!==this.roomId||
   identity.account.controller_session_id&&identity.account.controller_session_id!==identity.sessionId)throw fail('forbidden','guard controlled by another session');
  if(!known){
   // Initial actor admission/controller binding is a remote authorization
   // operation, never part of a normal simulation or socket input cycle.
   const scoped=createPostgresGuardStore({url:this.env.SUPABASE_URL,secretKey:this.env.SUPABASE_SECRET_KEY,accountSession:identity});
   await scoped.admitResident(this.roomId);
   this.store.setMeta(key,{sessionId:identity.sessionId,generation:1,locked:null});
  }
  this.accounts.set(identity.actorId,{identity,public:publicAccount(identity.account)});
  this.presence.publish({actorId:identity.actorId,sessionId:identity.sessionId},'guard');
 }
 async dispatch(identity,scoped,op,input){
  if(await this.resolveLane()==='legacy')return createDurableGuardAuthority({store:scoped,content:clinicalContent,pauseWhenDisconnected:true})[op](input);
  if(!identity)throw fail('forbidden','verified account required');
  const authority=this.resident();
  if(op!=='bootstrap'){
   // A guest may arrive while the host is reserving the room. Wait on the
   // same native authority before asking SQL to bind the participant.
   await authority.authorize({roomId:this.roomId,actorId:identity.actorId});await this.grant(identity);
  }
  const control=this.store.getMeta('controller:'+identity.actorId);
  const admission=op==='bootstrap'?{admit:async initial=>{
   const tag=await scoped.reserveResident(initial,this.ownerToken);
   if(!tag)throw fail('exists','clinical guard already exists');
  }}:undefined;
  const result=await authority[op]({...input,...(control?{beforeCommit:()=>this.assertController({actorId:identity.actorId,sessionId:identity.sessionId,generation:control.generation,until:Infinity})}:{})},admission);
  if(op==='bootstrap')await this.grant(identity);
  return result;
 }
 async ticket(identity,body,origin){
  if(await this.resolveLane()==='legacy')return {transport:'legacy-http',socket:null};
  if(body.expectedActorId&&body.expectedActorId!==identity.actorId)throw fail('fenced','account changed');
  await this.resident().authorize({roomId:this.roomId,actorId:identity.actorId});await this.grant(identity);
  const own=new URL(this.origin).origin;
  if(origin!==own&&!bridgeOrigins(this.env).includes(origin))throw fail('forbidden','socket origin not allowed');
  const token=randomUUID()+randomUUID(),expires=Date.now()+30000;
  const control=this.store.getMeta('controller:'+identity.actorId);
  const attachment={roomId:this.roomId,actorId:identity.actorId,sessionId:identity.sessionId,generation:control.generation,
   origin,until:Date.now()+60000,profile:{name:identity.account.name,level:publicAccount(identity.account).level}};
  this.store.putTicket(token,{expires,attachment});
  const url=new URL('/api/guard-socket/'+this.roomId,this.origin);url.protocol=url.protocol==='https:'?'wss:':'ws:';url.searchParams.set('ticket',token);
  return {transport:'room-websocket',protocolVersion:GUARD_PROTOCOL_VERSION,capabilities:['motion','team'],socket:{url:url.href,expires}};
 }
 async openSocket(request){
  const token=new URL(request.url).searchParams.get('ticket'),entry=typeof token==='string'&&this.store.getTicket(token);
  if(!entry||entry.expires<Date.now()||request.headers.get('origin')!==entry.attachment.origin)throw fail('forbidden','expired or invalid socket ticket');
  this.store.deleteTicket(token);this.assertController(entry.attachment);
  const previous=this.ctx.getWebSockets().filter(socket=>socket.deserializeAttachment()?.actorId===entry.attachment.actorId);
  while(previous.length>=2){const old=previous.shift();this.forgetSocket(old);old.close(1008,'A newer connection resumed this doctor');}
  const pair=new WebSocketPair(),[client,server]=Object.values(pair);
  this.ctx.acceptWebSocket(server);server.serializeAttachment(entry.attachment);
  const view=await this.resident().transact({roomId:this.roomId,actorId:entry.attachment.actorId,commands:[]});
  this.sendView(server,view);await this.schedule();
  return new Response(null,{status:101,webSocket:client});
 }
 assertController(attachment){
  const control=this.store.getMeta('controller:'+attachment.actorId);
  if(!control||control.locked||control.sessionId!==attachment.sessionId||control.generation!==attachment.generation||attachment.until<Date.now())throw fail('forbidden','guard controller changed or expired');
 }
 sendView(socket,view,requestId=null,channel=null){
  if(socket.bufferedAmount>GUARD_MAX_BUFFERED_BYTES){socket.close(1013,'Reconnect to resume confirmed state');this.forgetSocket(socket);return;}
  let stream=this.streams.get(socket);if(!stream){stream=createGuardViewStream(this.roomId);this.streams.set(socket,stream);}
  // No receipt/account field is ever sourced from another actor's view.
  const actor=socket.deserializeAttachment().actorId,projection=this.store.getMeta('account-projection:'+actor),account=projection?.account??this.accounts.get(actor)?.public;
  applyAccountProjection(view,projection);
  const wardSpeech=this.speech.read(actor);
  const next={...view,spatial:this.publication.spatial(view.spatial,view.epoch).value,...(account?{account}:{}),wardSpeech};
  this.lastViews.set(socket,next);if(!channel)this.publication.clinicalSent(this.authority?.publicationRead()?.events);
  socket.send(JSON.stringify(stream.encode(next,requestId,channel)));
 }
 async publishSpatial(metadata,spatial,{requester=null,requestId=null,speech=false}={}){
  for(const socket of this.ctx.getWebSockets())try{
   const actor=socket.deserializeAttachment();this.assertController(actor);const prior=this.lastViews.get(socket),stream=this.streams.get(socket);
   const id=socket===requester?requestId:null,channel=speech?'speech':'spatial';
   if(!prior||!stream){this.sendView(socket,await this.resident().observe({roomId:this.roomId,actorId:actor.actorId}),id,channel);continue;}
   if(socket.bufferedAmount>GUARD_MAX_BUFFERED_BYTES){socket.close(1013,'Reconnect to resume confirmed state');this.forgetSocket(socket);continue;}
   const next={...prior,epoch:metadata.epoch,spatial,motionReceipts:metadata.motionReceipts??prior.motionReceipts,
    ...(speech?{wardSpeech:this.speech.read(actor.actorId)}:{})};
   this.lastViews.set(socket,next);socket.send(JSON.stringify(stream.encode(next,id,channel)));
  }catch{try{socket.close(1008,'Guard authentication required');}catch{}this.forgetSocket(socket);}
 }
 async publish(except=null){
  for(const socket of this.ctx.getWebSockets()){
   if(socket===except)continue;
   try{const actor=socket.deserializeAttachment();this.assertController(actor);
    this.sendView(socket,await this.resident().observe({roomId:this.roomId,actorId:actor.actorId}));
   }catch{try{socket.close(1008,'Guard authentication required');}catch{}this.forgetSocket(socket);}
  }
 }
 async publishConversation(result,requester,requestId){
  for(const socket of this.ctx.getWebSockets())try{
   const actor=socket.deserializeAttachment();this.assertController(actor);
   const prior=this.lastViews.get(socket),stream=this.streams.get(socket);
   if(!prior||!stream){
    const view=await this.resident().observe({roomId:this.roomId,actorId:actor.actorId});
    if(socket===requester)view.acknowledgements=result.acknowledgements;
    this.sendView(socket,view,socket===requester?requestId:null,'conversation');continue;
   }
   if(socket.bufferedAmount>GUARD_MAX_BUFFERED_BYTES){socket.close(1013,'Reconnect to resume confirmed state');this.forgetSocket(socket);continue;}
   const next={...prior,epoch:result.epoch,clinical:{...prior.clinical,
    communication:withRoomConversation(prior.clinical.communication,result.conversation)},
    acknowledgements:socket===requester?result.acknowledgements:[]};
   this.lastViews.set(socket,next);socket.send(JSON.stringify(stream.encode(next,socket===requester?requestId:null,'conversation')));
  }catch{try{socket.close(1008,'Guard authentication required');}catch{}this.forgetSocket(socket);}
 }
 async spatialInput(socket,actor,m,speech=false){
  const {motion,motionSequence}=m.body;
  if(motion!==undefined&&(!Array.isArray(motion)||motion.length!==2||!motion.every(Number.isFinite)||
    motionSequence!==null&&(!Number.isSafeInteger(motionSequence)||motionSequence<1||motionSequence>1e9)))throw fail('invalid','invalid room movement');
  if(!speech&&!motion)throw fail('invalid','missing room destination');
  const authority=this.resident();let result=speech?await authority.observeSpatial({roomId:this.roomId,actorId:actor.actorId}):null;
  if(!result||motion&&(motionSequence===null||(result.motionReceipts.find(([id])=>id===actor.actorId)?.[1]??0)<motionSequence))
   result=await authority.transact({roomId:this.roomId,actorId:actor.actorId,commands:[],
    ...(motion?{motion,motionSequence}:{}),actorProfile:actor.profile,beforeCommit:()=>this.assertController(actor)},{spatialOnly:true});
  this.assertController(actor);
  if(speech){
   if(result.recovering)throw fail('busy','room recovering; speech retained');
   this.speech.append({actorId:actor.actorId,id:m.body.id,text:m.body.text,spatial:result.spatial,epoch:result.epoch,spatialElapsedMs:result.spatialElapsedMs});
  }
  await this.publishSpatial(result,this.publication.spatial(result.spatial,result.epoch).value,{requester:socket,requestId:m.id,speech});
  if(result.commitNotice)await this.publish();
  await this.schedule();
 }
 async webSocketMessage(socket,raw){
  await this.ready;
  let requestId=null;
  try{
   const actor=socket.deserializeAttachment();this.assertController(actor);
   const m=parseGuardRequest(raw,this.roomId),at=Date.now(),rate=actor.rate??{at,n:0};requestId=m.id;
   actor.rate=at-rate.at>=1000?{at,n:1}:{at:rate.at,n:rate.n+1};if(actor.rate.n>32)throw fail('busy','room input quota exceeded');socket.serializeAttachment(actor);
   if(m.action==='ping'){
    this.presence.publish(actor,'guard');
    await this.resident().contact(actor.actorId);await this.schedule();
    socket.send(JSON.stringify({v:1,kind:'pong',roomId:this.roomId,requestId:m.id}));return;
   }
   if(m.action==='renew'){
    const token=m.body.ticket,entry=this.store.getTicket(token);
    if(!entry||entry.expires<at||entry.attachment.actorId!==actor.actorId||entry.attachment.sessionId!==actor.sessionId||entry.attachment.generation!==actor.generation)throw fail('forbidden','invalid renewal ticket');
    this.store.deleteTicket(token);socket.serializeAttachment({...actor,until:entry.attachment.until,profile:entry.attachment.profile});
    socket.send(JSON.stringify({v:1,kind:'renewed',roomId:this.roomId,requestId:m.id}));return;
   }
   if(m.action==='motion'){await this.spatialInput(socket,actor,m);return;}
   if(m.action==='speech'||m.action==='team'){
    await this.speech.enqueue(actor.actorId,async()=>{
     const allowed=await this.http.backend.rpc('atria_v5_can_control_guard',{p_actor_id:actor.actorId,p_room_id:this.roomId,p_session_id:actor.sessionId});
     if(allowed!==true)throw fail('forbidden','guard session revoked');this.assertController(actor);
     if(m.action==='speech')await this.spatialInput(socket,actor,m,true);
     else {
      const result=await this.resident().converse({roomId:this.roomId,actorId:actor.actorId,
       message:{...m.body.message,channel:'team'},beforeCommit:()=>this.assertController(actor)});
      await this.publishConversation(result,socket,m.id);await this.schedule();
     }
    });return;
   }
   // Session revocation is checked for new clinical effects and conversations.
   // Movement/pings and native simulation never wait on the remote database.
   if(m.action==='observe'||m.body.commands?.length||m.body.claim||m.body.hintRequest||m.body.shiftRequest){
    const allowed=await this.http.backend.rpc('atria_v5_can_control_guard',{p_actor_id:actor.actorId,p_room_id:this.roomId,p_session_id:actor.sessionId});
    if(allowed!==true)throw fail('forbidden','guard session revoked');
    this.assertController(actor);
   }
   const input={roomId:this.roomId,actorId:actor.actorId,...m.body,actorProfile:actor.profile};
   // Actor/room/profile are bound by the server after reading untrusted body.
   input.roomId=this.roomId;input.actorId=actor.actorId;input.actorProfile=actor.profile;input.beforeCommit=()=>this.assertController(actor);
   const result=m.action==='observe'?await this.resident().observe({...input,targetPatientUid:m.body.targetPatientUid??null}):
    await this.resident().transact(input);
   this.sendView(socket,result,m.id);await this.publish(socket);await this.schedule();
  }catch(error){
   if(error.code==='forbidden'){socket.close(1008,'Guard authentication required');this.streams.delete(socket);return;}
   socket.send(JSON.stringify(guardFailureFrame(this.roomId,requestId,error)));
  }
 }
 forgetSocket(socket){this.streams.delete(socket);this.lastViews.delete(socket);}
 webSocketClose(socket,code,reason){this.forgetSocket(socket);if(code>=1000&&code<5000&&![1004,1005,1006,1015].includes(code))socket.close(code,reason);else socket.close();}
 webSocketError(socket){this.forgetSocket(socket);try{socket.close(1011,'Reconnect to resume guard');}catch{}}
 async project(options){
  return this.projection.flush(options);
 }
 async schedule(){
  if(!this.store)return;
  const state=this.authority?.inspect(),outbox=this.store.pendingProjection();
  const due=Math.min(state?.active&&state.running?Date.now()+1000:Infinity,outbox?.due??Infinity);
  if(!Number.isFinite(due))return;
  const prior=await this.ctx.storage.getAlarm();if(prior===null||prior>due)await this.ctx.storage.setAlarm(Math.max(Date.now()+1,due));
 }
 async alarm(){
  await this.ready;if(!this.roomId)return;
  if(await this.resolveLane()!=='resident')return;
  const authority=this.resident();
  await authority.checkpoint();const state=authority.inspect();
  if(state.active&&state.running){await authority.tick();const metadata=authority.publicationRead(),plan=this.publication.plan(metadata);
   if(plan.clinical)await this.publish();else if(plan.spatial)await this.publishSpatial(metadata,plan.value);
  }
  await this.project();await this.schedule();
 }
 async control(message){
  if(await this.resolveLane()!=='resident')return {token:null};
  const key='controller:'+message.identity.actorId,known=this.store.getMeta(key);
  if(!known)return {token:null};
  if(message.phase==='prepare'){
   if(known.locked&&(known.locked.sessionId!==message.identity.sessionId||known.locked.operation!==message.control))throw fail('busy','guard controller transition pending');
   if(message.control!=='take-control'&&known.sessionId!==message.identity.sessionId)throw fail('forbidden','not current controller');
   const token=known.locked?.token??randomUUID();
   if(!known.locked)this.store.setMeta(key,{...known,locked:{token,sessionId:message.identity.sessionId,operation:message.control},prior:known.sessionId});
   // Leave/release projects the final native effects before changing account
   // participation. Failure keeps the controller fenced and remains retryable.
   if(message.control==='release'){
    // Release needs this doctor's committed departure, not a globally quiet
    // room. Colleagues may continue moving/working while its export runs.
    const through=(await this.store.read(this.roomId)).value.epoch;
    const projected=await this.project({force:true,through});
    if(!(projected>=through))throw fail('busy','guard results are still being persisted');
   }
   await this.remote.controlResident(this.roomId,this.ownerToken,message.identity,message.control,token);
   return {token};
  }
  if(!message.token)return {token:null};
  if(known.locked?.token!==message.token||known.locked.sessionId!==message.identity.sessionId||known.locked.operation!==message.control)throw fail('fenced','controller transition changed');
  await this.remote.controlResident(this.roomId,this.ownerToken,message.identity,message.control,message.token,true);
  this.store.setMeta(key,{sessionId:message.phase==='abort'?known.prior:message.control==='take-control'?message.identity.sessionId:null,
   generation:known.generation+1,locked:null});
  if(message.phase==='commit')this.presence.publish({actorId:message.identity.actorId},'gone');
  for(const socket of this.ctx.getWebSockets())if(socket.deserializeAttachment()?.actorId===message.identity.actorId){socket.close(1008,'Guard controller changed');this.forgetSocket(socket);}
  return {token:message.token};
 }
 async fetch(request){
  try{
   const url=new URL(request.url);
   if(url.pathname==='/__control'&&url.origin==='https://guard.internal'){
    const body=await readBody(request);await this.initialize(body.roomId);return json(200,await this.control(body));
   }
   if(url.pathname==='/api/guard-bridge'){
    const verified=await verifyGuardBridge(request,{secret:this.env.ATRIA_GUARD_BRIDGE_SECRET,origins:bridgeOrigins(this.env)}),message=verified.body;
    await this.initialize(message.roomId??message.body?.roomId);
    if(!this.store.consumeNonce(verified.nonce,verified.expires))throw fail('forbidden','bridge request replayed');
    this.origin=url.origin;
    if(message.operation==='control')return json(200,await this.control(message));
    const account=await this.http.backend.byActor(message.identity?.actorId);if(!account)throw fail('forbidden','medical account unavailable');
    const identity={...message.identity,account,cookies:[]};
    return await this.http(new Request(new URL('/api/clinical',url),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(message.body)}),{identity,origin:verified.origin});
   }
   const id=url.pathname.startsWith('/api/guard-socket/')?url.pathname.slice('/api/guard-socket/'.length):null;
   if(id){await this.initialize(id);this.origin=url.origin;return await this.openSocket(request);}
   const body=await readBody(request);await this.initialize(body.roomId);this.origin=url.origin;
   return await this.http(new Request(request.url,{method:request.method,headers:request.headers,body:JSON.stringify(body)}));
  }catch(error){return errorResponse(error);}
 }
}

import {randomUUID} from 'node:crypto';
import {createGuardViewStream,parseGuardRequest,guardFailureFrame,GUARD_PROTOCOL_VERSION,GUARD_MAX_BUFFERED_BYTES} from '../src/v5/core/guard-protocol.js';
import {lobbyPresence} from '../src/v5/core/lobby-presence.js';
import {socialAppearance} from '../src/v5/app/avatar-appearance.js';
import {immutableReadModel} from '../src/v5/core/immutable-read-model.js';
import {json} from './http.js';
const fail=(code)=>Object.assign(Error(code),{code});
const attachment=socket=>socket.deserializeAttachment();

/** One lobby owner, using the existing social ledger and JSON room protocol.
 * Spatial frames are ephemeral. Chat uses the original durable/idempotent
 * history. Contacts/membership refresh on mutations, never on a spatial tick.
 */
export function createLobbySocket({ctx,cache,gateway,originAllowed,residentEnabled=()=>false,now=Date.now}){
 const streams=new Map(),poses=new Map(),metadata=new Map(),refreshing=new Map(),persisting=new Map(),rates=new Map();
 const guards=new Map((cache.entries?.('guard-presence:')??[]).map(([key,value])=>[key,value]));
 let messages=[],historyFlight=null,historyLoaded=false,chatTail=Promise.resolve(),pendingChats=0;
 const sockets=()=>ctx.getWebSockets().filter(s=>attachment(s)?.kind==='lobby');
 for(const socket of sockets()){
  const a=attachment(socket);if(a.until>now()&&a.pose){const prior=poses.get(a.actorId);
   if(!prior||a.pageEpoch>=prior.pageEpoch)poses.set(a.actorId,{...a.pose,pageEpoch:a.pageEpoch,publisherNonce:a.publisherNonce});}
 }
 const wait=promise=>ctx.waitUntil(Promise.resolve(promise).catch(()=>{}));
 const roster=()=>{
  const rows=new Map([...guards.values()].filter(g=>g.phase==='guard'&&g.lastSeen>=now()-35000).map(g=>[g.actorId,{userId:g.actorId,name:g.name,handle:g.handle,status:'en guardia'}]));
  for(const {pageEpoch,publisherNonce,...p} of poses.values())if(p.lastSeen>=now()-35000)rows.set(p.userId,p);
  return [...rows.values()].sort((a,b)=>a.userId.localeCompare(b.userId));
 };
 function send(socket,requestId=null,extra={}){
  const a=attachment(socket);if(!a||a.until<=now())return;
  if(socket.bufferedAmount>GUARD_MAX_BUFFERED_BYTES){socket.close(1013,'Reconnect lobby');streams.delete(socket);return;}
  let stream=streams.get(socket);if(!stream){stream=createGuardViewStream('lobby');streams.set(socket,stream);}
  const meta=metadata.get(socket)||{};
  try{socket.send(JSON.stringify(stream.encode({players:roster(),messages,...meta,...extra},requestId)));}catch{streams.delete(socket);}
 }
 function broadcast(){for(const socket of sockets())send(socket);}
 async function active(actor){if(actor.until<=now()||!await gateway.realtimeActive(actor))throw fail('forbidden');}
 async function current(actor){if(actor.until<=now()||!await gateway.realtimePublisher(actor))throw fail('forbidden');}
 function queueChat(task){
  if(pendingChats>=64)throw fail('busy');pendingChats++;
  const job=chatTail.catch(()=>{}).then(task);chatTail=job;
  return job.finally(()=>pendingChats--);
 }
 async function chat(actor,body,{verified=false}={}){
  if(!historyLoaded)await history(actor);
  if(!verified)await active(actor);
  return queueChat(async()=>{
   if(actor.until<=now())throw fail('forbidden');
   const result=await gateway.realtimeRoute(actor,'lobby/chat',{method:'POST',body});
   if(result.status!==200)throw Object.assign(fail(result.status===400?'invalid':'unavailable'),{status:result.status});
   const entry=result.body.message;
   messages=immutableReadModel([...messages.filter(m=>m.sequence!==entry.sequence),entry].sort((a,b)=>a.sequence-b.sequence).slice(-90),messages);
   broadcast();return result;
  });
 }
 async function refresh(socket){
  const prior=refreshing.get(socket);if(prior){prior.dirty=true;return prior.task;}
  const slot={dirty:false};
  const task=(async()=>{
   do{slot.dirty=false;
   const a=attachment(socket);if(!a||a.until<=now())return;
   const [contacts,selected]=await Promise.all([
    gateway.realtimeRoute(a,'me'),
    a.selectedRoomId?gateway.realtimeRoute(a,'rooms/'+a.selectedRoomId+'/messages',{query:{after:0}}):null
   ]);
   if(!sockets().includes(socket)||attachment(socket)?.sessionId!==a.sessionId)return;
   if(attachment(socket).selectedRoomId!==a.selectedRoomId){slot.dirty=true;continue;}
   const next={...metadata.get(socket)};
   if(contacts.status===200)next.contacts=contacts.body;
   delete next.room;delete next.roomUnavailable;next.selectedRoomId=a.selectedRoomId??null;
   if(selected?.status===200)next.room=await projectRoom(selected.body.room);
   else if(selected)next.roomUnavailable=selected.status;
   metadata.set(socket,immutableReadModel(next,metadata.get(socket)));send(socket);
   }while(slot.dirty);
  })().finally(()=>refreshing.delete(socket));slot.task=task;refreshing.set(socket,slot);return task;
 }
 function changed(){for(const socket of sockets()){
  wait(refresh(socket));const a=attachment(socket);
  if(a.publisherNonce)wait(gateway.realtimePublisher(a).then(ok=>{if(!ok){if(poses.get(a.actorId)?.publisherNonce===a.publisherNonce)poses.delete(a.actorId);socket.close(1008,'Lobby publisher changed');broadcast();}}));
 }}
 async function history(actor){
  if(historyFlight)return historyFlight;
  const task=(async()=>{
   const result=await gateway.realtimeRoute(actor,'lobby',{query:{after:0}});
   if(result.status===200){
    // A chat can commit while this read is in flight. Never replace a newer
    // message with the page captured before that commit.
    const all=new Map([...result.body.messages,...messages].map(m=>[m.sequence,m]));
    messages=immutableReadModel([...all.values()].sort((a,b)=>a.sequence-b.sequence).slice(-90),messages);historyLoaded=true;broadcast();
   }
  })().finally(()=>historyFlight=null);historyFlight=task;return task;
 }
 function persist(actor,pose){
  const prior=persisting.get(actor.actorId);if(prior){prior.pose=pose;return;}
  const slot={pose};persisting.set(actor.actorId,slot);
  wait((async()=>{try{do{const next=slot.pose;slot.pose=null;await gateway.realtimePresence(actor,next);}while(slot.pose);}finally{persisting.delete(actor.actorId);}})());
 }
 async function ticket(headers,body,origin,serviceOrigin){
  if(!originAllowed(origin))throw fail('forbidden');
  const identity=await gateway.realtimeIdentity(headers);if(!identity)throw fail('forbidden');
  const pageEpoch=body.pageEpoch;if(!Number.isSafeInteger(pageEpoch)||pageEpoch<=0||pageEpoch>1e15)throw fail('invalid');
  if(body.expectedActorId&&body.expectedActorId!==identity.actor.actorId)throw fail('forbidden');
  const token=randomUUID()+randomUUID();
  await cache.set('lobby-ticket:'+token,{...identity.actor,kind:'lobby',pageEpoch,origin},{ttl:30});
  const url=new URL('/api/lobby-socket',serviceOrigin);url.protocol=url.protocol==='https:'?'wss:':'ws:';url.searchParams.set('ticket',token);
  return json(200,{transport:'room-websocket',capabilities:['presence','chat','observe'],socket:{url:url.href}},identity.cookies);
 }
 function takeTicket(token,origin){
  if(!/^[a-f0-9-]{72}$/.test(token||''))throw fail('forbidden');
  // SQLite get/delete complete before another event can consume this ticket.
  const a=cache.take('lobby-ticket:'+token);
  if(!a||a.origin!==origin||a.until<=now())throw fail('forbidden');return a;
 }
 async function open(request){
  const url=new URL(request.url),a=await takeTicket(url.searchParams.get('ticket'),request.headers.get('origin'));
  if(!originAllowed(a.origin)||request.headers.get('upgrade')?.toLowerCase()!=='websocket')throw fail('forbidden');
  const previous=sockets().filter(s=>attachment(s).actorId===a.actorId);
  for(const s of previous)if(attachment(s).pageEpoch<a.pageEpoch){s.close(1008,'Lobby page replaced');streams.delete(s);}
  if(previous.filter(s=>attachment(s).pageEpoch>=a.pageEpoch).length>=2)throw fail('busy');
  const pair=new WebSocketPair(),[client,server]=Object.values(pair);ctx.acceptWebSocket(server);server.serializeAttachment(a);
  send(server);wait(refresh(server));wait(history(a));
  return new Response(null,{status:101,webSocket:client});
 }
 async function message(socket,raw){
  let id=null;
  try{
   const a=attachment(socket);if(!a||a.until<=now())throw fail('forbidden');
   const m=parseGuardRequest(raw,'lobby');id=m.id;
   // Restore the original local chat buckets once after hibernation. This
   // read uses the verified profile projection and performs no remote RPC.
   if(!historyLoaded)await history(a);
   const second=Math.floor(now()/1000),rate=rates.get(socket);
   if(rate?.second===second){if(++rate.count>32)throw fail('busy');}else rates.set(socket,{second,count:1});
   if(m.action==='renew'){
    const next=await takeTicket(m.body.ticket,a.origin);
    if(next.actorId!==a.actorId||next.sessionId!==a.sessionId||next.pageEpoch!==a.pageEpoch)throw fail('forbidden');
    socket.serializeAttachment({...a,...next});socket.send(JSON.stringify({v:GUARD_PROTOCOL_VERSION,roomId:'lobby',kind:'renewed',requestId:id}));return;
   }
   if(m.action==='presence'){
    if(!a.publisherNonce){send(socket,id);return;}
    await current(a);
    const p=lobbyPresence(a,m.body,now()),last=poses.get(a.actorId);
    if(last&&last.publisherNonce===a.publisherNonce&&(a.pageEpoch<last.pageEpoch||a.pageEpoch===last.pageEpoch&&p.seq<=last.seq)){send(socket,id);return;}
    poses.set(a.actorId,{...p,pageEpoch:a.pageEpoch,publisherNonce:a.publisherNonce});
    const attach=attachment(socket),save=!attach.pose||now()-(attach.pose.lastSeen||0)>=5000||attach.pose.moving!==p.moving;
    if(save)socket.serializeAttachment({...attach,pose:p});
    // The legacy compatibility directory is a sparse projection, not the
    // execution path. No remote read or write precedes this publication.
    if(!attach.persistAt||now()-attach.persistAt>=15000){
     socket.serializeAttachment({...attachment(socket),persistAt:now()});persist(a,{...p,pageEpoch:a.pageEpoch,phase:'lobby'});
    }
    for(const target of sockets())send(target,target===socket?id:null);
    return;
   }
   if(m.action==='chat'){const result=await chat(a,m.body);send(socket,id,{receipt:result.body.message});return;}
   if(m.action==='observe'){
    await active(a);const roomId=m.body.selectedRoomId;
    if(roomId!==null&&!/^[0-9a-f-]{36}$/.test(roomId||''))throw fail('invalid');
    socket.serializeAttachment({...attachment(socket),selectedRoomId:roomId});
    metadata.delete(socket);await refresh(socket);send(socket,id);return;
   }
   if(m.action==='ping'){send(socket,id);return;}
  }catch(error){
   if(error.code==='forbidden'){socket.close(1008,'Lobby authentication required');streams.delete(socket);return;}
   try{socket.send(JSON.stringify(guardFailureFrame('lobby',id,error)));}catch{}
  }
 }
 function close(socket,code,reason){
  const a=attachment(socket);streams.delete(socket);metadata.delete(socket);rates.delete(socket);
  if(a&&!sockets().some(s=>s!==socket&&attachment(s).actorId===a.actorId&&attachment(s).pageEpoch>=a.pageEpoch)){
   poses.delete(a.actorId);broadcast();wait(gateway.realtimeLeave(a));
  }
  try{if(code>=1000&&code<5000&&![1004,1005,1006,1015].includes(code))socket.close(code,reason);else socket.close();}catch{}
 }
 async function guardPresence(value){
  if(!/^qa_[a-f0-9]{30}$/.test(value.actorId)||!/^[-a-zA-Z0-9_]{1,100}$/.test(value.roomId)||
   !Number.isSafeInteger(value.generation)||value.generation<1||!['guard','gone'].includes(value.phase)||
   !Number.isFinite(value.sentAt)||typeof value.name!=='string'||value.name.length>80)throw fail('invalid');
  const key='guard-presence:'+value.roomId+':'+value.actorId,prior=guards.get(key);
  if(prior&&(value.generation<prior.generation||value.generation===prior.generation&&value.sentAt<=prior.sentAt))return;
  const next={...value,lastSeen:now()};guards.set(key,next);await cache.set(key,next,{ttl:21600});broadcast();
  // The existing admission notification releases waiting guests through the
  // lobby stream. They never need to probe an authority that does not exist.
  for(const socket of sockets()){
   const meta=metadata.get(socket);if(meta?.room?.id!==value.roomId||meta.room.hostUserId!==value.actorId)continue;
   metadata.set(socket,immutableReadModel({...meta,room:await projectRoom(meta.room)},meta));send(socket);
  }
 }
 async function projectRoom(room){
  const {authorityReady,...original}=room;
  if(!residentEnabled()||!await cache.get('lobby-native-admission:'+room.id))return original;
  const host=guards.get('guard-presence:'+room.id+':'+room.hostUserId);
  return {...original,authorityReady:host?.phase==='guard'};
 }
 function profile(account){
  const appearance={level:account.level,color:socialAppearance(account.scrubColor,account.sex)};
  for(const socket of sockets()){
   const a=attachment(socket);if(a.actorId!==account.actorId)continue;
   socket.serializeAttachment({...a,user:{...a.user,name:account.name,handle:account.username},appearance});
  }
  const p=poses.get(account.actorId);if(p)poses.set(account.actorId,{...p,...appearance,name:account.name,handle:account.username});
  broadcast();
 }
 const restoring=sockets().find(s=>attachment(s).until>now());if(restoring)wait(history(attachment(restoring)));
 return Object.freeze({ticket,open,message,close,changed,chat,guardPresence,profile,projectRoom,
  status:actorId=>roster().find(p=>p.userId===actorId)?.status});
}

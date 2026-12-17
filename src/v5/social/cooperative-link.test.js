import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {createQaSocialServer} from '../../social/qa-social-server.js';
import {createV5QaSocialServer} from './room-membership-store.js';
import {createCooperativeLink} from './cooperative-link.js';
import {privateRoomMotionPrefix} from './room-motion-scope.js';
const storage=()=>{const data=new Map();return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};};
function fixture(makeServer=createQaSocialServer){
 const data=new Map(),store={get:async k=>data.get(k),set:async(k,v)=>data.set(k,structuredClone(v)),delete:async k=>data.delete(k)},backend=makeServer(store);
 let delayed=null,release=null,failed=null,beforePath=null,beforeRelease=null;const requests=[];let closed=0;
 const win={localStorage:storage(),crypto,performance:{now:()=>10000},fetch:async(uri,options)=>{
  const url=new URL(uri,'http://test'),input={method:options.method,path:url.pathname,query:Object.fromEntries(url.searchParams),headers:options.headers,body:options.body?JSON.parse(options.body):{}};
  requests.push(url.pathname);if(beforePath===url.pathname){beforePath=null;await new Promise(resolve=>beforeRelease=resolve);}const result=await(url.pathname==='/api/lobby-sync'?backend.signalRoute(input):backend.route(input));
  if(delayed===url.pathname){delayed=null;await new Promise(resolve=>release=resolve);}
  if(failed===url.pathname){failed=null;return {ok:false,status:503,json:async()=>({error:'temporarily-unavailable'})};}
  return {ok:result.status<400,status:result.status,json:async()=>result.body};
 }};
 const make=(options={})=>createCooperativeLink({window:win,profile:{name:'Ana',scrubColor:'navy'},onClose:()=>closed++,...options});
 return {win,backend,requests,make,delay:path=>delayed=path,held:()=>!!release,release:()=>release?.(),fail:path=>failed=path,closed:()=>closed,delayBefore:path=>beforePath=path,beforeHeld:()=>!!beforeRelease,releaseBefore:()=>beforeRelease?.()};
}
test('a completed lobby directory is presented before a stalled contacts response',async()=>{
 const f=fixture(),seen=[],a=f.make({onSocial:()=>seen.push(a.state().roster.map(x=>x.name))});await a.connect();
 const other=await f.backend.route({method:'POST',path:'register',body:{clientKey:crypto.randomUUID(),name:'Bruno'}});
 await f.backend.signalRoute({method:'POST',headers:{authorization:'Bearer '+other.body.token},body:{presence:{peerId:'bruno-peer',x:40,y:40,seq:1}}});
 f.delay('/api/me');a.maintain(0,{x:40,y:40,phase:'lobby'});
 while(!f.held())await Promise.resolve();
 try{assert(seen.some(names=>names.includes('Bruno')),'roster paint must not wait for friend/invitation reads');}
 finally{f.release();await a.flush();a.dispose();}
});
test('a reconnecting resident room retains one conversation transport and never starts the HTTP or RTC lanes',async()=>{
 const calls=[],f=fixture(),resident={usesResidentTransport:()=>true,isStreaming:()=>false,postWardSpeech:m=>{calls.push(m);return Promise.resolve(true);}};
 const a=f.make({streamingRoom:()=>resident});await a.connect();
 const other=await f.backend.route({method:'POST',path:'register',body:{clientKey:crypto.randomUUID(),name:'Bruno'}});
 const room=await a.invite([other.body.user.id]);const before=f.requests.length;
 try{
  a.maintain(10000,{phase:'guard',durable:true,roomId:room.id,x:40,y:40,moving:true});await a.flush();
  assert.equal(await a.postRoomSpeech({id:'one',text:'Hola'}),true);assert.deepEqual(calls,[{id:'one',text:'Hola'}]);
  assert.deepEqual(f.requests.slice(before),[],'neither speech nor reconnect may fork the transport');
 }finally{a.dispose();}
});
test('resident admission stops legacy sends immediately, before the next maintenance frame retires its peers',async()=>{
 let resident=false,sends=0;const f=fixture();class Peer{
  constructor(){this.connectionState='connected';}
  createDataChannel(){return {readyState:'open',send(){sends++;},close(){}};}
  async createOffer(){return {type:'offer',sdp:'a=ice-ufrag:legacy'};}
  async setLocalDescription(v){this.localDescription=v;}close(){}
 }
 f.win.RTCPeerConnection=Peer;
 const a=f.make({streamingRoom:()=>({usesResidentTransport:()=>resident})});await a.connect();
 const other=await f.backend.route({method:'POST',path:'register',body:{clientKey:crypto.randomUUID(),name:'Bruno'}});
 const room=await a.invite([other.body.user.id]);
 await f.backend.route({method:'POST',path:'rooms/join',headers:{authorization:'Bearer '+other.body.token},body:{roomId:room.id,peerId:'guest-peer'}});
 try{
  a.maintain(1000,{x:40,y:40,phase:'lobby'});await a.flush();assert.equal(a.state().connections.length,1);
  resident=true;a.broadcast({kind:'durable.hello'});assert.equal(a.send(other.body.user.id,{kind:'motion'}),false);
  assert.equal(sends,0,'no obsolete RTC packet may be queued during the handoff');
 }finally{a.dispose();}
});
test('a room response already in flight cannot resurrect RTC after resident admission',async()=>{
 let resident=false,created=0;const f=fixture();class Peer{constructor(){created++;this.connectionState='new';}createDataChannel(){return {readyState:'connecting',close(){}};}async createOffer(){return {type:'offer',sdp:'a=ice-ufrag:old'};}async setLocalDescription(x){this.localDescription=x;}close(){}}
 f.win.RTCPeerConnection=Peer;
 const a=f.make({streamingRoom:()=>({usesResidentTransport:()=>resident})});await a.connect();
 const other=await f.backend.route({method:'POST',path:'register',body:{clientKey:crypto.randomUUID(),name:'Bruno'}});
 const room=await a.invite([other.body.user.id]);await f.backend.route({method:'POST',path:'rooms/join',headers:{authorization:'Bearer '+other.body.token},body:{roomId:room.id,peerId:'guest-peer'}});
 f.delayBefore('/api/rooms/'+room.id+'/messages');a.maintain(1000,{x:40,y:40,phase:'lobby'});
 while(!f.beforeHeld())await Promise.resolve();resident=true;f.releaseBefore();
 try{await a.flush();assert.equal(created,0);assert.equal(a.state().connections.length,0);}
 finally{a.dispose();}
});
test('authority admission reads membership without constructing a provisional RTC transport',async()=>{
 const f=fixture();f.win.RTCPeerConnection=class{constructor(){throw Error('RTC must not be constructed before choosing its lane');}};
 const a=f.make({peerTransportAllowed:()=>false});await a.connect();
 const other=await f.backend.route({method:'POST',path:'register',body:{clientKey:crypto.randomUUID(),name:'Bruno'}});
 const room=await a.invite([other.body.user.id]);await f.backend.route({method:'POST',path:'rooms/join',headers:{authorization:'Bearer '+other.body.token},body:{roomId:room.id,peerId:'guest-peer'}});
 try{a.maintain(1000,{x:40,y:40,phase:'lobby'});await a.flush();assert.equal(a.state().room.members.length,2);assert.equal(a.state().connections.length,0);}
 finally{a.dispose();}
});
test('authenticated guard membership replaces an early invitation roster without polling or creating peers',async()=>{
 const f=fixture(),changes=[],a=f.make({onRoom:r=>changes.push(r),peerTransportAllowed:()=>false});await a.connect();
 const colleagues=[];
 for(const name of ['Bruno','Celia','Diego'])colleagues.push((await f.backend.route({method:'POST',path:'register',body:{clientKey:crypto.randomUUID(),name}})).body.user);
 const room=await a.invite(colleagues.map(x=>x.id)),members=[a.state().user.id,...colleagues.map(x=>x.id)];
 const doctors=members.map((id,i)=>({id,name:['Ana','Bruno','Celia','Diego'][i]}));
 const before=f.requests.length,notifications=changes.length;
 try{
  assert(!a.isMember(colleagues.at(-1).id),'the invitation predates accepted guests');
  assert.equal(a.acceptGuardRoster({roomId:'another-room',members,doctors}),false);
  assert.equal(a.acceptGuardRoster({roomId:room.id,members:members.slice(1),doctors}),false);
  assert.equal(a.acceptGuardRoster({roomId:room.id,members:[...members,members[0]],doctors}),false);
  assert.equal(a.acceptGuardRoster({roomId:room.id,members,doctors}),true);
  assert(a.isMember(colleagues.at(-1).id));assert.equal(a.state().room.members.at(-1).name,'Diego');
  assert.equal(a.state().room.members[0].peerId,room.members[0].peerId,'legacy metadata remains attached to its actor');
  assert.equal(changes.length,notifications+1);
  assert.equal(a.acceptGuardRoster({roomId:room.id,members,doctors}),false,'unchanged snapshots cause no storage/callback work');
  assert.equal(changes.length,notifications+1);assert.deepEqual(f.requests.slice(before),[]);assert.equal(a.state().connections.length,0);
 }finally{a.dispose();}
});
test('reloaded social identity renews authenticated presence without replaying a stale motion sequence',async()=>{
 const f=fixture(),a=f.make();await a.connect();for(let i=1;i<=8;i++){a.maintain(i*2000,{x:i,y:40});await a.flush();}
 const first=(await f.backend.roster())[0];const b=f.make();await b.connect();b.maintain(20000,{x:50,y:40});await b.flush();
 const second=(await f.backend.roster())[0];assert.equal(second.x,50);assert.notEqual(second.motionSession,first.motionSession);a.dispose();b.dispose();
});
test('adopting a password account retires the legacy device recovery pointer',async()=>{
 const f=fixture();f.win.localStorage.setItem('atria.v5.coop.room','00000000-0000-4000-8000-000000000000');
 const a=f.make();a.useAccount({actorId:'qa_111111111111111111111111111111',username:'doctor',name:'Doctor'});
 assert.equal(a.state().recovering,false);assert.equal(f.win.localStorage.getItem('atria.v5.coop.room'),null);a.dispose();
});
test('restoring the same account keeps its invitation pointer; another identity cannot inherit it',()=>{
 const f=fixture(),id='qa_111111111111111111111111111111',room='00000000-0000-4000-8000-000000000000';
 f.win.localStorage.setItem('atria.v5.coop.room',room);f.win.localStorage.setItem('atria.v5.coop.actor',id);
 const a=f.make();a.useAccount({actorId:id,username:'doctor',name:'Doctor'},{restore:true});
 assert.equal(a.state().recovering,true);assert.equal(f.win.localStorage.getItem('atria.v5.coop.room'),room);a.dispose();
 const b=f.make();b.useAccount({actorId:'qa_222222222222222222222222222222',username:'other',name:'Other'},{restore:true});
 assert.equal(b.state().recovering,false);assert.equal(f.win.localStorage.getItem('atria.v5.coop.room'),null);b.dispose();
});
test('an expired saved guard clears its resume pointer and returns to incoming invitations',async()=>{
 const f=fixture();f.win.localStorage.setItem('atria.v5.coop.room','00000000-0000-4000-8000-000000000000');const a=f.make();
 a.maintain(1000,{x:40,y:40});await a.flush();a.maintain(3000,{x:40,y:40});await a.flush();
 assert.equal(f.win.localStorage.getItem('atria.v5.coop.room'),null);assert(f.requests.includes('/api/me'));a.dispose();
});
test('a delayed room poll cannot recreate a guard after an explicit departure',async()=>{
 const f=fixture(),a=f.make();await a.connect();
 const other=await f.backend.route({method:'POST',path:'register',body:{clientKey:crypto.randomUUID(),name:'Bruno'}});
 const room=await a.invite([other.body.user.id]);const path='/api/rooms/'+room.id+'/messages';f.delay(path);
 a.maintain(1000,{x:40,y:40});
 // Yield through the real backend's asynchronous cache operations until the
 // controlled HTTP response is held. No clinical timers or state are mocked.
 while(!f.held())await Promise.resolve();await a.leave();f.release();await a.flush();
 assert.equal(a.state().room,null);assert.equal(f.win.localStorage.getItem('atria.v5.coop.room'),null);a.dispose();
});
test('saving a durable guard detaches the host without cancelling its colleagues room or recovery access',async()=>{
 const f=fixture(),a=f.make();await a.connect();
 const other=await f.backend.route({method:'POST',path:'register',body:{clientKey:crypto.randomUUID(),name:'Bruno'}});
 const room=await a.invite([other.body.user.id]);
 await f.backend.route({method:'POST',path:'rooms/join',headers:{authorization:'Bearer '+other.body.token},body:{roomId:room.id,peerId:'bruno'}});
 await a.leave({preserveRoom:true});
 assert.equal(a.state().room,null);assert.equal(f.win.localStorage.getItem('atria.v5.coop.room'),null);
 assert(!f.requests.includes('/api/rooms/'+room.id+'/cancel'));
 const colleague=await f.backend.route({method:'GET',path:'rooms/'+room.id+'/messages',headers:{authorization:'Bearer '+other.body.token},query:{after:0}});
 assert.equal(colleague.status,200);assert.equal(colleague.body.room.members.length,2);
 await a.join(room.id);assert.equal(a.state().room.id,room.id);a.dispose();
});
test('a transient signaling-service failure cannot close the native cooperative guard',async()=>{
 const f=fixture(),a=f.make();await a.connect();const other=await f.backend.route({method:'POST',path:'register',body:{clientKey:crypto.randomUUID(),name:'Bruno'}});
 const room=await a.invite([other.body.user.id]);f.fail('/api/rooms/'+room.id+'/messages');a.maintain(1000,{x:40,y:40});await a.flush();
 assert.equal(a.state().room?.id,room.id);assert.equal(f.closed(),0);a.dispose();
});
test('canceling an invitation still being created removes its committed remote invitation',async()=>{
 const f=fixture(),a=f.make();await a.connect();const other=await f.backend.route({method:'POST',path:'register',body:{clientKey:crypto.randomUUID(),name:'Bruno'}});
 f.delay('/api/rooms');const inviting=a.invite([other.body.user.id]);while(!f.held())await Promise.resolve();await a.leave();f.release();
 await assert.rejects(inviting,/cancelada/);
 const me=await f.backend.route({path:'me',headers:{authorization:'Bearer '+other.body.token}});
 assert.equal(me.body.invites.length,0,'local mode must not leave an orphan invitation for the colleague');a.dispose();
});
async function invited(f,a){
 await a.connect();const host=await f.backend.route({method:'POST',path:'register',body:{clientKey:crypto.randomUUID(),name:'Bruno'}});
 const headers={authorization:'Bearer '+host.body.token};
 const result=await f.backend.route({method:'POST',path:'rooms',headers,body:{mode:'coop',invitees:[a.state().user.id],peerId:'host-peer'}});
 return {id:result.body.room.id,headers};
}
test('lobby-to-ward presence transition retains the accepted RTC offer while a later ward reload retires it',async()=>{
 const f=fixture(),pcs=[];class Peer{
  constructor(){pcs.push(this);this.connectionState='new';}
  async setRemoteDescription(x){this.remoteDescription=x;}
  async createAnswer(){return {type:'answer',sdp:'a=ice-ufrag:guest-'+pcs.length};}
  async setLocalDescription(x){this.localDescription=x;}
  close(){this.closed=true;}
 }
 f.win.RTCPeerConnection=Peer;
 const a=f.make(),host=await invited(f,a),scope=privateRoomMotionPrefix(host.id);
 const hostId=(await f.backend.route({path:'rooms/'+host.id+'/messages',headers:host.headers})).body.room.hostUserId;
 const presence=async(session,epoch)=>{
  const result=await f.backend.signalRoute({method:'POST',headers:host.headers,body:{presence:{
   peerId:'host-peer',motionSession:session,motionEpoch:epoch,seq:1,x:400,y:700,phase:session.startsWith(scope)?'guard':'lobby',roomId:host.id}}});
  assert.equal(result.status,200);
 };
 const offer=async(id,sdp)=>{
  const toPeerId='v5-'+f.win.localStorage.getItem('atria.v5.social.client').slice(0,32);
  const result=await f.backend.signalRoute({method:'POST',headers:host.headers,body:{signal:{
   type:'offer',fromUserId:hostId,fromPeerId:'host-peer',toPeerId,
   description:{type:'offer',sdp,negotiationId:scope+id}}}});
  assert.equal(result.status,200);
 };
 try{
  const epoch=Date.now();await presence(crypto.randomUUID(),epoch);
  a.maintain(1000,{x:420,y:700,phase:'lobby'});await a.flush();
  await a.join(host.id);await offer('first','a=ice-ufrag:host');
  a.maintain(2200,{x:420,y:700,phase:'lobby'});await a.flush();
  assert.equal(pcs.length,1);assert.equal(pcs[0].remoteDescription.sdp,'a=ice-ufrag:host');
  await presence(scope+crypto.randomUUID(),epoch+1);
  for(const now of [3500,4800]){a.maintain(now,{x:420,y:700,phase:'lobby'});await a.flush();}
  assert.equal(pcs.length,1,'entering the ward must not replace the connection that owns its accepted SDP');
  assert(!pcs[0].closed);
  // The new offer can beat presence after a host reload. Its later pose must
  // not dispose the very connection that already answered that offer.
  await offer('reloaded','a=ice-ufrag:reloaded');
  for(const now of [6100,7400]){a.maintain(now,{x:420,y:700,phase:'lobby'});await a.flush();}
  assert(pcs[0].closed,'a real subsequent ward session must retire the old connection');
  assert.equal(pcs.at(-1).remoteDescription.sdp,'a=ice-ufrag:reloaded');
  const accepted=pcs.at(-1),count=pcs.length;
  await presence(scope+crypto.randomUUID(),epoch+2);
  for(const now of [8700,10000]){a.maintain(now,{x:420,y:700,phase:'lobby'});await a.flush();}
  assert.equal(pcs.length,count,'late host presence cannot create a second answer for its current offer');
  assert(!accepted.closed);
 }finally{a.dispose();}
});
test('a host replaces a reloaded guest still in lobby, then preserves its connection on ward entry',async()=>{
 const f=fixture(),pcs=[];class Peer{
  constructor(){pcs.push(this);this.connectionState='new';}
  createDataChannel(){return {readyState:'connecting',close(){}};}
  async createOffer(){return {type:'offer',sdp:'a=ice-ufrag:host-'+pcs.length};}
  async setLocalDescription(x){this.localDescription=x;}
  async setRemoteDescription(x){this.remoteDescription=x;}
  close(){this.closed=true;}
 }
 f.win.RTCPeerConnection=Peer;const host=f.make();await host.connect();
 const registered=await f.backend.route({method:'POST',path:'register',body:{clientKey:crypto.randomUUID(),name:'Bruno'}});
 const headers={authorization:'Bearer '+registered.body.token},guest=registered.body.user.id;
 const presence=async(session,epoch)=>{
  const result=await f.backend.signalRoute({method:'POST',headers,body:{presence:{peerId:'guest-peer',
   motionSession:session,motionEpoch:epoch,seq:1,x:420,y:700}}});assert.equal(result.status,200);
 };
 const poll=async times=>{for(const now of times){host.maintain(now,{x:400,y:700,phase:'guard',roomId:room.id});await host.flush();}};
 const epoch=Date.now();await presence(crypto.randomUUID(),epoch);
 host.maintain(1000,{x:400,y:700,phase:'lobby'});await host.flush();
 const room=await host.invite([guest]),scope=privateRoomMotionPrefix(room.id);
 assert.equal((await f.backend.route({method:'POST',path:'rooms/join',headers,body:{roomId:room.id,peerId:'guest-peer'}})).status,200);
 try{
  await poll([2200]);assert.equal(pcs.length,1);
  await presence(scope+crypto.randomUUID(),epoch+1);await poll([3500,4800]);
  assert.equal(pcs.length,1,'initial admission keeps the original host offer');
  await presence(crypto.randomUUID(),epoch+2);await poll([6100,7400]);
  assert.equal(pcs.length,2,'a guest waiting in lobby after reload still needs a new host offer');
  assert(pcs[0].closed);const resumed=pcs[1];
  await presence(scope+crypto.randomUUID(),epoch+3);await poll([8700,10000]);
  assert.equal(pcs.length,2,'entering the ward cannot replace the renewed host offer');assert(!resumed.closed);
 }finally{host.dispose();}
});
test('canceling an already committed join removes its remote membership',async()=>{
 const f=fixture(),a=f.make(),host=await invited(f,a);f.delay('/api/rooms/join');const joining=a.join(host.id);
 while(!f.held())await Promise.resolve();await a.leave();f.release();await assert.rejects(joining,/cancelada/);
 const result=await f.backend.route({path:'rooms/'+host.id+'/messages',headers:host.headers});
 assert(!result.body.room.members.some(x=>x.userId===a.state().user.id),'a cancelled join must not leave an accepted ghost member');assert.equal(a.state().room,null);a.dispose();
});
test('a late social join for a saved guard does not remove its durable participant from the social room',async()=>{
 const f=fixture(),a=f.make(),host=await invited(f,a);
 await a.join(host.id);await a.leave({preserveRoom:true});
 try{
  f.delay('/api/rooms/join');const joining=a.join(host.id,{preserveRoom:true});
  while(!f.held())await Promise.resolve();
  await a.leave({preserveRoom:true});f.release();await assert.rejects(joining);
  const result=await f.backend.route({path:'rooms/'+host.id+'/messages',headers:host.headers});
  assert(result.body.room.members.some(x=>x.userId===a.state().user.id));
  assert.equal(a.state().room,null);
 }finally{f.release();a.dispose();}
});
test('a superseded join cannot revoke a new intentional join to the same room',async()=>{
 const f=fixture(),a=f.make(),host=await invited(f,a);f.delay('/api/rooms/join');const previous=a.join(host.id);
 while(!f.held())await Promise.resolve();await a.join(host.id);f.release();await assert.rejects(previous,/cancelada/);
 const result=await f.backend.route({path:'rooms/'+host.id+'/messages',headers:host.headers});
 assert(result.body.room.members.some(x=>x.userId===a.state().user.id));assert.equal(a.state().room.id,host.id);a.dispose();
});

test('accepting an invitation consumes it locally before the next room can be opened',async()=>{
 const f=fixture(),a=f.make(),host=await invited(f,a);
 a.maintain(1000,{x:40,y:40});await a.flush();assert.equal(a.state().invites.length,1);
 await a.join(host.id);assert.deepEqual(a.state().invites,[],'an accepted room cannot remain an Accept button');
 await a.leave();assert.deepEqual(a.state().invites,[],'returning to lobby cannot resurrect the old invitation');a.dispose();
});

test('a late invitation poll cannot reinsert the room accepted during the same intent',async()=>{
 const f=fixture(),a=f.make(),host=await invited(f,a);
 f.delayBefore('/api/rooms/join');const joining=a.join(host.id);while(!f.beforeHeld())await Promise.resolve();
 f.delay('/api/me');a.maintain(1000,{x:40,y:40});while(!f.held())await Promise.resolve();
 f.releaseBefore();await joining;assert.equal(a.state().room.id,host.id);
 f.release();await a.flush();assert.deepEqual(a.state().invites,[],'a pre-accept response cannot restore an accepted invitation');
 await a.leave();assert.deepEqual(a.state().invites,[]);a.dispose();
});

test('two independent lobby clients exchange chat, accept friendship and receive direct invitation',async()=>{
 const records=new Map(),backend=createQaSocialServer({
  get:async k=>records.get(k),set:async(k,v)=>records.set(k,structuredClone(v)),
  delete:async k=>records.delete(k)
 });
 const make=(name)=>{
  const win={localStorage:storage(),crypto,performance:{now:()=>10000},
   fetch:async(uri,opts)=>{
    const url=new URL(uri,'http://test'),input={method:opts.method,path:url.pathname,
     query:Object.fromEntries(url.searchParams),headers:opts.headers,
     body:opts.body?JSON.parse(opts.body):{}};
    const r=await(url.pathname==='/api/lobby-sync'?backend.signalRoute(input):backend.route(input));
    return {ok:r.status<400,status:r.status,json:async()=>r.body};
   }};
  return createCooperativeLink({window:win,profile:{name,scrubColor:'navy'}});
 };
 const a=make('Ana'),b=make('Bruno');await Promise.all([a.connect(),b.connect()]);
 const aid=a.state().user.id,bid=b.state().user.id;
 for(const client of [a,b]){client.maintain(1000,{x:450,y:820,dir:'S'});await client.flush();}
 a.maintain(2500,{x:450,y:820,dir:'S'});await a.flush();
 assert(a.state().roster.some(x=>x.userId===bid));
 const id=aid+':hello-1';await a.postLobbyMessage('Hola Bruno',id);
 b.maintain(2500,{x:460,y:821,dir:'E'});await b.flush();
 assert.equal(b.state().lobbyMessages.filter(m=>m.text==='Hola Bruno').length,1);
 await a.addFriend(bid);
 b.maintain(3700,{x:460,y:821});await b.flush();
 assert(b.state().requests.incoming.some(x=>x.id===aid));
 await b.acceptFriend(aid);
 a.maintain(4800,{x:450,y:820});await a.flush();
 assert(a.state().friends.some(x=>x.id===bid));
 const room=await a.invite([bid]);
 b.maintain(6000,{x:460,y:821});await b.flush();
 assert(b.state().invites.some(x=>x.roomId===room.id));
 await b.join(room.id);
 assert.equal(b.state().room.id,room.id);
 a.dispose();b.dispose();
});

test('private ward keeps 260ms movement even when its RTC signaling is delayed',async()=>{
 const f=fixture(),a=f.make();await a.connect();
 const colleague=await f.backend.route({method:'POST',path:'register',
  body:{clientKey:crypto.randomUUID(),name:'Bruno'}});
 const room=await a.invite([colleague.body.user.id]);
 f.delay('/api/rooms/'+room.id+'/messages');
 a.maintain(1000,{x:400,y:720,dir:'E',moving:true,phase:'guard',roomId:room.id});
 while(!f.held())await Promise.resolve();
 let value=null;
 for(let i=0;i<24;i++){
  // A real 60Hz frame keeps calling maintain while an earlier presence
  // request finishes; a single synthetic call may land on that boundary.
  a.maintain(1300+i*40,{x:452,y:720,dir:'E',moving:true,phase:'guard',roomId:room.id});
  const list=await f.backend.roster();
  value=list.find(x=>x.userId===a.state().user.id);
  if(value?.x===452)break;
  await Promise.resolve();
 }
 assert.equal(value?.x,452,'the ward pose is published while RTC signaling stays blocked');
 assert(value.motionSession.startsWith(privateRoomMotionPrefix(room.id)),
  'only the active private ward may render this pose');
 assert.equal(value?.motionCadence,260);
 f.release();await a.flush();a.dispose();
});

test('a V5 social client sees a ward pose only while it is in that room',async()=>{
 const f=fixture(createV5QaSocialServer),a=f.make(),b=f.make({window:{...f.win,localStorage:storage()},profile:{name:'Bruno'}});
 try{
  await Promise.all([a.connect(),b.connect()]);
  const aid=a.state().user.id,room=await a.invite([b.state().user.id]);
  await b.join(room.id);
  a.maintain(1000,{phase:'guard',roomId:room.id,x:452,y:720});await a.flush();
  b.maintain(1000,{phase:'guard',roomId:room.id,x:420,y:720});await b.flush();
  assert.equal(b.state().wardPlayers.find(x=>x.userId===aid)?.x,452);
  const busy=b.state().roster.find(x=>x.userId===aid);
  assert.equal(busy.status,'en guardia');assert.equal(busy.x,undefined);
  await b.leave();
  b.maintain(2000,{phase:'lobby',x:100,y:120});await b.flush();
  assert.deepEqual(b.state().wardPlayers,[]);
  await assert.rejects(b.invite([aid]),/ya no está disponible/);
 }finally{a.dispose();b.dispose();}
});

test('private physician speech reaches the second room member without clinical sync, once only',async()=>{
 const data=new Map(),backend=createQaSocialServer({
  get:async k=>data.get(k),set:async(k,v)=>data.set(k,structuredClone(v)),
  delete:async k=>data.delete(k)
 }),heard=[];
 function client(name,onRoomSpeech=()=>{}){
  const w={localStorage:storage(),crypto,performance:{now:()=>12000},
   fetch:async(uri,options)=>{
    const u=new URL(uri,'http://test');
    const input={method:options.method,path:u.pathname,query:Object.fromEntries(u.searchParams),
     headers:options.headers,body:options.body?JSON.parse(options.body):{}};
    const r=await(u.pathname==='/api/lobby-sync'?backend.signalRoute(input):backend.route(input));
    return {ok:r.status<400,status:r.status,json:async()=>r.body};
   }};
  return createCooperativeLink({window:w,profile:{name,scrubColor:'navy'},onRoomSpeech});
 }
 const ana=client('Ana'),bruno=client('Bruno',message=>heard.push(message));
 await Promise.all([ana.connect(),bruno.connect()]);
 const room=await ana.invite([bruno.state().user.id]);
 await bruno.join(room.id);
 assert.equal(await ana.postRoomSpeech({id:'message-100',text:'Hola desde Ana'}),true);
 bruno.maintain(1000,{x:430,y:700,phase:'guard',roomId:room.id});
 await bruno.flush();
 assert.equal(heard.length,1,'one independent room poll delivers speech to the guest');
 assert.deepEqual(heard.map(x=>x.text),['Hola desde Ana']);
 assert.equal(heard[0].userId,ana.state().user.id);
 assert.equal(heard[0].roomId,room.id);
 bruno.maintain(1350,{x:430,y:700,phase:'guard',roomId:room.id});
 await bruno.flush();
 assert.equal(heard.length,1,'incremental cursor prevents duplicate bubbles');
 const stranger=client('Outsider');await stranger.connect();
 assert.equal(await stranger.postRoomSpeech({id:'intrusion',text:'No autorizado'}),false);
 await ana.leave();bruno.dispose();ana.dispose();stranger.dispose();
});

test('slow lobby directory reads cannot hold back subsequent authenticated movement packets',async()=>{
 const f=fixture(),a=f.make();
 await a.connect();
 f.delayBefore('/api/lobby');
 a.maintain(1000,{x:40,y:40,phase:'lobby',moving:true});
 while(!f.beforeHeld())await Promise.resolve();
 await new Promise(resolve=>setImmediate(resolve));
 const before=f.requests.filter(x=>x==='/api/lobby-sync').length;
 assert.equal(before,1);
 // The directory request is deliberately still unresolved. Movement must
 // continue on the original 260ms RAF cadence, not wait for that GET.
 a.maintain(1300,{x:93,y:40,phase:'lobby',moving:true});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(f.requests.filter(x=>x==='/api/lobby-sync').length,2);
 const roster=await f.backend.roster();
 assert.equal(roster[0].x,93);
 f.releaseBefore();
 await a.flush();
 a.dispose();
});

const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const boundedFlush=async client=>Promise.race([client.flush().then(()=>true),pause(120).then(()=>false)]);

test('a stalled speech response expires so the next frame can deliver a new room message',async()=>{
 const f=fixture(),heard=[],a=f.make({requestTimeoutMs:25,onRoomSpeech:x=>heard.push(x)}),host=await invited(f,a);
 await a.join(host.id);f.delay('/api/rooms/'+host.id+'/messages');
 try{
  a.maintain(1000,{x:40,y:40,phase:'guard',roomId:host.id});
  while(!f.held())await Promise.resolve();
  await f.backend.route({method:'POST',path:'rooms/'+host.id+'/messages',headers:host.headers,
   body:{message:{kind:'physician.speech',id:'while-reading',text:'Mensaje en vivo'}}});
  assert.equal(await boundedFlush(a),true,'a response that ignores abort cannot retain the speech lane');
  a.maintain(1400,{x:40,y:40,phase:'guard',roomId:host.id});await a.flush();
  assert.deepEqual(heard.map(x=>x.id),['while-reading']);
  f.release();await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(heard.map(x=>x.id),['while-reading'],'a late stale response cannot repeat live speech');
 }finally{f.release();a.dispose();}
});

test('a stalled response body also expires without allowing its late room snapshot to publish',async()=>{
 const f=fixture(),a=f.make({requestTimeoutMs:25}),host=await invited(f,a);await a.join(host.id);
 const fetch=f.win.fetch;let held=false,release,hold=true;
 f.win.fetch=async(uri,options)=>{
  const response=await fetch(uri,options);
  if(hold&&String(uri).includes('/messages')){
   hold=false;return {...response,json:async()=>{held=true;await new Promise(resolve=>release=resolve);return response.json();}};
  }
  return response;
 };
 try{
  a.maintain(1000,{x:40,y:40,phase:'guard',roomId:host.id});
  while(!held)await Promise.resolve();
  assert.equal(await boundedFlush(a),true,'JSON body consumption shares the bounded request deadline');
  await a.leave();release();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(a.state().room,null);
 }finally{release?.();a.dispose();}
});

test('leaving a room retires its held read before a new room needs the speech lane',async()=>{
 const f=fixture(),heard=[],a=f.make({onRoomSpeech:x=>heard.push(x)}),first=await invited(f,a);
 await a.join(first.id);f.delay('/api/rooms/'+first.id+'/messages');
 try{
  a.maintain(1000,{x:40,y:40,phase:'guard',roomId:first.id});
  while(!f.held())await Promise.resolve();
  await a.leave();const next=await invited(f,a);await a.join(next.id);
  await f.backend.route({method:'POST',path:'rooms/'+next.id+'/messages',headers:next.headers,
   body:{message:{kind:'physician.speech',id:'new-room-message',text:'Nueva guardia'}}});
  a.maintain(1001,{x:40,y:40,phase:'guard',roomId:next.id});
  assert.equal(await boundedFlush(a),true,'new room reads must not wait for an obsolete response');
  assert.deepEqual(heard.map(x=>x.id),['new-room-message']);
  f.release();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(a.state().room.id,next.id);
  assert.deepEqual(heard.map(x=>x.roomId),[next.id]);
 }finally{f.release();a.dispose();}
});

test('changing identity retires an old roster read and ignores its eventual response',async()=>{
 const f=fixture(),a=f.make();await a.connect();f.delay('/api/lobby');
 try{
  a.maintain(1000,{x:40,y:40,phase:'lobby'});
  while(!f.held())await Promise.resolve();
  const other=await f.backend.route({method:'POST',path:'register',body:{clientKey:crypto.randomUUID(),name:'Bruno'}});
  await f.backend.route({method:'POST',path:'lobby/chat',headers:{authorization:'Bearer '+other.body.token},
   body:{text:'Después del cambio'}});
  a.useAccount(null);a.maintain(1001,{x:40,y:40,phase:'lobby'});
  assert.equal(await boundedFlush(a),true,'the replacement identity gets an independent roster lane');
  assert(a.state().lobbyMessages.some(x=>x.text==='Después del cambio'));
  f.release();await new Promise(resolve=>setImmediate(resolve));
  assert(a.state().lobbyMessages.some(x=>x.text==='Después del cambio'),'the old snapshot cannot overwrite the new directory');
 }finally{f.release();a.dispose();}
});

function commitClients(){
 const records=new Map(),backend=createQaSocialServer({get:async k=>records.get(k),
  set:async(k,v)=>records.set(k,structuredClone(v)),delete:async k=>records.delete(k)}),pcs=new Map(),writes=[];
 let serial=0;
 const channel=()=>({readyState:'connecting',bufferedAmount:0,send(data){this.remote?.onmessage?.({data});},close(){this.readyState='closed';}});
 class Peer{
  constructor(){this.id=String(++serial);pcs.set(this.id,this);this.connectionState='new';}
  createDataChannel(){return this.channel=channel();}
  async createOffer(){return {type:'offer',sdp:'a=ice-ufrag:'+this.id};}
  async createAnswer(){return {type:'answer',sdp:'a=ice-ufrag:'+this.id};}
  async setRemoteDescription(value){this.remoteDescription=value;this.remote=pcs.get(value.sdp.split(':').at(-1));}
  async setLocalDescription(value){
   this.localDescription=value;
   if(value.type!=='answer')return;
   const remote=this.remote.channel,local=channel();local.remote=remote;remote.remote=local;
   this.ondatachannel({channel:local});local.readyState=remote.readyState='open';
   this.connectionState=this.remote.connectionState='connected';local.onopen?.();remote.onopen?.();
  }
  close(){this.connectionState='closed';}
 }
 const make=(name,onPacket=()=>{})=>createCooperativeLink({profile:{name,scrubColor:'navy'},onPacket,
  window:{crypto,localStorage:storage(),performance:{now:()=>1000},RTCPeerConnection:Peer,
   fetch:async(uri,options)=>{
    const url=new URL(uri,'http://test'),input={method:options.method,path:url.pathname,
     headers:options.headers,query:Object.fromEntries(url.searchParams),body:options.body?JSON.parse(options.body):{}};
    if(input.body.message)writes.push(input);
    const result=await(url.pathname==='/api/lobby-sync'?backend.signalRoute(input):backend.route(input));
    return {ok:result.status<400,status:result.status,json:async()=>result.body};
   }}});
 return {make,backend,writes};
}

test('clinical commit wakeups reach both guests immediately through the host and HTTP copies deduplicate',async()=>{
 const f=commitClients(),received=[[],[],[]],clients=['Ana','Bruno','Celia'].map((name,i)=>f.make(name,
  (sender,packet)=>received[i].push({sender,packet})));
 const [host,first,second]=clients;
 try{
  await Promise.all(clients.map(x=>x.connect()));
  for(const client of clients){client.maintain(1000,{x:40,y:40,phase:'lobby'});await client.flush();}
  const room=await host.invite([first.state().user.id,second.state().user.id]);
  await first.join(room.id);await second.join(room.id);
  for(const now of [2200,3500,4800])for(const client of clients){
   client.maintain(now,{x:40,y:40,phase:'guard',roomId:room.id});await client.flush();
  }
  assert.equal(typeof host.publishClinicalCommit,'function','committed clinical writes need an event wakeup');
  assert.equal(await host.publishClinicalCommit(7),true);
  assert.deepEqual(received.map(rows=>rows.map(x=>x.packet.epoch)),[[],[7],[7]]);
  assert.equal(await first.publishClinicalCommit(8),true);
  assert.deepEqual(received.map(rows=>rows.map(x=>x.packet.epoch)),[[8],[7],[7,8]],
   'one guest reaches the other guest without awaiting a room poll');
  assert.equal(await second.publishClinicalCommit(9),true);
  assert.deepEqual(received.map(rows=>rows.map(x=>x.packet.epoch)),[[8,9],[7,9],[7,8]]);
  for(const client of clients){client.maintain(6100,{x:40,y:40,phase:'guard',roomId:room.id});await client.flush();}
  assert.deepEqual(received.map(rows=>rows.map(x=>x.packet.epoch)),[[8,9],[7,9],[7,8]],
   'HTTP fallback and RTC forwarding cannot repeat a wakeup');
  assert.equal(await second.publishClinicalCommit(9),false);
  assert.equal(await second.publishClinicalCommit(-1),false);
  assert.equal(await second.publishClinicalCommit(Number.MAX_SAFE_INTEGER+1),false);
  assert.deepEqual(f.writes.map(x=>x.body.message),[7,8,9].map(epoch=>({kind:'clinical.committed',
   id:'clinical-commit-'+epoch,roomId:room.id,epoch})),
   'the event path carries only room and commit metadata, never clinical commands or snapshots');
 }finally{clients.forEach(x=>x.dispose());}
});

test('HTTP commit wakeups are member bound, validated and reset for the next room',async()=>{
 const f=fixture(),received=[],a=f.make({onPacket:(sender,packet)=>received.push({sender,packet})}),first=await invited(f,a);
 await a.join(first.id);
 const post=(room,epoch,extra={})=>f.backend.route({method:'POST',path:'rooms/'+room.id+'/messages',headers:room.headers,
  body:{message:{kind:'clinical.committed',id:'clinical-commit-'+epoch,roomId:room.id,epoch,...extra}}});
 try{
  await post(first,4);await post(first,4);await post(first,3);await post(first,5,{roomId:'wrong'});
  await post(first,6,{id:'wrong'});await post(first,-1);await post(first,7,{clinical:{forged:true}});
  a.maintain(1000,{x:40,y:40,phase:'guard',roomId:first.id});await a.flush();
  assert.deepEqual(received.map(x=>x.packet.epoch),[4,3,7]);
  assert.deepEqual(Object.keys(received[2].packet).sort(),['epoch','id','kind','roomId']);
  assert.equal(received[0].sender,(await f.backend.route({path:'me',headers:first.headers})).body.user.id);
  await a.leave();const next=await invited(f,a);await a.join(next.id);await post(next,0);
  a.maintain(1001,{x:40,y:40,phase:'guard',roomId:next.id});await a.flush();
  assert.deepEqual(received.map(x=>x.packet.epoch),[4,3,7,0]);
  assert.equal(received.at(-1).packet.roomId,next.id);
 }finally{a.dispose();}
});

test('a peer advisory epoch cannot suppress later real commit wakeups',async()=>{
 const f=fixture(),received=[],a=f.make({onPacket:(sender,packet)=>received.push(packet.epoch)}),room=await invited(f,a);
 await a.join(room.id);
 const post=epoch=>f.backend.route({method:'POST',path:'rooms/'+room.id+'/messages',headers:room.headers,
  body:{message:{kind:'clinical.committed',id:'clinical-commit-'+epoch,roomId:room.id,epoch}}});
 try{
  await post(Number.MAX_SAFE_INTEGER);
  a.maintain(1000,{x:40,y:40,phase:'guard',roomId:room.id});await a.flush();
  await post(2);await post(Number.MAX_SAFE_INTEGER);await post(3);
  a.maintain(2000,{x:40,y:40,phase:'guard',roomId:room.id});await a.flush();
  assert.deepEqual(received,[Number.MAX_SAFE_INTEGER,2,3]);
 }finally{a.dispose();}
});

test('commit fallback coalesces a burst while the prior authenticated append is pending',async()=>{
 const f=fixture(),a=f.make();await a.connect();
 const other=await f.backend.route({method:'POST',path:'register',body:{clientKey:crypto.randomUUID(),name:'Bruno'}});
 const room=await a.invite([other.body.user.id]),path='rooms/'+room.id+'/messages';f.delay('/api/'+path);
 try{
  assert.equal(typeof a.publishClinicalCommit,'function');
  const first=a.publishClinicalCommit(1);while(!f.held())await Promise.resolve();
  const middle=a.publishClinicalCommit(2),last=a.publishClinicalCommit(3);
  f.release();assert.deepEqual(await Promise.all([first,middle,last]),[true,true,true]);
  const messages=await f.backend.route({path,headers:{authorization:a.credentials().authorization},query:{after:0}});
  assert.deepEqual(messages.body.messages.map(x=>x.data.epoch),[1,3],
   'a stalled append retains only the latest queued wakeup');
 }finally{f.release();a.dispose();}
});

test('personal durable guard maintains public availability without redundant lobby directory requests',async()=>{
 const f=fixture(),a=f.make();await a.connect();a.maintain(0,{x:40,y:40,phase:'guard',roomId:'personal',durable:true});await a.flush();
 const start=f.requests.length;for(let i=1;i<=14;i++){a.maintain(i*1000,{x:40+i,y:40,moving:true,phase:'guard',roomId:'personal',durable:true});await a.flush();}
 assert.equal(f.requests.length,start);a.maintain(15000,{x:55,y:40,phase:'guard',roomId:'personal',durable:true});await a.flush();
 assert.deepEqual(f.requests.slice(start),['/api/lobby-sync']);a.dispose();
});

test('four idle account lobbies stay inside the existing minute budget and still receive contacts and motion',async()=>{
 const {accountGatewayFixture}=await import('../../../qa/v5/account-fixture.mjs');
 const f=accountGatewayFixture(),links=[],paths=[];let clock=0;
 async function make(i){
  const localStorage=storage(),cookies=new Map(),key='lobby-budget-'+String(i).repeat(40);
  localStorage.setItem('atria.v5.social.client',key);
  const win={localStorage,crypto,performance:{now:()=>clock},async fetch(uri,options={}){
   const url=new URL(uri,'https://test'),headers={...options.headers,cookie:[...cookies].map(([k,v])=>k+'='+v).join('; ')};
   const input={path:url.pathname,method:options.method||'GET',headers,query:Object.fromEntries(url.searchParams),body:options.body?JSON.parse(options.body):{}};
   paths.push(url.pathname);
   const response=await(url.pathname==='/api/lobby-sync'?f.gate.signalRoute(input):f.gate.route(input));
   for(const cookie of response.cookies||[]){const pair=cookie.split(';')[0],at=pair.indexOf('=');cookies.set(pair.slice(0,at),pair.slice(at+1));}
   return {ok:response.status<400,status:response.status,json:async()=>response.body};
  }};
  const response=await win.fetch('/api/account/register',{method:'POST',body:JSON.stringify({name:'Doctor Lobby '+i,username:'lobby_budget_'+i,password:'safe-test-password-123',clientKey:key,sex:'male',scrubColor:'navy',newCharacter:true})});
  assert.equal(response.status,200);const {account}=await response.json();
  const link=createCooperativeLink({window:win,profile:{name:account.name,scrubColor:'navy'}});link.useAccount(account);await link.connect();return link;
 }
 try{
  for(let i=1;i<=4;i++)links.push(await make(i));
  for(clock=0;clock<60000;clock+=100){for(const [i,link] of links.entries())link.maintain(clock,{x:400+i*40,y:700,dir:'S',moving:false,walkPhase:0,level:1,phase:'lobby'});await Promise.all(links.map(link=>link.flush()));}
  const minuteRequests=paths.length;
  assert(minuteRequests<1000,'four idle clients must not exhaust the unchanged global minute budget');
  assert.equal(paths.filter(p=>p==='/api/me').length,0,'directory carries own account contacts');
  assert(paths.filter(p=>p==='/api/lobby-sync').length<=20,'stationary poses use the existing heartbeat');
  const a=links[0],before=paths.filter(p=>p==='/api/lobby-sync').length;
  a.maintain(clock,{x:445,y:700,dir:'E',moving:true,walkPhase:.2,level:1,phase:'lobby'});await a.flush();
  assert.equal(paths.filter(p=>p==='/api/lobby-sync').length,before+1,'movement bypasses an idle heartbeat deadline');
  await a.invite([links[1].state().user.id]);
  links[1].maintain(clock+1000,{x:440,y:700,dir:'S',moving:false,walkPhase:0,level:1,phase:'lobby'});await links[1].flush();
  assert.equal(links[1].state().invites.length,1,'piggybacked contacts preserve new invitations');
  console.log('ATRIA_IDLE_LOBBY_BUDGET '+JSON.stringify({requests:minuteRequests,includingLaterInteractionProbes:paths.length,players:4,seconds:60,unchangedGlobalMinuteLimit:1000}));
 }finally{for(const link of links)link.dispose();}
});

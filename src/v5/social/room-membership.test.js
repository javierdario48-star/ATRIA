import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {createV5QaSocialServer,createConflictFreeRoomStorage} from './room-membership-store.js';
function fixture(){
 const values=new Map();
 const store={get:async key=>structuredClone(values.get(key)??null),
  set:async(key,v)=>{await Promise.resolve();values.set(key,structuredClone(v));},
  delete:async key=>{values.delete(key);}};
 return createV5QaSocialServer(store);
}
async function register(server,name){
 const response=await server.route({method:'POST',path:'register',
  body:{clientKey:crypto.randomUUID(),name}});
 assert.equal(response.status,200);
 return {user:response.body.user,headers:{authorization:'Bearer '+response.body.token}};
}
test('two or three joins happening simultaneously cannot overwrite independent room memberships',async()=>{
 const api=fixture(),users=await Promise.all(['Ana','Beto','Cami','Dani'].map(name=>register(api,name)));
 const [host,...guests]=users;
 const created=await api.route({method:'POST',path:'rooms',headers:host.headers,
  body:{mode:'coop',peerId:'host-peer-123',invitees:guests.map(u=>u.user.id)}});
 assert.equal(created.status,201);
 const id=created.body.room.id;
 const joined=await Promise.all(guests.map((u,i)=>api.route({method:'POST',path:'rooms/join',
  headers:u.headers,body:{roomId:id,peerId:'guest-peer-'+i}})));
 assert(joined.every(x=>x.status===200),'all concurrent accepts must succeed');
 const room=await api.route({path:'rooms/'+id+'/messages',headers:host.headers});
 assert.equal(room.status,200);
 assert.equal(room.body.room.members.length,4);
 assert.deepEqual(new Set(room.body.room.members.map(m=>m.userId)),
  new Set(users.map(u=>u.user.id)));
 assert.equal(room.body.room.allAccepted,true);
 const rejoined=await api.route({method:'POST',path:'rooms/join',headers:guests[0].headers,
  body:{roomId:id,peerId:'guest-new-device'}});
 assert.equal(rejoined.body.room.members.length,4,'rejoining must be idempotent');
});
test('one guest leaving cannot remove another guest from the roster',async()=>{
 const api=fixture(),[host,a,b]=await Promise.all(['Host','Ana','Beto'].map(name=>register(api,name)));
 const room=(await api.route({method:'POST',path:'rooms',headers:host.headers,
  body:{mode:'coop',peerId:'host-peer-123',invitees:[a.user.id,b.user.id]}})).body.room;
 await Promise.all([a,b].map((u,i)=>api.route({method:'POST',path:'rooms/join',
  headers:u.headers,body:{roomId:room.id,peerId:'guest-'+i}})));
 const left=await api.route({method:'POST',path:'rooms/'+room.id+'/leave',headers:a.headers});
 assert.equal(left.status,200);
 const result=await api.route({path:'rooms/'+room.id+'/messages',headers:host.headers});
 assert.equal(result.body.room.members.length,2);
 assert(result.body.room.members.some(m=>m.userId===b.user.id));
 assert(!result.body.room.members.some(m=>m.userId===a.user.id));
});
test('an explicit host departure promotes an accepted member and fences the former host',async()=>{
 const api=fixture(),[host,guest]=await Promise.all(['Host','Guest'].map(name=>register(api,name)));
 const room=(await api.route({method:'POST',path:'rooms',headers:host.headers,
  body:{mode:'coop',invitees:[guest.user.id]}})).body.room;
 const path='rooms/'+room.id;
 const join={method:'POST',path:'rooms/join',headers:guest.headers,body:{roomId:room.id}};
 assert.equal((await api.route(join)).status,200);
 assert.equal((await api.route({method:'POST',path:path+'/leave',headers:host.headers})).status,200);
 const response=await api.route({path:path+'/messages',headers:guest.headers});
 assert.equal(response.status,200);
 assert.equal(response.body.room.hostUserId,guest.user.id);
 assert.deepEqual(response.body.room.members.map(m=>m.userId),[guest.user.id]);
 assert.equal((await api.route({path:path+'/messages',headers:host.headers})).status,403);
 assert.equal((await api.route({...join,headers:host.headers})).status,403);
});

test('combined stationary presence returns only the authenticated ward directory',async()=>{
 const api=fixture(),[host,guest,outsider]=await Promise.all(['Host','Guest','Other'].map(name=>register(api,name)));
 const room=(await api.route({method:'POST',path:'rooms',headers:host.headers,body:{mode:'coop',invitees:[guest.user.id],peerId:'host-peer'}})).body.room;
 await api.route({method:'POST',path:'rooms/join',headers:guest.headers,body:{roomId:room.id,peerId:'guest-peer'}});
 const publish=(u,peerId,x)=>api.signalRoute({method:'POST',headers:u.headers,body:{presence:{peerId,motionSession:peerId+'-session',motionEpoch:1,seq:1,x,y:700,phase:'guard',roomId:room.id,includeDirectory:true}}});
 await publish(guest,'guest-peer',401);
 const reply=await publish(host,'host-peer',402);assert.equal(reply.status,200);
 assert(reply.body.directory.wardPlayers.some(p=>p.userId===guest.user.id&&p.x===401));
 const denied=await publish(outsider,'other-peer',403);assert.equal(denied.body.directory,undefined);
 const publicReply=await api.route({method:'GET',path:'lobby',headers:outsider.headers,query:{roomId:room.id}});
 assert(!publicReply.body.wardPlayers?.some(p=>p.userId===guest.user.id));
});


test('batched room projection still reads current independent slots and excludes removed members',async()=>{
 const id='00000000-0000-4000-8000-000000000001',roomKey='qa-v1:room:'+id;
 const invitees=['a','b','c'],keys=invitees.map(x=>'atria-v5:room-member:'+id+':'+x);
 const values=new Map([[roomKey,{id,createdAt:100,hostUserId:'host',members:[{userId:'host'}],_memberSlotsV5:true,_invited:invitees}],
  ...keys.map((k,i)=>[k,{state:'accepted',member:{userId:invitees[i]}}])]);
 let batches=0,reads=0;
 const store={get:async k=>{reads++;return values.get(k);},getMany:async requested=>{batches++;assert.deepEqual(requested,keys);return requested.map(k=>values.get(k));}};
 const slots=createConflictFreeRoomStorage(store,{now:()=>200});
 assert.equal((await slots.get(roomKey)).members.length,4);assert.equal(reads,1);assert.equal(batches,1);
 values.set(keys[1],{state:'removed'});
 assert.deepEqual((await slots.get(roomKey)).members.map(x=>x.userId),['host','a','c']);assert.equal(reads,2);assert.equal(batches,2);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {roomStorageFixture as fixture} from '../qa/v5/room-storage-fixture.mjs';
import {createSqliteRoomStore} from './room-store.js';
import {createRoomProjection} from './room-projection.js';
const state=(epoch,{claims=[],turn=1}={})=>({epoch,runtime:{lastWallMs:epoch,turn,claims,session:{progress:{penalties:[]}},sessions:[]}});
test('warm checkpoint reads do not copy the full persisted base JSON on every access',async()=>{
 const storage=fixture();try{
  const store=createSqliteRoomStore(storage,{roomId:'R'}),value={...state(0),payload:'x'.repeat(262144)};
  const tag=await store.compareAndSwap('R',null,value);storage.resetReadBytes();
  for(let i=0;i<100;i++)assert.equal((await store.read('R')).etag,tag);
  assert.equal(storage.returnedStateBytes,0);
  const recovered=createSqliteRoomStore(storage,{roomId:'R'});assert.deepEqual((await recovered.read('R')).value,value);
  assert.equal(await recovered.compareAndSwap('R','stale',state(1)),null,'stale writers remain fenced');
 }finally{storage.db.close();}
});
test('identical durable metadata does not incur another SQLite row write',()=>{
 const storage=fixture();try{const store=createSqliteRoomStore(storage,{roomId:'R'});store.setMeta('account-projection:a',{xp:100});storage.writes.length=0;
  store.setMeta('account-projection:a',{xp:100});assert.equal(storage.writes.length,0);assert.deepEqual(store.getMeta('account-projection:a'),{xp:100});
  store.setMeta('account-projection:a',{xp:101});assert.equal(storage.writes.length,1);assert.equal(store.getMeta('account-projection:a').xp,101);
 }finally{storage.db.close();}
});
test('a newer clock checkpoint during projection waits for the next bounded export instead of spinning',async()=>{
 const storage=fixture();let now=0;try{
  const store=createSqliteRoomStore(storage,{roomId:'R',now:()=>now,projectionMs:30000});let tag=await store.compareAndSwap('R',null,state(0));now=30001;
  const captured=(await store.read('R')).value;tag=await store.compareAndSwap('R',tag,state(1));store.projected(captured.epoch,captured);
  assert.equal(store.pendingProjection().epoch,1);assert.equal(store.pendingProjection().due,now+30000);
  const next=(await store.read('R')).value;await store.compareAndSwap('R',tag,state(2,{claims:[['a',{eventId:'new-closure'}]]}));store.projected(next.epoch,next);
  assert(store.pendingProjection().due<=now,'new clinical accounting effects remain due immediately');
  const durable=createSqliteRoomStore(storage,{roomId:'R',now:()=>now});assert.equal(durable.pendingProjection().epoch,2);
 }finally{storage.db.close();}
});

test('remote projection completion coalesces newer durable clock work through the store contract',async()=>{
 const storage=fixture();let now=0;try{
  const store=createSqliteRoomStore(storage,{roomId:'R',now:()=>now,projectionMs:30000});let tag=await store.compareAndSwap('R',null,{...state(0),runtime:{...state(0).runtime,members:[]}});now=30001;
  let projections=0;
  const projection=createRoomProjection({store,roomId:'R',ownerToken:'synthetic',now:()=>now,authority:()=>null,backend:{},remote:{
   async readResident(){return {etag:'remote',value:{epoch:-1,authority:{kind:'room-do',id:'R'}}};},
   async projectResident(){projections++;tag=await store.compareAndSwap('R',tag,{...state(1),runtime:{...state(1).runtime,members:[]}});return 'projected';}
  }});
  await projection.flush();assert.equal(projections,1);assert.equal(store.pendingProjection().due,now+30000);
  await projection.flush();assert.equal(projections,1,'a due alarm must not immediately re-export ordinary clock progress');
 }finally{storage.db.close();}
});
test('a forced departure export ignores passive deadlines and does not require colleagues to stop the clock',async()=>{
 const storage=fixture();let now=0;try{
  const store=createSqliteRoomStore(storage,{roomId:'R',now:()=>now,projectionMs:30000});
  let tag=await store.compareAndSwap('R',null,{...state(0),runtime:{...state(0).runtime,members:[]}}),calls=0;
  const projection=createRoomProjection({store,roomId:'R',ownerToken:'synthetic',now:()=>now,authority:()=>null,backend:{},remote:{
   async readResident(){return {etag:'remote',value:{epoch:-1,authority:{kind:'room-do',id:'R'}}};},
   async projectResident(){calls++;tag=await store.compareAndSwap('R',tag,{...state(calls),runtime:{...state(calls).runtime,members:[]}});return 'projected';}
  }});
  const projected=await projection.flush({force:true,through:0});assert.equal(projected,0);
  assert(store.pendingProjection(),'ongoing colleague progress remains in its durable outbox');
  assert.equal(await projection.flush({force:true,through:0}),0);assert.equal(calls,1,'confirmed departure does not wait for global inactivity');
 }finally{storage.db.close();}
});

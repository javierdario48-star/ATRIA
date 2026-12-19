import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteGuardStore} from '../../../qa/v5/sqlite-guard-store.mjs';
import {createResidentGuardAuthority} from './resident-guard-authority.js';
import {createDurableGuardAuthority} from './durable-guard-authority.js';
import {clinicalContent as content} from './content.js';
import {createWorld} from '../app/world.js';
import {runtimeMetrics} from '../core/runtime-metrics.js';
import {createGuardPublication} from './guard-publication.js';

async function fixture(){
 const store=createSqliteGuardStore(':memory:');let clock=100000,failCommit=false;
 const guarded={...store,compareAndSwap:async(...args)=>{if(failCommit){failCommit=false;throw Error('disk unavailable');}return store.compareAndSwap(...args);}};
 const make=()=>createResidentGuardAuthority({roomId:'R',store:guarded,content,now:()=>clock});let a=make();
 await a.bootstrap({roomId:'R',caseId:'RESP-01',mode:'coop',actorId:'a',hostId:'a',members:[{id:'a',name:'A'},{id:'b',name:'B'}]});
 return {store,get a(){return a;},tick(ms){clock+=ms;},fail(){failCommit=true;},
  async restart(){await a.dispose();a=make();},
  call:(actorId='a',extra={})=>a.transact({roomId:'R',actorId,...extra}),
  async near(){const view=await a.observe({roomId:'R',actorId:'a'}),bed=content.beds.find(b=>b.id===view.clinical.shift.patients[0].bedId);
   const p=createWorld(content,{id:'nav',name:'N'}).navigation.center(...bed.approach);
   await this.call('a',{motion:[p.x,p.y],motionSequence:1});await this.call('b',{motion:[p.x,p.y],motionSequence:1});clock+=20000;await this.call();},
  async close(){await a.dispose();store.close();}};
}
test('spatial-only input reuses native validation and commits a motion receipt without projecting a clinical chart',async()=>{
 const f=await fixture();try{
  const scene=f.a.publicationRead(),a=scene.spatial.doctors[0];
  const result=await f.a.transact({roomId:'R',actorId:'a',motion:[a.x-32,a.y],motionSequence:1},{spatialOnly:true});
  assert(!Object.hasOwn(result,'clinical'));assert.deepEqual(result.motionReceipts,[['a',1]]);
  assert(result.spatial.doctors[0].target);await f.restart();
  assert.deepEqual((await f.a.observe({roomId:'R',actorId:'a'})).motionReceipts,[['a',1]]);
 }finally{await f.close();}
});
test('conversation spatial reads leave clinical effects, receipts and SQLite revision unchanged',async()=>{
 const f=await fixture();try{
  const before=await f.store.read('R');f.tick(250);
  const read=await f.a.observeSpatial({roomId:'R',actorId:'b'});
  assert.equal(read.spatialElapsedMs,250);assert(!Object.hasOwn(read,'clinical'));
  assert.deepEqual(await f.store.read('R'),before);
 }finally{await f.close();}
});
test('team conversation commits its native receipt without advancing physiology, and survives replay/restart',async()=>{
 const f=await fixture();try{
  const before=(await f.store.read('R')).value;f.tick(10000);
  const input={roomId:'R',actorId:'a',message:{id:'team-independent',text:'Vamos a recepción',channel:'team'}};
  const sent=await f.a.converse(input);assert.equal(sent.acknowledgements[0].status,'received');
  const after=await f.store.read('R');
  assert.equal(after.value.runtime.lastWallMs,before.runtime.lastWallMs);
  assert.deepEqual(after.value.runtime.shift,before.runtime.shift);
  assert.deepEqual(after.value.runtime.session,before.runtime.session);
  assert.equal(sent.conversation.team.length,1);
  await f.restart();assert.deepEqual((await f.a.converse(input)).acknowledgements,sent.acknowledgements);
  assert.equal((await f.store.read('R')).etag,after.etag,'replayed conversation does not write SQLite again');
  await assert.rejects(f.a.converse({...input,actorId:'intruder'}),/not a clinical member/);
  f.fail();await assert.rejects(f.a.converse({...input,message:{...input.message,id:'not-committed'}}),/disk unavailable/);
  assert.equal((await f.a.observe({roomId:'R',actorId:'b'})).clinical.communication.team.length,1);
 }finally{await f.close();}
});
test('resident authority stays constructed once during normal reads, motion and commands',async()=>{
 runtimeMetrics.enable();runtimeMetrics.reset();const f=await fixture();try{
  for(let i=0;i<25;i++){f.tick(1000);await f.call();await f.a.observe({roomId:'R',actorId:'b'});}
  assert.equal(runtimeMetrics.read().counts['runtime.constructions'],1);
 }finally{runtimeMetrics.enable(false);await f.close();}
});
test('the final native alarm publishes the terminal turn before the resident stops scheduling',async()=>{
 const f=await fixture();try{
  // Advance the real native runtime normally; no checkpoint or clinical
  // effect is injected. A preceding delivery intentionally falls inside the
  // last passive interval, matching the deployed four-socket reproduction.
  for(let second=0;second<1420;second+=20){f.tick(20000);await f.call();}
  f.tick(19500);await f.call();
  const before=await f.a.observe({roomId:'R',actorId:'a'});assert.equal(before.clinical.shift.elapsedSeconds,1439.5);
  let at=0;const publication=createGuardPublication({now:()=>at});publication.plan(f.a.publicationRead());
  f.tick(500);at=500;await f.a.tick();
  assert.equal(f.a.inspect().running,false,'the native end stops future simulation alarms');
  const after=await f.a.observe({roomId:'R',actorId:'b'});assert(after.clinical.shift.ended);
  assert(publication.plan(f.a.publicationRead()).clinical,'this final alarm must broadcast without a client poll');
 }finally{await f.close();}
});
test('concurrent clinical inputs serialize and retries preserve one study across resident restart',async()=>{
 const f=await fixture();try{await f.near();
  const cmd={id:'study',text:'Enfermera hemograma',targetPatientUid:'R:patient'};
  const results=await Promise.all([f.call('a',{commands:[cmd]}),f.call('b',{commands:[{id:'monitor',text:'Enfermera monitor'}]}),f.call('a',{commands:[cmd]})]);
  assert(results.every(r=>r.acknowledgements.length===1));
  await f.restart();f.tick(5000);const recovered=await f.call('a',{commands:[cmd]});
  assert.equal(recovered.clinical.patient.orders.filter(o=>/hemograma/i.test(o.label)).length,1);
  assert.equal(recovered.clinical.messages.filter(m=>m.id==='player:a:study').length,1);
  assert.equal(recovered.acknowledgements[0].commandId,'study');
 }finally{await f.close();}
});
test('failed SQLite commit publishes no ACK and discards speculative clinical memory',async()=>{
 const f=await fixture();try{await f.near();f.fail();
  await assert.rejects(f.call('a',{commands:[{id:'retry',text:'Hola'}]}),/disk unavailable/);
  const before=await f.a.observe({roomId:'R',actorId:'a'});assert(!before.clinical.room.transcript.some(r=>r.id==='retry'));
  const retry=await f.call('a',{commands:[{id:'retry',text:'Hola'}]});
  assert.equal(retry.clinical.room.transcript.filter(r=>r.id==='retry').length,1);
 }finally{await f.close();}
});
test('disconnect recovery preserves the existing thirty second grace and no offline clinical debt',async()=>{
 const f=await fixture();try{f.tick(600000);await f.restart();const result=await f.call();
  assert.equal(result.clinical.shift.elapsedSeconds,30);assert.equal(result.recovering,false);
  await f.restart();f.tick(1000);const next=await f.call();assert.equal(next.clinical.shift.elapsedSeconds,31);
 }finally{await f.close();}
});
test('legacy authority cannot write a resident checkpoint, and intruders cannot read it',async()=>{
 const f=await fixture();try{
  const legacy=createDurableGuardAuthority({store:f.store,content});
  await assert.rejects(legacy.transact({roomId:'R',actorId:'a'}),e=>e.code==='fenced');
  await assert.rejects(f.a.observe({roomId:'R',actorId:'intruder'}),e=>e.code==='forbidden');
 }finally{await f.close();}
});
test('an existing socket resumes after a long background pause without adding offline clinical time',async()=>{
 const f=await fixture();try{
  f.tick(30000);await f.a.tick();f.tick(600000);await f.a.contact('a');
  f.tick(1000);await f.a.tick();const view=await f.a.observe({roomId:'R',actorId:'a'});
  assert.equal(view.clinical.shift.elapsedSeconds,31);assert.equal(view.recovering,false);
 }finally{await f.close();}
});

test('controller fencing during asynchronous native work prevents effects and permits an idempotent retry',async()=>{
 const f=await fixture();try{await f.near();
  await assert.rejects(f.call('a',{commands:[{id:'fenced-at-commit',text:'Hola'}],beforeCommit(){throw Object.assign(Error('controller changed'),{code:'forbidden'});}}),/controller changed/);
  const before=await f.a.observe({roomId:'R',actorId:'a'});
  assert(!before.clinical.room.transcript.some(r=>r.id==='fenced-at-commit'));
  const retry=await f.call('a',{commands:[{id:'fenced-at-commit',text:'Hola'}]});
  assert.equal(retry.clinical.room.transcript.filter(r=>r.id==='fenced-at-commit').length,1);
 }finally{await f.close();}
});

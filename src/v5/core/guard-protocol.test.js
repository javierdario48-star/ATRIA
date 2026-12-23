import test from 'node:test';
import assert from 'node:assert/strict';
import {immutableReadModel} from './immutable-read-model.js';
import {createGuardViewStream,createGuardViewReceiver,parseGuardRequest,guardRequest,guardFailureFrame,readModelDelta,applyReadModelDelta} from './guard-protocol.js';
test('provider failures retain messages; only proven bad protocol is a definitive invalid input',()=>{
 assert.equal(guardFailureFrame('R','one',Object.assign(Error('provider unavailable'),{status:503})).code,'unavailable');
 assert.equal(guardFailureFrame('R','one',Error('transport failed')).retryable,true);
 assert.throws(()=>parseGuardRequest('{','R'),error=>error.code==='invalid');
 assert.equal(guardFailureFrame('R','one',{code:'invalid'}).retryable,false);
});
test('state stream appends clinical events and receipts without retransmitting the room transcript',()=>{
 const stream=createGuardViewStream('R'),receiver=createGuardViewReceiver('R');
 const old={epoch:1,clinical:{patient:{uid:'P'},room:{events:Array.from({length:1000},(_,n)=>({id:n,text:'Existing clinical event'}))}}};
 receiver.accept(stream.encode(old));
 const next=structuredClone(old);next.epoch++;next.clinical.room.events.push({id:1000,text:'Dose confirmed'});
 const frame=stream.encode(next,'request');assert.equal(frame.kind,'delta');
 assert(JSON.stringify(frame).length<JSON.stringify(next).length*.01);
 const before=receiver.read(),value=receiver.accept(frame);assert.deepEqual(value,next);
 assert.equal(value.clinical.patient,before.clinical.patient);assert(Object.isFrozen(value));
});
test('spatial publication reuses its normalized clinical projection without traversing the source again',()=>{
 let reads=0;const clinical={};Object.defineProperty(clinical,'patient',{enumerable:true,get(){reads++;return {uid:'P',history:Array.from({length:2000},(_,id)=>({id,text:'Prior clinical history'}))};}});
 const stream=createGuardViewStream('R');stream.encode({epoch:1,clinical,spatial:{doctors:[{id:'D',x:1}]}});
 const prior=stream.read();reads=0;
 const packet=stream.encode({...prior,spatial:{doctors:[{id:'D',x:2}]}});
 assert.equal(reads,0);assert.equal(stream.read().clinical,prior.clinical);assert.equal(packet.kind,'delta');
 assert(!JSON.stringify(packet).includes('Prior clinical history'));
});
test('missing delta bases require resynchronization and fresh state replaces a prior connection sequence',()=>{
 const receiver=createGuardViewReceiver('R'),stream=createGuardViewStream('R');receiver.accept(stream.encode({a:1}));
 const stale=stream.encode({a:2});stale.base=0;assert.throws(()=>receiver.accept(stale),/base/);
 const fresh=createGuardViewStream('R');receiver.accept(fresh.encode({a:3}));assert.deepEqual(receiver.read(),{a:3});
});
test('deltas handle deletions, shorter arrays, null and newly admitted patients without mutating old views',()=>{
 const old=immutableReadModel({a:[{uid:'A'},{uid:'B'}],b:1}),next=immutableReadModel({a:[{uid:'C'}],c:null});
 assert.deepEqual(applyReadModelDelta(old,readModelDelta(old,next)),next);assert.equal(old.a.length,2);
 assert.throws(()=>applyReadModelDelta(old,[{path:['__proto__','polluted'],value:1}]));
});
test('version, room identity, input size and command action are validated before dispatch',()=>{
 const raw=JSON.stringify(guardRequest({roomId:'R',id:'one',action:'sync',body:{commands:[]}}));assert.equal(parseGuardRequest(raw,'R').id,'one');
 assert.throws(()=>parseGuardRequest(raw,'other'));assert.throws(()=>parseGuardRequest(raw.replace('"v":1','"v":2'),'R'));
 assert.throws(()=>parseGuardRequest(' '.repeat(16001),'R'));assert.throws(()=>guardRequest({roomId:'R',id:'one',action:'execute-js'}));
});

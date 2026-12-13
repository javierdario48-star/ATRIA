import test from 'node:test';
import assert from 'node:assert/strict';
import {connectionContacts,connectedElapsed,nextConnectionClock,connectionView} from './guard-connection-clock.js';
const record=(anchor=100000,contacts=[['host',anchor]],participantIds=['host','peer'])=>({
 runtime:{lastWallMs:anchor,members:[{id:'host'},{id:'peer'}],turn:{participantIds}},connectionClock:{version:1,contacts}
});
test('only verified participating doctors keep the room clock running; grace is a union, not a sum',()=>{
 const r=record(100000,[['host',80000],['peer',100000]]);
 assert.deepEqual(connectedElapsed(r,110000),{activeElapsedMs:10000});
 assert.deepEqual(connectedElapsed(r,500000),{activeElapsedMs:30000});
 const v=connectionView(r,125000);
 assert.deepEqual(v.doctors,[{id:'host',status:'disconnected'},{id:'peer',status:'connected'}]);
 assert.equal(connectionView(r,131000).allDisconnected,true);
});
test('late/retired/future/foreign contacts cannot extend a guard or its grace',()=>{
 const r=record(100000,[['host',100000],['peer',200000],['intruder',100000]],['peer']);
 assert.equal(connectionContacts(r).size,0);
 assert.equal(connectedElapsed(r,500000).activeElapsedMs,0);
 assert.deepEqual(nextConnectionClock(r,{...r.runtime,lastWallMs:500000},'host',500000),{version:1,contacts:[]});
 assert.deepEqual(nextConnectionClock(r,{...r.runtime,lastWallMs:500000},'peer',500000),{version:1,contacts:[['peer',500000]]});
});
test('migration without presence data drops only unverified wall-clock debt and room isolation is preserved',()=>{
 const a=record(),b=record();delete a.connectionClock;
 assert.deepEqual(connectedElapsed(a,900000),{activeElapsedMs:0,discardLegacyDebt:true});
 assert.equal(connectedElapsed(b,900000).activeElapsedMs,30000);
 const updated=nextConnectionClock(a,{...a.runtime,lastWallMs:900000},'peer',900000);
 assert.deepEqual(updated.contacts,[['peer',900000]]);
 assert.deepEqual(b.connectionClock.contacts,[['host',100000]]);
});

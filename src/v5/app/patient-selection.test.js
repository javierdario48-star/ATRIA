import test from 'node:test';
import assert from 'node:assert/strict';
import {createDirectPatientSelection,directPatientIntent,resolveClinicalMessageTarget} from './patient-selection.js';

const state=(focus='B1',owner1='doctorA',owner2='doctorA',mode='competitive')=>({
 patient:{uid:focus},shift:{mode,ended:false,confirmedFocusPatientUid:focus,patients:[
  {uid:'B1',ownerId:owner1},{uid:'B2',ownerId:owner2},
 ]},
});
test('explicitly tapped own bedside wins even beside another owned bed',()=>{
 const s=state('B1');
 assert.equal(directPatientIntent(s,'B1','doctorA'),'selected');
 assert.equal(directPatientIntent(s,'B2','doctorA'),'claim');
 const switched=state('B2');
 assert.equal(directPatientIntent(switched,'B2','doctorA'),'selected');
 assert.equal(directPatientIntent(switched,'B1','doctorA'),'claim');
 assert.equal(s.shift.patients[0].ownerId,'doctorA','selection never transfers ownership');
});
test('unassigned bedside must receive server confirmation before conversation focus',()=>{
 const s=state('B1',null,'doctorA');
 assert.equal(directPatientIntent(s,'B1','doctorA'),'claim');
 assert.equal(directPatientIntent(state('B1','doctorA'),'B1','doctorA'),'selected');
});
test('rival-owned, unavailable and ended patients are not selectable',()=>{
 const s=state('B1','doctorB','doctorA');
 assert.equal(directPatientIntent(s,'B1','doctorA'),'occupied');
 assert.equal(directPatientIntent(s,'B2','doctorB'),'occupied');
 s.shift.patients[1].closed=true;
 assert.equal(directPatientIntent(s,'B2','doctorA'),'unavailable');
 s.shift.ended=true;
 assert.equal(directPatientIntent(s,'B1','doctorB'),'unavailable');
 assert.equal(directPatientIntent(s,'bogus','doctorA'),'unavailable');
});
test('cooperative bedside focus is independent of competitive ownership',()=>{
 assert.equal(directPatientIntent(state('B1',null,null,'coop'),'B1','doctorB'),'selected');
 assert.equal(directPatientIntent(state('B1',null,null,'coop'),'B2','doctorB'),'claim');
});

test('direct selection resolves only from authenticated patient focus',()=>{
 const selection=createDirectPatientSelection();
 assert.equal(selection.begin('B2','patient'),true);
 assert.equal(selection.observe(state('B1','doctorA',null),'doctorA'),null);
 assert.deepEqual(selection.status(),{uid:'B2',kind:'patient'});
 assert.deepEqual(selection.observe(state('B2','doctorA','doctorA'),'doctorA'),
  {status:'selected',uid:'B2',kind:'patient'});
 assert.equal(selection.observe(state('B2','doctorA','doctorA'),'doctorA'),null,
  'replayed server snapshots cannot reopen the wheel');
});
test('a rival claim or canceled interaction never switches direct focus',()=>{
 const selection=createDirectPatientSelection();
 selection.begin('B2','monitor');
 assert.deepEqual(selection.observe(state('B1','doctorA','doctorB'),'doctorA'),
  {status:'occupied',uid:'B2',kind:'monitor'});
 assert.equal(selection.status(),null);
 selection.begin('B1','patient');selection.cancel();
 assert.equal(selection.observe(state('B1'),'doctorA'),null);
});
test('new explicit tap replaces old pending selection, without implicit claim',()=>{
 const selection=createDirectPatientSelection();
 selection.begin('B1','patient');
 selection.begin('B2','monitor');
 assert.deepEqual(selection.observe(state('B2'),'doctorA'),
  {status:'selected',uid:'B2',kind:'monitor'});
 assert.equal(selection.begin('', 'patient'),false);
 assert.equal(selection.begin('B1','invalid'),false);
 assert.equal(selection.status(),null);
});

test('outgoing competitive messages choose the explicitly focused owned patient, not another physician view',()=>{
 const clinical={...state('B1','doctorB','doctorA'),competition:{mode:'competitive'}};
 assert.equal(resolveClinicalMessageTarget({clinical,focusedUid:'B2',actorId:'doctorA',durable:true}),'B2');
 assert.equal(resolveClinicalMessageTarget({clinical,explicitUid:'B2',focusedUid:'B1',actorId:'doctorA',durable:true}),'B2');
 assert.equal(resolveClinicalMessageTarget({clinical,focusedUid:'B1',actorId:'doctorA',durable:true}),null);
 assert.equal(resolveClinicalMessageTarget({clinical,actorId:'doctorA',durable:true}),null,
  'a global rival snapshot must never become the default clinical destination');
});
test('cooperative and local messages retain their existing context resolution',()=>{
 const coop=state('B1',null,null,'coop');
 assert.equal(resolveClinicalMessageTarget({clinical:coop,durable:true}), 'B1');
 assert.equal(resolveClinicalMessageTarget({clinical:coop,explicitUid:'B2',durable:true}), 'B2');
 assert.equal(resolveClinicalMessageTarget({clinical:coop,focusedUid:'B2',durable:false}), 'B2');
 assert.equal(resolveClinicalMessageTarget({clinical:coop,durable:false}), null);
});

test('the first competitive bedside message binds to the one reachable unassigned patient',()=>{
 const clinical={...state('B1','doctorB',null),competition:{mode:'competitive'}};
 const bind=(nearbyUids,extra={})=>resolveClinicalMessageTarget({clinical,actorId:'doctorA',durable:true,nearbyUids,...extra});
 assert.equal(bind(['B2']),'B2');
 assert.equal(bind(['B1','B2']),null);
 assert.equal(bind(['B2'],{explicitUid:'B1'}),null,'an explicit rejected target cannot fall through to a different patient');
 assert.equal(bind([]),null);
});

test('authorized cooperative patient projection opens immediately without an ownership round trip',()=>{
 const s=state('B1',null,null,'coop');
 s.shift.confirmedFocusPatientUid=null;
 assert.equal(directPatientIntent(s,'B1','doctorA'),'selected');
 s.shift.confirmedFocusPatientUid='B2';
 assert.equal(directPatientIntent(s,'B1','doctorA'),'selected');
 s.shift.confirmedFocusPatientUid='B1';
 assert.equal(directPatientIntent(s,'B1','doctorA'),'selected');
});

test('physical bedside, not a stale chart, determines the clinical target of free speech',()=>{
 const coop=state('B1',null,null,'coop');
 const bind=(nearbyUids,extra={})=>resolveClinicalMessageTarget({clinical:coop,actorId:'doctorA',durable:true,nearbyUids,...extra});
 assert.equal(bind([],{focusedUid:'B1'}),null);
 assert.equal(bind(['B2'],{focusedUid:'B1'}),'B2');
 assert.equal(bind(['B2'],{explicitUid:'B1'}),null);
 assert.equal(bind(['B1','B2']),null);
 assert.equal(bind(['B1','B2'],{focusedUid:'B2'}),'B2');
 coop.shift.patients[1].closed=true;
 assert.equal(bind(['B2']),null);
 assert.equal(resolveClinicalMessageTarget({clinical:coop,nearbyUids:['B1'],durable:false}),'B1');
 coop.shift.ended=true;assert.equal(bind(['B1']),null);
});

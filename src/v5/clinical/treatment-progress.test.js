import test from 'node:test';
import assert from 'node:assert/strict';
import {treatmentProgress,progressCaption} from './treatment-progress.js';
test('preparation, procedure and real delivery progress share one read-only projection',()=>{
 const p={uid:'P',pendingTreatments:[{id:'alteplase',label:'Alteplasa',patientUid:'P',sourceEventId:'A',status:'preparing',startedAtRealSecond:10,readyAtRealSecond:16}],administrationLog:[]};
 const clock={clinicalMinute:13,nativeMinute:2};
 assert.equal(treatmentProgress(p,clock)[0].fraction,.5);
 assert.match(progressCaption(treatmentProgress(p,clock)[0]),/50 %.*3 s/);
 Object.assign(p.pendingTreatments[0],{status:'administering',startedAtNativeMinute:2,readyAtNativeMinute:63});
 p.administrationLog.push({id:'alteplase',label:'Alteplasa',patientUid:'P',sourceEventId:'A',status:'administering',deliveryFraction:.1,administeredAtNativeMinute:2,regimen:{bolusMinutes:1,infusionMinutes:60}});
 const before=structuredClone(p),rows=treatmentProgress(p,{clinicalMinute:900,nativeMinute:3});
 assert.equal(rows.length,1);assert.equal(rows[0].fraction,.1);assert.equal(rows[0].remaining,60);assert.equal(rows[0].unit,'clinical-min');
 assert.deepEqual(p,before);assert.match(progressCaption(rows[0]),/10 %.*60 min clín/);
 p.pendingTreatments=[];p.administrationLog[0].status='completed';assert.deepEqual(treatmentProgress(p,clock),[]);
});
test('queue shows no fake countdown, excludes wrong UID and terminal patients',()=>{
 const p={uid:'P'},clock={clinicalMinute:1,nativeMinute:1},queued=[{eventId:'A',patientUid:'P',intent:{id:'iv'}},{eventId:'B',patientUid:'X',intent:{id:'other'}}];
 const rows=treatmentProgress(p,clock,{queued});assert.equal(rows.length,1);assert.equal(rows[0].fraction,null);assert.equal(rows[0].remaining,null);
 p.caseEnded=true;assert.deepEqual(treatmentProgress(p,clock,{queued}),[]);
});

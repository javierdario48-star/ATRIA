import test from 'node:test';
import assert from 'node:assert/strict';
import {createServerClinicalContent} from './content.js';
import {R10U_PILOT_RELEASE} from '../content/clinical-release.js';
import {createGuardSession} from '../clinical/guard-session.js';
import {patientStudyEvidence,projectStudyEvidence} from '../clinical/study-evidence.js';
import {createStudyService} from '../clinical/studies.js';

const content=createServerClinicalContent({release:R10U_PILOT_RELEASE});
const c=content.cases.find(x=>x.id==='RESP-01');
const uid='r10u-study-patient';
const start=()=>createGuardSession({roomId:'r10u-studies',mode:'solo',actorId:'a',actorName:'A',patient:{uid,caseId:c.id},content,resolveContext:()=>({patientUid:uid,focusedNpc:'nurse'})});
test('R10U RESP-01 uses all 21 authored studies and two explicit groups',()=>{
 assert.equal(c.studies.length,21);
 assert.equal(Object.keys(c.studyOrderGroups).length,2);
 const ids=new Set(c.studies.map(s=>s.id));assert.equal(ids.size,21);
 const parent='g_resp01_renal',children=c.studyPanelCoverage[parent];
 assert.equal(projectStudyEvidence(c,[children[0]]).has(parent),false);
 assert.equal(projectStudyEvidence(c,children).has(parent),true);
});
test('R10U actual session: renal and ionogram independent, gas panel expands, patient and receipt preserved',async()=>{
 const s=start();let n=0;const send=text=>s.post({id:'s'+(++n),text});
 try{
  const a=await send('/estudio función renal');
  assert.equal(a.clinical?.[0]?.status,'pending');
  s.advance(10);await s.flush();
  let p=s.read().patient;
  assert.equal(p.orders.length,1);
  assert.equal(p.orders[0].id,'g_r9_resp_01_renal');
  assert.match(p.orders[0].result,/creatinina 0,8/);
  assert(!/sodio/i.test(p.orders[0].result));
  assert.equal(patientStudyEvidence(p,'done',c).has('g_resp01_renal'),false);
  const b=await send('/estudio g_resp01_renal');
  assert.equal(b.clinical?.length,1);
  s.advance(10);await s.flush();
  p=s.read().patient;
  assert.equal(p.orders.length,2);
  assert.equal(p.orders[1].id,'g_r9_resp_01_ionograma');
  assert(!/creatinina/i.test(p.orders[1].result));
  assert(patientStudyEvidence(p,'done',c).has('g_resp01_renal'));
  const batch=await send('/estudio gasometría y lactato');
  assert.equal(batch.clinical?.length,2);
  s.advance(15);await s.flush();
  p=s.read().patient;
  assert.equal(p.orders.length,4);
  assert(p.orders.every(o=>o.patientUid===uid&&o.status==='done'&&o.sourceEventId&&Number.isFinite(o.sampledAtNativeMinute)));
  assert.equal(new Set(p.orders.map(o=>o.sourceEventId)).size,4);
  assert(!p.orders.some(o=>o.id==='g_v2_routine_resp_01_gas_lactate'||o.id==='g_resp01_renal'));
  assert(!/lactato/i.test(p.orders.find(o=>o.id==='g_resp01_v2_gas').result));
  assert(patientStudyEvidence(p,'done',c).has('g_v2_routine_resp_01_gas_lactate'));
 }finally{s.dispose();}
});
test('R10U actual session: compound nurse order yields distinct studies and supplemental basal glucose is not pathological evidence',async()=>{
 const s=start();
 try{
  const a=await s.post({id:'multi',text:'Enfermera, hemograma, función renal e ionograma'});
  assert.equal(a.clinical?.length,3,JSON.stringify(a));
  s.advance(15);await s.flush();
  const p=s.read().patient;
  assert.deepEqual(new Set(p.orders.map(o=>o.id)),new Set(['g_resp01_cbc','g_r9_resp_01_renal','g_r9_resp_01_ionograma']));
  assert(p.orders.every(o=>o.status==='done'));
  const b=await s.post({id:'foreign',text:'/estudio glucemia'});
  assert.equal(b.clinical?.[0]?.status,'pending');s.advance(120);await s.flush();
  const current=s.read().patient,foreign=current.orders.find(o=>o.id==='glucemia');
  assert(foreign);assert.equal(foreign.status,'done');assert.equal(foreign.patientUid,uid);
  assert.match(foreign.result,/Glucemia 105 mg\/dL/);assert.match(foreign.result,/sin cinética seriada modelada/);
  assert.equal(foreign.nonDiagnostic,true);assert(!patientStudyEvidence(current,'done',c).has(foreign.id));
  assert.equal(s.read().progress.penalties.length,0);
 }finally{s.dispose();}
});
test('R10U native study owner rejects direct fake panel and does not borrow a foreign receipt',()=>{
 const svc=createStudyService(content.cases),p={uid,caseId:c.id,orders:[]};
 const a=svc.request(p,{id:'g_resp01_renal',eventId:'raw',actorId:'a',atMinute:0});
 assert.equal(a.status,'rejected');assert.equal(p.orders.length,0);
 const children=c.studyPanelCoverage.g_resp01_renal;
 p.orders=[{patientUid:'other',id:children[0],status:'done',result:'foreign',sourceEventId:'foreign'},{patientUid:uid,id:children[1],status:'done',result:'native',sourceEventId:'own'}];
 assert.equal(patientStudyEvidence(p,'done',c).has('g_resp01_renal'),false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createServerClinicalContent} from './content.js';
import {R10U_STAGING_RELEASE} from '../content/clinical-release.js';
import {createGuardSession} from '../clinical/guard-session.js';
import {patientStudyEvidence,patientStudyOrders} from '../clinical/study-evidence.js';
import {createStudyService} from '../clinical/studies.js';
const content=createServerClinicalContent({release:R10U_STAGING_RELEASE});
const uid='r10u-acq';
const create=(caseId)=>createGuardSession({roomId:'r10u-acquisition-'+caseId,mode:'solo',actorId:'a',actorName:'A',patient:{uid,caseId},content,resolveContext:()=>({patientUid:uid,focusedNpc:'nurse'})});
test('R10U new admission: a baseline radiograph is not a new serial control',async()=>{
 const s=create('VARIX-001');
 try{
  const a=await s.post({id:'cxr1',text:'/estudio g_v2_cxr_varix_001'});
  assert.equal(a.clinical?.[0]?.status,'pending');s.advance(15);await s.flush();
  const p=s.read().patient;assert.equal(p.orders[0].status,'done');assert.equal(p.orders[0].visual.asset,'cxr-normal-v1');
  const b=await s.post({id:'cxr2',text:'/estudio g_v2_cxr_varix_001'});
  assert.equal(b.clinical?.[0]?.status,'pending');s.advance(120);await s.flush();
  const current=s.read().patient,q=current.orders,c=content.cases.find(c=>c.id==='VARIX-001');
  assert.equal(q[1].status,'done');assert.equal(q[1].resultSource,'control-reference');assert.equal(q[1].nonDiagnostic,true);
  assert.match(q[1].result,/Resultado actual no modelado/);assert.ok(q[1].result.endsWith(p.orders[0].result));assert.equal(q[1].visual,undefined);
  assert(!patientStudyOrders(current,'done',c).includes(q[1]));
  assert.deepEqual(q[0],p.orders[0]);
 }finally{s.dispose();}
});
test('R10U aspiration and aortic leak prevent a misleading normal baseline',()=>{
 const svc=createStudyService(content.cases);
 for(const [caseId,id,episode] of [['NEUR-01','g_v2_cxr_neur_01','neur01_aspiration'],['CARD-08','g_v2_cxr_card_08','card08-aortic-leak']]){
  const p={uid,caseId,orders:[],policyState:{complications:[{id:episode,status:'incipient',onsetAt:5}]}};
  const a=svc.request(p,{id,eventId:caseId+'-1',actorId:'a',atMinute:6,atNativeMinute:6});
  assert.equal(a.status,'pending');svc.advance(p,180,180);
  const order=p.orders[0],c=content.cases.find(c=>c.id===caseId);
  assert.equal(order.status,'done');assert.equal(order.nonDiagnostic,true);assert.equal(order.resultSource,'control-reference');
  assert.match(order.result,/Resultado actual no modelado/);assert.match(order.result,/no acredita el estado actual/);
  assert.equal(order.visual,undefined);assert(!patientStudyEvidence(p,'done',c).has(id));
 }
});
test('R10U pleural acquisition reads only patient-bound confirmed procedure receipts and preserves each specimen',()=>{
 // Service-level receipt contract fixture, not a simulated clinical pass.
 const svc=createStudyService(content.cases),caseId='RESP-07',id='g_resp07_cxr';
 const p={uid,caseId,orders:[],treatments:[],liveVitals:{sys:100},policyState:{complications:[]}};
 const request=(eventId,m)=>svc.request(p,{id,eventId,actorId:'a',atMinute:m,atNativeMinute:m});
 const receipt=(id,eventId,m,patientUid=uid)=>({id,sourceEventId:eventId,patientUid,kind:'procedure.performed',route:'procedure',completionStatus:'completed',administeredAtNativeMinute:m,completedAtNativeMinute:m});
 assert.equal(request('baseline',0).status,'pending');
 p.treatments.push(receipt('chest_drainage','foreign',1,'another-patient'));
 svc.advance(p,15);
 assert.equal(request('foreign-drain',16).status,'pending');
 assert.equal(p.orders[1].acquisitionPhase,'baseline');
 p.treatments.push(receipt('needle_decompression','bridge',17));
 assert.equal(request('bridge-cxr',18).status,'pending');assert.equal(p.orders[2].acquisitionPhase,'bridge');
 p.treatments.push(receipt('chest_drainage','drain',19));
 assert.equal(request('early-cxr',20).status,'pending');assert.equal(p.orders[3].acquisitionPhase,'drain-early');
 assert.equal(request('response-cxr',22).status,'pending');assert.equal(p.orders[4].acquisitionPhase,'drain-response');
 p.policyState.complications.push({id:'resp07_recurrent_tension',status:'active',onsetAt:23});
 assert.equal(request('recurrent-cxr',24).status,'pending');assert.equal(p.orders[5].acquisitionPhase,'drain-persistent');
 assert.match(p.orders[0].result,/neumotórax derecho extenso/);assert.match(p.orders[4].result,/reexpansión pulmonar parcial/);
 assert(p.orders.every(o=>o.patientUid===uid&&!o.visual));
});
for(const c of content.cases.filter(c=>c.clinicalRevision==='v2-candidate')){
 test('R10U actual native hemogram acquisition '+c.id,async()=>{
  const s=create(c.id);
  try{
   const expected=c.studies.find(x=>x.protocolKey==='cbc');
   assert(expected,'R10U authored CBC absent '+c.id);
   const a=await s.post({id:'cbc',text:'/estudio hemograma'});
   assert.equal(a.clinical?.[0]?.status,'pending');
   s.advance(Math.max(15,expected.delay+1));await s.flush();
   const orders=s.read().patient.orders;
   assert.equal(orders.length,1);assert.equal(orders[0].id,expected.id);assert.equal(orders[0].status,'done');
   assert.equal(orders[0].result,expected.result);assert.equal(orders[0].patientUid,uid);
  }finally{s.dispose();}
 });
}

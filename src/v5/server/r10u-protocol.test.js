import test from 'node:test';
import assert from 'node:assert/strict';
import {createServerClinicalContent} from './content.js';
import {R10U_STAGING_RELEASE} from '../content/clinical-release.js';
import {patientStudyEvidence,patientStudyOrders} from '../clinical/study-evidence.js';
import {createStudyService} from '../clinical/studies.js';
import {studyOrderVocabulary} from '../clinical/study-order-vocabulary.js';
import {createGuardSession} from '../clinical/guard-session.js';
import {R10U_PROTOCOLS} from '../clinical/r10u-universal-protocols.js';
const content=createServerClinicalContent({release:R10U_STAGING_RELEASE});
const svc=createStudyService(content.cases);
test('R10U shared catalog carries 28 protocols but never fabricates patient results',()=>{
 assert.equal(R10U_PROTOCOLS.length,28);assert(R10U_PROTOCOLS.every(s=>!Object.hasOwn(s,'result')));
 for(const c of content.cases.filter(c=>c.r10uStudyRevision)){
  const vocab=studyOrderVocabulary(svc.catalog(),c.studies);
  for(const protocol of R10U_PROTOCOLS){
   const expected=c.studies.find(s=>s.protocolKey===protocol.protocolKey)?.id??protocol.id;
   for(const alias of protocol.aliases)assert.equal(vocab.resolve(alias)?.study?.id,expected,c.id+' '+alias);
  }
 }
});
test('R10U unmodeled innocuous protocol completes as normal reference without pathological evidence',async()=>{
 const uid='unmodeled-protocol',s=createGuardSession({roomId:'r10u-unmodeled-protocol',mode:'solo',actorId:'a',actorName:'A',patient:{uid,caseId:'RESP-01'},content,resolveContext:()=>({patientUid:uid,focusedNpc:'nurse'})});
 try{
  const a=await s.post({id:'a',text:'/estudio ecocardiograma'});
  assert.equal(a.clinical?.[0]?.status,'pending');
  s.advance(180);await s.flush();
  const p=s.read().patient,order=p.orders[0],c=content.cases.find(c=>c.id==='RESP-01');
  assert.equal(order.id,'v2_protocol_echo');assert.equal(order.status,'done');
  assert.match(order.result,/sin hallazgos patológicos agudos ni alteraciones significativas/i);
  assert.equal(order.resultSource,'simulated-complementary');assert.equal(order.nonDiagnostic,true);
  assert.equal(order.visual,undefined);assert.equal(order.patientUid,uid);assert.equal(order.actorId,'a');
  assert(!patientStudyEvidence(p,'done',c).has(order.id));
  assert.equal(s.read().progress.penalties.length,0);
 }finally{s.dispose();}
});
test('R10U TEP troponin is independent of BNP, and qualified unmodeled assay is rejected',()=>{
 const c=content.cases.find(c=>c.id==='RESP-05'),v=studyOrderVocabulary(svc.catalog(),c.studies);
 assert.equal(v.resolve('troponina').study.id,'g_r9_resp_05_troponina');
 assert.equal(v.resolve('troponina I').error,'study-assay-unavailable');
 assert.equal(v.resolve('BNP').study.id,'g_r9_resp_05_bnp');
});
test('R10U stable repeat preserves the native value; unmodeled kinetics complete as reference only',()=>{
 const c=content.cases.find(c=>c.id==='RESP-01'),id=c.studies.find(s=>s.protocolKey==='cbc').id;
 const p={uid:'stable-control',caseId:c.id,orders:[],treatments:[],administrationLog:[],liveVitals:{hr:90,rr:20,sys:120,dia:80,spo2:96,temp:37},policyState:{complications:[]}};
 const request=(eventId,atMinute,atNativeMinute)=>svc.request(p,{id,eventId,actorId:'a',atMinute,atNativeMinute});
 assert.equal(request('baseline',0,0).status,'pending');svc.advance(p,15,2);
 assert.equal(request('stable',15,2).status,'pending');svc.advance(p,30,4);
 assert.equal(p.orders[0].result,p.orders[1].result);
 p.liveVitals.hr=105;
 assert.equal(request('unstable',30,4).status,'pending');svc.advance(p,60,8);
 p.liveVitals.hr=90;
 assert.equal(request('too-late',300,36).status,'pending');svc.advance(p,360,43);
 for(const order of p.orders.slice(2)){
  assert.equal(order.status,'done');assert.equal(order.nonDiagnostic,true);assert.equal(order.resultSource,'control-reference');
  assert.match(order.result,/Resultado actual no modelado/);assert.ok(order.result.endsWith(p.orders[0].result));
  assert(!patientStudyOrders(p,'done',c).includes(order));
 }
 assert.deepEqual(patientStudyOrders(p,'done',c),p.orders.slice(0,2));
});

test('R10U preserves the legacy renal panel phrase without swallowing isolated components',()=>{
 const c=content.cases.find(c=>c.id==='RESP-01'),v=studyOrderVocabulary(svc.catalog(),c.studies);
 for(const [phrase,id] of [['urea creatinina','g_resp01_renal'],['función renal','g_r9_resp_01_renal'],['ionograma','g_r9_resp_01_ionograma'],['urea','urea'],['creatinina','creatinina']])
  assert.equal(v.resolve(phrase)?.study?.id,id,phrase);
});
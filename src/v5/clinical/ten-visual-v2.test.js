import test from 'node:test';
import assert from 'node:assert/strict';
import {createServerClinicalContent} from '../server/content.js';
// This historical contract compares explicit certified V1 with staged revisions.
const clinicalContent=createServerClinicalContent({release:'certified'});
import {tenVisualV2Packs} from '../content/packs/ten-visual-v2-packs.js';
import {visualV2Packs} from '../content/packs/visual-v2-packs.js';
import {stageOfflineV2Packs} from '../content/packs/offline-v2-packs.js';
test('ten-candidate lab compiles exactly 55 IDs without touching eight or active V1',()=>{
 const v1=clinicalContent.cases,staged=stageOfflineV2Packs(v1.slice(0,25),v1.slice(25),tenVisualV2Packs);
 const cases=[...staged.baseCases,...staged.additionalCases];
 assert.equal(cases.length,55);assert.equal(new Set(cases.map(c=>c.id)).size,55);
 assert.equal(cases.filter(c=>c.visualStudies).length,10);
 assert.equal(visualV2Packs.flatMap(p=>p.cases).length,8);
 assert(v1.every(c=>!c.visualStudies));
 const pe=cases.find(c=>c.id==='RESP-05'),ptx=cases.find(c=>c.id==='RESP-07');
 assert.deepEqual(pe.clinicalPolicy.closure.destinations,['sala']);
 assert.equal(pe.visualStudies.studies.g_resp05_ctpa.asset,'ctpa-segmental-bilateral-pending');
 assert.deepEqual(ptx.clinicalPolicy.closure.requiredStudies,[]);
 assert(ptx.clinicalPolicy.doNotDelay.needle_decompression.includes('g_resp07_cxr'));
 assert.equal(ptx.visualStudies.studies.g_resp07_cxr.kind,'text');
});

import {createStudyService} from './studies.js';
import {studyEvidenceId,patientStudyEvidence} from './study-evidence.js';
test('V2 chest panel reports native chest component and reuses the same acquisition; no fabricated microbiology',()=>{
 const cases=clinicalContent.cases.map(c=>tenVisualV2Packs.flatMap(p=>p.cases).find(v=>v.id===c.id)||c);
 const c=cases.find(c=>c.id==='RESP-01'),s=createStudyService(cases);
 const p={uid:'resp01-audit',caseId:c.id,orders:[],liveVitals:c.vitals,baselineVitals:c.vitals};
 const order=(id,eventId)=>s.request(p,{id,eventId,actorId:'doctor',atMinute:1,atNativeMinute:1});
 assert.equal(order('peri_rx','panel').status,'pending');
 assert.match(p.orders[0].result,/Consolidación segmentaria basal derecha/);
 assert.match(p.orders[0].result,/abdominal no está modelada/);
 assert.equal(studyEvidenceId(c,p.orders[0].id),'g_resp01_cxr');
 assert.equal(order('g_resp01_cxr','native').sourceEventId,'panel');
 assert.equal(p.orders.length,1);
 const requested=order('g_resp02_cultures','foreign');assert.equal(requested.status,'pending');
 assert.equal(p.orders[1].status,'pending');assert.equal(p.orders[1].nonDiagnostic,true);
 assert.match(p.orders[1].result,/identificación y sensibilidad no modeladas/);
 assert.match(p.orders[1].result,/No acredita ausencia de infección/);
 assert.equal(order('g_resp02_cultures','foreign').sourceEventId,'foreign');
 assert.equal(p.orders.length,2);
 s.advance(p,100,100);
 assert.equal(p.orders[0].status,'done');
 assert.equal(p.orders[1].status,'done');
 assert(!patientStudyEvidence(p,'done',c).has('g_resp02_cultures'));
 assert(patientStudyEvidence(p,'done',c).has('g_resp01_cxr'));
});
test('V2 asthma gasometry panel never fabricates normality or a lactate',()=>{
 const cases=clinicalContent.cases.map(c=>tenVisualV2Packs.flatMap(p=>p.cases).find(v=>v.id===c.id)||c);
 const c=cases.find(c=>c.id==='RESP-04'),s=createStudyService(cases);
 const p={uid:'asthma-audit',caseId:c.id,orders:[],liveVitals:c.vitals,baselineVitals:c.vitals};
 assert.equal(s.request(p,{id:'gasometria',eventId:'panel',actorId:'doctor',atMinute:1,atNativeMinute:1}).status,'pending');
 assert.match(p.orders[0].result,/PaO2 51/);
 assert.match(p.orders[0].result,/no acredita un lactato/);
 assert.equal(studyEvidenceId(c,p.orders[0].id),'g_resp04_gas');
});

// Exercise the actual study service for every staged V2 case, including
// multiple independent orders, retries, and native case coverage.
test('all ten V2 candidates accept independent basal bioquímica and LDH without foreign evidence',()=>{
 const staged=tenVisualV2Packs.flatMap(p=>p.cases);assert.equal(staged.length,10);
 const service=createStudyService([...staged]);
 for(const c of staged){
  const p={uid:'baseline-'+c.id,caseId:c.id,orders:[],liveVitals:c.vitals,baselineVitals:c.vitals};
  const order=(id,eventId)=>service.request(p,{id,eventId,actorId:'doctor',atMinute:1,atNativeMinute:1});
  for(const id of ['hemograma','bioquimica','ldh'])assert.equal(order(id,c.id+':'+id).status,'pending',c.id+':'+id);
  assert.equal(p.orders.length,3);assert.equal(new Set(p.orders.map(o=>o.id)).size,3);
  assert.equal(order('ldh',c.id+':retry').sourceEventId,c.id+':ldh');assert.equal(p.orders.length,3);
  service.advance(p,150,150);assert(p.orders.every(o=>o.status==='done'));
  assert.match(p.orders.find(o=>o.id==='bioquimica').result,/creatinina/);
  assert.match(p.orders.find(o=>o.id==='ldh').result,/LDH sérica/);
  assert.equal(p.orders.find(o=>o.id==='ldh').nativeResult,false);
 }
});

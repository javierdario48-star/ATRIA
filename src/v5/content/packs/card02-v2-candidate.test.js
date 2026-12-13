import test from 'node:test';
import assert from 'node:assert/strict';
import {card02V2Candidate as c} from './card02-v2-candidate.js';
import {clinicalContent} from '../../server/content.js';
import {validateV2GraphStructure} from './v2-graph-schema.js';
import {validateClinicalGraph} from '../../clinical/clinical-graph-observer.js';
test('CARD-02 candidate preserves the native treatment/receiver contract and remains isolated',()=>{
 assert.equal(c.id,'CARD-02');
 assert.equal(c.clinicalRevision,'v2-candidate');
 assert.deepEqual(validateV2GraphStructure(c.clinicalGraph,c),[]);
 assert.deepEqual(validateClinicalGraph(c.clinicalGraph,c),[]);
 const original=clinicalContent.cases.find(x=>x.id===c.id);
 assert.notEqual(original.clinicalRevision,'v2-candidate');
 assert.deepEqual(c.clinicalPolicy.closure.consult,original.clinicalPolicy.closure.consult);
 assert.deepEqual(c.clinicalPolicy.closure.treatment,original.clinicalPolicy.closure.treatment);
 assert.deepEqual(c.clinicalPolicy.complications,original.clinicalPolicy.complications);
 assert.ok(c.studies.some(s=>s.id==='g_card02_ecg'&&/Descenso horizontal del ST/.test(s.result)));
});

import {R10U_PROTOCOLS,withUniversalStudyProtocols} from '../../clinical/r10u-universal-protocols.js';
import {createStudyService} from '../../clinical/studies.js';
import {studyOrderVocabulary} from '../../clinical/study-order-vocabulary.js';
import {patientStudyOrders} from '../../clinical/study-evidence.js';
test('CARD-02: all 28 universal orders and controls resolve independently without borrowing abnormal results',()=>{
 const service=createStudyService([c]),vocabulary=studyOrderVocabulary(service.catalog(),c.studies);
 const patient={uid:'card02-qa-patient',caseId:c.id,orders:[],treatments:[],administrationLog:[]};
 for(const protocol of R10U_PROTOCOLS){
  const query=protocol.aliases[1]||protocol.label;
  const initial=vocabulary.resolve(query),control=vocabulary.resolve(query+' de control');
  assert.ok(initial?.study,query);assert.ok(control?.study,query+' de control');
  assert.equal(control.study.id,initial.study.id,query);assert.equal(control.control,true,query);
  const command={id:initial.study.id,eventId:'initial-'+protocol.protocolKey,actorId:'qa-doctor',atMinute:0,atNativeMinute:0};
  assert.equal(service.request(patient,command).status,'pending',query);
 }
 service.advance(patient,1440,1440);
 for(const protocol of R10U_PROTOCOLS){
  const control=vocabulary.resolve((protocol.aliases[1]||protocol.label)+' de control');
  assert.equal(service.request(patient,{id:control.study.id,eventId:'control-'+protocol.protocolKey,actorId:'qa-doctor',atMinute:1441,atNativeMinute:1441,control:true}).status,'pending',protocol.label);
 }
 service.advance(patient,2880,2880);
 assert.equal(patient.orders.length,56);assert.ok(patient.orders.every(o=>o.status==='done'));
 assert.match(patient.orders.find(o=>o.id==='g_card02_ecg').result,/Descenso horizontal del ST/);
 assert.match(patient.orders.find(o=>o.id==='g_card02_echo').result,/Hipocinesia/);
 const fallback=patient.orders.find(o=>o.id==='v2_protocol_inr');assert.ok(fallback.nonDiagnostic);assert.ok(!patientStudyOrders(patient,'done',c).includes(fallback));
});
test('shared protocol opt-in does not infer a single analyte from a compound panel',()=>{
 const original=[{id:'panel',label:'Hemograma y creatinina',aliases:['laboratorio general']},{id:'ecg',label:'ECG',aliases:['electrocardiograma']}];
 const revised=withUniversalStudyProtocols(original);assert.equal(revised[0].protocolKey,undefined);assert.equal(revised[1].protocolKey,'ecg');assert.equal(original[0].v2ProtocolContext,undefined);
});

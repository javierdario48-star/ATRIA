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

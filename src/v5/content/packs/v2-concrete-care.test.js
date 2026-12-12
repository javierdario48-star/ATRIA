import test from 'node:test';
import assert from 'node:assert/strict';
import {createServerClinicalContent} from '../../server/content.js';
// This historical contract compares explicit certified V1 with staged revisions.
const clinicalContent=createServerClinicalContent({release:'certified'});
import {clinicalClosureRule} from '../../clinical/clinical-hint-requirements.js';
import {abstractCareGates,assertConcreteV2Care} from './v2-concrete-care.js';
import {stagedV2Candidates} from './v2-staging-candidates.js';
test('all 55 case policies inspected; every V2 rejects abstract completion gates',()=>{
 const cases=clinicalContent.cases;
 assert.equal(cases.length,55);
 const findings=cases.map(c=>({id:c.id,abstract:abstractCareGates(c,clinicalClosureRule(c))})).filter(c=>c.abstract.length);
 const indirect=cases.filter(c=>/^Familiar:/i.test(c.opening||'')&&!c.clinicalPolicy?.historySource).map(c=>c.id);
 assert(findings.some(c=>c.id==='NEUR-01'&&c.abstract.includes('stroke_prevention')));
 assert(findings.some(c=>c.id==='CELIAC-001'&&c.abstract.includes('followup')));
 for(const c of stagedV2Candidates)assertConcreteV2Care(c);
 assert.throws(()=>assertConcreteV2Care({...stagedV2Candidates[0],keyInterventions:['followup']}));
 console.log('ATRIA_CONCRETE_CARE_CENSUS '+JSON.stringify({cases:55,legacyAbstractGates:findings,legacyUnboundWitness:indirect,stagedV2:stagedV2Candidates.map(c=>c.id)}));
});

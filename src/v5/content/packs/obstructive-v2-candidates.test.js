import test from 'node:test';
import assert from 'node:assert/strict';
import {createServerClinicalContent} from '../../server/content.js';
// This historical contract compares explicit certified V1 with staged revisions.
const clinicalContent=createServerClinicalContent({release:'certified'});
import {stageOfflineV2Packs,offlineV2Packs} from './offline-v2-packs.js';
import {obstructiveV2Packs,obstructiveV2Candidates} from './obstructive-v2-candidates.js';
import {generatePatientVariation} from '../patient-variation.js';
import {validateClinicalGraph} from '../../clinical/clinical-graph-observer.js';
import {validateV2GraphStructure} from './v2-graph-schema.js';
test('six-revision preview keeps 55 IDs, default lab and native V1 unchanged',()=>{
 const old=clinicalContent.cases,staged=stageOfflineV2Packs(old.slice(0,25),old.slice(25),[...offlineV2Packs,...obstructiveV2Packs]),all=[...staged.baseCases,...staged.additionalCases];
 assert.equal(all.length,55);assert.equal(new Set(all.map(c=>c.id)).size,55);
 assert.equal(all.filter(c=>c.clinicalRevision==='v2-candidate').length,6);
 assert.equal(offlineV2Packs.length,4);
 for(const c of obstructiveV2Candidates){
  const v1=old.find(x=>x.id===c.id);
  assert.notEqual(v1.clinicalRevision,'v2-candidate');
  assert.deepEqual(c.clinicalPolicy.trajectory,v1.clinicalPolicy.trajectory);
  assert.deepEqual(c.clinicalPolicy.responses,v1.clinicalPolicy.responses);
  assert.deepEqual(c.clinicalPolicy.complications,v1.clinicalPolicy.complications);
  assert.deepEqual(c.clinicalPolicy.regimens,v1.clinicalPolicy.regimens);
  assert.deepEqual(c.keyStudies,v1.keyStudies);
  assert.deepEqual(validateClinicalGraph(c.clinicalGraph,c),[]);
  assert.deepEqual(validateV2GraphStructure(c.clinicalGraph,c),[]);
  for(let i=0;i<128;i++){
   const seed='obstructive-paired-'+c.id+'-'+i,context={guardSeed:seed,patientIndex:0};
   const a=generatePatientVariation(v1.variation,seed,context),z=generatePatientVariation(c.variation,seed,context);
   for(const key of ['name','age','personality','opening','behavior','allergies','backgroundHistory'])
    assert.deepEqual(z[key],a[key],c.id+' '+key);
  }
 }
});
test('authored closure deltas are explicit, not arbitrary treatment changes',()=>{
 const [copd,asthma]=obstructiveV2Candidates;
 assert.deepEqual(copd.clinicalPolicy.oxygenTarget,[88,92]);
 assert.deepEqual(copd.clinicalPolicy.closure.destinations,['sala','uti']);
 assert.deepEqual(copd.clinicalPolicy.closure.treatment,clinicalContent.cases.find(x=>x.id===copd.id).clinicalPolicy.closure.treatment);
 assert.deepEqual(asthma.clinicalPolicy.oxygenTarget,[92,95]);
 assert.deepEqual(asthma.clinicalPolicy.closure.requiredStudies,[]);
 assert.equal(asthma.clinicalPolicy.closure.urgentStudyBypass,true);
 assert(asthma.keyStudies.includes('g_resp04_gas'));
});

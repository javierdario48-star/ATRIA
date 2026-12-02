import test from 'node:test';
import assert from 'node:assert/strict';
import {releaseModePlan} from './release-mode-matrix.mjs';
import {clinicalContent} from '../../src/v5/server/content.js';
import {stagedV2Candidates} from '../../src/v5/content/packs/v2-staging-candidates.js';
import {CLINICAL_CERTIFICATION_MODES} from './certify-clinical-cases.mjs';
test('release matrix covers every revision in every mode with three baseline profiles and all declared alternate dispositions',()=>{
 const rows=releaseModePlan(),revisions=[...clinicalContent.cases.map(c=>({c,revision:'v1'})),...stagedV2Candidates.map(c=>({c,revision:'v2'}))];
 assert.equal(revisions.length,59);assert.equal(new Set(rows.map(x=>x.id)).size,rows.length);
 assert.equal(rows.filter(x=>!x.destination).length,59*4*3);
 for(const {c,revision} of revisions)for(const mode of CLINICAL_CERTIFICATION_MODES){
  const cell=rows.filter(x=>x.caseId===c.id&&x.revision===revision&&x.mode===mode);
  assert.deepEqual(cell.filter(x=>!x.destination).map(x=>x.profile).sort(),['abandon','competent','wrong-medication']);
  for(const destination of c.clinicalPolicy?.closure?.destinations||[])
   assert(cell.some(x=>x.destination===destination||(!x.destination&&x.profile==='competent'&&x.primary===destination)),c.id+'/'+mode+'/'+destination);
 }
});

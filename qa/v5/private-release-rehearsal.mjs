// Publication rehearsal: run ONLY against an isolated checkout/build with the
// source-owned R10U selection enabled. No external API or production credentials.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ACTIVE_CLINICAL_RELEASE,R10U_STAGING_RELEASE,R10U_ROLLBACK_RELEASE} from '../../src/v5/content/clinical-release.js';
import {clinicalContent,createServerClinicalContent} from '../../src/v5/server/content.js';
import {createGuardRuntime,clinicalContentHash} from '../../src/v5/clinical/guard-runtime.js';
import {loadContent} from '../../out-v5/src/v5/content/load.js';
assert.equal(ACTIVE_CLINICAL_RELEASE,R10U_STAGING_RELEASE);
const oldFetch=globalThis.fetch;
let browserContent;
try{
 globalThis.fetch=async url=>{
  assert.equal(url.protocol,'file:','rehearsal may not contact the network');
  return new Response(await readFile(url),{headers:{'Content-Type':'application/json'}});
 };
 browserContent=await loadContent();
}finally{globalThis.fetch=oldFetch;}
assert.equal(clinicalContent.cases.length,55);
assert.deepEqual(browserContent.cases,clinicalContent.cases);
assert.deepEqual(browserContent.therapies,clinicalContent.therapies);
const original=createServerClinicalContent({release:'certified'});
const staged=createServerClinicalContent({release:R10U_STAGING_RELEASE});
const rollback=createServerClinicalContent({release:R10U_ROLLBACK_RELEASE});
const releaseHash=await clinicalContentHash(clinicalContent);
assert.equal(releaseHash,await clinicalContentHash(staged));
assert.equal(await clinicalContentHash(rollback),await clinicalContentHash(original));
const members=[{id:'doctor-a',name:'Ana',scrubColor:'navy',level:1},{id:'doctor-b',name:'Beto',scrubColor:'green',level:1}];
const init={roomId:'release-rehearsal',caseId:'RESP-01',members,hostId:'doctor-a',mode:'coop',nowMs:100000};
async function checkpoint(content){
 const r=await createGuardRuntime({...init,content});
 try{return await r.checkpoint();}finally{r.dispose();}
}
async function restore(content,saved){
 const r=await createGuardRuntime({...init,content,checkpoint:saved});
 try{const restored=await r.checkpoint();assert.equal(restored.contentHash,saved.contentHash);assert.equal(restored.roomId,saved.roomId);assert.deepEqual(restored.members,saved.members);}
 finally{r.dispose();}
}
await restore(clinicalContent,await checkpoint(original));
await restore(rollback,await checkpoint(clinicalContent));
console.log('ATRIA_PRIVATE_RELEASE '+JSON.stringify({release:ACTIVE_CLINICAL_RELEASE,releaseHash,cases:clinicalContent.cases.length,previousCheckpointRecovery:true,r10uRollbackRecovery:true,browserCatalogMatches:true}));

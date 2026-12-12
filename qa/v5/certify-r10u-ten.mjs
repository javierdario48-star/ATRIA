// Native clinical runtime matrix. A negative clinical outcome is not a
// passing competent scenario. Do not mutate physiology, receipts or policy.
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createServerClinicalContent} from '../../src/v5/server/content.js';
import {R10U_STAGING_RELEASE} from '../../src/v5/content/clinical-release.js';
import {runClinicalCaseScenario,CLINICAL_CERTIFICATION_MODES} from './certify-clinical-cases.mjs';
import {createClinicalGraphObserver} from '../../src/v5/clinical/clinical-graph-observer.js';
const content=createServerClinicalContent({release:R10U_STAGING_RELEASE});
const cases=content.cases.filter(c=>c.clinicalRevision==='v2-candidate');
if(cases.length!==10)throw Error('Expected ten R10U clinical candidates');
const selected=process.env.ATRIA_CASE_ID;
if(!cases.some(c=>c.id===selected))throw Error('Select one of the ten R10U case IDs');
const c=cases.find(x=>x.id===selected);
const out=resolve('qa/v5-r10u-ten-matrix',c.id);await mkdir(out,{recursive:true});
const profiles=['competent','abandon'];
const results=[];
for(const mode of CLINICAL_CERTIFICATION_MODES)for(const profile of profiles){
 const graph=createClinicalGraphObserver(c.clinicalGraph);
 const row={caseId:c.id,mode,profile,passed:false,issues:[]};
 try{
  const run=await runClinicalCaseScenario(c,{content,mode,profile,seed:'r10u-ten-matrix:'+c.id+':'+mode+':'+profile,
   horizon:1440,recovery:true,traceEvery:20,onObservation:state=>graph.observe(state),
   source:{kind:'native-r10u-shared-staging',release:R10U_STAGING_RELEASE}});
  const p=run.final,closure=run.closureReceipt,ids=(run.administrations||[]).map(a=>a.sourceEventId);
  if(!run.evidenceDigest||!p||!run.initial)row.issues.push('incomplete-native-journey');
  for(const key of ['clock','nursing','persistence','sync','performanceXP'])if(run.integrityChecks?.[key]!==true)row.issues.push('integrity:'+key);
  if(run.patientIdentity?.identityUnchanged!==true||run.patientIdentity?.restoredIdentityUnchanged!==true)row.issues.push('patient-identity');
  if((p?.closed||p?.died)&&run.integrityChecks?.terminal!==true)row.issues.push('terminal-integrity');
  if(ids.some(x=>!x)||new Set(ids).size!==ids.length||run.administrations?.some(a=>a.patientUid!==run.patientUid))row.issues.push('duplicate/misattributed-receipt');
  if(p?.died&&(closure?.closed||run.xpReceipts?.length))row.issues.push('death-with-closure-xp');
  if(closure?.closed&&run.xpReceipts?.length!==1)row.issues.push('closure-reward-count');
  if(profile==='competent'&&(!run.passed||!closure?.closed||p?.died))row.issues.push('competent-care');
  if(profile==='abandon'&&(ids.length||closure?.closed||run.xpReceipts?.length))row.issues.push('fabricated-abandonment-care');
  Object.assign(row,{passed:!row.issues.length,clinicallyCertified:run.passed,outcome:run.outcome,clinicalFailures:run.failures||[],xp:run.progress?.xp,quality:closure?.quality?.score,destination:closure?.destination,complications:run.complicationObservations?.length||0,graphEdges:graph.read().covered,evidenceDigest:run.evidenceDigest});
  await writeFile(resolve(out,mode+'-'+profile+'.json'),JSON.stringify({...run,graph:graph.read()},null,2)+'\n');
 }catch(error){row.issues.push('runner-exception');row.error=String(error.stack||error);}
 results.push(row);console.log('ATRIA_R10U_TEN_ROW '+JSON.stringify(row));
 await writeFile(resolve(out,'summary.json'),JSON.stringify({caseId:c.id,expected:8,executed:results.length,passed:results.filter(r=>r.passed).length,results},null,2)+'\n');
}
const summary={caseId:c.id,expected:8,executed:results.length,passed:results.filter(r=>r.passed).length,failed:results.filter(r=>!r.passed).length};
console.log('ATRIA_R10U_TEN_SUMMARY '+JSON.stringify(summary));if(summary.executed!==summary.expected||summary.failed)process.exitCode=1;

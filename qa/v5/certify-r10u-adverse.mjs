// Deliberately adverse trajectories are not certified competent care.
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createServerClinicalContent} from '../../src/v5/server/content.js';
import {R10U_STAGING_RELEASE} from '../../src/v5/content/clinical-release.js';
import {runClinicalCaseScenario} from './certify-clinical-cases.mjs';
const content=createServerClinicalContent({release:R10U_STAGING_RELEASE});
const c=content.cases.find(x=>x.id===process.env.ATRIA_CASE_ID&&x.clinicalRevision==='v2-candidate');if(!c)throw Error('missing staged case');
const out=resolve('qa/v5-r10u-adverse',c.id);await mkdir(out,{recursive:true});
const results=[];
for(const profile of ['negligent','wrong-medication','complication-rescue']){
 const row={caseId:c.id,profile,passed:false,issues:[]};
 try{
  // CARD-03 treats congestion with a loop diuretic, so use an inappropriate
  // antibiotic command for that case instead of mislabeling furosemide.
  const wrongMedicationCommand=c.id==='CARD-03'?'Enfermera ceftriaxona 2 g':'Enfermera furosemida 40 mg';
  const run=await runClinicalCaseScenario(c,{content,mode:'solo',profile,wrongMedicationCommand,seed:'r10u-adverse:'+c.id+':'+profile,horizon:1440,recovery:true,traceEvery:20});
  const p=run.final,closure=run.closureReceipt,ids=(run.administrations||[]).map(a=>a.sourceEventId);
  if(!p||!run.evidenceDigest||!run.initial)row.issues.push('missing-trajectory');
  for(const key of ['clock','nursing','persistence','sync'])if(run.integrityChecks?.[key]!==true)row.issues.push('integrity:'+key);
  if(p?.died&&(closure?.closed||run.xpReceipts?.length||run.integrityChecks?.terminal!==true))row.issues.push('death-reward-integrity');
  if(closure?.closed&&run.xpReceipts?.length!==1)row.issues.push('closure-reward-count');
  if(new Set(ids).size!==ids.length||ids.some(x=>!x))row.issues.push('duplicate-receipt');
  if(profile==='wrong-medication'&&!run.commands?.some(x=>x.text===wrongMedicationCommand))row.issues.push('missing-wrong-command');
  if(profile==='negligent'&&closure?.closed)row.issues.push('unprepared-care-closed');
  if(profile==='complication-rescue'&&run.complicationObservations?.length&&run.integrityChecks?.complicationRescue!==true)row.issues.push('observed-complication-not-rescued');
  Object.assign(row,{passed:!row.issues.length,clinicallyCertified:run.passed,outcome:run.outcome,complications:run.complicationObservations?.length||0,complicationRescue:run.integrityChecks?.complicationRescue??null,clinicalFailures:run.failures,quality:closure?.quality?.score,xp:run.progress?.xp,wrongMedicationCommand:profile==='wrong-medication'?wrongMedicationCommand:null});
  await writeFile(resolve(out,profile+'.json'),JSON.stringify(run,null,2)+'\n');
 }catch(error){row.issues.push('runner-exception');row.error=String(error.stack||error);}
 results.push(row);console.log('ATRIA_R10U_ADVERSE '+JSON.stringify(row));
}
await writeFile(resolve(out,'summary.json'),JSON.stringify(results,null,2)+'\n');if(results.some(x=>!x.passed))process.exitCode=1;

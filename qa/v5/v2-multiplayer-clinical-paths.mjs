// Full clinical trajectories, separately counted from interaction sequences.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {localV2Content} from './local-v2-content.mjs';
import {runClinicalCaseScenario,CLINICAL_CERTIFICATION_PROFILES,treatmentCommand} from './certify-clinical-cases.mjs';
const content=localV2Content(),mode=process.env.V5_MATRIX_MODE,caseId=process.env.V5_MATRIX_CASE;
assert(['coop','competitive'].includes(mode));
const c=content.cases.find(x=>x.id===caseId);assert(c);
const wrong={'RESP-01':'furosemide','VARIX-001':'aspirin','CARD-08':'aspirin','NEUR-01':'furosemide'};
const out='qa/v5-multiplayer-clinical/'+caseId+'-'+mode;await mkdir(out,{recursive:true});
const rows=[],report={sha:process.env.GITHUB_SHA||null,caseId,mode,expected:CLINICAL_CERTIFICATION_PROFILES.length,rows};
for(const profile of CLINICAL_CERTIFICATION_PROFILES){
 const row={caseId,mode,profile,passed:false};
 try{
  const run=await runClinicalCaseScenario(c,{content,mode,profile,horizon:1440,recovery:true,traceEvery:60,
   seed:'v2-multiplayer-clinical:'+caseId+':'+mode+':'+profile,wrongMedicationCommand:treatmentCommand(c,content,wrong[caseId]),
   source:{kind:'v2-multiplayer-clinical-path'}});
  row.outcome=run.outcome;row.evidenceDigest=run.evidenceDigest;row.integrity=run.integrityChecks;
  row.failures=run.failures;row.clinicalPassed=run.passed;row.destination=run.closureReceipt?.destination??null;
  row.deaths=run.deathEvents?.length??0;row.xpReceipts=run.xpReceipts?.length??0;row.administrations=run.administrations?.length??0;
  const issues=[];
  if(!run.evidenceDigest||!run.final||!run.initial)issues.push('incomplete-native-trajectory');
  for(const key of ['clock','nursing','persistence','sync','performanceXP'])if(run.integrityChecks?.[key]!==true)issues.push('integrity:'+key);
  if(run.patientIdentity?.identityUnchanged!==true||run.patientIdentity?.restoredIdentityUnchanged!==true)issues.push('patient-identity');
  if(run.final?.died||run.final?.closed){if(run.integrityChecks?.terminal!==true)issues.push('terminal-integrity');}
  if(run.final?.died&&(run.closureReceipt?.closed||row.xpReceipts||row.deaths!==1))issues.push('death-and-reward-conflict');
  if(run.closureReceipt?.closed&&(row.xpReceipts!==1||row.deaths))issues.push('closure-and-reward-conflict');
  if(['competent','slow'].includes(profile)&&!run.passed)issues.push('competent-care-review');
  if(profile==='abandon'&&(row.administrations||run.closureReceipt?.closed||row.xpReceipts))issues.push('abandonment-fabricated-care');
  if(profile==='wrong-medication'&&!run.administrations?.some(a=>a.id===wrong[caseId]))issues.push('wrong-drug-not-exercised');
  if(profile==='complication-rescue'&&!run.complicationObservations?.length)issues.push('rescue-coverage-gap');
  else if(profile==='complication-rescue'&&run.integrityChecks?.complicationRescue!==true)issues.push('rescue-review');
  row.issues=issues;row.passed=!issues.length;
  if(issues.length)await writeFile(out+'/'+profile+'.json',JSON.stringify(run,null,2)+'\n');
 }catch(e){row.issues=['runner-exception'];row.error=String(e.stack||e).slice(0,1500);}
 rows.push(row);await writeFile(out+'/summary.json',JSON.stringify(report,null,2)+'\n');
 console.log('ATRIA_V2_CLINICAL_PATH '+JSON.stringify(row));
}
report.executed=rows.length;report.passed=rows.filter(r=>r.passed).length;report.review=rows.length-report.passed;
await writeFile(out+'/summary.json',JSON.stringify(report,null,2)+'\n');
console.log('ATRIA_V2_CLINICAL_SUMMARY '+JSON.stringify({caseId,mode,expected:report.expected,executed:report.executed,passed:report.passed,review:report.review}));
assert.equal(report.executed,report.expected);assert.equal(report.review,0,'clinical / coverage findings require review');

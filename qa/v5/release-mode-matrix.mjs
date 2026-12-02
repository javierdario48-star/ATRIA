// Release QA: use the existing native bot and integrity oracle, not a new engine.
// Staged revisions are substituted only in this local QA content object.
// Report public-safe coverage counters, never raw case text, patient history or credentials.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {clinicalContent} from '../../src/v5/server/content.js';
import {stagedV2Candidates} from '../../src/v5/content/packs/v2-staging-candidates.js';
import {deriveClinicalCertificationPlan,runClinicalCaseScenario,CLINICAL_CERTIFICATION_MODES} from './certify-clinical-cases.mjs';
import {assessIntegralJourney} from './clinical-integral-matrix.mjs';

export function releaseModePlan(content=clinicalContent,variants=stagedV2Candidates){
 const revisions=[...content.cases.map(c=>({c,revision:'v1'})),...variants.map(c=>({c,revision:'v2'}))];
 const plan=[];
 for(const {c,revision} of revisions){
  const primary=deriveClinicalCertificationPlan(c,content).destination;
  const declared=c.clinicalPolicy?.closure?.destinations||[primary];
  for(const mode of CLINICAL_CERTIFICATION_MODES){
   for(const profile of ['competent','wrong-medication','abandon'])plan.push({caseId:c.id,revision,mode,profile,destination:null,primary});
   // Every extra authored closure is exercised rather than treating a single
   // competent path as coverage of all dispositions. Escalation needs a real
   // manifested episode/indication; a refused receiver remains a finding.
   for(const destination of declared.filter(id=>id!==primary)){
    const profile=c.clinicalPolicy?.closure?.escalationDestinations?.includes(destination)?'complication-rescue':'competent';
    plan.push({caseId:c.id,revision,mode,profile,destination,primary});
   }
  }
 }
 return plan.map(x=>({...x,id:[x.caseId,x.revision,x.mode,x.profile,x.destination||'default'].join('/')}));
}
export function assessReleaseModeRow(spec,row){
 const a=assessIntegralJourney(row),issues=[];
 if(!a.complete)issues.push('incomplete-native-journey');
 if(!a.integrityPassed)issues.push('runtime-integrity');
 if(row.patientIdentity?.identityUnchanged!==true||row.patientIdentity?.restoredIdentityUnchanged!==true)issues.push('patient-identity');
 const terminal=!!row.final?.died||!!row.closureReceipt?.closed;
 if(terminal&&row.integrityChecks?.terminal!==true)issues.push('terminal-integrity');
 if(row.final?.died&&(row.closureReceipt?.closed||row.xpReceipts?.length||row.deathEvents?.length!==1))issues.push('death-with-closure-or-xp');
 if(row.closureReceipt?.closed&&(row.xpReceipts?.length!==1||row.deathEvents?.length))issues.push('closure-receipt-count');
 const ids=(row.administrations||[]).map(x=>x.sourceEventId);
 if(ids.some(x=>!x)||new Set(ids).size!==ids.length)issues.push('administration-receipts');
 const positive=['competent','complication-rescue'].includes(spec.profile);
 if(positive){
  if(row.passed!==true||!row.closureReceipt?.closed)issues.push('competent-clinical-care');
  if(spec.destination&&row.closureReceipt?.destination!==spec.destination)issues.push('authored-destination-not-observed');
  if(spec.profile==='complication-rescue'&&row.integrityChecks?.complicationRescue!==true)issues.push('rescue-not-certified');
 }else if(spec.profile==='abandon'){
  if(ids.length||row.closureReceipt?.closed||row.xpReceipts?.length)issues.push('abandonment-executed-care');
 }else{
  if(!ids.length)issues.push('wrong-treatment-not-exercised');
  // A harmful/inadequate treatment may or may not prevent an indicated
  // transfer. Never declare such a closure correct without manual review.
  if(row.closureReceipt?.closed)issues.push('adversarial-closure-review');
 }
 return {id:spec.id,caseId:spec.caseId,revision:spec.revision,mode:spec.mode,profile:spec.profile,
  requestedDestination:spec.destination||spec.primary,outcome:row.outcome||'incomplete',
  actualDestination:row.closureReceipt?.closed?row.closureReceipt.destination:null,
  deaths:row.deathEvents?.length||0,xpReceipts:row.xpReceipts?.length||0,
  administrations:ids.length,strictCertificate:row.passed===true,
  integrity:row.integrityChecks||{},failedChecks:Object.entries(row.checks||{}).filter(([,v])=>v!==true).map(([k])=>k),
  evidenceDigest:row.evidenceDigest||null,issues:[...new Set(issues)]};
}
export async function runReleaseModeShard(shard,shards){
 assert(Number.isInteger(shard)&&Number.isInteger(shards)&&shards>0&&shard>=0&&shard<shards);
 assert.equal(clinicalContent.cases.length,55);assert.equal(stagedV2Candidates.length,4);
 const plan=releaseModePlan(),selected=plan.filter((_,i)=>i%shards===shard);
 assert.equal(new Set(plan.map(x=>x.id)).size,plan.length);
 const out='qa/v5-release-mode-results/shard-'+shard;await mkdir(out,{recursive:true});
 const report={sha:process.env.GITHUB_SHA||'local',shard,shards,totalPlanned:plan.length,expected:selected.length,rows:[]};
 for(const spec of selected){
  try{
   const c=(spec.revision==='v2'?stagedV2Candidates:clinicalContent.cases).find(x=>x.id===spec.caseId);
   const content=spec.revision==='v2'?{...clinicalContent,cases:clinicalContent.cases.map(x=>x.id===c.id?c:x)}:clinicalContent;
   const row=await runClinicalCaseScenario(c,{content,mode:spec.mode,profile:spec.profile,seed:'release-mode-v1:'+spec.id,
    horizon:1440,recovery:true,traceEvery:30,source:{kind:'release-mode-matrix',revision:spec.revision},
    ...(spec.destination?{preferredDestination:spec.destination}:{})});
   report.rows.push(assessReleaseModeRow(spec,row));
  }catch(error){report.rows.push({id:spec.id,caseId:spec.caseId,revision:spec.revision,mode:spec.mode,profile:spec.profile,outcome:'incomplete',issues:['runner-exception'],errorType:error?.name||'Error'});}
  await writeFile(out+'/summary.json',JSON.stringify(report,null,2)+'\n');
  const last=report.rows.at(-1);
  console.log('ATRIA_RELEASE_ROW '+JSON.stringify({id:last.id,outcome:last.outcome,issues:last.issues}));
 }
 report.executed=report.rows.length;report.review=report.rows.filter(x=>x.issues.length).length;
 await writeFile(out+'/summary.json',JSON.stringify(report,null,2)+'\n');
 console.log('ATRIA_RELEASE_SHARD '+JSON.stringify({sha:report.sha,shard,expected:report.expected,executed:report.executed,review:report.review,totalPlanned:report.totalPlanned}));
 assert.equal(report.executed,report.expected);assert.equal(report.review,0,'review native coverage findings; no automatic clinical approval');
 return report;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await runReleaseModeShard(Number(process.argv[2]),Number(process.argv[3]||16));

// Paired native clinical trajectories. No injected physiology or terminal receipts.
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {mkdir,writeFile} from 'node:fs/promises';
import {clinicalContent} from '../../src/v5/server/content.js';
import {obstructiveV2Candidates} from '../../src/v5/content/packs/obstructive-v2-candidates.js';
import {createClinicalGraphObserver} from '../../src/v5/clinical/clinical-graph-observer.js';
import {runClinicalCaseScenario,treatmentCommand} from './certify-clinical-cases.mjs';
import {observedDeteriorationCauses} from '../../src/v5/clinical/clinical-deterioration-causes.js';
const mode=process.env.OBSTRUCTIVE_MODE,caseId=process.env.OBSTRUCTIVE_CASE;
assert(['solo','apprentice','coop','competitive'].includes(mode));
const v2=obstructiveV2Candidates.find(c=>c.id===caseId),v1=clinicalContent.cases.find(c=>c.id===caseId);assert(v1&&v2);
const staged={...clinicalContent,cases:clinicalContent.cases.map(c=>c.id===caseId?v2:c)};
const out='qa/v5-obstructive-results/'+caseId+'-'+mode;await mkdir(out,{recursive:true});
const profiles=['competent','slow','omit-studies','wrong-medication','no-allergy-question','abandon','complication-rescue'];
const rows=[],report={sha:process.env.GITHUB_SHA||null,mode,caseId,expected:profiles.length*2,rows,pairs:[]};
for(const profile of profiles){
 const pair=[];
 for(const [revision,c,content] of [['v1',v1,clinicalContent],['v2',v2,staged]]){
  const row={profile,revision,passed:false},graph=revision==='v2'?createClinicalGraphObserver(c.clinicalGraph):null;
  const causes=new Map();
  try{
   const run=await runClinicalCaseScenario(c,{content,mode,profile,seed:'obstructive-paired:'+mode+':'+caseId+':'+profile,
    horizon:1440,recovery:true,traceEvery:60,wrongMedicationCommand:'Enfermera morfina 4 mg IV',
    onObservation:s=>{graph?.observe(s);for(const x of observedDeteriorationCauses({patient:s.patient,caseData:c}).causes)causes.set(x.origin+':'+x.sourceId,x);},
    source:{kind:'paired-obstructive-native',revision}});
   const issues=[];
   if(!run.evidenceDigest||!run.final||!run.initial)issues.push('incomplete-native-journey');
   for(const key of ['clock','nursing','persistence','sync','performanceXP'])if(run.integrityChecks?.[key]!==true)issues.push('integrity:'+key);
   if(run.patientIdentity?.identityUnchanged!==true||run.patientIdentity?.restoredIdentityUnchanged!==true)issues.push('patient-identity');
   if((run.final?.died||run.final?.closed)&&run.integrityChecks?.terminal!==true)issues.push('terminal-integrity');
   if(run.final?.died&&(run.closureReceipt?.closed||run.xpReceipts?.length))issues.push('death-with-closure-xp');
   if(run.closureReceipt?.closed&&(run.xpReceipts?.length!==1||run.deathEvents?.length))issues.push('closure-receipt-count');
   if(['competent','slow'].includes(profile)&&!run.passed)issues.push('competent-care-review');
   if(profile==='abandon'&&(run.administrations?.length||run.closureReceipt?.closed||run.xpReceipts?.length))issues.push('abandonment-fabricated-care');
   if(profile==='wrong-medication'&&!run.administrations?.some(a=>a.id==='morphine'&&a.sourceEventId))issues.push('wrong-medication-not-delivered');
   if(profile==='complication-rescue'&&(!run.complicationObservations?.length||run.integrityChecks?.complicationRescue!==true))issues.push('rescue-not-certified');
   const ids=(run.administrations||[]).map(a=>a.sourceEventId);
   if(ids.some(id=>!id)||new Set(ids).size!==ids.length)issues.push('duplicate/missing-administration');
   Object.assign(row,{passed:!issues.length,issues,clinicalPassed:run.passed,failures:run.failures,
    outcome:run.outcome,patientUid:run.patientUid,identity:run.patientIdentity?.initial,
    initialVitals:run.initial?.vitals,finalVitals:run.final?.vitals,score:run.closureReceipt?.quality?.score??null,
    xp:run.progress?.xp??null,destination:run.closureReceipt?.destination??null,
    death:run.final?.died??null,administrations:ids.length,complications:run.complicationObservations?.length??0,
    observedOrigins:[...new Set([...causes.values()].map(x=>x.origin))],edges:graph?.read().covered??[],digest:run.evidenceDigest});
   await writeFile(out+'/'+profile+'-'+revision+'.json',JSON.stringify({...run,observedOrigins:[...causes.values()],graph:graph?.read()},null,2)+'\n');
  }catch(e){row.issues=['runner-exception'];row.error=String(e.stack||e);}
  rows.push(row);pair.push(row);console.log('ATRIA_OBSTRUCTIVE_ROW '+JSON.stringify({caseId,mode,profile,revision,passed:row.passed,issues:row.issues,outcome:row.outcome,score:row.score,xp:row.xp,origins:row.observedOrigins,error:row.error}));
  await writeFile(out+'/summary.json',JSON.stringify(report,null,2)+'\n');
 }
 const [a,z]=pair,keys=['name','age','personality','opening','backgroundHistory','allergies','severeAllergies'];
 // Rescue searches a seed independently in each revision: never claim those
 // two native trajectories are matched if their UIDs/clinical identities differ.
 const samePatient=a.patientUid===z.patientUid&&!!a.identity&&!!z.identity&&keys.every(k=>isDeepStrictEqual(a.identity[k],z.identity[k]));
 report.pairs.push({profile,samePatient,comparable:samePatient,initialVitalsEqual:JSON.stringify(a.initialVitals)===JSON.stringify(z.initialVitals),v1:a.outcome,v2:z.outcome,v1Score:a.score,v2Score:z.score,v1XP:a.xp,v2XP:z.xp});
}
report.executed=rows.length;report.passed=rows.filter(x=>x.passed).length;report.review=rows.length-report.passed;
report.unpaired=report.pairs.filter(x=>!x.samePatient).map(x=>x.profile);
await writeFile(out+'/summary.json',JSON.stringify(report,null,2)+'\n');
console.log('ATRIA_OBSTRUCTIVE_SUMMARY '+JSON.stringify({caseId,mode,expected:report.expected,executed:report.executed,passed:report.passed,review:report.review,unpaired:report.unpaired}));
assert.equal(report.executed,report.expected);assert.equal(report.review,0,'native findings require review, not clinical approval');
assert(report.unpaired.every(p=>p==='complication-rescue'),'ordinary paired identity drift');

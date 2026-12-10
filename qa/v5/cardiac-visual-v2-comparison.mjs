import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {mkdir,writeFile} from 'node:fs/promises';
import {clinicalContent} from '../../src/v5/server/content.js';
import {visualV2Packs} from '../../src/v5/content/packs/visual-v2-packs.js';
import {runClinicalCaseScenario} from './certify-clinical-cases.mjs';
import {createClinicalGraphObserver} from '../../src/v5/clinical/clinical-graph-observer.js';
const mode=process.env.CARDIAC_MODE,caseId=process.env.CARDIAC_CASE;
assert(['solo','apprentice','coop','competitive'].includes(mode));assert(['CARD-01','CARD-03'].includes(caseId));
const v1=clinicalContent.cases.find(c=>c.id===caseId),v2=visualV2Packs.flatMap(p=>p.cases).find(c=>c.id===caseId);
const content={...clinicalContent,cases:clinicalContent.cases.map(c=>c.id===caseId?v2:c)};
const profiles=['competent','slow','abandon','wrong-medication','complication-rescue'],rows=[],pairs=[],out='qa/v5-cardiac-visual-results/'+caseId+'-'+mode;await mkdir(out,{recursive:true});
for(const profile of profiles){
 const pair=[];
 for(const [revision,c,ct] of [['v1',v1,clinicalContent],['v2',v2,content]]){
  const observer=revision==='v2'?createClinicalGraphObserver(c.clinicalGraph):null;
  try{
   const run=await runClinicalCaseScenario(c,{content:ct,mode,profile,seed:'cardiac-paired:'+caseId+':'+mode+':'+profile,horizon:1440,recovery:true,traceEvery:60,
    wrongMedicationCommand:'Enfermera morfina 4 mg IV',onObservation:s=>observer?.observe(s),source:{revision,kind:'cardiac-visual-native'}});
   const issues=[];if(!run.final||!run.evidenceDigest)issues.push('incomplete');
   for(const k of ['clock','nursing','persistence','sync','performanceXP'])if(run.integrityChecks?.[k]!==true)issues.push(k);
   if(run.patientIdentity?.identityUnchanged!==true||run.patientIdentity?.restoredIdentityUnchanged!==true)issues.push('identity');
   if(['competent','slow'].includes(profile)&&!run.passed)issues.push('competent-care');
   if(profile==='wrong-medication'&&!run.administrations?.some(x=>x.id==='morphine'&&x.sourceEventId))issues.push('wrong-medication-not-delivered');
   if(profile==='complication-rescue'&&(!run.complicationObservations?.length||run.integrityChecks?.complicationRescue!==true))issues.push('rescue-coverage');
   if(run.final?.died&&run.xpReceipts?.length)issues.push('death-with-reward');
   if(run.closureReceipt?.closed&&run.xpReceipts?.length!==1)issues.push('reward');
   const row={profile,revision,passed:!issues.length,issues,identity:run.patientIdentity?.initial,outcome:run.outcome,score:run.closureReceipt?.quality?.score??null,visuals:(run.studies||[]).filter(x=>x.visual).map(x=>x.visual),episodes:run.complicationObservations,edges:observer?.read().covered};
   rows.push(row);pair.push(row);await writeFile(out+'/'+profile+'-'+revision+'.json',JSON.stringify({...run,graph:observer?.read()},null,2));
  }catch(e){const row={profile,revision,passed:false,issues:[String(e.stack||e)]};rows.push(row);pair.push(row);}
 }
 const keys=['patientUid','name','age','personality','backgroundHistory','allergyHistory','allergies','severeAllergies'];
 pairs.push({profile,sameIdentity:!!pair[0].identity&&!!pair[1].identity&&keys.every(k=>isDeepStrictEqual(pair[0].identity[k],pair[1].identity[k])),v1:pair[0].outcome,v2:pair[1].outcome});
 await writeFile(out+'/summary.json',JSON.stringify({caseId,mode,rows,pairs},null,2));
 console.log('CARDIAC_VISUAL_PAIR '+JSON.stringify({caseId,mode,profile,passed:pair.map(x=>x.passed),issues:pair.map(x=>x.issues),comparison:pairs.at(-1)}));
}
const result={caseId,mode,executed:rows.length,passed:rows.filter(x=>x.passed).length,review:rows.filter(x=>!x.passed).length};
console.log('CARDIAC_VISUAL_SUMMARY '+JSON.stringify(result));assert.equal(result.executed,10);assert.equal(result.review,0);assert(pairs.filter(x=>x.profile!=='complication-rescue').every(x=>x.sameIdentity));

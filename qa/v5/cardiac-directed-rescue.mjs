import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {clinicalContent} from '../../src/v5/server/content.js';
import {visualV2Packs} from '../../src/v5/content/packs/visual-v2-packs.js';
import {runClinicalCaseScenario} from './certify-clinical-cases.mjs';
const mode=process.env.CARDIAC_MODE||'solo',caseId=process.env.CARDIAC_CASE||'CARD-01';
assert(['CARD-01','CARD-03'].includes(caseId));
const originals=clinicalContent.cases,original=originals.find(c=>c.id===caseId);
const candidate=visualV2Packs.flatMap(p=>p.cases).find(c=>c.id===caseId);
const target=caseId==='CARD-01'?'card01-v2-pulmonary-edema':'card03-respiratory-fatigue';
const out='qa/v5-directed-rescue-results/'+caseId+'-'+mode;await mkdir(out,{recursive:true});
let failures=[];
for(const [revision,c] of caseId==='CARD-01'?[['v2',candidate]]:[['v1',original],['v2',candidate]]){
 const serialStudyId=caseId==='CARD-01'?'g_card01_v2_cxr':undefined;
 const content={...clinicalContent,cases:originals.map(x=>x.id===caseId?c:x)};
 const row=await runClinicalCaseScenario(c,{content,mode,profile:'complication-rescue',seed:'directed-native:'+caseId+':'+mode,
  recovery:true,horizon:1440,traceEvery:20,source:{revision,kind:'directed-adversarial-native'},
  qaPerturbation:{targetComplicationId:target,deferTreatmentUntilEpisode:caseId==='CARD-01'?['coronary_reperfusion','oxygen']:['oxygen','niv','intubation','furosemide'],...(serialStudyId?{serialStudyId}:{})}});
 await writeFile(out+'/'+revision+'.json',JSON.stringify(row,null,2));
 const issues=[];
 const episode=row.complications?.find(x=>x.id===target),observed=row.complicationObservations?.find(x=>x.id===target);
 if(!episode||!observed)issues.push('target-not-manifested');
 if(row.integrityChecks?.complicationRescue!==true||episode?.status!=='recovered')issues.push('native-rescue-not-proven');
 if(!row.closureReceipt?.closed||row.xpReceipts?.length!==1)issues.push('closure-or-xp');
 for(const key of ['clock','nursing','persistence','sync','performanceXP'])if(row.integrityChecks?.[key]!==true)issues.push(key);
 if(serialStudyId){
  const rx=(row.studies||[]).filter(x=>x.id===serialStudyId&&x.status==='done').map(x=>x.visual);
  const before=rx.find(x=>x?.asset==='cxr-normal-v1'&&x.sampledAtNativeMinute<episode?.onsetAt);
  const after=rx.find(x=>x?.asset==='cxr-edema-v1'&&x.sampledAtNativeMinute>=episode?.onsetAt);
  if(!before||!after||before.eventId===after.eventId)issues.push('serial-native-imaging-not-proven');
 }
 console.log('DIRECTED_NATIVE '+JSON.stringify({mode,caseId,revision,issues,outcome:row.outcome,episode,observed}));
 failures.push(...issues.map(x=>revision+':'+x));
}
assert.deepEqual(failures,[]);

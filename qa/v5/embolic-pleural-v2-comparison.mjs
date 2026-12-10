import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {mkdir,writeFile} from 'node:fs/promises';
import {clinicalContent} from '../../src/v5/server/content.js';
import {tenVisualV2Packs} from '../../src/v5/content/packs/ten-visual-v2-packs.js';
import {runClinicalCaseScenario} from './certify-clinical-cases.mjs';
import {createClinicalGraphObserver} from '../../src/v5/clinical/clinical-graph-observer.js';
const mode=process.env.RESP_MODE,caseId=process.env.RESP_CASE;
assert(['solo','apprentice','coop','competitive'].includes(mode));assert(['RESP-05','RESP-07'].includes(caseId));
const v1=clinicalContent.cases.find(c=>c.id===caseId),v2=tenVisualV2Packs.flatMap(p=>p.cases).find(c=>c.id===caseId);
const content={...clinicalContent,cases:clinicalContent.cases.map(c=>c.id===caseId?v2:c)};
const profiles=['competent','slow','abandon','wrong-medication','omit-studies',...(caseId==='RESP-07'?['complication-rescue']:[])];
const out='qa/v5-embolic-pleural-results/'+caseId+'-'+mode;await mkdir(out,{recursive:true});let failures=[];
for(const profile of profiles){
 const rows=[];
 for(const [revision,c,ct] of [['v1',v1,clinicalContent],['v2',v2,content]]){
  const observer=revision==='v2'?createClinicalGraphObserver(c.clinicalGraph):null;
  const row=await runClinicalCaseScenario(c,{content:ct,mode,profile,seed:'resp-v2-paired:'+caseId+':'+mode+':'+profile,horizon:1440,recovery:true,traceEvery:60,wrongMedicationCommand:'Enfermera morfina 4 mg IV',onObservation:s=>observer?.observe(s),source:{revision,kind:'embolic-pleural-native'}});
  const issues=[];for(const key of ['clock','nursing','persistence','sync','performanceXP'])if(row.integrityChecks?.[key]!==true)issues.push(key);
  if(row.patientIdentity?.identityUnchanged!==true||row.patientIdentity?.restoredIdentityUnchanged!==true)issues.push('identity');
  if(['competent','slow'].includes(profile)&&!row.passed)issues.push('competent-care');
  if(profile==='wrong-medication'&&!row.administrations?.some(x=>x.id==='morphine'&&x.sourceEventId))issues.push('wrong-medication-not-delivered');
  if(profile==='complication-rescue'&&(!row.complicationObservations?.length||row.integrityChecks?.complicationRescue!==true))issues.push('rescue-coverage');
  if(row.final?.died&&row.xpReceipts?.length)issues.push('death-with-reward');
  if(row.closureReceipt?.closed&&row.xpReceipts?.length!==1)issues.push('reward');
  if(profile==='omit-studies'&&caseId==='RESP-05'&&row.closureReceipt?.closed)issues.push('unsafe-pe-closure');
  const evidence={...row,graph:observer?.read(),issues};await writeFile(out+'/'+profile+'-'+revision+'.json',JSON.stringify(evidence,null,2));
  rows.push(row);failures.push(...issues.map(x=>profile+':'+revision+':'+x));
  console.log('EMBOLIC_PLEURAL '+JSON.stringify({mode,caseId,profile,revision,issues,outcome:row.outcome}));
 }
 if(profile!=='complication-rescue'){
  const keys=['patientUid','name','age','personality','backgroundHistory','allergyHistory','allergies','severeAllergies'];
  if(!keys.every(k=>isDeepStrictEqual(rows[0].patientIdentity?.initial?.[k],rows[1].patientIdentity?.initial?.[k])))failures.push(profile+':paired-identity');
 }
}
assert.deepEqual(failures,[]);

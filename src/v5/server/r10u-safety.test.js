import test from 'node:test';
import assert from 'node:assert/strict';
import {createServerClinicalContent} from './content.js';
import {R10U_STAGING_RELEASE} from '../content/clinical-release.js';
import {createGuardRuntime} from '../clinical/guard-runtime.js';
import {createWorld} from '../app/world.js';
import {procedureDispositionBlock} from '../clinical/procedure-disposition.js';
const content=createServerClinicalContent({release:R10U_STAGING_RELEASE});
const cases=content.cases.filter(c=>c.clinicalRevision==='v2-candidate');
assert.equal(cases.length,10);
const members=[{id:'a',name:'A'},{id:'b',name:'B'}];
for(const c of cases)test(c.id+' rejects unprepared discharge and charges one verified displayed Vega hint only',async()=>{
 const roomId='r10u-safety-'+c.id,uid=roomId+':patient',setup={roomId,caseId:c.id,members,hostId:'a',mode:'coop',content,nowMs:0};
 let r=await createGuardRuntime(setup);
 try{
  const point=createWorld(content,{id:'a',name:'A'}).navigation.center(...content.beds[0].approach);
  r.motion('a',[point.x,point.y]);await r.advanceTo(20000);assert(r.claim('a',uid));
  const before=r.view('a').clinical;
  assert.equal(before.hintCount,0);
  const offer=await r.hint('a',{...before.hintBinding,op:'prepare',requestId:'prepare',verify:true});
  assert.equal(offer.status,'verified',JSON.stringify(offer));assert(offer.text&&offer.key);
  const request={...before.hintBinding,op:'displayed',requestId:'display',offerId:offer.offerId};
  const display=await r.hint('a',request);assert.equal(display.status,'displayed');
  assert.equal(display.hintCount,offer.chargeable?1:0);assert.deepEqual(await r.hint('a',request),display);
  assert.equal(r.view('a').clinical.hintCount,display.hintCount);
  const bad={id:'unsafe-discharge',text:'/disposicion alta',targetPatientUid:uid};
  await r.post('a',bad);const after=r.view('a');
  assert(!after.clinical.patient.caseEnded);assert.equal(after.clinical.progress.xp,0);assert.equal(after.claims.length,0);
  assert.equal(after.clinical.progress.penalties.length,1);assert.equal(after.clinical.progress.penalties[0].loss,15);
  await r.post('a',bad);assert.deepEqual(r.view('a').clinical.progress,after.clinical.progress);
  const saved=await r.checkpoint();r.dispose();r=await createGuardRuntime({...setup,nowMs:20000,checkpoint:saved});
  assert.equal(r.view('a').clinical.hintCount,display.hintCount);
  assert.deepEqual(r.view('a').clinical.progress,after.clinical.progress);
 }finally{r.dispose();}
});
test('CARD-01 only a patient-owned executing procedure blocks a transfer',()=>{
 const c=cases.find(c=>c.id==='CARD-01'),p={uid:'one',pendingTreatments:[],treatments:[]};
 assert.equal(procedureDispositionBlock(p,c,0,'procedimiento'),null);
 p.pendingTreatments=[{id:'coronary_reperfusion',status:'executing',patientUid:'other'}];
 assert.equal(procedureDispositionBlock(p,c,0,'procedimiento'),null);
 p.pendingTreatments[0].patientUid=p.uid;
 assert.equal(procedureDispositionBlock(p,c,0,'uti').reason,'procedure-in-progress');
});

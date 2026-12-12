import test from 'node:test';
import assert from 'node:assert/strict';
import {createServerClinicalContent} from './content.js';
import {R10U_STAGING_RELEASE} from '../content/clinical-release.js';
import {resolveR10UProfile} from '../content/r10u-profile.js';
import {createGuardSession} from '../clinical/guard-session.js';
import {diagnosticEcgSample,diagnosticEcgSvg} from '../ui/diagnostic-visuals.js';
const content=createServerClinicalContent({release:R10U_STAGING_RELEASE});
function admissions(id){
 const base=content.cases.find(c=>c.id===id),out=new Map();
 for(let i=0;i<256;i++){const uid='r10u-profile-'+id+'-'+i,r=resolveR10UProfile(base,uid);out.set(r.profile.id,{uid,...r});}
 return out;
}
test('R10U UID selection covers all five authored variants without mutating the catalogue',()=>{
 const before=JSON.stringify(content.cases);
 assert.deepEqual([...admissions('CARD-01').keys()].sort(),['anterior','inferior','posterior']);
 assert.deepEqual([...admissions('RESP-05').keys()].sort(),['baseline','stable-hypoxemic']);
 assert.equal(JSON.stringify(content.cases),before);
});
test('R10U native guard preserves posterior ECG and profile across checkpoint recovery',async()=>{
 const {uid,profile,caseData}=admissions('CARD-01').get('posterior');
 const start=checkpoint=>createGuardSession({roomId:'r10u-profile-recovery',mode:'solo',actorId:'a',actorName:'A',patient:{uid,caseId:'CARD-01'},content,checkpoint,resolveContext:()=>({patientUid:uid,focusedNpc:'nurse'})});
 let s=start();
 try{
  const a=await s.post({id:'posterior-ecg',text:'/estudio g_card01_ecg_posterior'});
  assert.equal(a.clinical?.[0]?.status,'pending');
  s.advance(10);await s.flush();
  const before=s.read().patient.orders.find(o=>o.id==='g_card01_ecg_posterior');
  assert.equal(before.result,caseData.studies.find(o=>o.id===before.id).result);
  assert.equal(before.visual.pattern,'stemi-posterior-positive');
  const saved=await s.checkpoint();
  assert.deepEqual(saved.caseProfile,profile);
  s.dispose();s=start(saved);
  assert.deepEqual(s.read().patient.orders.find(o=>o.id===before.id),before);
  assert.throws(()=>start({...saved,caseProfile:{id:'inferior',revision:2}}),/incompatible R10U clinical profile/);
 }finally{s.dispose();}
});
test('R10U stable hypoxemic PE native gas sample and UID profile remain correlated',async()=>{
 const {uid,caseData,profile}=admissions('RESP-05').get('stable-hypoxemic');
 const s=createGuardSession({roomId:'r10u-pe-profile',mode:'solo',actorId:'a',actorName:'A',patient:{uid,caseId:'RESP-05'},content,resolveContext:()=>({patientUid:uid,focusedNpc:'nurse'})});
 try{
  const a=await s.post({id:'abg',text:'/estudio g_v2_routine_resp_05_abg'});
  assert.equal(a.clinical?.[0]?.status,'pending');s.advance(15);await s.flush();
  const order=s.read().patient.orders.find(o=>o.id==='g_v2_routine_resp_05_abg');
  assert.equal(order.result,caseData.studies.find(o=>o.id===order.id).result);
  assert.deepEqual((await s.checkpoint()).caseProfile,profile);
 }finally{s.dispose();}
});
test('R10U ECG renders inferior and posterior morphology and dedicated right/posterior leads',()=>{
 for(const pattern of ['stemi-inferior','stemi-posterior','stemi-right-negative','stemi-posterior-negative','stemi-posterior-positive']){
  const svg=diagnosticEcgSvg({kind:'ecg',pattern,hr:80});
  assert(svg.includes('<svg'));assert(!/NaN|undefined/.test(svg));
  if(pattern==='stemi-right-negative'){assert(svg.includes('data-lead="V3R"'));assert(!svg.includes('data-lead="II"'));}
  if(pattern.startsWith('stemi-posterior-')){assert(svg.includes('data-lead="V9"'));assert(!svg.includes('data-lead="II"'));}
 }
 assert(diagnosticEcgSample('stemi-inferior',80,.08,'II')>diagnosticEcgSample('sinus',80,.08,'II'));
 assert(diagnosticEcgSample('stemi-posterior',80,.08,'V2')<diagnosticEcgSample('sinus',80,.08,'V2'));
});


test('cached server definitions never share clinical state or study receipts between admissions',async()=>{
 const base=content.cases.find(c=>c.id==='CARD-01'),uids=[];
 for(let i=0;uids.length<2;i++){const uid='same-profile-'+i;if(resolveR10UProfile(base,uid).profile.id==='posterior')uids.push(uid);}
 const sessions=uids.map((uid,i)=>createGuardSession({roomId:'cache-isolation-'+i,mode:'solo',actorId:'a',actorName:'A',patient:{uid,caseId:'CARD-01'},content,resolveContext:()=>({patientUid:uid,focusedNpc:'nurse'})}));
 try{
  assert(Object.isFrozen(content));assert(Object.isFrozen(base.studies[0]));
  const [a,b]=sessions;const order=await a.post({id:'same-event',text:'/estudio g_card01_ecg_posterior'});assert.equal(order.clinical?.[0]?.status,'pending');a.advance(10);await a.flush();
  assert.equal(b.read().patient.orders.length,0);assert.equal(b.read().room.transcript.length,0);
  const other=await b.post({id:'same-event',text:'/estudio g_card01_ecg_posterior'});assert.equal(other.clinical?.[0]?.status,'pending');b.advance(10);await b.flush();
  assert.equal(a.read().patient.orders[0].patientUid,uids[0]);assert.equal(b.read().patient.orders[0].patientUid,uids[1]);
 }finally{sessions.forEach(s=>s.dispose());}
});

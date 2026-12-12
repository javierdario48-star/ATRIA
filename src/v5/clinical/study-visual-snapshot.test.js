import test from 'node:test';
import assert from 'node:assert/strict';
import {createServerClinicalContent} from '../server/content.js';
const clinicalContent=createServerClinicalContent({release:'certified'});
import {visualV2Packs} from '../content/packs/visual-v2-packs.js';
import {stageOfflineV2Packs} from '../content/packs/offline-v2-packs.js';
import {createStudyService} from './studies.js';
import {diagnosticEcgSample,diagnosticEcgSvg,diagnosticVisualHTML} from '../ui/diagnostic-visuals.js';
const candidates=visualV2Packs.flatMap(p=>p.cases),iam=candidates.find(c=>c.id==='CARD-01');
test('eight revisions compile without changing certified 55 case identities',()=>{
 const v1=clinicalContent.cases,staged=stageOfflineV2Packs(v1.slice(0,25),v1.slice(25),visualV2Packs);
 const all=[...staged.baseCases,...staged.additionalCases];
 assert.equal(all.length,55);assert.equal(new Set(all.map(c=>c.id)).size,55);
 assert.equal(all.filter(c=>c.visualStudies).length,8);
 assert(v1.every(c=>!c.visualStudies));assert.equal(iam.clinicalPolicy.complications.length,2);
});
const request=(id,eventId,t)=>({id,eventId,actorId:'doctor',atMinute:t,atNativeMinute:t});
test('real study service freezes ECG, normal chest and manifested pulmonary edema per sample',()=>{
 let service=createStudyService([iam]);const p={uid:'patient',caseId:iam.id,orders:[],liveVitals:{hr:104,spo2:94},policyState:{nativeMinute:1,complications:[]}};
 assert.equal(service.request(p,request('g_card01_ecg','ecg',1)).status,'pending');
 assert.equal(service.request(p,request('g_card01_v2_cxr','rx1',1)).status,'pending');
 assert.equal(p.orders[0].visual.pattern,'stemi-anterior');assert.equal(p.orders[0].visual.hr,104);
 assert.equal(p.orders[1].visual.asset,'cxr-normal-v1');
 assert.equal(diagnosticVisualHTML(p.orders[0]),'');
 service.advance(p,9,9);
 assert.equal((diagnosticEcgSvg(p.orders[0].visual).match(/data-lead=/g)||[]).length,13);
 p.liveVitals.hr=120;p.liveVitals.spo2=85;p.policyState={nativeMinute:15,complications:[{id:'card01-v2-pulmonary-edema',status:'active',onsetAt:12,severity:.5}]};
 service.request(p,request('g_card01_v2_cxr','rx2',15));service.advance(p,22,22);
 assert.equal(p.orders[2].visual.asset,'cxr-edema-v1');assert.match(p.orders[2].result,/edema pulmonar/);
 assert.equal(p.orders[1].visual.asset,'cxr-normal-v1');assert.equal(p.orders[0].visual.hr,104);
 const restored=structuredClone(p);service=createStudyService([iam]);
 assert.equal(service.request(restored,request('g_card01_v2_cxr','rx2',30)).status,'executed');
 assert.equal(restored.orders.length,3);assert.deepEqual(restored.orders[2].visual,p.orders[2].visual);
 restored.policyState.complications[0].status='recovered';restored.policyState.nativeMinute=40;
 service.request(restored,request('g_card01_v2_cxr','rx3',40));assert.equal(restored.orders[3].visual,undefined);assert.match(restored.orders[3].result,/no modelado/);
});
test('fallback ECG is adjusted to captured rate and absent abnormal asset never shows normal image',()=>{
 const c=candidates.find(c=>c.id==='RESP-04'),service=createStudyService([c]),p={uid:'p',caseId:c.id,orders:[],liveVitals:{hr:128}};
 service.request(p,request('electrocardiograma','e',1));
 assert.equal(p.orders[0].visual.pattern,'sinus');assert.equal(p.orders[0].visual.hr,128);
 const cxr=c.studies.find(x=>x.id==='g_resp04_cxr');
 service.request(p,request(cxr.id,'r',2));service.advance(p,100,100);
 assert.equal(diagnosticVisualHTML(p.orders[1],{'cxr-normal-v1':'data:image/jpeg;base64,AAAA'}),'');
});

test('ECG numerical morphology: limb identities, regional ST, LVH voltage and capture',()=>{
 for(const pattern of ['sinus','stemi-anterior','lvh-voltage'])for(const hr of [35,60,104,180])for(const t of [0,.025,.08,.2,.51]){
  const s=lead=>diagnosticEcgSample(pattern,hr,t,lead);
  assert(Math.abs(s('III')-(s('II')-s('I')))<1e-10);
  assert(Math.abs(s('aVR')+(s('I')+s('II'))/2)<1e-10);
  assert(Math.abs(s('aVL')-(s('I')-s('II')/2))<1e-10);
  assert(Math.abs(s('aVF')-(s('II')-s('I')/2))<1e-10);
 }
 const delta=lead=>diagnosticEcgSample('stemi-anterior',60,.085,lead)-diagnosticEcgSample('sinus',60,.085,lead);
 assert(delta('V2')>.2&&delta('V3')>.2&&delta('V4')>.2);
 assert(delta('III')<-.1&&delta('aVF')<-.08);
 const s=diagnosticEcgSample('lvh-voltage',60,.025,'V1');
 const r=diagnosticEcgSample('lvh-voltage',60,0,'V5');
 assert(-s+r>=3.5);
 assert(diagnosticEcgSample('sinus',0,0,'I')===null);
 const hf=candidates.find(c=>c.id==='CARD-03'),service=createStudyService([hf]);
 const p={uid:'hf',caseId:hf.id,orders:[],liveVitals:{hr:118}};
 service.request(p,request('g_card03_ecg','h1',1));
 assert.equal(p.orders[0].visual.pattern,'lvh-voltage');
 assert.equal(p.orders[0].visual.hr,118);
 assert.equal((diagnosticEcgSvg(p.orders[0].visual).match(/data-lead=/g)||[]).length,13);
});

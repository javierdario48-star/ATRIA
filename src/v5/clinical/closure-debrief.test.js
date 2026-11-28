import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {confirmedRespiratoryAdverse} from './clinical-risk.js';
import {createClosureDebrief} from './closure-debrief.js';
import {caseDebriefHTML} from '../ui/case-debrief.js';
import {createGuardSession} from './guard-session.js';
const read=n=>JSON.parse(readFileSync(new URL('../content/'+n+'.json',import.meta.url)));
const content={cases:read('cases'),therapies:read('therapies'),defaultDoses:read('default-doses')};
const cirr=content.cases.find(x=>x.id==='CIRR-001');
const quality=(extra=0,adverse=0)=>({
 score:100-Math.min(5,extra*2)-Math.min(20,adverse*5),
 diagnosis:15,history:15,safety:25,studies:15,treatment:25,
 efficiency:5-Math.min(5,extra*2),
 penalty:Math.min(5,extra*2)+Math.min(20,adverse*5),
 extraStudies:extra});
test('V4-native scoring exposes four truthful scorecard divisions without synthetic XP',()=>{
 const stable={uid:'P',administrationLog:[],liveVitals:{spo2:96,rr:20}};
 const good=createClosureDebrief(stable,cirr,quality());
 assert.equal(good.score,100);
 assert.equal(good.earned.reduce((s,r)=>s+r.points,0),100);
 assert.deepEqual(good.deductions,[]);
 assert.deepEqual(good.missing,[]);
 const ugly={uid:'P',liveVitals:{spo2:90,rr:30},
   administrationLog:[{id:'fluid',patientUid:'P',sourceEventId:'A',
     dose:{amount:4000,unit:'ml'}}]};
 assert.equal(confirmedRespiratoryAdverse(ugly,cirr).adverseCount,1);
 const report=createClosureDebrief(ugly,cirr,quality(1,1));
 assert.equal(report.score,93);
 assert.deepEqual(report.deductions.map(x=>x.points),[-2,-5]);
 assert(report.unnecessary.some(x=>x.includes('Sobrecarga')));
 assert(report.unnecessary.some(x=>x.includes('estudios')));
 const markup=caseDebriefHTML({destination:'sala',xp:122,quality:quality(1,1),debrief:report});
 for(const phrase of ['Sumaste puntos','Te descontaron','Te faltó','No debías hacer',
  'Estudios innecesarios','Sobrecarga IV','XP final obtenida</span><b class="score-gain">122 XP'])
  assert(markup.includes(phrase),phrase);
 assert(!/script>/.test(markup));
});
test('scorecard reports unearned optional points separately from clinical closure barriers',()=>{
 const q={...quality(),history:4,studies:7,score:81};
 const result=createClosureDebrief({uid:'P',administrationLog:[],liveVitals:{}},cirr,q);
 assert.equal(result.score,81);
 assert.equal(result.deductions.length,0);
 assert(result.missing.some(x=>/anamnesis/i.test(x)));
 assert(result.missing.some(x=>/estudios/i.test(x)));
});
test('real 4L harmful fluid contributes adverse penalty to compatible clinical policy snapshots',async()=>{
 const s=createGuardSession({roomId:'score-harm',mode:'solo',actorId:'doc',actorName:'Doctor',
  patient:{uid:'P',caseId:'CIRR-001'},content,resolveContext:()=>({patientUid:'P'})});
 let i=0;const send=text=>s.post({id:'m'+(++i),text});
 try{
  await send('Enfermera una vía');
  await send('Enfermera Ringer 4 litros');
  s.advance(.81);await s.flush();s.advance(55);await s.flush();
  const state=s.read();
  assert.equal(state.exposure.confirmedCrystalloidMl,4000);
  assert.equal(confirmedRespiratoryAdverse(state.patient,cirr).adverseCount,1);
  assert.equal(state.closure.quality.penalty>=5,true);
  assert.equal(state.closure.quality.score<100,true);
 }finally{s.dispose();}
});

test('case feedback names concrete omitted actions without truncating the learning list',async()=>{
 const s=createGuardSession({roomId:'debrief-specific',mode:'solo',actorId:'doc',actorName:'Doc',
  patient:{uid:'P',caseId:'CIRR-001'},content,resolveContext:()=>({patientUid:'P'})});
 try{
  await s.post({id:'diagnosis',text:'/diagnostico cirrosis'});
  await s.post({id:'closure',text:'/cierre-parcial observacion'});
  const d=s.read().patient.closure.debrief;
  assert(d.missing.length>0);
  assert(d.missing.some(x=>/Espironolactona|Restricción de sodio|Hepatograma|Ecografía|distensión abdominal/i.test(x)));
  assert(!d.missing.some(x=>/Completar los estudios pertinentes|Completar las intervenciones recomendadas/.test(x)));
 }finally{s.dispose();}
});

test('missing history names questions, not the authored answers, and completed actions are not omitted',()=>{
 const c={...cirr,requiredHistory:['allergies','meds','risk'],intents:[{id:'allergies',reveal:'ALERGIA OCULTA'}],
  keyStudies:['s'],studies:[{id:'s',label:'Glucemia capilar',result:'RESULTADO OCULTO'}],keyInterventions:[]};
 const q={...quality(),history:5,studies:0,score:75};
 const d=createClosureDebrief({uid:'P',administrationLog:[],liveVitals:{}},c,q,
  {historyAnswered:['meds'],historyRelevant:c.requiredHistory,keyStudies:['s'],studies:[],keyInterventions:[],treatments:[]});
 assert(d.missing.some(x=>/Preguntar alergias/.test(x)));
 assert(d.missing.some(x=>/Pedir o revisar Glucemia capilar/.test(x)));
 assert(!d.missing.some(x=>/ALERGIA OCULTA|RESULTADO OCULTO|Preguntar por medicación/.test(x)));
});

test('extra study names are exactly the scored orders, repetitions grouped and other patients excluded',()=>{
 const p={uid:'P',administrationLog:[],orders:[{id:'cbc',label:'Hemograma',patientUid:'P',sourceEventId:'1'},{id:'cbc',label:'Hemograma',patientUid:'P',sourceEventId:'2'},{id:'renal',label:'Función renal',patientUid:'P',sourceEventId:'3'},{id:'other',label:'No pertenece al paciente',patientUid:'Q',sourceEventId:'4'}]};
 const d=createClosureDebrief(p,cirr,quality(3),{extraStudyIds:['cbc','cbc','renal']});
 assert.deepEqual(d.unnecessaryStudies.map(x=>x.sourceEventId),['1','2','3']);
 assert.equal(d.unnecessary.length,2);assert.match(d.unnecessary[0],/Hemograma.*×2/);assert.match(d.unnecessary[1],/Función renal/);assert.equal(d.score,95);
});
test('a documented ongoing infusion is not a missing order or a completed dose',()=>{
 const c={...cirr,keyInterventions:['alteplase_stroke']};
 const d=createClosureDebrief({uid:'P',administrationLog:[]},c,{...quality(),treatment:0,score:75},
  {extraStudyIds:[],keyInterventions:['alteplase_stroke'],treatments:[],continuing:['alteplase_stroke']});
 assert(!d.missing.some(x=>/alteplasa/i.test(x)));assert(d.continuity.some(x=>/alteplasa.*continúa/i.test(x)));assert.equal(d.score,75);
 assert.match(caseDebriefHTML({destination:'sala',xp:100,quality:{score:75},debrief:d}),/Tratamientos en continuidad/);
});

import {executePatientDialogue} from './patient-dialogue.js';
import {evaluateHistoricalGastroDisposition} from './gastro-closure-v5.js';
import {initialCirrVitals,parseCirrDose,advanceCirrVitals} from './native-cirr.js';
import {nativeCaseXP} from './progression.js';
import {confirmedClinicalMissteps} from './clinical-risk.js';
import {createClosureDebrief} from './closure-debrief.js';
import {partialDisposition} from './partial-closure.js';
import {unrescuedTransferReactions} from './transfer-continuation.js';
import {createIVAdministration} from './native-medications.js';
import {matchesMedicationAllergy487} from './medication-safety-487.js';
import {EXAM_TECHNIQUES,initializeExamination,executePhysicalExam} from './physical-exam.js';
import {executeObservation,executeVenousAccess,executeOxygenSupport,recordClinicalReassessment,prepareDispositionReassessment,postInterventionReassessments,assessDischarge} from './observations.js';
import {initialCaseEcg} from './ecg-morphology.js';
import {createSurgicalConsultation} from './surgical-consultation.js';
import {publicReceiverRecord} from './public-receiver-record.js';

const copy=x=>structuredClone(x);
export const CIRR_EXAM_NAMES=EXAM_TECHNIQUES;
export function closureSnapshot(p,c,destination){return {
 caseId:c.id,diagnosis:p.diagnosis,acceptedDiagnoses:c.dx,historyAnswered:p.intentHistory.map(x=>x.id),historyRelevant:c.requiredHistory,
 examDone:p.examDone,examRegionsCount:p.examDone?2:Object.keys(p.exam).length?1:0,vitalsKnown:!!p.lastVitalsKnown,reassessments:postInterventionReassessments(p),
 studiesDone:p.orders.filter(o=>o.status==='done').map(o=>o.id),extraStudies:p.orders.filter(o=>!c.keyStudies.includes(o.id)).map(o=>o.id),
 keyStudies:c.keyStudies,keyInterventions:c.keyInterventions,delivered:p.treatments.filter(t=>!matchesMedicationAllergy487(p,t.id)).map(t=>t.id),consultsDone:[],disposition:destination,
 sys:p.liveVitals.sys,hr:p.liveVitals.hr,spo2:p.liveVitals.spo2,rr:p.liveVitals.rr,initialSys:initialCirrVitals(c).sys,
 dead:!!p.patientDied,ended:p.caseEnded,
  adverseCount:confirmedClinicalMissteps(p,c).adverseCount,autonomy:100,uid:p.uid};}

/** One migrated native care executor, operating on the SAME patient as C1.
 * No UI, timers, global binding, pharmacology wrapper or alternate patient state.
 */
export function createCirrCare(p,c,{mode,defaultDoses,progress,cases,publicReceiverCases=cases,checkpoint=null,clinicalClock,nursingWorkPending=()=>false}){
 if(c.id!=='CIRR-001')throw Error('C2 care only supports CIRR-001');
 Object.assign(p,{liveVitals:initialCirrVitals(c),baselineVitals:initialCirrVitals(c),ecg:initialCaseEcg(c),intentHistory:[],exam:{},examDone:false,lastVitalsKnown:null,
  diagnosis:'',reassessments:0,lastReassessment:null,pendingTreatments:[],administrationLog:[],procedures:{},venousAccessCount:0,consults:[],pendingConsults:[],caseEnded:false,closure:null});
 initializeExamination(p);
 const pending=new Map(copy(checkpoint?.pending??[]));
 const rejected=(cmd,reason,message)=>({status:'rejected',eventId:cmd.eventId,patientUid:p.uid,reason,
  ...(message?{receipt:{eventId:cmd.eventId,patientUid:p.uid,message}}:{})});
 const executed=(cmd,data)=>({status:'executed',eventId:cmd.eventId,patientUid:p.uid,
  receipt:{eventId:cmd.eventId,patientUid:p.uid,actorId:cmd.actorId,kind:cmd.intent.kind,id:cmd.intent.id,...data}});
 const txReceipt=(cmd,t,reused=false)=>executed(cmd,{therapyId:t.id,sourceEventId:t.sourceEventId,dose:copy(t.dose),
  ...(t.action?{action:t.action,route:t.route,previousDose:copy(t.previousDose)}:{}),
  administeredAtRealSecond:t.administeredAtRealSecond,administeredAtNativeMinute:t.administeredAtNativeMinute,reused,
  message:(reused?'Ya ejecutado por la indicación original: ':t.action==='stop'?'Suspensión confirmada: ':t.id==='sal_restriccion'?'Conducta registrada: ':'Administración confirmada: ')+t.label+(t.dose?' · '+t.dose.display:'')+'.'});
 const ivMedicines=createIVAdministration(p,{doses:defaultDoses,proof:txReceipt,rejected,checkpoint:checkpoint?.iv});
 function finalize(cmd,evaluation){
  const xp=nativeCaseXP({score:evaluation.quality.score,mode});
  const receipt={kind:'clinical.closure',eventId:cmd.eventId,patientUid:p.uid,actorId:cmd.actorId,caseId:c.id,
   destination:cmd.intent.id,quality:copy(evaluation.quality),debrief:createClosureDebrief(p,c,evaluation.quality,evaluation.scoringEvidence),xp,closed:true};
  progress.award(receipt);p.caseEnded=true;p.closure=copy(receipt);
  return executed(cmd,{closure:copy(receipt),message:'Caso cerrado: '+cmd.intent.id+' · '+evaluation.quality.score+'/100 · +'+xp+' XP.'});
 }
 const surgery=createSurgicalConsultation(p,c,{cases,publicReceiverCases,executed,readiness,nursingWorkPending,
  previewReadiness:(_destination,cmd,clock)=>{const proposed=copy(p);prepareDispositionReassessment(proposed,clock,cmd);return publicReceiverRecord(proposed);},
  prepareTransfer:(cmd,clock)=>prepareDispositionReassessment(p,clock,cmd),
  acceptTransfer:(cmd,consult)=>{
   if(p.caseEnded||p.patientDied)return rejected(cmd,'patient-not-active');
   if(p.pendingTreatments.length||nursingWorkPending())return rejected(cmd,'pending-clinical-treatment');
   if(unrescuedTransferReactions(p,c,clinicalClock?.().nativeMinute??p.phys?.lastNativeMinute??0).length)return rejected(cmd,'stabilization-insufficient');
   const evaluation=partialDisposition(p,c,cmd.intent.id,readiness(cmd.intent.id),{cases,receiverAcceptance:consult});
   return evaluation.ready?finalize(cmd,evaluation):rejected(cmd,'closure-not-ready',evaluation.missing.join(' '));
  },checkpoint:checkpoint?.surgery});
 function readiness(destination,patient=p){
  const out=evaluateHistoricalGastroDisposition(closureSnapshot(patient,c,destination));
  if(unrescuedTransferReactions(p,c,clinicalClock?.().nativeMinute??p.phys?.lastNativeMinute??0).length){
   out.ready=false;out.action=null;
   out.missing.push('Reacción alérgica grave activa: falta un rescate confirmado posterior al desencadenante antes del traslado.');
  }
  if(p.pendingTreatments.length||p.pendingConsults.length){out.ready=false;out.action=null;out.missing.push('Esperar la ejecución o resolución de las intervenciones y consultas pendientes.');}
  return out;
 }
 return Object.freeze({
  checkpoint:()=>copy({pending:[...pending],iv:ivMedicines.checkpoint(),surgery:surgery.checkpoint()}),
  readiness,
  execute(cmd,clock){
   if(cmd.patientUid!==p.uid)return rejected(cmd,'wrong-patient');
   if(p.caseEnded)return rejected(cmd,'patient-not-active');
   const {intent}=cmd;
   const dialogue=executePatientDialogue(p,c,cmd,clock);if(dialogue)return dialogue;
   const exam=executePhysicalExam(p,c,cmd,clock);if(exam)return exam;
   const observation=executeObservation(p,cmd,clock);if(observation)return observation;
   const access=executeVenousAccess(p,cmd);if(access)return access;
   const oxygen=executeOxygenSupport(p,cmd,clock);if(oxygen)return oxygen;
   const consult=surgery.request(cmd,clock);if(consult)return consult;
   const iv=ivMedicines.request(cmd,clock);if(iv)return iv;
   if(intent.kind==='therapy.request'&&['espironolactona','sal_restriccion','paracentesis_ter'].includes(intent.id)){
    let dose=null;
    if(intent.id==='espironolactona'){try{dose=parseCirrDose(intent.clause||intent.sourceText,defaultDoses?.espironolactona);}catch(error){return rejected(cmd,error.message,'Dosis o vía no validada en C2. Esquema disponible: espironolactona 100 mg oral. No administrado.');}}
    const existing=p.treatments.find(t=>t.id===intent.id);if(existing)return txReceipt(cmd,existing,true);
    const job=pending.get(intent.id);
    if(job){job.commands.push(copy(cmd));return {status:'pending',eventId:cmd.eventId,patientUid:p.uid};}
    const label=c.interventions.find(i=>i.id===intent.id)?.label||intent.id;
    if(intent.id==='sal_restriccion'){
     const t={id:intent.id,label,dose,route:'documented',kind:'documented-clinical-conduct',
      sourceEventId:cmd.eventId,patientUid:p.uid,actorId:cmd.actorId,administeredAtNativeMinute:clock.nativeMinute,administeredAtRealSecond:clock.clinicalMinute};
     p.treatments.push(t);return txReceipt(cmd,t);
    }
    const task={id:intent.id,label,dose,sourceEventId:cmd.eventId,patientUid:p.uid,actorId:cmd.actorId,
     readyAtRealSecond:clock.clinicalMinute+.55,commands:[copy(cmd)]};
    pending.set(intent.id,task);p.pendingTreatments.push({id:task.id,sourceEventId:task.sourceEventId,patientUid:p.uid,readyAtRealSecond:task.readyAtRealSecond});
    return {status:'pending',eventId:cmd.eventId,patientUid:p.uid};
   }
   if(intent.kind==='patient.reassess'){
    return executed(cmd,{assessment:recordClinicalReassessment(p,clock,cmd.eventId),message:'Reevaluación registrada. PA '+Math.round(p.liveVitals.sys)+'/'+Math.round(p.liveVitals.dia)+' · FC '+Math.round(p.liveVitals.hr)+'. Ascitis y respuesta diurética no tienen cinética modelada en la semilla original; continuar seguimiento.'});
   }
   if(intent.kind==='diagnosis.record'){
    p.diagnosis=intent.value;return executed(cmd,{diagnosis:p.diagnosis,message:p.diagnosis?'Impresión diagnóstica registrada: '+p.diagnosis+'.':'Impresión diagnóstica borrada.'});
   }
   if(intent.kind==='case.close'){
    if(intent.id!=='alta')prepareDispositionReassessment(p,clock,cmd);
    const strict=intent.id==='alta'?assessDischarge(p,clock,cmd,readiness):readiness(intent.id);
    const evaluation=intent.partial?partialDisposition(p,c,intent.id,strict,{cases}):strict;
    if(!evaluation?.ready)return rejected(cmd,'closure-not-ready',(evaluation?.missing||['Destino no disponible.']).join(' '));
    return finalize(cmd,evaluation);
   }
   return rejected(cmd,'clinical-action-not-migrated');
  },
  advance(clockBefore,clockAfter,dt){
   const completions=[];if(p.caseEnded)return completions;
   // Split at the original 550ms preparation boundary. An order does not
   // contribute to physiology before the native administration actually occurs.
   let cursor=clockBefore.clinicalMinute;
   const due=[
    ...[...pending.values()].filter(t=>t.readyAtRealSecond<=clockAfter.clinicalMinute+1e-9),
    ...ivMedicines.due(clockBefore,clockAfter),...surgery.due(clockBefore,clockAfter)
   ].sort((a,b)=>a.readyAtRealSecond-b.readyAtRealSecond);
   for(const task of due){
    const at=Math.max(cursor,task.readyAtRealSecond);advanceCirrVitals(p,c,at-cursor,clockBefore.nativeMinute+(clockAfter.nativeMinute-clockBefore.nativeMinute)*(dt>0?(at-clockBefore.clinicalMinute)/dt:0));cursor=at;
    const fraction=dt>0?(at-clockBefore.clinicalMinute)/dt:0;
    const nativeMinute=clockBefore.nativeMinute+
      (clockAfter.nativeMinute-clockBefore.nativeMinute)*fraction;
    if(surgery.owns(task)){
     completions.push(...surgery.finish(task,at));
    }else if(ivMedicines.owns(task)){
     completions.push(...ivMedicines.finish(task,at,nativeMinute));
    }else{
     const t={id:task.id,label:task.label,dose:copy(task.dose),sourceEventId:task.sourceEventId,
      patientUid:p.uid,actorId:task.actorId,administeredAtRealSecond:at,
      administeredAtNativeMinute:nativeMinute,completedAtRealSecond:at,completedAtNativeMinute:nativeMinute,
      completionStatus:'completed',...(task.id==='espironolactona'?{route:'oral',kind:'medication.administered'}:
       {route:'procedure',kind:'procedure.performed',performed:true})};
     p.treatments.push(t);p.administrationLog.push(copy(t));pending.delete(task.id);
     p.pendingTreatments=p.pendingTreatments.filter(x=>x.sourceEventId!==task.sourceEventId);
     for(const cmd of task.commands)completions.push(txReceipt(cmd,t));
    }
   }
   advanceCirrVitals(p,c,Math.max(0,clockAfter.clinicalMinute-cursor),clockAfter.nativeMinute);return completions;
  },
  dispose(){pending.clear();ivMedicines.dispose();surgery.dispose();p.pendingTreatments=[];}
 });
}

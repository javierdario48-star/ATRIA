// Shared native clinical executor. Case policies supply physiology and closure;
// the authority, IV tasks, consultation, bedside receipts and XP remain unique.
import {executePatientDialogue} from './patient-dialogue.js';
import {initializeExamination,executePhysicalExam} from './physical-exam.js';
import {executeObservation,executeVenousAccess,executeOxygenSupport,recordClinicalReassessment,prepareDispositionReassessment,assessElectiveDisposition} from './observations.js';
import {initialCaseEcg} from './ecg-morphology.js';
import {nativeCaseXP} from './progression.js';
import {createClosureDebrief} from './closure-debrief.js';
import {partialDisposition} from './partial-closure.js';
import {createIVAdministration,nativeTreatmentDefinition,parseNativeProcedureDose} from './native-medications.js';
import {clinicalInterventionEligibility,clinicalInterventionCapability} from './native-medication-eligibility.js';
import {createSurgicalConsultation} from './surgical-consultation.js';
import {GASTRO_CASE_CONDUCTS} from './gastro-expansion-policies.js';
import {GASTRO_CONDUCT_DOSES} from './gastro-medication-rules.js';
import {clinicalTransferContinuation,unrescuedTransferReactions} from './transfer-continuation.js';
import {publicReceiverRecord} from './public-receiver-record.js';

import {isV2,specialistService,procedureReview} from './v2-action-risk.js';

const copy=x=>structuredClone(x);
export function createAcuteCare(p,c,{mode,defaultDoses,progress,cases,publicReceiverCases=cases,checkpoint=null,clinicalClock,nursingWorkPending},policy){
 Object.assign(p,{liveVitals:policy.initialVitals(c),baselineVitals:policy.initialVitals(c),ecg:initialCaseEcg(c),intentHistory:[],exam:{},examDone:false,
  lastVitalsKnown:null,diagnosis:'',reassessments:0,lastReassessment:null,
  pendingTreatments:[],administrationLog:[],procedures:{},venousAccessCount:0,
  consults:[],pendingConsults:[],caseEnded:false,closure:null});
 initializeExamination(p);policy.initialize?.(p,c);
 const nutritionAvailable=(policy.conducts||[]).includes('npo')&&c.interventions.some(item=>item.id==='npo');
 function currentOralNutritionDecision(){
  if(p.oralNutritionDecision?.patientUid===p.uid)return p.oralNutritionDecision;
  // Older checkpoints only stored the native fasting conduct.
  const fasting=p.treatments.find(t=>t.id==='npo'&&t.patientUid===p.uid);
  return fasting?{decision:'npo',patientUid:p.uid,actorId:fasting.actorId,sourceEventId:fasting.sourceEventId,
   recordedAtRealSecond:fasting.administeredAtRealSecond,recordedAtNativeMinute:fasting.administeredAtNativeMinute}:null;
 }
 function recordOralNutritionDecision(cmd,clock,decision){
  p.oralNutritionDecision={decision,patientUid:p.uid,actorId:cmd.actorId,sourceEventId:cmd.eventId,
   recordedAtRealSecond:clock.clinicalMinute,recordedAtNativeMinute:clock.nativeMinute};
  return copy(p.oralNutritionDecision);
 }
 const rejected=(cmd,reason,message)=>({status:'rejected',eventId:cmd.eventId,patientUid:p.uid,reason,
  ...(message?{receipt:{eventId:cmd.eventId,patientUid:p.uid,message}}:{})});
 const executed=(cmd,data)=>({status:'executed',eventId:cmd.eventId,patientUid:p.uid,
  receipt:{eventId:cmd.eventId,patientUid:p.uid,actorId:cmd.actorId,kind:cmd.intent.kind,id:cmd.intent.id,...data}});
 const proof=(cmd,t,reused=false,oralNutritionDecision)=>executed(cmd,{therapyId:t.id,sourceEventId:t.sourceEventId,
  dose:copy(t.dose),administeredAtRealSecond:t.administeredAtRealSecond,
  ...(oralNutritionDecision?{oralNutritionDecision}:{}),
  ...(t.regimen||t.kind==='procedure.performed'?{route:t.route,regimen:copy(t.regimen),
   status:t.status,completionStatus:t.completionStatus,deliveryFraction:t.deliveryFraction,
   completedAtRealSecond:t.completedAtRealSecond,completedAtNativeMinute:t.completedAtNativeMinute,
   ...(t.kind==='procedure.performed'?{procedureId:t.id,performed:true,performedKind:t.kind,
    ...(t.resultSafe!==undefined?{resultSafe:t.resultSafe}:{}),...(t.clinicalAdvisories?.length?{clinicalAdvisories:copy(t.clinicalAdvisories)}:{})}:{}),
   ...(t.moleculeId?{moleculeId:t.moleculeId}:{}),...(t.infusionDose?{infusionDose:copy(t.infusionDose)}:{})}:{}),
  ...(t.action?{action:t.action,route:t.route,previousDose:copy(t.previousDose)}:{}),
  administeredAtNativeMinute:t.administeredAtNativeMinute,reused,
  message:(reused?'Ya confirmado por la orden original: ':t.action==='stop'?'Suspensión confirmada: ':t.id==='npo'?'Conducta registrada: ':
   t.kind==='procedure.performed'?'Procedimiento completado: ':'Administración confirmada: ')+t.label+
   (t.dose?' · '+t.dose.display:'')+'.'+(t.id==='swallow_screen'?
    t.resultSafe?' Deglución segura documentada.':' Cribado no seguro; mantener ayuno y valorar alternativa enteral.':'')});
 const pendingConducts=new Map(copy(checkpoint?.conducts??[]));
 const conductSeconds=Object.freeze({steroid:.8,aza:.8,ppi:.8,ngt:1.2,staging_order:.55,
  ...Object.fromEntries([...new Set(Object.values(GASTRO_CASE_CONDUCTS).flat())].map(id=>[id,1.1]))});
 const ivMedicines=createIVAdministration(p,{doses:defaultDoses,caseData:c,
  labels:id=>c.interventions.find(x=>x.id===id)?.label,
  proof,rejected,checkpoint:checkpoint?.iv});
 const surgery=createSurgicalConsultation(p,c,{cases,publicReceiverCases,executed,readiness,
  previewReadiness:(destination,cmd,clock)=>{
   // Formal observation can require an external receiver too. Preview the
   // same native routine handoff check without recording a reassessment on
   // a rejected decision; commit it only with actual receiver acceptance.
   const proposed=copy(p);prepareDispositionReassessment(proposed,clock,cmd);
   return publicReceiverRecord(proposed);
  },
  prepareTransfer:(cmd,clock)=>prepareDispositionReassessment(p,clock,cmd),
  acceptTransfer:completeAcceptedTransfer,nursingWorkPending,checkpoint:checkpoint?.surgery});
 function finalize(cmd,evaluation){
  const xp=nativeCaseXP({score:evaluation.quality.score,mode});
  const receipt={kind:'clinical.closure',eventId:cmd.eventId,patientUid:p.uid,actorId:cmd.actorId,
   caseId:c.id,destination:cmd.intent.id,quality:copy(evaluation.quality),
   debrief:createClosureDebrief(p,c,evaluation.quality,evaluation.scoringEvidence),xp,closed:true,
   handoff:clinicalTransferContinuation(p,c,cmd.intent.id)};
  progress.award(receipt);p.caseEnded=true;p.closure=copy(receipt);
  return executed(cmd,{closure:copy(receipt),message:policy.closureMessage(receipt)});
 }
 function completeAcceptedTransfer(cmd,consult){
  if(p.caseEnded)return rejected(cmd,'patient-not-active');
  if(!consult.accepted||consult.status!=='done')
   return rejected(cmd,'transfer-rejected',consult.advice);
  // The accepting service owns definitive surgery/procedure AFTER transfer.
  // Missing nonessential studies and treatments affect XP, not the handoff gate.
  // A confirmed pending drug is not discarded while the patient is leaving.
  if(clinicalTransferContinuation(p,c,cmd.intent.id).pendingBlockers.length)return rejected(cmd,'pending-clinical-treatment',
   'Esperá la administración pendiente antes de completar el traslado.');
  if(unrescuedTransferReactions(p,c,clinicalClock?.().nativeMinute??p.policyState?.nativeMinute??0).length)
   return rejected(cmd,'stabilization-insufficient','Resolver el rescate confirmado antes del traslado.');
  const assessed=readiness(cmd.intent.id),receiverAcceptance=consult.receiverProof?consult:null;
  if(!receiverAcceptance&&!cmd.intent.partial&&!assessed?.ready)
   return rejected(cmd,'closure-not-ready',(assessed?.missing||['Destino no disponible.']).join(' '));
  const evaluation=partialDisposition(p,c,cmd.intent.id,assessed,{cases,receiverAcceptance});
  if(!evaluation.ready)return rejected(cmd,'transfer-not-authorized',evaluation.missing.join(' '));
  return finalize(cmd,evaluation);
 }
 function readiness(destination,patient=p){
  const out=policy.evaluate(patient,c,destination);
  if(!out)return null;
  if(unrescuedTransferReactions(p,c,clinicalClock?.().nativeMinute??p.policyState?.nativeMinute??p.phys?.lastNativeMinute??0).length){
   out.ready=false;out.action=null;
   out.missing.push('Reacción alérgica grave activa: falta un rescate confirmado posterior al desencadenante antes del traslado.');
  }
  if(clinicalTransferContinuation(p,c,destination).pendingBlockers.length||p.pendingConsults.length){
   out.ready=false;out.action=null;out.missing.push('Esperar las administraciones y las respuestas del equipo receptor pendientes.');
  }
  return out;
 }
 return Object.freeze({
  checkpoint:()=>({iv:ivMedicines.checkpoint(),surgery:surgery.checkpoint(),conducts:[...pendingConducts]}),
  oralNutrition:()=>nutritionAvailable?{decision:copy(currentOralNutritionDecision())}:null,
  readiness,
  execute(cmd,clock){
   if(cmd.patientUid!==p.uid)return rejected(cmd,'wrong-patient');
   if(p.caseEnded)return rejected(cmd,'patient-not-active');
   const {intent}=cmd;
   if(intent.kind==='nutrition.record'&&intent.id==='oral'){
    if(!nutritionAvailable)return rejected(cmd,'oral-nutrition-unavailable');
    return executed(cmd,{sourceEventId:cmd.eventId,oralNutritionDecision:recordOralNutritionDecision(cmd,clock,'oral'),
     message:'Alimentación por boca autorizada.'});
   }
   const dialogue=executePatientDialogue(p,c,cmd,clock);if(dialogue)return dialogue;
   const exam=executePhysicalExam(p,c,cmd,clock);if(exam)return exam;
   const observation=executeObservation(p,cmd,clock);if(observation)return observation;
   const access=executeVenousAccess(p,cmd);if(access)return access;
   const oxygen=executeOxygenSupport(p,cmd,clock);if(oxygen)return oxygen;
   if(['therapy.request','procedure.request'].includes(intent.kind)){
    const issue=clinicalInterventionCapability(p,c,intent.id,clock);
    if(issue)return rejected(cmd,issue.reason,issue.message);
   }
   // Alta and formal Observación use a provisional check that commits only if safe.
   if(!['alta','observacion'].includes(intent.id))prepareDispositionReassessment(p,clock,cmd);
   const consult=surgery.request(cmd,clock);if(consult)return consult;
   const iv=ivMedicines.request(cmd,clock);if(iv)return iv;
   const requestedDefinition=nativeTreatmentDefinition(intent.id,c);
   const authoredConduct=(policy.conducts||[]).includes(intent.id);
   const registeredConduct=requestedDefinition&&['procedure','conduct'].includes(requestedDefinition.kind);
   const externalService=isV2(c)&&registeredConduct&&!authoredConduct?specialistService(intent.id):null;
   if(externalService&&['therapy.request','procedure.request'].includes(intent.kind)){
    return rejected(cmd,'specialist-review-required','Este procedimiento requiere revisión del equipo receptor. Solicitá la interconsulta correspondiente.');
   }
   // V2 catalog availability and clinical indication are independent.
   if(['therapy.request','procedure.request'].includes(intent.kind)&&(authoredConduct||isV2(c)&&registeredConduct)){
    const id=intent.id,label=c.interventions.find(i=>i.id===id)?.label||requestedDefinition?.label||id;
    const existing=p.treatments.find(t=>t.id===id&&t.patientUid===p.uid);
    if(id==='npo'){
     const t=existing||{id,label,dose:null,sourceEventId:cmd.eventId,actorId:cmd.actorId,
      patientUid:p.uid,administeredAtRealSecond:clock.clinicalMinute,administeredAtNativeMinute:clock.nativeMinute};
     if(!existing)p.treatments.push(t);
     return proof(cmd,t,!!existing,recordOralNutritionDecision(cmd,clock,'npo'));
    }
    if(existing)return proof(cmd,existing,true);
    const definition=c.clinicalPolicy?nativeTreatmentDefinition(id,c):null;
    if(definition&&['procedure','conduct'].includes(definition.kind)){
     let dose;
     try{dose=parseNativeProcedureDose(id,intent.clause||intent.sourceText,c);}
     catch(error){return rejected(cmd,error.message,'Dosis o parámetros del procedimiento no validados.');}
     if(definition.requiresAccess&&(p.venousAccessCount??0)<1)
      return rejected(cmd,'venous-access-required','Confirmar acceso venoso antes de este procedimiento.');
     const prior=[...pendingConducts.values()].find(t=>t.id===id);
     if(prior){prior.commands.push(copy(cmd));return {status:'pending',eventId:cmd.eventId,patientUid:p.uid};}
     const advisory=clinicalInterventionEligibility(p,c,id,clock);
     const clinicalAdvisories=isV2(c)?procedureReview(p,c,definition,authoredConduct,advisory):[];
     const task={id,label,dose,route:'procedure',regimen:copy(definition.regimen),phase:'preparing',clinicalAdvisories,
      executionMinutes:definition.regimen.executionMinutes??definition.executionMinutes??0,
      sourceEventId:cmd.eventId,patientUid:p.uid,actorId:cmd.actorId,
      readyAtRealSecond:clock.clinicalMinute+(definition.seconds??1),commands:[copy(cmd)]};
     pendingConducts.set(cmd.eventId,task);
     p.pendingTreatments.push({id,label:task.label,patientUid:p.uid,sourceEventId:cmd.eventId,status:'preparing',startedAtRealSecond:clock.clinicalMinute,readyAtRealSecond:task.readyAtRealSecond});
     return {status:'pending',eventId:cmd.eventId,patientUid:p.uid};
    }
    if(!Object.hasOwn(conductSeconds,id))return rejected(cmd,'unmodeled-conduct');
    // Exact oral dose contract. Never turn 'IV vancomycin' into a confirmed
    // oral CDI treatment, or accept accidental 10x doses. Case-specific
    // response starts only after this clinically scheduled completion.
    const recipe=GASTRO_CONDUCT_DOSES[id],raw=String(intent.clause||intent.sourceText||'')
     .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/,/g,'.');
    if(recipe){
     if(/\b(iv|intravenos[ao]|endovenos[ao]|intramuscular|subcutan[eo])\b/.test(raw))
      return rejected(cmd,'unsupported-dose-route','Este fármaco está registrado únicamente para la vía oral.');
     const matches=[...raw.matchAll(/(?:^|\s)(\d+(?:\.\d+)?)\s*(mg|ml)\b/g)];
     if(matches.length>1||matches.length===1&&
       (Number(matches[0][1])!==recipe.amount||matches[0][2]!==recipe.unit)||
       !matches.length&&/\d/.test(raw))
      return rejected(cmd,'unsupported-dose','Dosis no validada para esta presentación; no administrada.');
    }
    const prior=[...pendingConducts.values()].find(t=>t.id===id);
    if(prior){prior.commands.push(copy(cmd));return {status:'pending',eventId:cmd.eventId,patientUid:p.uid};}
    // One native due queue. No effect is credited until the task completes.
    const task={id,label,sourceEventId:cmd.eventId,patientUid:p.uid,actorId:cmd.actorId,
     ...(recipe?{dose:{amount:recipe.amount,unit:recipe.unit,display:recipe.amount+' '+recipe.unit},
       route:recipe.route}:{}),
     readyAtRealSecond:clock.clinicalMinute+conductSeconds[id],commands:[copy(cmd)]};
    pendingConducts.set(cmd.eventId,task);
    p.pendingTreatments.push({id,label:task.label,patientUid:p.uid,sourceEventId:cmd.eventId,status:'preparing',startedAtRealSecond:clock.clinicalMinute,readyAtRealSecond:task.readyAtRealSecond});
    return {status:'pending',eventId:cmd.eventId,patientUid:p.uid};
   }
   if(intent.kind==='patient.reassess'){
    return executed(cmd,{assessment:recordClinicalReassessment(p,clock,cmd.eventId),
     message:policy.reassessmentMessage(p)});
   }
   if(intent.kind==='diagnosis.record'){
    p.diagnosis=intent.value;return executed(cmd,{diagnosis:p.diagnosis,message:p.diagnosis?'Impresión diagnóstica: '+p.diagnosis+'.':'Impresión diagnóstica borrada.'});
   }
   if(intent.kind==='case.close'){
    // For a requested transfer surgery.request() above either returns a
    // patient-scoped pending acceptance or commits the same native closure.
    // Other destinations retain the existing clinical decision path.
    const strict=['alta','observacion'].includes(intent.id)?
    assessElectiveDisposition(p,clock,cmd,readiness,intent.id):readiness(intent.id);
    const evaluation=intent.partial?partialDisposition(p,c,intent.id,strict,{cases}):strict;
    if(!evaluation?.ready)return rejected(cmd,'closure-not-ready',(evaluation?.missing||['Destino no disponible.']).join(' '));
    return finalize(cmd,evaluation);
   }
   return rejected(cmd,'clinical-action-not-migrated');
  },
  advance(clockBefore,clockAfter,dt){
   const results=[];if(p.caseEnded)return results;
   let cursor=clockBefore.clinicalMinute;
   const span=clockAfter.clinicalMinute-clockBefore.clinicalMinute,nativeSpan=clockAfter.nativeMinute-clockBefore.nativeMinute;
   const nativeAt=at=>clockBefore.nativeMinute+nativeSpan*(span>0?(at-clockBefore.clinicalMinute)/span:0);
   const nextDue=()=>{
    for(const t of pendingConducts.values())if(t.phase==='executing')
     t.readyAtRealSecond=nativeSpan>0?clockBefore.clinicalMinute+(t.readyAtNativeMinute-clockBefore.nativeMinute)*span/nativeSpan:clockAfter.clinicalMinute+1;
    return [...ivMedicines.due(clockBefore,clockAfter),...surgery.due(clockBefore,clockAfter),
     ...[...pendingConducts.values()].filter(t=>t.readyAtRealSecond<=clockAfter.clinicalMinute+1e-9)]
     .sort((a,b)=>a.readyAtRealSecond-b.readyAtRealSecond)[0];
   };
   // A long advance may include preparation and completion of the same task.
   // Re-read the existing due queues after each phase, retaining one owner.
   for(let task=nextDue();task;task=nextDue()){
    const at=Math.max(cursor,task.readyAtRealSecond);
    const nativeMinute=nativeAt(at);
    ivMedicines.advanceDelivery(nativeMinute);
    policy.advanceVitals(p,c,at-cursor,nativeMinute);cursor=at;
    const consultation=surgery.owns(task),conduct=pendingConducts.get(task.sourceEventId)===task;
    if(conduct){
     if(task.phase==='preparing'&&task.executionMinutes>0){
      Object.assign(task,{phase:'executing',startedAtNativeMinute:nativeMinute,readyAtNativeMinute:nativeMinute+task.executionMinutes,
       readyAtRealSecond:at+task.executionMinutes/.12});
      const pending=p.pendingTreatments.find(x=>x.sourceEventId===task.sourceEventId);
      if(pending)Object.assign(pending,{status:'executing',startedAtNativeMinute:nativeMinute,readyAtNativeMinute:task.readyAtNativeMinute});
      continue;
     }
     pendingConducts.delete(task.sourceEventId);
     p.pendingTreatments=p.pendingTreatments.filter(x=>x.sourceEventId!==task.sourceEventId);
     if(task.phase){
      const issue=clinicalInterventionCapability(p,c,task.id,{clinicalMinute:at,nativeMinute});
      if(issue){for(const command of task.commands)results.push(rejected(command,issue.reason,issue.message));continue;}
      const done={id:task.id,label:task.label,dose:copy(task.dose),route:'procedure',regimen:copy(task.regimen),
       sourceEventId:task.sourceEventId,patientUid:p.uid,actorId:task.actorId,kind:'procedure.performed',
       completionStatus:'completed',performed:true,...(task.clinicalAdvisories?.length?{clinicalAdvisories:copy(task.clinicalAdvisories)}:{}),administeredAtRealSecond:at,administeredAtNativeMinute:nativeMinute,
       completedAtRealSecond:at,completedAtNativeMinute:nativeMinute};
      if(task.id==='swallow_screen'){
       done.resultSafe=task.regimen.resultSafe===true||task.regimen.safe===true;
       p.swallowScreen={patientUid:p.uid,safe:done.resultSafe,sourceEventId:task.sourceEventId,performedAtNativeMinute:nativeMinute};
      }
      p.treatments.push(done);p.procedures[task.id]={...copy(done),active:true};
      for(const command of task.commands)results.push(proof(command,done,command.eventId!==task.sourceEventId));
      continue;
     }
     const done={id:task.id,label:task.label,dose:task.dose||null,route:task.route||'documented',
      sourceEventId:task.sourceEventId,
      patientUid:p.uid,actorId:task.actorId,administeredAtRealSecond:at,
      administeredAtNativeMinute:nativeMinute,kind:'documented-clinical-conduct'};
     p.treatments.push(done);
     if(task.dose){
      p.administrationLog.push({id:task.id,label:task.label,dose:copy(task.dose),route:task.route,
       patientUid:p.uid,sourceEventId:task.sourceEventId,actorId:task.actorId,
       administeredAtRealSecond:at,administeredAtNativeMinute:nativeMinute});
     }
     for(const command of task.commands)results.push(proof(command,done,command.eventId!==task.sourceEventId));
    }else{
     results.push(...(consultation?surgery.finish(task,at,nativeMinute):ivMedicines.finish(task,at,nativeMinute)));
     if(!consultation){
      const administered=p.administrationLog.find(row=>row.sourceEventId===task.sourceEventId);
      if(administered)policy.onAdministration?.(p,c,administered);
     }
    }
    if(p.caseEnded)break;
   }
   if(p.caseEnded)return results;
   ivMedicines.advanceDelivery(clockAfter.nativeMinute);
   policy.advanceVitals(p,c,Math.max(0,clockAfter.clinicalMinute-cursor),clockAfter.nativeMinute);
   return results;
  },
  dispose(){pendingConducts.clear();ivMedicines.dispose();surgery.dispose();p.pendingTreatments=[];}
 });
}

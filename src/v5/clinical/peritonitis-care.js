import {createAcuteCare} from './acute-care.js';
import {CLINICAL_EXECUTORS} from '../content/clinical-cases.js';
import {evaluateHistoricalGastroDisposition} from './gastro-closure-v5.js';
import {csDxMatchesCase487} from '../../clinical/diagnostic-impression-487.js';
import {confirmedClinicalMissteps} from './clinical-risk.js';
import {hasPhysicianReassessment} from './observations.js';
import {initialPeritonitisVitals,initializeNativePeritonitis,advancePeritonitisVitals,
 applyConfirmedSepsisAdministration487,confirmedSepsisView487} from './native-peritonitis.js';
export function peritonitisClosureSnapshot(p,c,cases=[c]){
 const view=confirmedSepsisView487(p,p.phys.lastNativeMinute);
 return {caseId:c.id,diagnosis:p.diagnosis,diagnosticCompatible:csDxMatchesCase487(cases,c.id,p.diagnosis),
  historyCount:p.intentHistory.length,examDone:p.examDone,examRegionsCount:Object.keys(p.examFindings||{}).length,
  vitalsKnown:!!p.lastVitalsKnown,studiesDone:p.orders.filter(x=>x.status==='done').map(x=>x.id),
  studyResults:Object.fromEntries(p.orders.filter(x=>x.status==='done').map(x=>[x.id,x.result])),
  administered:[...view.monitorTherapies.keys()],consultsDone:p.consults.filter(x=>x.status==='done'&&x.accepted).map(x=>x.id),
  sys:p.liveVitals.sys,initialSys:initialPeritonitisVitals(c).sys,spo2:p.liveVitals.spo2,
  patientDied:!!p.patientDied,caseEnded:p.caseEnded,sourceControlled:p.phys.sourceControlled};
}
/** Numeric V19 quality followed by the effective peritonitis safe-handoff
 * correction. Eligibility comes from the historical disposition adapter. The shared
 * V5 adverse-event deduction preserves clinical freedom with consequences.
 */
export function peritonitisClosureQuality487(p,c,snapshot,destination,safeHandoff){
 const delivered=new Set(snapshot.administered),historyAnswered=new Set(p.intentHistory.map(x=>x.id));
 const started=c.keyInterventions.some(id=>delivered.has(id));
 let diagnosis=snapshot.diagnosticCompatible?15:0;
 let history=Math.round(15*c.requiredHistory.filter(id=>historyAnswered.has(id)).length/Math.max(1,c.requiredHistory.length));
 let safety=Math.min(25,(snapshot.vitalsKnown?8:0)+(p.examDone?7:0)+(started?(hasPhysicianReassessment(p)?5:2):0)+(destination?5:0));
 let studies=Math.round(15*c.keyStudies.filter(id=>snapshot.studiesDone.includes(id)).length/Math.max(1,c.keyStudies.length));
 let treatment=c.keyInterventions.length?Math.round(25*c.keyInterventions.filter(id=>delivered.has(id)).length/c.keyInterventions.length):25;
 const extraStudies=p.orders.filter(x=>!c.keyStudies.includes(x.id)).length,extraStudyPenalty=Math.min(5,extraStudies);
 const efficiency=5-extraStudyPenalty,adversePenalty=Math.min(20,confirmedClinicalMissteps(p,c).adverseCount*5);
 if(safeHandoff){
  // The native 4.8.7 peritonitis handoff scores a minimum 10 for anamnesis
  // deferred by an accepted emergency transfer, without fabricating answers.
  diagnosis=15;history=Math.max(history,10);
  safety=Math.max(safety,20);studies=Math.max(studies,12);treatment=Math.max(treatment,20);
 }
 const subtotal=diagnosis+history+safety+studies+treatment+efficiency-adversePenalty;
 const score=p.patientDied?Math.min(20,Math.max(0,subtotal)):
  safeHandoff?Math.min(100,subtotal):Math.max(0,Math.min(69,subtotal));
 return {score,diagnosis,history,safety,studies,treatment,efficiency,
  penalty:adversePenalty+extraStudyPenalty,extraStudies,extraStudyPenalty,
  handoffCredit:safeHandoff?score-subtotal:0};
}
export function createPeritonitisCare(p,c,options){
 if(CLINICAL_EXECUTORS[c.id]!=='peritonitis')throw Error('peritonitis executor is not connected');
 return createAcuteCare(p,c,options,{
  initialVitals:initialPeritonitisVitals,initialize:initializeNativePeritonitis,
  advanceVitals:advancePeritonitisVitals,onAdministration:applyConfirmedSepsisAdministration487,
  evaluate(patient,caseData,destination){
   const snapshot=peritonitisClosureSnapshot(patient,caseData,options.cases),out=evaluateHistoricalGastroDisposition(snapshot);
   // The legacy metadata conflates the medical PBE seed with an operation.
   // No source-control procedure is executable in this bedside migration.
   out.procedurePerformed=false;
   destination??=out.action;
   const correct=out.ready&&out.action===destination;
   out.quality=peritonitisClosureQuality487(patient,caseData,snapshot,destination,correct);
   out.scoringEvidence={historyAnswered:patient.intentHistory.map(x=>x.id),historyRelevant:caseData.requiredHistory,
    keyStudies:caseData.keyStudies,keyInterventions:caseData.keyInterventions,studies:snapshot.studiesDone,treatments:snapshot.administered,
    deferredSourceControl:correct&&destination==='quirofano'&&!snapshot.sourceControlled&&caseData.keyInterventions.includes('source_control'),
    extraStudyIds:patient.orders.filter(x=>!caseData.keyStudies.includes(x.id)).map(x=>x.id),vitalsKnown:snapshot.vitalsKnown,examDone:patient.examDone,reassessed:hasPhysicianReassessment(patient)};
   if(out.ready&&!correct){out.ready=false;out.action=null;out.missing.push('Elegir el destino que corresponde al estado clínico: '+out.label+'.');}
   return out;
  },
  reassessmentMessage:patient=>'Reevaluación: FC '+Math.round(patient.liveVitals.hr)+', PA '+Math.round(patient.liveVitals.sys)+'/'+Math.round(patient.liveVitals.dia)+'. Continuar vigilancia y coordinación con el equipo receptor.',
  closureMessage:receipt=>(receipt.destination==='quirofano'?'Derivación a quirófano confirmada. El control del foco se realizará allí. ':
   receipt.destination==='uti'?'Derivación a UTI confirmada. Continuar soporte y tratamiento en el equipo receptor. ':
   'Internación en sala confirmada. Continuar tratamiento y vigilancia renal. ')+receipt.quality.score+'/100 · +'+receipt.xp+' XP.'
 });
}

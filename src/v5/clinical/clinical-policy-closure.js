import {studyEvidenceId,patientStudyOrders,requiredStudySeries,projectStudyEvidence} from './study-evidence.js';
// Policy-based cases use the existing disposition/quality contract. This is a
// read-only adapter over native receipts; it owns neither closure nor XP.
import {csClosureQuality487} from '../../clinical/case-completion-487.js';
import {currentClinicalTreatment} from './receipts.js';
import {physicianExaminationsPerformed} from './diagnostic-evidence.js';
import {matchesMedicationAllergy487} from './medication-safety-487.js';
import {confirmedClinicalMissteps} from './clinical-risk.js';
import {CLINICAL_TREATMENTS} from '../content/clinical-treatment-definitions.js';
import {assessDiagnosticImpression} from './diagnostic-assessment.js';
import {clinicalTransferContinuation} from './transfer-continuation.js';
import {nativeMedicationDoseFraction} from './native-medications.js';
import {complicationDispositionRequirements} from './clinical-disposition-safety.js';
import {observedStabilizationRequirements} from './clinical-stabilization-requirements.js';

const text = value => typeof value === 'string' && value.trim().length > 0;
const norm = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const finiteMinute = value => Number.isFinite(value) && value >= 0;
const contextualHistory = new Set(['anamnesis:reason', 'anamnesis:pmh', 'anamnesis:allergies', 'anamnesis:meds', 'anamnesis:surgeries', 'anamnesis:familyHistory']);
function nativeMinute(patient) {
 for (const value of [patient.policyState?.nativeMinute, patient.lastReassessment?.nativeMinute, patient.phys?.minute])
  if (finiteMinute(value)) return value;
 return 0;
}
function actualExaminations(patient) {
 const performed = new Set(physicianExaminationsPerformed(patient));
 // Native thoracic auscultation records both heart and lung observations.
 // These aliases do not create a second exam or a laboratory result.
 if (performed.has('thorax:auscultation')) {
  performed.add('heart:auscultation'); performed.add('lungs:auscultation');
 }
 if (performed.has('neurological:neurological')) performed.add('neurological:all');
 return performed;
}
function acceptedConsultations(patient) {
 return (patient.consults || []).filter(row => row.patientUid === patient.uid && row.status === 'done' &&
  row.accepted === true && text(row.sourceEventId)).map(row => row.id);
}
function completedStudies(patient, caseData, minute) {
 const realSecond = patient.policyState?.realSecond;
 return patientStudyOrders(patient,'done',caseData).filter(row =>
  text(row.id) && text(row.sourceEventId) && text(row.result) && finiteMinute(row.requestedAtMinute) &&
  finiteMinute(row.readyAtMinute) && row.readyAtMinute >= row.requestedAtMinute &&
  // Study service deadlines use its clinical-second clock. Native observation
  // and medication latency use the separate native-minute clock.
  (finiteMinute(row.readyAtNativeMinute) ? row.readyAtNativeMinute <= minute :
   !finiteMinute(realSecond) || (requiredStudySeries(caseData,row.id)?row.series.readyAtMinute:row.readyAtMinute) <= realSecond));
}

export function evaluateClinicalPolicyDisposition(patient, caseData, destination) {
 const rule = caseData?.clinicalPolicy?.closure;
 if (!rule) return null;
 const caseId = caseData.id, missing = [], requirements = [], target = destination || rule.destinations[0];
 const need=(type,details,message)=>{missing.push(message);requirements.push({type,...details});};
 if (!patient || patient.patientDied || patient.caseEnded)
  return {caseId, ready: false, missing: ['Atención finalizada.'], action: null};
 const minute = nativeMinute(patient), examined = actualExaminations(patient), requiredExams = rule.requiredExams || [];
 const rows = completedStudies(patient, caseData, minute), studies = projectStudyEvidence(caseData,rows.map(row => studyEvidenceId(caseData,row.id)));
 const treatmentIds = [...new Set((patient.treatments || []).map(row => row.id))];
 const confirmed = treatmentIds.map(id => currentClinicalTreatment(patient, id, minute,
  row=>nativeMedicationDoseFraction(row,caseData)>=1))
  .filter(row => row && !matchesMedicationAllergy487(patient, row.id));
 const done = new Set(confirmed.map(row => row.id));
 const continuation=clinicalTransferContinuation(patient,caseData,target,minute);
 const access = patient.procedures?.iv;
 if (patient.venousAccessCount > 0 && access?.patientUid === patient.uid && text(access.eventId)) done.add('iv');
 const transferred=new Set([...done,...continuation.continuingAdministrations.map(row=>row.id),...continuation.deferredTreatmentIds,
  ...(continuation.withheldPreparations||[]).map(row=>row.id)]);
 const matched = assessDiagnosticImpression(caseData,patient.diagnosis).sufficient;
 const vitals = patient.liveVitals || {}, measured = patient.lastVitalsKnown;
 const vitalsKnown = measured?.patientUid === patient.uid && text(measured.eventId);
 if (!vitalsKnown) need('vitals',{},'Registrar signos vitales.');
 const examDone = examined.size > 0 && (patient.examDone === true ||
  requiredExams.length > 0 && requiredExams.every(id => examined.has(id)) ||
  new Set([...examined].map(id => id.split(':')[0])).size >= 2);
 if (!examDone) need('examination',{ids:requiredExams},'Completar examen físico dirigido.');
 for (const id of requiredExams) if (!examined.has(id)) need('examination',{ids:[id]},'Completar la exploración dirigida: ' + id + '.');
 const historyAnswered = [...new Set((patient.intentHistory || []).map(row => row.id))];
 const relevant = historyAnswered.filter(id => (caseData.requiredHistory || []).includes(id) || contextualHistory.has(id)||contextualHistory.has('anamnesis:'+id));
 const orientedStudy = (rule.study || []).some(group => group.some(id => studies.has(id)));
 const traits=caseData.clinicalPolicy.traits||[];
 // A time-critical receiver can act on the case's confirmed diagnostic
 // evidence. The physician's impression still contributes to their score.
 const objectiveReceiverIndication=!!rule.consult?.[target]?.length&&(
  target==='quirofano'&&traits.includes('typeAAorticDissection')&&orientedStudy||
  target==='procedimiento'&&traits.includes('coronaryOcclusion')&&orientedStudy||
  ['procedimiento','uti'].includes(target)&&traits.includes('tensionPneumothorax')&&rule.urgentStudyBypass===true&&
   requiredExams.length>0&&requiredExams.every(id=>examined.has(id))&&
   (done.has('needle_decompression')||done.has('chest_drainage')));
 if (!matched&&!objectiveReceiverIndication) need('diagnosis',{},'Registrar un diagnóstico presuntivo compatible.');
 const requiredSeries=(caseData.studies||[]).filter(study=>requiredStudySeries(caseData,study.id)).map(study=>study.id),
  requiredStudies=[...new Set([...(rule.requiredStudies||[]),...requiredSeries])],
  keyStudies=[...new Set([...(caseData.keyStudies||[]),...requiredSeries])];
 const evidence = orientedStudy || requiredStudies.some(id => studies.has(id)) ||
  requiredExams.length > 0 && requiredExams.every(id => examined.has(id));
 if (rule.study?.length && !orientedStudy && !rule.urgentStudyBypass) need('study',{anyOf:rule.study.flat().map(id=>[id])},'Completar un estudio orientador.');
 for (const id of requiredStudies.filter(id=>!continuation.deferredStudyIds.includes(id)))
  if (!studies.has(id)) need('study',{anyOf:[[id]]},'Completar '+(caseData.studies?.find(s=>s.id===id)?.label||'el estudio clínico indispensable')+' antes del destino.');
 const requiredTreatmentGroups = rule.treatmentByDestination?.[target] || rule.treatment;
 if (!requiredTreatmentGroups?.some(group => group.length > 0 && group.every(id => transferred.has(id))))
  need('treatment',{anyOf:requiredTreatmentGroups},'Confirmar las intervenciones imprescindibles y su ejecución real.');
 if (target === 'alta' && (rule.dischargeTreatments || []).some(id => !done.has(id)))
  need('treatment',{anyOf:[rule.dischargeTreatments]},'Documentar el tratamiento y plan de seguimiento antes del alta.');
 // All declarative cases apply the same episode/administration safety gates.
 // Stabilization to transfer is distinct from full recovery needed for alta.
 for (const requirement of [
  ...complicationDispositionRequirements({patient,caseData,destination:target,fulfilled:done,continuation}),
  ...observedStabilizationRequirements({patient,caseData,fulfilled:done,destination:target})
 ]) need(requirement.type,requirement.type==='treatment'?
  {anyOf:requirement.anyOf,reason:requirement.reason,...(requirement.origins?{origins:requirement.origins}:{})}:
  {reason:requirement.reason,...(requirement.origins?{origins:requirement.origins}:{})},
  requirement.message);
 const reassessment = patient.lastReassessment;
 const reassessed = Number(patient.reassessments) > 0 && text(reassessment?.eventId) && finiteMinute(reassessment?.nativeMinute) &&
  reassessment.nativeMinute <= minute && confirmed.every(row =>
   row.administeredAtNativeMinute <= reassessment.nativeMinute && (reassessment.interventionEvents || []).includes(row.sourceEventId));
 if (!reassessed||continuation.continuingAdministrations.some(row=>!(reassessment?.administrationEvents||[]).includes(row.sourceEventId))) need('reassess',{},'Reevaluar tras las intervenciones realmente ejecutadas.');
 if (continuation.pendingBlockers.length || (patient.pendingConsults || []).length)
  need('wait',{},'Esperar las administraciones y las respuestas del equipo receptor pendientes.');
 const observationStart = finiteMinute(patient.policyState?.startedAtNativeMinute) ? patient.policyState.startedAtNativeMinute : 0;
 if (minute - observationStart < (rule.minimumObservationMinutes || 0))
  need('wait',{reason:'observation'},'Completar el tiempo de observación clínica requerido antes del destino.');
 // Optional indication gate: avoid rewarding an unnecessary hospital transfer.
 // Escalation is justified by *manifested* clinical deterioration, never by
 // a random candidate that has not occurred or by an undisclosed diagnosis.
 if (rule.escalationDestinations?.includes(target)) {
  const visibleInstability=Number.isFinite(vitals.spo2)&&vitals.spo2<94 ||
   Number.isFinite(vitals.rr)&&vitals.rr>24 ||
   Number.isFinite(vitals.sys)&&vitals.sys<100;
  const manifestedEpisode=(patient.policyState?.complications||[]).some(episode=>
   Number.isFinite(episode.onsetAt)&&
   (caseData.clinicalPolicy.complications||[]).some(def=>def.id===episode.id)&&
   ['active','recovering','recovered'].includes(episode.status));
  // Normalized vital signs under invasive support are not proof that a
  // critical bed is no longer indicated. Read only a completed native receipt
  // matched to the active, patient-bound device; no hidden episode is needed
  // in the public receiver's chart and no pending order can qualify.
  const activeCriticalSupport=target==='uti'&&confirmed.some(row=>{
   if(!['intubation','lung_protective_ventilation','temporary_pacing'].includes(row.id)||row.kind!=='procedure.performed'||row.performed!==true)return false;
   const device=patient.procedures?.[row.id];
   return device?.active===true&&device.patientUid===patient.uid&&device.sourceEventId===row.sourceEventId&&
    device.completionStatus==='completed'&&device.performed===true;
  });
  if (!visibleInstability&&!manifestedEpisode&&!activeCriticalSupport)
   need('stability',{reason:'destination-not-indicated'},'Sin deterioro documentado ni criterios de internación: este destino no está indicado.');
 }
 if (!rule.destinations.includes(target)) missing.push('Destino no autorizado para este paciente.');
 const consultsDone = acceptedConsultations(patient), receivers = rule.consult?.[target] || [];
 if ((receivers.length || ['sala', 'uti', 'quirofano', 'procedimiento'].includes(target)) && !receivers.some(id => consultsDone.includes(id)))
  need('closure',{destination:target},'Esperar aceptación documentada del servicio receptor.');
 if (target === 'alta' && (!['sys', 'hr', 'spo2', 'rr'].every(axis => Number.isFinite(vitals[axis])) ||
  vitals.sys < 100 || vitals.spo2 < 94 || vitals.hr < 40 || vitals.hr > 110 || vitals.rr < 10 || vitals.rr > 24))
  need('stability',{},'Alta no segura: signos vitales inestables.');
 if (['sala', 'observacion'].includes(target) && (!Number.isFinite(vitals.sys) || !Number.isFinite(vitals.spo2) || vitals.sys < 90 || vitals.spo2 < 90))
  need('stability',{},'No trasladar a sala/observación con shock o hipoxemia grave.');
 const examinationEvidence = requiredExams.map(id => 'exam:' + id);
 let adverseCount = 0;
 try { adverseCount = confirmedClinicalMissteps(patient, caseData).adverseCount; }
 catch {
  // An inconsistent administration log cannot authorize a handoff, and is not
  // itself evidence that a clinical adverse event occurred.
  missing.push('Revisar los recibos nativos de administración inconsistentes antes del cierre.');
 }
 const acceptedTreatmentGroup=requiredTreatmentGroups?.find(group=>group.length&&group.every(id=>transferred.has(id))),
  // Destination alternatives replace the original reference care for scoring
  // as well as readiness. Receiver-owned drainage must not remain an omitted
  // bedside intervention after an authored handoff alternative was completed.
  referenceTreatmentGroup=rule.treatment?.[0]||requiredTreatmentGroups?.[0]||[],
  qualityInterventions=acceptedTreatmentGroup?[...new Set([
   ...(caseData.keyInterventions||[]).filter(id=>!referenceTreatmentGroup.includes(id)),...acceptedTreatmentGroup
  ])]:caseData.keyInterventions||[];
 // A declared alternative, equivalent, or relevant optional study is not waste.
 const relevantStudyIds=new Set([...keyStudies,...requiredStudies,...(rule.study||[]).flat(),...(rule.relevantStudies||[])].map(id=>studyEvidenceId(caseData,id)));
 for(const [parent,children] of Object.entries(caseData.studyPanelCoverage||{}))if(relevantStudyIds.has(parent))for(const child of children)relevantStudyIds.add(child);
 const extraStudyIds=rows.filter(row=>!relevantStudyIds.has(studyEvidenceId(caseData,row.id))).map(row=>row.id);
 const qualityInput = {caseId, diagnosis: patient.diagnosis, acceptedDiagnoses: caseData.dx,
  historyAnswered, historyRelevant: caseData.requiredHistory || [], vitalsKnown: !!vitalsKnown, examDone: !!examDone,
  reassessments: reassessed ? patient.reassessments : 0, disposition: target,
  keyStudies: [...keyStudies, ...examinationEvidence], keyInterventions: qualityInterventions,
  extraStudies: extraStudyIds,
  consultsDone, adverseCount};
 const qualityEvidence = new Set([...studies, ...requiredExams.filter(id => examined.has(id)).map(id => 'exam:' + id)]);
 const definitiveIds = rule.definitiveTreatmentIds || caseData.clinicalPolicy.definitiveInterventions ||
  confirmed.filter(row => CLINICAL_TREATMENTS[row.id]?.kind === 'procedure').map(row => row.id);
 const ready = missing.length === 0;
 return {caseId, ready, action: ready ? target : null, destination: rule.destinations[0],
  choices: ready ? [...rule.destinations] : [], missing, requirements, fulfilledTreatmentIds:[...transferred], diagnostic: matched, objectiveReceiverIndication, historyCount: relevant.length,
  studiesSatisfied: evidence, procedurePerformed: definitiveIds.some(id => confirmed.some(row => row.id === id && row.kind === 'procedure.performed')),
  scoringEvidence:{extraStudyIds,historyAnswered,historyRelevant:qualityInput.historyRelevant,keyStudies:qualityInput.keyStudies,
   keyInterventions:qualityInterventions,studies:[...qualityEvidence],treatments:[...done],
   deferredStudies:continuation.deferredStudyIds,continuing:continuation.continuingAdministrations.map(row=>row.id),
   deferredTreatments:continuation.deferredTreatmentIds,withheld:(continuation.withheldPreparations||[]).map(row=>row.id),
   vitalsKnown:!!vitalsKnown,examDone:!!examDone,reassessed},
  quality: csClosureQuality487(qualityInput, rule, done, qualityEvidence)};
}

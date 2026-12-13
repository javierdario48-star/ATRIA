import {csNurseScan487} from '../../clinical/nurse-scanner-487.js';
import {EXAM_TECHNIQUES,GLASGOW_COMPONENTS,validExamSelection,isPhysicianExamStudy} from '../clinical/exam-contract.js';
import {planNursingIVAccess} from '../clinical/nursing-access-plan.js';
import {nursingFormulationVocabulary487} from '../clinical/iv-dose-contracts-487.js';
import {nativeMedicineDefinition} from '../clinical/native-medications.js';
import {studyOrderVocabulary} from '../clinical/study-order-vocabulary.js';

const nurseAddress=/^(?:enfermera|enfermero|enfermeria)\b|(?:\b(?:enfermera|enfermero|enfermeria))\s*[,!.]?\s*$/i;
const vegaAddress=/^(?:(?:dr|doctor)\.?\s*)?vega\b/i;
const clean=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();

import {expandStudyGroupIntents} from '../clinical/study-batches.js';
import {isV2,specialistService} from '../clinical/v2-action-risk.js';
export function routeWardSpeech(text,context={}){
 const parsed=routeWardSpeechRaw(text,context);
 // Specialist review is separate from bedside freedom.
 if(!parsed.error&&isV2(context.caseData))parsed.intents=parsed.intents.map(intent=>{
  const service=specialistService(intent.id);
  return service&&['therapy.request','procedure.request'].includes(intent.kind)&&!context.caseData.interventions?.some(x=>x.id===intent.id)?
   {...intent,kind:'consult.request',id:service,requestedProcedure:intent.id}:intent;
 });
 if(parsed.error||!context.caseData?.studyOrderGroups)return parsed;
 const intents=expandStudyGroupIntents(context.caseData,parsed.intents,context.studyOrders,parsed.patientUid);
 const error=intents.length>12?'too-many-actions':intents.length>1&&context.validateClinicalBatch?.(intents);
 return {...parsed,intents:error?[]:intents,...(error?{error}:{})};
}
function routeWardSpeechRaw(text,context={}){
 const original=String(text??'').trim();
 if(!original||original.length>500)return {recipient:'none',patientUid:null,intents:[],error:'invalid-text'};
 const normalized=clean(original);
 const companion=/^(?:acompa[ñn]ante|familiar)\s*[,.:]\s*/i.exec(original);
 if(companion&&context.clinicalEvaluation){
  const patientUid=context.patientUid??null,question=original.slice(companion[0].length);
  return {recipient:'patient',patientUid,original,intents:patientUid?
   [{kind:'history.ask',id:'dialogue',sourceText:question,historyTarget:'companion'}]:[],
   ...(!patientUid?{error:'no-patient-target'}:{})};
 }
 if(normalized==='/diagnostico-borrar'&&context.clinicalEvaluation){
  const patientUid=context.patientUid??null;
  return {recipient:'patient',patientUid,original,intents:patientUid?
   [{kind:'diagnosis.record',id:'diagnostico',value:'',sourceText:original}]:[],
   ...(!patientUid?{error:'no-patient-target'}:{})};
 }
 // Speaking a specific presumed diagnosis to the nurse is the SAME
 // authenticated diagnosis.record intent as the editor and /diagnostico.
 // Require an explicit affirmative diagnostic phrase: ordinary questions,
 // nursing orders and negations must not silently overwrite an impression.
 const addressed=/^(?:enfermera|enfermero|enfermer[ií]a)\s*[,.:]?\s*/i.exec(original);
 const diagnosticSpeech=addressed?original.slice(addressed[0].length):
  context.focusedNpc==='nurse'?original:null;
 const said=diagnosticSpeech&&/^(?:(?:mi\s+)?(?:impresi[oó]n\s+diagn[oó]stica|diagn[oó]stico\s+(?:presuntivo|probable))\s*(?::|es|ser[ií]a)\s*|(?:creo|pienso|considero)\s+que\s+(?:el\s+paciente\s+)?(?:tiene|padece|es)\s+|(?:la\s+enfermedad|el\s+diagn[oó]stico)\s+es\s+)(.+)$/i.exec(diagnosticSpeech);
 if(context.clinicalEvaluation&&said&&!/[¿?]/.test(original)){
  const value=said[1].trim().replace(/[.!]+$/,'').trim(),patientUid=context.patientUid??null;
  const error=!value||value.length>200?'invalid-clinical-command':!patientUid?'no-patient-target':null;
  return {recipient:'nurse',patientUid,original,intents:error?[]:
   [{kind:'diagnosis.record',id:'diagnostico',value,sourceText:original}],
   ...(error?{error}:{})};
 }
 const monitor=/^\/monitor\s+(conectar|desconectar)$/i.exec(normalized);
 if(monitor&&context.clinicalEvaluation){
  const patientUid=context.patientUid??null;
  return {recipient:'nurse',patientUid,original,intents:patientUid?[{kind:'monitor.set',id:monitor[1]==='conectar'?'connect':'disconnect',sourceText:original}]:[],
   ...(!patientUid?{error:'no-patient-target'}:{})};
 }
 const glasgow=/^\/glasgow(?:\s+(\S+))?$/i.exec(original);
 if(glasgow&&context.clinicalEvaluation){
  const component=glasgow[1]||'all',patientUid=context.patientUid??null;
  const error=component!=='all'&&!Object.hasOwn(GLASGOW_COMPONENTS,component)?'invalid-clinical-command':!patientUid?'no-patient-target':null;
  return {recipient:'patient',patientUid,original,intents:error?[]:[{kind:'exam.glasgow',id:component,sourceText:original}],...(error?{error}:{})};
 }
 // Menu/bot protocol for a catalogued treatment. It enters the SAME native
 // preflight, bedside queue and receipt path as a natural-language order.
 const treatment=/^\/tratamiento\s+([a-z][a-z0-9_]*)(?:\s+(.+))?$/i.exec(original);
 if(treatment&&context.clinicalEvaluation){
  const id=treatment[1],patientUid=context.patientUid??null;
  const known=[...(context.therapies||[]),...(context.interventions||[])].some(t=>t.id===id);
  const error=!known?'unknown-treatment':!patientUid?'no-patient-target':null;
  const intents=error?[]:planNursingIVAccess([{kind:'therapy.request',id,sourceText:original,clause:treatment[2]||'',count:1}],context);
  const batchError=!error&&intents.length>1&&context.validateClinicalBatch?.(intents);
  return {recipient:'nurse',patientUid,original,intents:error||batchError?[]:intents,...(error||batchError?{error:error||batchError}:{})};
 }
 const observation=/^(?:\/observacion|(?:enfermer(?:a|o|ia)[,:]?\s+)?(?:dejar|deja|mantener|mantene)(?:lo|la)?(?: al paciente)? en observacion)[.!]?$/i;
 if(observation.test(normalized)&&context.clinicalEvaluation){
  const patientUid=context.patientUid??null;
  return {recipient:'nurse',patientUid,original,intents:patientUid?
   [{kind:'case.observe',id:'observacion',sourceText:original}]:[],
   ...(!patientUid?{error:'no-patient-target'}:{})};
 }
 const clinical=/^\/(signos|examen|reevaluar|diagnostico|disposicion|cierre-parcial)(?:\s+(.+))?$/i.exec(original);
 if(clinical&&context.clinicalEvaluation){
  const action=clinical[1].toLowerCase(),value=clinical[2]?.trim(),patientUid=context.patientUid??null;
  const kinds={signos:'vitals.record',examen:'exam.record',reevaluar:'patient.reassess',diagnostico:'diagnosis.record',disposicion:'case.close','cierre-parcial':'case.close'};
  const parts=action==='examen'?(value||'').split(/\s+/):[],regionId=parts.length===2?parts[0]:null,
   technique=regionId?parts[1]:value;
  const valid=action==='examen'?(regionId?validExamSelection(regionId,technique):Object.hasOwn(EXAM_TECHNIQUES,technique)):
   ['disposicion','cierre-parcial'].includes(action)?['sala','observacion','alta','uti','quirofano','procedimiento'].includes(value):
   action==='diagnostico'?!!value&&value.length<=200:!value;
  const error=!valid?'invalid-clinical-command':!patientUid?'no-patient-target':null;
  return {recipient:'patient',patientUid,original,intents:error?[]:[{kind:kinds[action],id:action==='examen'?technique:['disposicion','cierre-parcial'].includes(action)?value:action,
   ...(action==='cierre-parcial'?{partial:true}:{}),
   ...(regionId?{regionId}:{}),
   ...(action==='diagnostico'?{value}:{}),sourceText:original}],...(error?{error}:{})};
 }
 const consult=/^(?:\/consulta\s+|enfermer(?:a|o|ia)[,:]?\s+(?:interconsulta\s+(?:a\s+)?|consulta\s+(?:a\s+)?))([a-z]+(?:\s+intensiva)?)[.!]?$/i.exec(normalized);
 if(consult&&context.clinicalEvaluation){
  const aliases={cirugia:'cirugia',uti:'uti',uci:'uti','terapia intensiva':'uti',gastro:'gastro',gastroenterologia:'gastro',neurologia:'neurology',neurocirugia:'neurosurgery'};
  const service=aliases[consult[1]]||consult[1],allowed=new Set(['cirugia','uti','gastro',...(context.consultServices||[])]);
  const patientUid=context.patientUid??null,error=!allowed.has(service)?'unknown-consultation':!patientUid?'no-patient-target':null;
  return {recipient:'nurse',patientUid,original,
   intents:!error?[{kind:'consult.request',id:service,sourceText:original,clause:original}]:[],
   ...(error?{error}:{})};
 }
 // A transfer is a closure request, NOT evidence that surgery or discharge
 // already happened. Only the native case evaluator may accept it.
 const nurseTransfer=/^enfermer(?:a|o|ia)[,:]?\s+(?:(?:derivar|enviar|trasladar)\s+(?:a|al)\s+|internar\s+en\s+|dar\s+(?:de\s+)?)(cirugia|quirofano|sala|uti|observacion|alta)$/i.exec(normalized);
 const nurseSurgery=/^enfermer(?:a|o|ia)[,:]?\s+(?:cirugia|quirofano)$/i.test(normalized);
 const destination=nurseTransfer?.[1]==='cirugia'?'quirofano':nurseTransfer?.[1];
 if(context.clinicalEvaluation&&(destination||nurseSurgery&&context.surgicalConsultDone)){
  const patientUid=context.patientUid??null;
  return {recipient:'nurse',patientUid,original,
   intents:patientUid?[{kind:'case.close',id:destination||'quirofano',sourceText:original}]:[],
   ...(!patientUid?{error:'no-patient-target'}:{})};
 }
 const explicitStudy=/^\/estudio\s+(.+)$/i.exec(original);
 if(explicitStudy){
  const patientUid=context.patientUid??null,query=explicitStudy[1].trim().toLowerCase(),
   ordered=context.studyOrdering||studyOrderVocabulary(context.studies,context.caseData?.studies),
   seriesId=/^([a-z0-9_-]+) seriada$/.exec(query)?.[1],selected=ordered.resolve(query),
   direct=ordered.catalog.find(s=>s.id===(seriesId??query)),study=selected?.study||direct,
   series=!!(selected?.series||seriesId);
  const error=isPhysicianExamStudy(query)?'physician-exam-required':selected?.error||
   (!study?'unknown-study':series&&!ordered.supportsSeries(study.id)?'study-series-unavailable':!patientUid?'no-patient-target':null);
  return {recipient:'nurse',patientUid,original,intents:error?[]:[{kind:'study.request',id:study.id,
   sourceText:original,clause:original,count:1,...(series?{series:true}:{}),
   ...(selected?.control?{control:true}:{}),
   ...(selected?.quantity!==undefined?{quantity:selected.quantity,...(selected.additional?{additional:true}:{})}:{})}],...(error?{error}:{})};
 }
 const focus=context.focusedNpc;
 const recipient=nurseAddress.test(normalized)?'nurse':vegaAddress.test(normalized)?'vega':
  focus==='nurse'?'nurse':focus==='vega'?'vega':'patient';
 const patientUid=context.patientUid??null;
 if(recipient!=='nurse')return {recipient,patientUid,intents:context.clinicalEvaluation&&recipient==='patient'&&patientUid?
  [{kind:'history.ask',id:'dialogue',sourceText:original}]:[],original,
  ...(context.clinicalEvaluation&&recipient==='patient'&&!patientUid?{error:'no-patient-target'}:{})};
 // A nurse can answer a question from the chart without executing a treatment.
 const nurseQuestion=normalized.replace(/^enfermer(?:a|o|ia)\s*[,.:]?\s*/,'').replace(/[¿?!.]/g,'').trim();
 const asksAllergies=/^(?:alergias?|antecedentes de alergias?|alergias? (?:del paciente|medicamentosas?)|(?:que|cuales) alergias? (?:tiene|presenta|refiere)(?: el paciente)?|(?:el paciente )?(?:tiene|presenta|refiere) (?:el paciente )?(?:alguna[s]? )?alergias?|(?:es|es el paciente) alergico a algo)$/;
 if(asksAllergies.test(nurseQuestion))return {recipient,patientUid,original,intents:patientUid?
  [{kind:'nurse.inquire',id:'allergies',sourceText:original}]:[],
  ...(!patientUid?{error:'no-patient-target'}:{})};
 // The case's native NPO conduct and an explicit oral intake decision share
 // the nurse channel. A question must never execute either choice.
 const npo=context.clinicalEvaluation&&(context.interventions||[]).find(item=>item.id==='npo');
 if(npo){
  const reply=nurseQuestion.replace(/\s+/g,' '),fastingReply=reply.replace(/^no\s*[,;:]\s*/,''),
   oralReply=reply.replace(/^si\s*[,;:]\s*/,''),
   npoInstruction=/^(?:(?:dejalo|dejala|dejarlo|dejarla|mantenelo|mantenela|mantenerlo|mantenerla|mantener|dejar|deje|mantenga)(?: al paciente)? en ayun(?:o|as?)|no (?:le )?(?:des|den|dar|darle|ofrecer|ofrezcas) (?:agua|comida|alimentos|nada por boca)(?: ni (?:agua|comida|alimentos))?|que no (?:coma|beba)(?: ni (?:coma|beba))?)$/,
   oralInstruction=/^(?:(?:autorizo|autorizar|permito|permitir|iniciar|reiniciar)(?: la)? alimentacion (?:por boca|oral)|(?:dale|dele|darle) de comer|alimental[oa]|(?:levantar|levanta|levante|suspender|suspende|suspenda) el ayuno)$/;
  const fasting=['npo',npo.label,...(npo.aliases||[])].some(alias=>clean(alias)===fastingReply)||npoInstruction.test(fastingReply),
   oral=oralInstruction.test(oralReply)||oralReply!==reply&&/^(?:ya )?puede comer(?: y beber)?$/.test(oralReply);
  if(fasting||oral){
   const error=/[¿?]/.test(original)?'question-or-negation':!patientUid?'no-patient-target':null;
   const intent=fasting?{kind:'therapy.request',id:'npo',sourceText:original,clause:original,count:1}:
    {kind:'nutrition.record',id:'oral',sourceText:original};
   return {recipient,patientUid,original,intents:error?[]:[intent],...(error?{error}:{})};
  }
 }
 // A discharge safety plan is a clinical meaning, not an exact password.
 // Require BOTH follow-up and a concrete return precaution; generic 'alta'
 // or 'control' alone must never earn documented follow-up credit.
 const followup=/(?:\bcontrol(?:ar)?\b|\bseguimiento\b|\brevision\b|\breevaluacion\b)/.test(normalized);
 const returnAdvice=/(?:\bvolver\b|\bregresar\b|\bconsultar\b|\bacudir\b|\bretornar\b)/.test(normalized);
 const warning=/(?:\bfiebre\b|\bempeor\w*|\bsangrado\b|\bdolor\b|\bdisnea\b|\bvomitos?\b)/.test(normalized);
 if(context.clinicalEvaluation&&followup&&returnAdvice&&warning&&
  !/\b(?:no|nunca)\s+(?:volver|regresar|consultar|acudir|retornar)\b/.test(normalized)&&
  (context.therapies||[]).some(t=>t.id==='followup'))
  return {recipient,patientUid,original,intents:patientUid?
   [{kind:'therapy.request',id:'followup',sourceText:original,clause:original,count:1}]:[],
   ...(!patientUid?{error:'no-patient-target'}:{})};
 if(/\btacto rectal\b/.test(normalized))return {recipient,patientUid,intents:[],original,error:'physician-exam-required'};
 const ordered=context.studyOrdering||studyOrderVocabulary(context.studies,context.caseData?.studies);
 const vocabulary=nursingFormulationVocabulary487(ordered.scanText(original),{...context,studies:ordered.lexicon});
 const parsed=csNurseScan487(vocabulary.text,vocabulary.studies,vocabulary.therapies,context.interventions||[]);
 if(!parsed.active)return {recipient,patientUid,intents:[],original,error:'question-or-negation'};
 const studyError=ordered.studyIssue(original);
 if(studyError)return {recipient,patientUid,intents:[],original,error:studyError};
 // The retained scanner predates the native inhaled/SC/IM formulary. Accept
 // only its known formulation qualifiers as neutral words; the native route
 // parser still sees the complete clause and rejects incompatible routes.
 const nativeQualifiers=/^(?:(?:inhaled|inhalad[oa]s?|inhalatori[oa]s?|nebulizad[oa]s?|nebulizacion|subcutane[oa]|subcutaneous|intramuscular|im|sc|ui|iu|h|hora|horas|minuto|minutos)\s*)+$/;
 const unknown=parsed.unknown.filter(piece=>!parsed.items.some(item=>item.kind==='therapy'&&nativeMedicineDefinition(item.id,context.caseData))||!nativeQualifiers.test(clean(piece)));
 if(unknown.length)return {recipient,patientUid,intents:[],original,error:'unknown-clause',unknown};
 if(!patientUid)return {recipient,patientUid,intents:[],original,error:'no-patient-target'};
 const intents=[];
 for(const item of parsed.items.slice(0,12)){
  const stopWords=clean(item.text).replace(/\s+/g,' '),phrase=clean(item.phrase),
   nativeStop=item.kind==='therapy'&&item.negated&&nativeMedicineDefinition(item.id,context.caseData)?.continuous&&
    ['suspender','suspende','suspenda','retirar','retira','retire','detener','detene'].some(verb=>
     [verb+' '+phrase,verb+' el '+phrase,verb+' la '+phrase].includes(stopWords));
  if(item.negated&&!nativeStop||item.routeOnly)continue;
  let kind;
  if(item.kind==='study')kind='study.request';
  else if(item.kind==='therapy')kind=nativeStop||item.action==='stop'?'therapy.stop':'therapy.request';
  else if(['monitor','iv','vitals','surgery'].includes(item.kind))kind='procedure.request';
  else continue;
  const identity=kind==='study.request'?ordered.lexicalIntent(item.id,original):{id:item.id},
   intent={kind,...identity,sourceText:original,clause:item.text,count:item.count||1},
   duplicate=kind==='study.request'?intents.findIndex(x=>x.kind===kind&&x.id===identity.id):-1;
  if(duplicate<0)intents.push(intent);
  else if(identity.series||identity.control)intents[duplicate]=intent;
 }
 const planned=planNursingIVAccess(intents,context);
 // A compound command is one clinical intention. Never start its monitor,
 // IV placement or first drug when another clause fails native validation.
 const batchError=planned.length>1&&typeof context.validateClinicalBatch==='function'?
  context.validateClinicalBatch(planned):null;
 return {recipient,patientUid,intents:batchError?[]:planned,original,
  ...(batchError?{error:batchError}:{}),
  ...(parsed.items.length>12||planned.length>12?{error:'too-many-actions',intents:[]}:{}),
  ...(planned.length===0?{error:'no-recognized-action'}:{})};
}

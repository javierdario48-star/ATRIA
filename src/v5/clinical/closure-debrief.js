// Compact V4 scoring breakdown adapted to confirmed V5 closure receipts.
// It NEVER computes or awards XP. The V4 quality evaluator remains the owner.
import {confirmedClinicalMissteps} from './clinical-risk.js';
import {diagnosticRequirements} from './diagnostic-evidence.js';
import {studyEvidenceId} from './study-evidence.js';
import {CLINICAL_TREATMENTS} from '../content/clinical-treatment-definitions.js';
// Confirmed gaps are revealed only inside the final case result.
const historyActions={onset:'Preguntar cuándo y cómo comenzaron los síntomas',pmh:'Preguntar antecedentes personales',
 meds:'Preguntar por medicación habitual y reciente',allergies:'Preguntar alergias medicamentosas',
 risk:'Preguntar factores de riesgo y contraindicaciones relevantes',surgeries:'Preguntar cirugías previas',
 familyHistory:'Preguntar antecedentes familiares',associated:'Preguntar síntomas asociados',
 symptoms:'Preguntar otros síntomas',bleeding:'Preguntar por sangrado',anticoagulation:'Preguntar uso de anticoagulantes',
 support:'Preguntar apoyo en el domicilio',baseline:'Preguntar estado funcional previo',
 function:'Preguntar limitaciones funcionales',onsetWindow:'Preguntar última vez sin síntomas',
 reason:'Preguntar motivo de consulta',pain:'Caracterizar el dolor',weakness:'Preguntar por pérdida de fuerza',
 infection:'Preguntar por síntomas infecciosos',exposure:'Preguntar exposiciones recientes',
 aspiration:'Preguntar por atragantamiento o dificultad para tragar',response:'Preguntar respuesta al tratamiento'};
const historyAction=(c,id)=>{
 const key=id.replace(/^anamnesis:/,'');
 if(historyActions[key])return historyActions[key];
 // Authored question aliases, NEVER the answer/reveal/result.
 const alias=c.intents?.find(x=>x.id===id||x.id===key)?.keys?.find(x=>typeof x==='string'&&x.trim()&&x!==key);
 return alias?'Preguntar por: '+alias:'Completar anamnesis dirigida';
};
const treatmentAction=(c,id)=>{
 const def=CLINICAL_TREATMENTS[id],local=c.interventions?.find(x=>x.id===id);
 const name=def?.label||local?.label;
 if(!name)return 'Completar una intervención terapéutica indicada';
 return (def?.kind==='procedure'?'Realizar ':def?.kind==='conduct'?'Indicar ':'Administrar o indicar ')+name;
};
const examName=id=>({neurological:'neurológico',thorax:'torácico',heart:'cardíaco',lungs:'pulmonar',abdomen:'abdominal',general:'general'}[id.split(':')[0]]||'dirigido');
function conciseMissing(p,c,q,e){
 const canonical=id=>id.replace(/^anamnesis:/,'');
 const answered=new Set((e?.historyAnswered|| (p.intentHistory||[]).filter(x=>x.patientUid===undefined||x.patientUid===p.uid).map(x=>x.id)).map(canonical));
 const studies=new Set(e?.studies|| (p.orders||[]).filter(x=>x.status==='done'&&x.patientUid===p.uid&&x.sourceEventId).map(x=>studyEvidenceId(c,x.id)));
 const performed=new Set(e?.treatments|| (p.treatments||[]).filter(x=>x.sourceEventId&&x.patientUid===p.uid&&x.status!=='pending'&&x.status!=='administering'&&x.action!=='stop').map(x=>x.id));
 const deferred=new Set([...(e?.deferredTreatments||[]),...(e?.withheld||[])]),continuing=new Set(e?.continuing||[]);
 if(p.oralNutritionDecision?.patientUid===p.uid&&p.oralNutritionDecision.decision==='oral')performed.delete('npo');
 const gaps=[];
 if((q.diagnosis||0)<15||q.diagnosticFactor<1)gaps.push('Precisar la impresión diagnóstica.');
 if((q.history||0)<15)for(const id of e?.historyRelevant||c.requiredHistory||[])if(!answered.has(canonical(id)))
  gaps.push('Anamnesis: '+historyAction(c,id)+'.');
 if((q.studies||0)<15)for(const id of e?.keyStudies||diagnosticRequirements(c).studies){
  if(studies.has(id)||(e?.deferredStudies||[]).includes(id))continue;
  if(id.startsWith('exam:')){gaps.push('Examen: completar examen '+examName(id.slice(5))+'.');continue;}
  const name=c.studies?.find(s=>s.id===id)?.label;
  gaps.push('Estudios: '+(name?'Pedir o revisar '+name:'Completar estudio indicado')+'.');
 }
 if((q.treatment||0)<25)for(const id of e?.keyInterventions||c.keyInterventions||[]){
  if(performed.has(id)||deferred.has(id)||continuing.has(id)||['source_control','surgery'].includes(id))continue;
  const name=CLINICAL_TREATMENTS[id]?.label||c.interventions?.find(x=>x.id===id)?.label;
  gaps.push('Tratamiento: '+treatmentAction(c,id)+'.');
 }
 if((q.safety||0)<25){
  if(!(e?.vitalsKnown??!!p.lastVitalsKnown))gaps.push('Evaluación: registrar signos vitales.');
  if(!(e?.examDone??!!p.examDone))gaps.push('Evaluación: completar examen físico dirigido.');
  if(!(e?.reassessed??!!p.reassessments))gaps.push('Evaluación: reevaluar después del tratamiento.');
 }
 return [...new Set(gaps)];
}
const labels={diagnosis:'Impresión diagnóstica',history:'Anamnesis',
 safety:'Evaluación y reevaluación',studies:'Estudios relevantes',
 treatment:'Tratamiento y destino',efficiency:'Uso eficiente de recursos'};
// Identify the very studies counted by the native score. Names are taken
// from real orders (including generic catalogue orders), not a new diagnosis.
export function extraStudyFeedback(p,c,q,evidence,receipts=[]){
 const ids=evidence?.extraStudyIds;
 if(!Array.isArray(ids)||ids.length!==q.extraStudies)return (q.extraStudies||0)>0?[q.extraStudies+' estudios fuera de la indicación principal (detalle no disponible en este recibo)']:[];
 const orders=(p.orders||[]).filter(o=>o.patientUid===p.uid&&o.sourceEventId),used=new Set(),counts=new Map();
 let unidentified=0;
 for(const id of ids){
  const index=orders.findIndex((o,i)=>!used.has(i)&&(o.id===id||studyEvidenceId(c,o.id)===id));
  if(index<0){unidentified++;continue;}
  used.add(index);
  const o=orders[index],label=o.label||c.studies?.find(s=>s.id===o.id)?.label;
  if(!label){unidentified++;continue;}
  receipts.push({id:o.id,label,sourceEventId:o.sourceEventId});
  counts.set(label,(counts.get(label)||0)+1);
 }
 return [...[...counts].map(([label,n])=>'Estudio fuera de la indicación del caso: '+label+(n>1?' (×'+n+')':'')+'.'),
  ...(unidentified?[unidentified+' estudios sin nombre disponible en el recibo.']:[])];
}
export function createClosureDebrief(p,c,q,evidence=null){
 if(!q||!Number.isFinite(q.score))throw Error('confirmed quality required for debrief');
 const earned=['diagnosis','history','safety','studies','treatment']
  .map(id=>({label:id==='studies'&&diagnosticRequirements(c).examinations.length?
   'Hallazgos diagnósticos confirmados':labels[id],points:q[id]||0}));
 earned.push({label:labels.efficiency,points:5});
 if(q.handoffCredit)earned.push({label:'Continuidad del cuidado',points:q.handoffCredit});
 const extraDeduction=q.extraStudyPenalty??Math.min(5,Math.max(0,q.extraStudies||0)*2);
 const iatrogenicDeduction=Math.max(0,(q.penalty||0)-extraDeduction);
 const diagnosisPenalty=Math.max(0,q.diagnosticPenalty||0);
 const partialScorePenalty=Math.max(0,q.partialScorePenalty||0);
 const deductions=[
  ...(partialScorePenalty?[{label:'Límite de puntuación por atención parcial',points:-partialScorePenalty}]:[]),
  ...(diagnosisPenalty?[{label:'Ajuste por precisión diagnóstica (factor '+q.diagnosticFactor+')',points:-diagnosisPenalty}]:[]),
  ...(extraDeduction?[{label:'Estudios innecesarios',points:-extraDeduction}]:[]),
  ...(iatrogenicDeduction?[{label:'Efectos adversos confirmados',points:-iatrogenicDeduction}]:[])];
 const missing=conciseMissing(p,c,q,evidence);
 const adverse=confirmedClinicalMissteps(p,c);
 const unnecessaryStudies=[];
 const unnecessary=[
  ...extraStudyFeedback(p,c,q,evidence,unnecessaryStudies),
  ...adverse.flags];
 const computed=earned.reduce((sum,x)=>sum+x.points,0)+
  deductions.reduce((sum,x)=>sum+x.points,0);
 if(computed!==q.score)throw Error('debrief cannot disagree with native closure score');
 return {schema:'atria.v5.closure-debrief.v1',score:q.score,
  earned,deductions,missing,unnecessary,unnecessaryStudies,continuity:[...new Set(evidence?.continuing||[])].map(id=>{
   const label=CLINICAL_TREATMENTS[id]?.label||c.interventions?.find(x=>x.id===id)?.label||'Infusión';
   return label+': administración iniciada; el servicio receptor continúa el tratamiento. No se computa como dosis completa.';
  }).concat(evidence?.deferredSourceControl?['Control del foco diferido al equipo receptor de quirófano; no realizado en urgencias.']:[])};
}

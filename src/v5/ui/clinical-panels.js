// Presentation only: accepts confirmed snapshots and emits markup. No executor.
import {EXAM_TECHNIQUES} from '../clinical/physical-exam.js';
import {ecgPresentation} from '../clinical/ecg-morphology.js';
import {monitorAcuity} from './monitor-acuity.js';
import {confirmedFluidFeedback,fluidFeedbackLabel} from '../clinical/fluid-feedback.js';
import {diagnosisEditorHTML} from './diagnostic-impression.js';
import {esc} from './render-content.js';
import {visibleExamFinding} from './exam-summary.js';
export {esc} from './render-content.js';
export const examNames=EXAM_TECHNIQUES;
export function vitalsHTML(patient){
 if(!patient.lastVitalsKnown)return '<p>Los signos todavía no se registraron.</p>';
 const v=patient.lastVitalsKnown.vitals;
 return '<small>'+(patient.caseEnded?'Última medición al cierre':patient.procedures?.monitor?.connected?'Monitorización continua':'Última medición registrada')+'</small><b>PA '+Math.round(v.sys)+'/'+Math.round(v.dia)+'</b> · FC '+Math.round(v.hr)+' lpm · FR '+Math.round(v.rr)+' · SpO₂ '+Math.round(v.spo2)+'% · '+v.temp.toFixed(1)+' °C';
}
/** Bedside device view: read-only snapshot. No ECG diagnosis or fabricated live data.
 * Animated pulse trace is a presentation cue, NOT a derived ECG measurement.
 */
export function monitorHTML(patient){
 const connected=!!patient.procedures?.monitor?.connected&&!patient.caseEnded;
 const measured=patient.lastVitalsKnown?.vitals||null;
 const shown=(name,format)=>measured&&Number.isFinite(measured[name])?format(measured[name]):'—';
 const status=patient.caseEnded?'Atención cerrada':connected?'Monitorización continua':'Monitor desconectado';
 const note=patient.caseEnded?'Registro final · sin vigilancia continua':
  connected?'Valores medidos · seguimiento continuo':'Última lectura disponible · sin vigilancia continua';
 const ecg=ecgPresentation(patient);
 const trace=ecg.connected&&(ecg.measured||['asystole','ventricular_fibrillation'].includes(ecg.rhythm)&&ecg.rhythmSource==='case-rule');
 const acuity=monitorAcuity(patient,ecg);
 const metric=(name,value,unit,className)=>'<div class="device-value '+className+'"><span>'+name+'</span><strong>'+value+
  '</strong><small>'+unit+'</small></div>';
 return '<div class="device-top" data-acuity="'+acuity.state+'"><span class="device-indicator '+(connected?'active':'')+'"></span><span>'+status+
  '</span><strong class="device-acuity" role="status">'+acuity.label+'</strong>'+
  '</span><span class="device-patient">PACIENTE · '+esc(patient.uid)+'</span></div>'+
  '<div class="device-readings" aria-label="Última medición conocida">'+
  metric('FC',shown('hr',Math.round),'lpm','heart')+
  metric('SPO₂',shown('spo2',Math.round),'%','oxygen')+
  metric('PRESIÓN ARTERIAL',measured?shown('sys',Math.round)+'/'+shown('dia',Math.round):'—','mmHg','pressure')+
  metric('FR',shown('rr',Math.round),'rpm','breath')+
  metric('TEMPERATURA',shown('temp',n=>n.toFixed(1)),'°C','temperature')+'</div>'+
  '<div class="device-trace '+(trace?'live':'idle')+'" data-acuity="'+acuity.state+'" aria-label="'+
   (trace?'Trazado orientador; no sustituye un electrocardiograma clínico':'Sin señal continua disponible')+'">'+
  (trace?'<svg viewBox="0 0 560 76" preserveAspectRatio="none" aria-hidden="true"><path id="monitorEcgPath" d=""/></svg>':
   '<div class="device-no-signal">SIN TRAZADO CONTINUO</div>')+'</div>'+
  '<div class="device-bottom"><span>'+note+'</span><span>'+
  (trace?esc(ecg.label.replace(/ simulado$/i,''))+' · TRAZADO ILUSTRATIVO · NO ECG DIAGNÓSTICO':
   'SIN DATOS ELECTROCARDIOGRÁFICOS')+'</span></div>';
}
export function examHTML(patient){return Object.entries(patient.exam||{}).map(([id,data])=>
 '<section class="clinical-section"><b>'+esc(examNames[id])+'</b>'+data.rows.map(row=>'<p><strong>'+esc(row.organ)+':</strong> '+esc(visibleExamFinding(row.text))+'</p>').join('')+'</section>').join('')||'<p>Elegí una técnica para explorar al paciente.</p>';}
import {deliveryText} from './monitor-order-ledger.js';
export function therapyHTML(patient,caseDef=null){
 const fluid=patient.uid&&patient.caseId?
  confirmedFluidFeedback(patient,caseDef||{id:patient.caseId,vitals:patient.baselineVitals}):null;
 const fluidRow=fluid?.administrations?'<div class="clinical-section" data-fluid-total-ml="'+fluid.totalMl+
  '"><b>Ringer acumulado, realmente administrado</b><small>'+
  esc(fluidFeedbackLabel(fluid))+'</small></div>':'';
 const confirmed=(patient.treatments||[]).map(t=>'<div class="clinical-section"><b>'+esc(t.label)+'</b><small>Ejecutado'+(t.dose?' · '+esc(t.dose.display)+(t.dose.defaultApplied?' · dosis predeterminada':''):'')+'</small></div>');
 const pending=(patient.pendingTreatments||[]).map(t=>{
  const delivery=patient.administrationLog?.find(x=>x.sourceEventId===t.sourceEventId&&x.patientUid===patient.uid&&x.status==='administering');
  const label=t.label||delivery?.label||caseDef?.interventions?.find(x=>x.id===t.id)?.label||t.id;
  return '<div class="clinical-section"><b>'+esc(label)+'</b><small>'+esc(delivery?deliveryText(delivery):'En preparación · Enfermería ejecuta automáticamente')+'</small></div>';
 });
 const venous=patient.venousAccessCount?'<div class="clinical-section"><b>Vías venosas confirmadas</b><small>'+patient.venousAccessCount+'</small></div>':'';
 const consults=(patient.consults||[]).map(c=>'<div class="clinical-section" data-consult-status="'+esc(c.status)+'"><b>'+(c.id==='uti'?'UTI':'Cirugía')+' · '+
  (c.accepted?'Aceptada':'Rechazada')+'</b><small>'+esc(c.advice||'')+'</small></div>');
 const pendingConsults=(patient.pendingConsults||[]).map(c=>'<div class="clinical-section"><b>'+(c.id==='uti'?'UTI':'Cirugía')+'</b><small>Respuesta pendiente · no aceptada aún</small></div>');
 return [venous,fluidRow,...pending,...pendingConsults,...confirmed,...consults].join('')||'<p>Sin intervenciones ejecutadas.</p>';
}
export function historyHTML(p,caseDef=null){
 const sections=[['Anamnesis adquirida',p.intentHistory?.map(x=>'<p>'+esc(x.answer)+'</p>').join('')||'<p>Todavía no interrogado.</p>'],
  ['Signos registrados',vitalsHTML(p)],['Examen realizado',examHTML(p)],
  ['Glasgow',p.glasgow?Object.entries(p.glasgow).filter(([k])=>['eye','verbal','motor'].includes(k)).map(([,v])=>'<p>'+esc(v.text)+' · '+(v.score??'NT')+'</p>').join('')+
   '<p>Total: '+(p.glasgow.total??'incompleto o no evaluable')+'</p>':'<p>Todavía no evaluado.</p>'],
  ['Estudios y resultados',(p.orders||[]).map(o=>'<p><b>'+esc(o.label)+'</b> · '+(o.status==='done'?'Resultado disponible: '+esc(o.result):
   o.status==='unavailable'?'Informe no disponible': 'Pendiente')+'</p>').join('')||'<p>No solicitados.</p>'],
  ['Tratamiento y consultas',therapyHTML(p,caseDef)],
  ...((p.adverseEvents||[]).length?[['Complicaciones documentadas',p.adverseEvents.map(x=>
   '<p>'+esc(x.message)+' · '+(x.status==='resolved'?'Resuelta':'En seguimiento')+'</p>').join('')]]:[])];
 const interview=p.interview,labels={place:'Localización',onset:'Antigüedad',radiation:'Irradiación / desplazamiento',character:'Carácter',intensity:'Intensidad',worse:'Agravantes',relief:'Atenuantes'};
 if(Object.keys(interview?.dimensions||{}).length)sections.splice(1,0,['ALiCIA · datos obtenidos',
  Object.entries(interview.dimensions).map(([id,data])=>'<p><strong>'+esc(labels[id])+':</strong> '+esc(data.answer)+'</p>').join('')]);
 if(interview?.subjective)sections.push(['Última respuesta subjetiva','<p>'+esc(interview.subjective.answer)+'</p>']);
 return sections.map(([title,body])=>'<section class="clinical-section"><h3>'+title+'</h3>'+body+'</section>').join('');
}
export function patientHTML(p,{readOnly=false}={}){return `
 <div id="clinicalVitals" class="clinical-section"></div>\n <section id="clinicalWorkflow" class="clinical-workflow" aria-label="Estado de la atención"></section>
 <div class="clinical-actions"><button data-action="examination">Examen físico</button><button data-action="clinical-history">Historia clínica</button><button data-action="record-vitals">Signos vitales</button><button data-action="studies">Estudios</button><button data-action="treatment">Tratamiento</button><button data-action="reassess">Reevaluar</button></div>
 <details><summary>Anamnesis registrada</summary><div id="clinicalHistory"></div></details>
 <details><summary>Intervenciones confirmadas</summary><div id="therapyRecords"></div></details>
 ${diagnosisEditorHTML(p,{readOnly})}
 <p id="caseReadiness" class="note"></p><div id="caseDestinations" class="actions"></div><div id="caseResult" role="status"></div>
 <p class="note">La impresión diagnóstica y las indicaciones son responsabilidad del médico. La respuesta de interconsultas y tratamientos depende de los criterios clínicos confirmados, no de esta guía.</p>`;}
export const cirrPatientHTML=patientHTML,appPatientHTML=patientHTML;

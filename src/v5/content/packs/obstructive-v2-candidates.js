// Isolated V2 revisions; no registration in the certified catalog.
import {respiratoryPack} from './respiratory-pack.js';
import {createV2Revision,makeV2Graph} from './v2-revision-template.js';

const original=id=>structuredClone(respiratoryPack.cases.find(c=>c.id===id));
const absent=reason=>({applicable:false,reason});
const present=meaning=>({applicable:true,meaning});
const commonFamilies={
 T1:present('Monitorización, respuesta clínica y reevaluación de gases según indicación'),
 T2:present('Broncodilatadores y corticoide; dosis y vía confirmadas'),
 T3:present('Oxígeno titulado y soporte ventilatorio indicado'),
 T4:absent('No hay otra técnica no quirúrgica específica; soporte ventilatorio pertenece a T3'),
 T5:absent('No hay indicación de reperfusión'),
 T6:absent('No hay indicación quirúrgica')
};
const copd=original('RESP-03');
const copdRule=copd.clinicalPolicy.closure;
// This presentation is already acute hypercapnic respiratory failure with
// acidosis and NIV requirement. Admit to a monitored inpatient service;
// do not reward leaving this severe variant in generic ED observation.
copdRule.destinations=['sala','uti'];
copdRule.relevantStudies=['g_resp03_ecg','g_resp03_labs'];
copdRule.summary='Insuficiencia respiratoria hipercápnica aguda sobre EPOC: oxígeno controlado, broncodilatadores, corticoide y antibiótico indicado por la presentación; VNI si coopera y no hay contraindicación, reevaluar clínica y gases. Fracaso ventilatorio requiere rescate e ingreso a UTI. Sala únicamente con respuesta y capacidad de monitorización/VNI, receptor acepta. No alta ni cierre en observación genérica en esta presentación.';
export const resp03V2ExperimentalPack=createV2Revision(copd,{
 source:'atria-respiratory@1.0.0:RESP-03',packId:'atria-respiratory-resp03-v2-staging',
 graph:c=>makeV2Graph(c,{
  labels:{encounter:'EPOC agudizado con acidosis hipercápnica',triage:'Disnea, conciencia y oximetría',results:'Gasometría y radiografía informadas',treated:'Broncodilatación, oxígeno y VNI confirmados',complication:'Fracaso de soporte ventilatorio',rescue:'Soporte invasivo confirmado si indicado',reassessment:'Reevaluación clínica y gasométrica',sala:'Sala con capacidad de monitorización',uti:'UTI recibe'},
  evolutionFamilies:{E0:'Acidosis hipercápnica y obstrucción basal',E1:'Respuesta a broncodilatación, oxígeno titulado y soporte confirmado',E2:'Deterioro con omisión o demora',E3:'Fracaso ventilatorio por semilla y estado nativo',E4:'Daño farmacológico observado y rescate según causa'},
  treatmentFamilies:{...commonFamilies,T2:present('SABA/SAMA, corticoide y antibiótico por esputo purulento y disnea/volumen aumentado')}
 })});
export const resp03V2Candidate=resp03V2ExperimentalPack.cases[0];

const asthma=original('RESP-04');
const asthmaRule=asthma.clinicalPolicy.closure;
// Urgent care and an accepted monitored transfer should not depend on a
// retrospective gasometry gate. Gas and PEF remain clinically important and
// scored key studies; the physician may order them without delaying rescue.
asthmaRule.requiredStudies=[];
asthmaRule.relevantStudies=['g_resp04_labs','g_resp04_cxr'];
asthmaRule.summary='Exacerbación asmática grave: broncodilatación y corticoide temprano, O2 titulado, reevaluación clínica; PEF si tolera y gasometría por gravedad o mala respuesta. No esperar muestras o imagen para rescate/traslado urgente. Mg IV selectivo si mala respuesta; fatiga progresiva requiere soporte de vía aérea. Sala con respuesta sostenida y receptor; UTI con deterioro o necesidad de soporte avanzado. No alta en esta variante grave.';
export const resp04V2ExperimentalPack=createV2Revision(asthma,{
 source:'atria-respiratory@1.0.0:RESP-04',packId:'atria-respiratory-resp04-v2-staging',
 graph:c=>makeV2Graph(c,{
  labels:{encounter:'Crisis asmática grave',triage:'Habla, esfuerzo y oximetría',results:'PEF/gases si se obtuvieron; imagen selectiva',treated:'SABA/SAMA, corticoide y soporte confirmados',complication:'Fatiga ventilatoria pese a tratamiento posible',rescue:'Vía aérea invasiva y ventilación ajustada si indicada',reassessment:'Respuesta, entrada de aire y conciencia',sala:'Sala tras respuesta',uti:'UTI recibe'},
  evolutionFamilies:{E0:'Broncoespasmo e hipoxemia graves',E1:'Respuesta gradual al tratamiento confirmado',E2:'Progresión sin rescate o por demora',E3:'Fatiga respiratoria seleccionada y manifestada nativamente',E4:'Iatrogenia y rescate documentados sin daño inventado'},
  treatmentFamilies:{...commonFamilies,T2:present('SABA/SAMA y corticoide; magnesio IV selectivo según respuesta')}
 })});
export const resp04V2Candidate=resp04V2ExperimentalPack.cases[0];

// Deliberately separate from the four-case certified experimental inventory.
export const obstructiveV2Packs=Object.freeze([resp03V2ExperimentalPack,resp04V2ExperimentalPack]);
export const obstructiveV2Candidates=Object.freeze(obstructiveV2Packs.flatMap(p=>p.cases));

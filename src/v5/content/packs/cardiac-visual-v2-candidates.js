// Isolated candidates. No active catalog registration. All effects use the
// existing native complication/medication/receiver owners.
import {cardiologyPack} from './cardiology-pack.js';
import {createV2Revision,makeV2Graph} from './v2-revision-template.js';
const clone=id=>structuredClone(cardiologyPack.cases.find(c=>c.id===id));
const yes=meaning=>({applicable:true,meaning}),no=reason=>({applicable:false,reason});
const families={T1:yes('Monitorización y reevaluación'),T2:yes('Farmacoterapia indicada y seguridad'),T3:yes('Oxígeno/ventilación y soporte según estado'),
 T4:no('Sin procedimiento no quirúrgico distinto del soporte y la reperfusión'),T6:no('No se simula cirugía en esta presentación')};
const iam=clone('CARD-01'),p=iam.clinicalPolicy;
const add=id=>{if(!iam.interventions.some(x=>x.id===id))iam.interventions.push({id,label:id,aliases:[id]});};
for(const id of ['niv','intubation','furosemide'])add(id);
p.eligibility.niv={excludeTraits:['unprotectedAirway','cardiogenicShock','undrainedPneumothorax'],bpLimit:{min:90}};
p.complications.push({id:'card01-v2-pulmonary-edema',type:'pulmonary-edema',progressionId:'offset-ramp-v1',rescueId:'confirmed-rescue-v1',
 probability:.20,minMinute:12,requiredState:{spo2:{lt:94}},offsets:[0,10,9,-10,-5,-9],riseMinutes:10,recoveryMinutes:25,
 rescueAllOf:['oxygen','coronary_reperfusion'],rescueAnyOf:['niv','intubation'],
 rationale:'Variante educativa de fallo ventricular izquierdo con edema alveolar grave durante isquemia; probabilidad de juego, no incidencia.',
 manifestation:'Disnea aguda, ortopnea y crepitantes bilaterales de nueva aparición con hipoxemia: edema pulmonar cardiogénico.'});
iam.studies.push({id:'g_card01_v2_cxr',label:'Radiografía de tórax',aliases:['radiografia de torax','rx torax','rx de torax','placa de torax'],type:'imaging',delay:7,repeatable:true,dynamic:'visual-chest',result:'Sin edema pulmonar ni consolidación focal en la radiografía de referencia.'});
p.closure.relevantStudies=[...new Set([...(p.closure.relevantStudies||[]),'g_card01_troponin','g_card01_labs','g_card01_echo','g_card01_v2_cxr'])];
p.doNotDelay.coronary_reperfusion.push('g_card01_v2_cxr');
p.closure.summary+=' Si se manifiesta edema pulmonar grave, estabilizar oxigenación y soporte ventilatorio según tolerancia y perfusión, valorar diurético si congestión y evitar nitratos con hipotensión. No retrasar reperfusión por radiografía. El traslado no demuestra resolución del edema.';
export const card01V2Pack=createV2Revision(iam,{source:'atria-cardiology@1.0.0:CARD-01',packId:'atria-cardiology-card01-v2-staging',graph:c=>makeV2Graph(c,{
 labels:{encounter:'IAM anterior',results:'ECG anterior, estudios adquiridos',complication:'Bajo gasto o edema pulmonar manifestado',rescue:'Soporte confirmado y reperfusión/recepción sin fingir curación',procedimiento:'Hemodinamia acepta',uti:'Unidad crítica recibe'},
 evolutionFamilies:{E0:'Isquemia anterior con elevación ST',E1:'Respuesta tras entrega y reperfusión confirmada',E2:'Progresión de isquemia sin atención',E3:'Bajo gasto o edema pulmonar por episodio nativo',E4:'Iatrogenia, sangrado o reacción y rescate según evidencia'},
 treatmentFamilies:{...families,T5:yes('Reperfusión coronaria urgente, sin confundir aceptación con PCI realizada')}
})});
const hf=clone('CARD-03');
hf.clinicalPolicy.closure.relevantStudies=['g_card03_ecg','g_card03_xray'];
hf.clinicalPolicy.closure.summary+=' La placa y el ECG complementan la evaluación; no retrasar soporte ni inferir desaparición radiológica por normalizar la saturación.';
export const card03V2Pack=createV2Revision(hf,{source:'atria-cardiology@1.0.0:CARD-03',packId:'atria-cardiology-card03-v2-staging',graph:c=>makeV2Graph(c,{
 labels:{encounter:'Insuficiencia cardíaca aguda hipertensiva',results:'ECG, Rx y ecografía según indicación',complication:'Fatiga ventilatoria',rescue:'Soporte respiratorio confirmado',sala:'Cardiología recibe',uti:'UTI recibe'},
 evolutionFamilies:{E0:'Congestión hipertensiva e hipoxemia',E1:'Respuesta a diuresis, vasodilatación y soporte',E2:'Progresión de congestión sin atención',E3:'Fatiga ventilatoria manifestada',E4:'Daño observado por medicación o exceso y rescate'},
 treatmentFamilies:{...families,T5:no('No hay oclusión coronaria indicada en esta variante')}
})});
export const cardiacVisualV2Packs=Object.freeze([card01V2Pack,card03V2Pack]);

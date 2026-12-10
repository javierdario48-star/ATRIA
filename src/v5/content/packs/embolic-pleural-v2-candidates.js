// Isolated respiratory candidates. No registration in the certified catalog.
import {respiratoryPack} from './respiratory-pack.js';
import {createV2Revision,makeV2Graph} from './v2-revision-template.js';
const original=id=>structuredClone(respiratoryPack.cases.find(c=>c.id===id));
const yes=meaning=>({applicable:true,meaning}),no=reason=>({applicable:false,reason});
const pe=original('RESP-05');
pe.clinicalPolicy.closure.relevantStudies=['g_resp05_ecg','g_resp05_doppler'];
pe.clinicalPolicy.closure.summary+=' Reevaluar signos de deterioro y sangrado durante la anticoagulación. No atribuir reperfusión inmediata al tratamiento.';
export const resp05V2ExperimentalPack=createV2Revision(pe,{
 source:'atria-respiratory@1.0.0:RESP-05',packId:'atria-respiratory-resp05-v2-staging',
 graph:c=>makeV2Graph(c,{
 labels:{encounter:'TEP sin shock',results:'Angio-TC, biomarcadores y seguridad de anticoagulación',treated:'Anticoagulación terapéutica confirmada',reassessment:'Perfusión, oxigenación y sangrado',sala:'Clínica recibe'},
 evolutionFamilies:{E0:'TEP segmentario con perfusión conservada',E1:'Anticoagulación confirmada; sin lisis inmediata',E2:'Deterioro por evolución o demora',E3:'Sin episodio espontáneo adicional modelado en esta variante V1; no inventar cobertura',E4:'Daño farmacológico real y rescate según evidencia'},
 treatmentFamilies:{T1:yes('Monitorización y reevaluación de perfusión y sangrado'),T2:yes('Anticoagulación terapéutica ajustada a elegibilidad'),T3:yes('Oxígeno según hipoxemia'),T4:no('Sin procedimiento invasivo propio'),T5:no('Sin reperfusión rutinaria en esta variante estable'),T6:no('Sin cirugía indicada')}
 })});
const ptx=original('RESP-07');
ptx.clinicalPolicy.closure.relevantStudies=['g_resp07_pocus','g_resp07_cxr','g_resp07_gas'];
ptx.clinicalPolicy.doNotDelay={...ptx.clinicalPolicy.doNotDelay,needle_decompression:['g_resp07_pocus','g_resp07_cxr','g_resp07_gas']};
export const resp07V2ExperimentalPack=createV2Revision(ptx,{
 source:'atria-respiratory@1.0.0:RESP-07',packId:'atria-respiratory-resp07-v2-staging',
 graph:c=>makeV2Graph(c,{
 labels:{encounter:'Neumotórax derecho a tensión',results:'Imagen selectiva sin retrasar descompresión',treated:'Descompresión confirmada, drenaje definitivo cuando proceda',complication:'Recurrencia de tensión',rescue:'Drenaje pleural confirmado',reassessment:'Perfusión, expansión y función del drenaje',procedimiento:'Cirugía recibe para drenaje',sala:'Cirugía recibe tras estabilización',uti:'UTI recibe'},
 evolutionFamilies:{E0:'Shock obstructivo con ausencia unilateral de murmullo',E1:'Respuesta a descompresión y drenaje confirmados',E2:'Progresión por demora',E3:'Recurrencia nativa por semilla y condición fisiológica',E4:'Iatrogenia observada, sin inventar daño'},
 treatmentFamilies:{T1:yes('Reevaluación de perfusión y ventilación'),T2:no('No hay farmacoterapia etiológica en esta variante'),T3:yes('Oxígeno y soporte sin demorar control del shock'),T4:yes('Descompresión urgente y drenaje pleural'),T5:no('No hay reperfusión vascular'),T6:no('No hay cirugía definitiva obligatoria en la presentación')}
 })});
export const embolicPleuralV2Packs=Object.freeze([resp05V2ExperimentalPack,resp07V2ExperimentalPack]);
// Explicit visual declarations, never use a normal substitute for pathology.
// Post-decompression imaging remains textual until native sampling is modeled.
export const embolicPleuralVisualRules=Object.freeze({
 'RESP-05':{ecgFallback:'sinus',chestFallback:'none',studies:{g_resp05_ecg:{kind:'ecg',pattern:'sinus'},g_resp05_ctpa:{kind:'image',asset:'ctpa-segmental-bilateral-pending'},g_resp05_doppler:{kind:'text'}}},
 'RESP-07':{ecgFallback:'sinus',chestFallback:'none',studies:{g_resp07_pocus:{kind:'text'},g_resp07_cxr:{kind:'text'}}}
});

// Isolated next V2. The original CARD-02 stays active until certification.
// The graph describes the native V1 clinical engine; it is not a permission list.
import {cardiologyPack} from './cardiology-pack.js';
import {createV2Revision,makeV2Graph} from './v2-revision-template.js';
const source=structuredClone(cardiologyPack.cases.find(c=>c.id==='CARD-02'));
source.clinicalPolicy.closure.relevantStudies=['g_card02_ecg','g_card02_troponin','g_card02_labs','g_card02_echo'];
const yes=meaning=>({applicable:true,meaning}),no=reason=>({applicable:false,reason});
export const card02V2ExperimentalPack=createV2Revision(source,{
 universalStudyProtocols:true,
 source:'atria-cardiology@1.0.0:CARD-02',packId:'atria-cardiology-card02-v2-staging',
 graph:c=>makeV2Graph(c,{
 labels:{encounter:'SCASEST de alto riesgo',results:'ECG y troponina adquiridos',complication:'Recurrencia de isquemia con deterioro hemodinámico',rescue:'Escalada invasiva confirmada',receiver:'Cardiología evalúa',procedimiento:'Hemodinamia acepta',uti:'Unidad coronaria recibe'},
 evolutionFamilies:{E0:'Isquemia sin elevación persistente del ST',E1:'Respuesta al tratamiento confirmado',E2:'Progresión de isquemia sin cuidado eficaz',E3:'Recurrencia isquémica con deterioro hemodinámico',E4:'Iatrogenia y rescate nativos'},
 treatmentFamilies:{T1:yes('Monitorización y reevaluación'),T2:yes('Tratamiento antitrombótico y antiisquémico según contexto'),T3:yes('Soporte según estado clínico'),T4:no('No hay procedimiento de cabecera definitivo específico'),T5:yes('Estrategia invasiva tras aceptación de Cardiología; aceptación no prueba PCI realizada'),T6:no('No hay cirugía local indicada en esta presentación')}
 })});
export const card02V2Candidate=card02V2ExperimentalPack.cases[0];

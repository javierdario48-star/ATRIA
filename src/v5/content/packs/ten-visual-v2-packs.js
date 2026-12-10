import {visualV2Packs,attachVisual} from './visual-v2-packs.js';
import {embolicPleuralV2Packs,embolicPleuralVisualRules} from './embolic-pleural-v2-candidates.js';

// Explicit partial protocol coverage in the isolated ten-case lab.
// A combined thorax/abdomen request can cover the thoracic acquisition,
// never an unmodeled abdominal report. No additional sampling is invented.
const coverage=Object.freeze({
 'RESP-01':{chest:'g_resp01_cxr',gas:'g_resp01_v2_gas'},
 'RESP-03':{chest:'g_resp03_cxr',gas:'g_resp03_gas'},
 'RESP-04':{chest:'g_resp04_cxr',gas:'g_resp04_gas'},
 'RESP-07':{chest:'g_resp07_cxr',gas:'g_resp07_gas',hasLactate:true},
 'CARD-01':{chest:'g_card01_v2_cxr'},
 'CARD-03':{chest:'g_card03_xray'}
});
function withCoverage(c){
 const config=coverage[c.id];if(!config)return c;
 const studyEquivalences={...c.clinicalPolicy.closure.studyEquivalences},studyPartialCoverage={};
 if(config.chest){
  studyEquivalences.rx_torax=config.chest;
  studyEquivalences.peri_rx=config.chest;
  studyPartialCoverage.peri_rx={label:'componente torácico',note:'Solo se informa el componente torácico; la radiografía abdominal no está modelada.'};
 }
 if(config.gas){
  studyEquivalences.gasometria=config.gas;
  if(!config.hasLactate)studyPartialCoverage.gasometria={label:'componente gasométrico',note:'Este informe no acredita un lactato medido; solicitarlo por separado si está modelado.'};
 }
 for(const target of Object.values(studyEquivalences))if(!c.studies.some(s=>s.id===target))throw Error('unknown evidence target '+target);
 return {...c,studyPartialCoverage,clinicalPolicy:{...c.clinicalPolicy,closure:{...c.clinicalPolicy.closure,studyEquivalences}}};
}
export const tenVisualV2Packs=Object.freeze([...visualV2Packs,...attachVisual(embolicPleuralV2Packs,embolicPleuralVisualRules)].map(pack=>({...pack,cases:pack.cases.map(withCoverage)})));

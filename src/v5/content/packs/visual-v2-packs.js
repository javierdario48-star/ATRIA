// Explicit eight-case laboratory, not the historical four/six catalogs.
import {offlineV2Packs} from './offline-v2-packs.js';
import {obstructiveV2Packs} from './obstructive-v2-candidates.js';
import {cardiacVisualV2Packs} from './cardiac-visual-v2-candidates.js';
import {embolicPleuralV2Packs,embolicPleuralVisualRules} from './embolic-pleural-v2-candidates.js';
// Explicit study-level declarations. No normal surrogate for an authored
// abnormal finding without an approved equivalent. Unknown imaging is text-only.
const rules={
 'RESP-01':{ecgFallback:'sinus',chestFallback:'none',studies:{g_resp01_cxr:{kind:'image',asset:'cxr-rll-pneumonia-pending'}}},
 'VARIX-001':{ecgFallback:'sinus',chestFallback:'cxr-normal-v1',studies:{}},
 'CARD-08':{ecgFallback:'none',chestFallback:'none',studies:{g_card08_ecg:{kind:'text'},g_card08_cta:{kind:'image',asset:'cta-dissection-a-pending'},g_card08_tee:{kind:'image',asset:'tee-dissection-a-pending'}}},
 'NEUR-01':{ecgFallback:'sinus',chestFallback:'cxr-normal-v1',studies:{g_neur01_ecg:{kind:'ecg',pattern:'sinus'},g_neur01_ct:{kind:'image',asset:'ct-aspects9-pending'},g_neur01_cta:{kind:'text'}}},
 'RESP-03':{ecgFallback:'sinus',chestFallback:'none',studies:{g_resp03_ecg:{kind:'ecg',pattern:'sinus'},g_resp03_cxr:{kind:'image',asset:'cxr-hyperinflation-pending'}}},
 'RESP-04':{ecgFallback:'sinus',chestFallback:'none',studies:{g_resp04_cxr:{kind:'image',asset:'cxr-hyperinflation-pending'}}},
 'CARD-01':{ecgFallback:'none',chestFallback:'none',studies:{g_card01_ecg:{kind:'ecg',pattern:'stemi-anterior'},g_card01_v2_cxr:{kind:'image',asset:'cxr-normal-v1',episode:{id:'card01-v2-pulmonary-edema',asset:'cxr-edema-v1',report:'Opacidades intersticioalveolares bilaterales compatibles con edema pulmonar cardiogénico.'}},g_card01_echo:{kind:'text'}}},
 'CARD-03':{ecgFallback:'none',chestFallback:'none',studies:{g_card03_ecg:{kind:'ecg',pattern:'lvh-voltage'},g_card03_xray:{kind:'image',asset:'cxr-edema-v1'},g_card03_lungus:{kind:'text'}}}
};
const attachVisual=(packs,declaredRules)=>Object.freeze(packs.map(pack=>({...pack,cases:pack.cases.map(c=>{
 const visualStudies=declaredRules[c.id];if(!visualStudies)throw Error('missing visual authoring contract '+c.id);
 for(const id of Object.keys(visualStudies.studies))if(!c.studies.some(s=>s.id===id))throw Error('unknown visual study '+id);
 return {...c,visualStudies:structuredClone(visualStudies)};
})})));

export const visualV2Packs=attachVisual([...offlineV2Packs,...obstructiveV2Packs,...cardiacVisualV2Packs],rules);
export const tenVisualV2Packs=Object.freeze([...visualV2Packs,...attachVisual(embolicPleuralV2Packs,embolicPleuralVisualRules)]);

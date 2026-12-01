// Extracted and behavior-preserving from the effective V4.8.7 generated
// initialPhysiology, updatePhysiologyState and progressionOffsets FUNCTIONS.
// Scope: physiology.engine === 'peritonitis' or 'sepsis_source' ONLY.
// This is a pure state transition / target projection, not another scheduler
// or a second vital writer. Integration requires one owned native case executor.
// V4 source review: qa/v5/legacy-clinical-owner-source.mjs.
import {SEPSIS_MODEL_V1 as model} from '../content/model-parameters/physiology-v1.js';
const {initial:defaults,progression:rates,vitals:weights,convalescence:recovery}=model;
const engines=new Set(['peritonitis','sepsis_source']);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function validCase(c){
 if(!engines.has(c?.physiology?.engine))throw Error('legacy sepsis physiology requires a sepsis/peritonitis engine');
 for(const key of ['inflammation','effectiveVolume','svr','contractility','oxygenation','renalReserve']){
  if(!Number.isFinite(Number(c.physiology[key])))throw Error('incomplete legacy physiology '+key);
 }
}
export function initialLegacySepsisPhysiology487(c){
 validCase(c);
 const p=c.physiology;
 // Exact initialPhysiology() inherited from effective generated V4 (only
 // stored state; no code from legacy HTML is imported in the V5 runtime).
 return {inflammation:Number(p.inflammation??defaults.inflammation),
  effectiveVolume:Number(p.effectiveVolume??defaults.effectiveVolume),
  svr:Number(p.svr??defaults.svr),contractility:Number(p.contractility??defaults.contractility),
  oxygenation:Number(p.oxygenation??defaults.oxygenation),renalReserve:Number(p.renalReserve??defaults.renalReserve),
  sourceControlled:!p.sourceControlRequired,renalStress:0,
  lastNativeMinute:0};
}
export function advanceLegacySepsisPhysiology487(state,c,atNativeMinute,{
 coverageScore=0,coverageRamp=0,albuminActive=false
}={}){
 validCase(c);
 if(!state||typeof state!=='object'||!Number.isFinite(state.lastNativeMinute))throw Error('invalid legacy physiological state');
 if(!Number.isFinite(atNativeMinute)||atNativeMinute<state.lastNativeMinute)
  throw Error('nonmonotonic legacy physiology clock');
 if(![coverageScore,coverageRamp].every(x=>Number.isFinite(x)&&x>=0&&x<=1))
  throw Error('invalid verified antimicrobial coverage');
 // The original updatePhysiologyState() quietly dropped elapsed time beyond
 // 1.5 min in a single tick. Refuse this discontinuity instead of replaying
 // unknown interventions; the case-authoritative clock must supply short steps.
 const dm=atNativeMinute-state.lastNativeMinute;
 if(dm>rates.maxStep+1e-10)throw Error('legacy physiology needs bounded native clock steps');
 const p={...state,lastNativeMinute:atNativeMinute},ph=c.physiology;
 if(dm===0)return p;
 const antimicrobial=coverageScore*coverageRamp;
 const sourceFactor=ph.sourceControlRequired?(p.sourceControlled?0:1):rates.nonSurgicalSource;
 const growth=Number(ph.inflammationGrowth??rates.inflammationGrowth)+Number(ph.sourceGrowth??rates.sourceGrowth)*sourceFactor;
 const recovery=rates.recovery*antimicrobial*(ph.sourceControlRequired?(p.sourceControlled?1:rates.uncontrolledRecovery):1);
 p.inflammation=clamp(p.inflammation+dm*(growth*(1-rates.antimicrobialGrowthRelief*antimicrobial)-recovery),rates.inflammationMin,rates.inflammationMax);
 const relief=antimicrobial>rates.reliefThreshold&&(p.sourceControlled||!ph.sourceControlRequired)?rates.controlledRelief:1;
 p.effectiveVolume=clamp(p.effectiveVolume-dm*Number(ph.thirdSpaceRate??rates.thirdSpaceRate)*
  (rates.volumeInflammationBase+p.inflammation)*relief,rates.volumeMin,rates.volumeMax);
 const renalHit=Math.max(0,rates.renalVolumeThreshold-p.effectiveVolume)*rates.renalVolumeHit+p.renalStress*rates.renalStressHit;
 const albuminProtect=albuminActive&&ph.subtype==='pbe'?rates.albuminProtection:1;
 p.renalReserve=clamp(p.renalReserve-dm*renalHit*albuminProtect,rates.renalMin,rates.renalMax);
 p.renalStress=Math.max(0,p.renalStress-dm*rates.stressDecay);
 p.svr=clamp(p.svr-dm*rates.svrDecay*Math.max(0,p.inflammation-rates.svrInflammationThreshold)+dm*rates.svrRecovery*antimicrobial,rates.svrMin,rates.svrMax);
 p.contractility=clamp(p.contractility-dm*rates.contractilityDecay*Math.max(0,p.inflammation-rates.contractilityThreshold),rates.contractilityMin,rates.contractilityMax);
 p.oxygenation=clamp(p.oxygenation-dm*rates.oxygenationDecay*Math.max(0,p.inflammation-rates.oxygenationThreshold)+dm*rates.oxygenationRecovery*antimicrobial,rates.oxygenationMin,rates.oxygenationMax);
 return p;
}
export function legacySepsisVitalsOffsets487(state,baseline,c){
 validCase(c);
 if(!state||!baseline)throw Error('legacy physiology requires current/baseline state');
 const dI=state.inflammation-baseline.inflammation;
 const dV=state.effectiveVolume-baseline.effectiveVolume;
 const dS=state.svr-baseline.svr,dC=state.contractility-baseline.contractility;
 const dO=state.oxygenation-baseline.oxygenation;
 const dR=state.renalReserve-baseline.renalReserve;
 return {temp:dI*weights.tempInflammation,hr:dI*weights.hrInflammation-dV*weights.hrVolume-dC*weights.hrContractility-dR*weights.hrRenal,
  rr:dI*weights.rrInflammation-dO*weights.rrOxygenation,sys:dV*weights.sysVolume+dS*weights.sysSvr+dC*weights.sysContractility-dI*weights.sysInflammation,
  dia:dV*weights.diaVolume+dS*weights.diaSvr-dI*weights.diaInflammation,spo2:dO*weights.spo2Oxygenation-dI*weights.spo2Inflammation};
}
/** Effective ns423 recovery correction, AFTER native disease/bridge/rescue.
 * It projects state only. Source already controlled (or not surgical), adequate
 * real coverage and actual circulatory support are all necessary.
 */
export function advanceLegacySepsisConvalescence487(state,baseline,c,minutes,{
 coverageScore=0,coverageRamp=0,fluidActive=false,fluidMl=0,albuminDose=0
}={}){
 validCase(c);
 if(!Number.isFinite(minutes)||minutes<0||minutes>rates.maxStep+1e-9)throw Error('invalid convalescence clock step');
 const p={...state},needsFluid=c.keyInterventions.includes('fluid')||c.physiology.supportive?.includes('fluid');
 const adequateFluid=!needsFluid||fluidMl>=Number(c.physiology.doseRules?.fluid?.amount||recovery.fluidDefault)*recovery.fluidFraction;
 // V4 DEFAULT_THERAPY_DOSES.albumin.amount is 1.5 g/kg; half is its
 // original convalescence threshold, not another albumin effect/dose policy.
 if(coverageScore>=recovery.coverageMin&&coverageRamp===1&&p.sourceControlled&&p.inflammation<=baseline.inflammation*recovery.inflammationFraction&&
   (fluidActive&&adequateFluid||albuminDose>=recovery.albuminMin)){
  p.effectiveVolume+=minutes*recovery.volumeRate*(recovery.volumeTarget-p.effectiveVolume);
  p.svr+=minutes*recovery.svrRate*(recovery.svrTarget-p.svr);p.contractility+=minutes*recovery.contractilityRate*(recovery.contractilityTarget-p.contractility);
  p.oxygenation+=minutes*recovery.oxygenationRate*(recovery.oxygenationTarget-p.oxygenation);
  p.renalReserve+=minutes*recovery.renalRate*(Math.min(recovery.renalMax,baseline.renalReserve+recovery.renalReserveGain)-p.renalReserve);
 }
 return p;
}

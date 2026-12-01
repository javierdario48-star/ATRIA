import {IV_MEDICINES} from './native-medications.js';
import {crystalloidOverloadOffsets} from './crystalloid-overload.js';
import {oxygenationTargetOffset} from './oxygen-physiology.js';
import {applyConfirmedIVTargetOffsets} from './pharmacology-catalog.js';
import {appDiseaseTargetOffsets} from './app-disease-progression.js';
import {applyMedicationHarmTargets487} from './medication-harms-487.js';
import {applyConfirmedMorphineTargetOffsets487} from './morphine-487.js';
import {applyConfirmedNativeSupportTargets487} from './native-support-487.js';
import {summarizeIVExposures} from './medication-exposure.js';
import {REFERENCE_DOSES_487} from '../../clinical/pharmacology-registry-487.js';
// Case-specific original APP-001 vitals/doses, characterized from the effective
// 4.8.7 VM in qa/v5/fixtures/app-native-reference.json. Pure simulation only.
import {LEGACY_VITAL_RESPONSE_V1 as model} from '../content/model-parameters/treatment-response-v1.js';
const keys=['temp','hr','rr','sys','dia','spo2'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const bounds=model.bounds;
export const APP_NATIVE_PREPARATION_SECONDS=Object.freeze(Object.fromEntries(
 Object.values(IV_MEDICINES).map(x=>[x.id,x.seconds])));
export function initialAppVitals(c){
 if(c?.id!=='APP-001')throw Error('native APP model requires APP-001');
 const [sys,dia]=String(c.vitals.bp).split('/').map(Number);
 return {temp:c.vitals.temp,hr:c.vitals.hr,rr:c.vitals.rr,sys,dia,spo2:c.vitals.spo2};
}
// Backwards-compatible export for characterized APP dose contracts.
export {parseStandardIVDose as parseAppDose} from './native-medications.js';
export function advanceAppVitals(p,c,dt,atNativeMinute=0){
 if(!Number.isFinite(dt)||dt<0)throw Error('invalid APP physiology delta');
 if(p.caseEnded)return;
 const target=initialAppVitals(c);
 // One native target writer. Disease evolution is a case-scoped pure target
 // offset, not a second physiology loop or a cloned legacy sepsis engine.
 const natural=appDiseaseTargetOffsets(p,c,atNativeMinute);
 for(const key of keys)target[key]+=natural[key]??0;
 const volumeFraction=Math.min(1,summarizeIVExposures(p).confirmedCrystalloidMl/REFERENCE_DOSES_487.fluid);
 if(volumeFraction>0){
  target.sys+=model.appFluid.sys*volumeFraction;target.dia+=model.appFluid.dia*volumeFraction;target.hr-=model.appFluid.hr*volumeFraction;target.rr-=model.appFluid.rr*volumeFraction;
 }
 p.nativeDiseaseTarget={nativeMinute:atNativeMinute,vitals:{...target}};
 const overload=crystalloidOverloadOffsets(p,c);
 target.rr+=overload.rr;target.spo2+=overload.spo2;
 target.spo2+=oxygenationTargetOffset(p,c,atNativeMinute);
 applyConfirmedIVTargetOffsets(target,p,c,atNativeMinute);
 applyMedicationHarmTargets487(target,p,c,atNativeMinute);
 applyConfirmedMorphineTargetOffsets487(target,p,c,atNativeMinute);
 applyConfirmedNativeSupportTargets487(target,p,c,atNativeMinute);
 const steps=Math.floor(dt*60+1e-10),remaining=Math.max(0,dt-steps/60);
 for(const key of keys){
  target[key]=clamp(target[key],...bounds[key]);
  const rate=key==='temp'?model.temperatureRate:model.otherRate;
  const blend=1-Math.pow(1-rate/60,steps)*(1-Math.min(1,remaining*rate));
  p.liveVitals[key]+=(target[key]-p.liveVitals[key])*blend;
 }
}

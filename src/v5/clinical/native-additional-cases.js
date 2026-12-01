// Distinct disease targets for five original unported case seeds.
// ONE acute-care clinical executor owns the clock and all medication events.
// These bounded educational trajectories do not represent prognostic scores.
import {summarizeIVExposures} from './medication-exposure.js';
import {crystalloidOverloadOffsets} from './crystalloid-overload.js';
import {oxygenationTargetOffset} from './oxygen-physiology.js';
import {applyConfirmedIVTargetOffsets} from './pharmacology-catalog.js';
import {applyMedicationHarmTargets487} from './medication-harms-487.js';
import {applyConfirmedMorphineTargetOffsets487} from './morphine-487.js';
import {applyConfirmedNativeSupportTargets487} from './native-support-487.js';
import {GASTRO_DYNAMICS} from './gastro-expansion-policies.js';
import {confirmedClinicalTreatment,isDeliveredClinicalAdministration} from './receipts.js';
import {nativeMedicationDoseFraction} from './native-medications.js';
import {clinicalPolicyTargets,advanceClinicalComplications} from './clinical-policy-effects.js';
import {LEGACY_VITAL_RESPONSE_V1 as vitalModel} from '../content/model-parameters/treatment-response-v1.js';
import {ADDITIONAL_RESPONSE_V1 as model,ORIGINAL_ADDITIONAL_TRAJECTORIES} from '../content/model-parameters/disease-response-v1.js';
import {POLICY_FLUID_RESPONSE_V1 as fluidModel} from '../content/model-parameters/treatment-response-v1.js';
const axes=['temp','hr','rr','sys','dia','spo2'];
const bounds=vitalModel.bounds;
const policyBounds=model.policyBounds;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const ramp=(t,a,b)=>clamp((t-a)/(b-a),0,1);
function deliveredCrystalloidMl(p,minute){
 let total=0;
 for(const row of p.administrationLog||[]){
  if(row.id==='fluid'&&row.route==='iv'&&row.dose?.unit==='ml'&&isDeliveredClinicalAdministration(p,row,minute))
   total+=row.dose.amount;
 }
 return total;
}
export const ADDITIONAL_CASE_TRAJECTORIES=Object.freeze({...GASTRO_DYNAMICS,...ORIGINAL_ADDITIONAL_TRAJECTORIES});
export function additionalCaseInitialVitals(c){
 if(!c?.clinicalPolicy&&!Object.hasOwn(ADDITIONAL_CASE_TRAJECTORIES,c?.id))throw Error('additional case not supported');
 const [sys,dia]=String(c.vitals.bp).split('/').map(Number);
 const out={temp:c.vitals.temp,hr:c.vitals.hr,rr:c.vitals.rr,sys,dia,spo2:c.vitals.spo2};
 if(axes.some(k=>!Number.isFinite(out[k])))throw Error('invalid baseline');
 return out;
}
export function additionalCaseTargets(p,c,minute){
 if(c?.clinicalPolicy)return clinicalPolicyTargets(p,c,minute);
 const rule=ADDITIONAL_CASE_TRAJECTORIES[c?.id];
 if(!rule||!Number.isFinite(minute)||minute<0)throw Error('invalid disease target');
 const oral=rule.oralRehydration;
 const therapyIds=Array.isArray(rule.therapy)?rule.therapy:rule.therapy?[rule.therapy]:[];
 const confirmed=therapyIds.map(id=>confirmedClinicalTreatment(p,id,minute,
  receipt=>!oral||receipt.route==='documented')).find(Boolean);
 const protective=confirmed&&rule.protection?rule.protection*nativeMedicationDoseFraction(confirmed,c)*ramp(
  minute-confirmed.administeredAtNativeMinute,rule.onset??model.protectionOnset,rule.peak??model.protectionPeak):0;
 const first=ramp(minute,model.earlyStart,rule.earlyEnd),second=ramp(minute,rule.earlyEnd,rule.lateEnd);
 const out=Object.fromEntries(axes.map((axis,i)=>[axis,
  (rule.early[i]*first+rule.late[i]*second)*
   (1-(rule.protectionAxes||[]).includes(axis)*protective)]));
 const ml=oral?deliveredCrystalloidMl(p,minute):summarizeIVExposures(p).confirmedCrystalloidMl;
 const iv=ml/1000*rule.fluidResponse;
 const absorbed=oral&&confirmed?oral.maximum*ramp(
  minute-(confirmed.completedAtNativeMinute??confirmed.administeredAtNativeMinute),oral.onset,oral.peak):0;
 // Both routes address the same volume deficit. Apply the stronger response
 // within the established crystalloid envelope.
 const fluid=clamp(Math.max(iv,absorbed),0,fluidModel.maxLiters*rule.fluidResponse);
 out.sys+=fluidModel.sys*fluid;out.dia+=fluidModel.dia*fluid;out.hr-=(-fluidModel.hr)*fluid;
 // Transfusion physiology is owned ONLY by applyConfirmedNativeSupportTargets487.
 return out;
}
export function advanceAdditionalCaseVitals(p,c,delta,minute=0){
 if(!Number.isFinite(delta)||delta<0||!Number.isFinite(minute)||minute<0)throw Error('invalid physiology delta');
 if(delta===0||p.caseEnded)return;
 const base=additionalCaseInitialVitals(c),offset=additionalCaseTargets(p,c,minute);
 for(const axis of axes)base[axis]+=offset[axis];
 if(c.clinicalPolicy){
  const complication=advanceClinicalComplications(p,c,minute);
  for(const axis of axes)base[axis]+=complication[axis];
 }
 p.nativeDiseaseTarget={nativeMinute:minute,vitals:{...base}};
 const overload=crystalloidOverloadOffsets(p,c);
 base.rr+=overload.rr;base.spo2+=overload.spo2;
 const oxygen=oxygenationTargetOffset(p,c,minute);
 base.spo2+=c.clinicalPolicy?Math.max(0,Math.min(oxygen,(c.clinicalPolicy.oxygenTarget?.[1]??100)-base.spo2)):oxygen;
 applyConfirmedIVTargetOffsets(base,p,c,minute);
 applyMedicationHarmTargets487(base,p,c,minute);
 applyConfirmedMorphineTargetOffsets487(base,p,c,minute);
 applyConfirmedNativeSupportTargets487(base,p,c,minute);
 const steps=Math.floor(delta*60+1e-10),remainder=Math.max(0,delta-steps/60);
 for(const axis of axes){
  const rate=axis==='temp'?vitalModel.temperatureRate:vitalModel.otherRate,blend=1-Math.pow(1-rate/60,steps)*(1-Math.min(1,remainder*rate));
  p.liveVitals[axis]+=(clamp(base[axis],...(c.clinicalPolicy?policyBounds:bounds)[axis])-p.liveVitals[axis])*blend;
 }
}

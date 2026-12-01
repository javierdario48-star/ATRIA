// PANC-001 native educational disease trajectory, kept outside the active
// executor roster until clinical/browser certification. NOT a prognostic model.
// Targets are bounded and advanced by the single native acute-care clock.
import {summarizeIVExposures} from './medication-exposure.js';
import {crystalloidOverloadOffsets} from './crystalloid-overload.js';
import {oxygenationTargetOffset} from './oxygen-physiology.js';
import {applyConfirmedIVTargetOffsets} from './pharmacology-catalog.js';
import {applyMedicationHarmTargets487} from './medication-harms-487.js';
import {applyConfirmedMorphineTargetOffsets487} from './morphine-487.js';
import {applyConfirmedNativeSupportTargets487} from './native-support-487.js';
import {LEGACY_VITAL_RESPONSE_V1 as vitalModel} from '../content/model-parameters/treatment-response-v1.js';
import {PANC_DISEASE_V1 as model} from '../content/model-parameters/disease-response-v1.js';
const axes=['temp','hr','rr','sys','dia','spo2'];
const limits=vitalModel.bounds;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const ramp=(x,a,b)=>clamp((x-a)/(b-a),0,1);
export function initialPancVitals(c){
 if(c?.id!=='PANC-001')throw Error('PANC physiology requires PANC-001');
 const [sys,dia]=String(c.vitals.bp).split('/').map(Number);
 const v={temp:c.vitals.temp,hr:c.vitals.hr,rr:c.vitals.rr,sys,dia,spo2:c.vitals.spo2};
 if(axes.some(axis=>!Number.isFinite(v[axis])))throw Error('invalid PANC baseline vital signs');
 return v;
}
export function pancreatitisDiseaseTargets(p,c,minute){
 if(c?.id!=='PANC-001'||!Number.isFinite(minute)||minute<0)
  throw Error('invalid pancreatitis disease time');
 const trend=ramp(minute,...model.early),late=ramp(minute,...model.late);
 // This seed is already hypotensive. Clinical evaluation must NOT assume
 // that delayed treatment cures pancreatitis or that a consultation did it.
 return {temp:model.temp[0]*trend+model.temp[1]*late,hr:model.hr[0]*trend+model.hr[1]*late,
  rr:model.rr[0]*trend+model.rr[1]*late,sys:-model.sys[0]*trend-model.sys[1]*late,dia:-model.dia[0]*trend-model.dia[1]*late,
  spo2:-model.spo2[0]*trend-model.spo2[1]*late};
}
export function advancePancVitals(p,c,delta,minute=0){
 if(!Number.isFinite(delta)||delta<0||!Number.isFinite(minute)||minute<0)
  throw Error('invalid PANC physiology delta');
 if(p.caseEnded||delta===0)return;
 const base=initialPancVitals(c),natural=pancreatitisDiseaseTargets(p,c,minute);
 for(const axis of axes)base[axis]+=natural[axis]??0;
 // Only patient-bound COMPLETED crystalloid administration counts; a pending
 // order or guessed therapy flag does not improve shock. The bounded gain
 // protects against treating endless repeated boluses as unlimited benefit.
 const ml=summarizeIVExposures(p).confirmedCrystalloidMl;
 const normalized=clamp(ml/model.fluid.referenceMl,0,model.fluid.maxFraction);
 base.sys+=model.fluid.sys*normalized;base.dia+=model.fluid.dia*normalized;
 base.hr-=model.fluid.hr*normalized;base.rr-=model.fluid.rr*normalized;
 p.nativeDiseaseTarget={nativeMinute:minute,vitals:{...base}};
 const overload=crystalloidOverloadOffsets(p,c);
 base.rr+=overload.rr;base.spo2+=overload.spo2;
 base.spo2+=oxygenationTargetOffset(p,c,minute);
 applyConfirmedIVTargetOffsets(base,p,c,minute);
 applyMedicationHarmTargets487(base,p,c,minute);
 applyConfirmedMorphineTargetOffsets487(base,p,c,minute);
 applyConfirmedNativeSupportTargets487(base,p,c,minute);
 const steps=Math.floor(delta*60+1e-10),remainder=Math.max(0,delta-steps/60);
 for(const axis of axes){
  const rate=axis==='temp'?vitalModel.temperatureRate:vitalModel.otherRate;
  const blend=1-Math.pow(1-rate/60,steps)*(1-Math.min(1,remainder*rate));
  p.liveVitals[axis]+=(clamp(base[axis],...limits[axis])-p.liveVitals[axis])*blend;
 }
}

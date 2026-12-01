import {CLINICAL_EXECUTORS} from '../content/clinical-cases.js';
import {initialLegacySepsisPhysiology487,advanceLegacySepsisPhysiology487,advanceLegacySepsisConvalescence487,
 legacySepsisVitalsOffsets487} from './sepsis-physiology-487-core.js';
import {csSecondaryBridgePhysiology487} from '../../clinical/secondary-sepsis-bridge-487.js';
import {csCriticalRescuePhysiology487} from '../../clinical/critical-rescue-487.js';
import {summarizeIVExposures} from './medication-exposure.js';
import {matchesMedicationAllergy487} from './medication-safety-487.js';
import {applyMedicationHarmTargets487} from './medication-harms-487.js';
import {applyConfirmedMorphineTargetOffsets487} from './morphine-487.js';
import {applyConfirmedNativeSupportTargets487} from './native-support-487.js';
import {nativeMedicationDoseFraction} from './native-medications.js';
import {LEGACY_VITAL_RESPONSE_V1 as vitalModel} from '../content/model-parameters/treatment-response-v1.js';
import {SEPSIS_NATIVE_V1 as model} from '../content/model-parameters/disease-response-v1.js';
const axes=['temp','hr','rr','sys','dia','spo2'];
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const bounds=vitalModel.bounds;
export function initialPeritonitisVitals(c){
 if(!['peritonitis','cholangitis'].includes(CLINICAL_EXECUTORS[c.id])||
  !['peritonitis','sepsis_source'].includes(c.physiology?.engine))
  throw Error('unsupported native sepsis policy');
 const [sys,dia]=c.vitals.bp.split('/').map(Number);
 return {temp:c.vitals.temp,hr:c.vitals.hr,rr:c.vitals.rr,sys,dia,spo2:c.vitals.spo2};
}
// The V4 sepsis_source physiology is already shared by obstructive cholangitis.
// Keep one set of vital writers and one existing case clock.
export function initializeNativePeritonitis(p,c){
 p.phys=initialLegacySepsisPhysiology487(c);p.physBaseline=structuredClone(p.phys);
}
/** Read-only adapter to the original pure policies. A treatment flag, pending
 * order or a foreign/future receipt never becomes active clinical evidence.
 */
export function confirmedSepsisView487(p,atNativeMinute){
 const active=new Map(),seen=new Set(),counts=new Map();
 for(const row of p.administrationLog){
  const matches=p.treatments.filter(t=>t.sourceEventId===row.sourceEventId&&t.id===row.id);
  if(row.patientUid!==p.uid||!row.sourceEventId||seen.has(row.sourceEventId)||matches.length!==1||
   matches[0].patientUid!==p.uid||matches[0].administeredAtNativeMinute!==row.administeredAtNativeMinute||
   matches[0].dose?.amount!==row.dose?.amount||matches[0].dose?.unit!==row.dose?.unit||
   !Number.isFinite(row.administeredAtNativeMinute)||row.administeredAtNativeMinute<0||row.administeredAtNativeMinute>atNativeMinute+1e-9)
   throw Error('sepsis physiology requires unique confirmed administration');
  seen.add(row.sourceEventId);
  if(row.action==='stop'){active.delete(row.id);continue;}
  counts.set(row.id,(counts.get(row.id)||0)+1);
  if(!matchesMedicationAllergy487(p,row.id))active.set(row.id,{...row,m:row.administeredAtNativeMinute,
   // V4 preserves the first active exposure while recording each new dose.
   // Repeating an antibiotic must not restart its already achieved ramp.
   startedAt:active.get(row.id)?.startedAt??row.administeredAtNativeMinute});
 }
 return {...p,gameMinute:atNativeMinute,monitorTherapies:active,counts,
  administrationLog:p.administrationLog.map(row=>({...row,m:row.administeredAtNativeMinute})),
  therapyTotals:{fluidMl:summarizeIVExposures(p).confirmedCrystalloidMl},
  consults:new Map(p.consults.map(x=>[x.id,x]))};
}
export function sepsisCoverage487(view,c,atNativeMinute){
 let best={score:0,ramp:0,set:null};
 for(const set of c.physiology.coverageSets){
  const present=set.filter(id=>view.monitorTherapies.has(id));
  const score=present.reduce((sum,id)=>{
   const dose=view.monitorTherapies.get(id).dose,rule=c.physiology.doseRules?.[id];
   return sum+(rule&&dose?.amount?clamp(dose.amount/(rule.amount||1),0,1):
    nativeMedicationDoseFraction(view.monitorTherapies.get(id),c));
  },0)/set.length;
  if(score<best.score)continue;
  const latest=present.length?Math.max(...present.map(id=>view.monitorTherapies.get(id).startedAt)):atNativeMinute;
  const ramp=score?clamp((atNativeMinute-latest)/model.coverageRamp,0,1):0;
  if(score>best.score||ramp>best.ramp)best={score,ramp,set:[...set]};
 }
 return best;
}
/** The original immediate state transitions, invoked once only AFTER the
 * shared IV executor has emitted the matching real patient-bound dose.
 */
export function applyConfirmedSepsisAdministration487(p,c,row){
 const view=confirmedSepsisView487(p,row.administeredAtNativeMinute);
 if(!p.administrationLog.includes(row)||row.action==='stop')return;
 const next={...p.phys},dose=row.dose,amount=Number(dose?.amount||0),count=view.counts.get(row.id)||0,
  doseFraction=nativeMedicationDoseFraction(row,c);
 if(row.id==='fluid')next.effectiveVolume=Math.min(model.fluid.volumeMax,next.effectiveVolume+model.fluid.gain*clamp(amount/model.fluid.referenceMl,0,model.fluid.maxFraction)*Number(c.physiology.fluidResponsiveness??model.fluid.defaultResponsiveness));
 if(row.id==='albumin'){
  const factor=clamp(amount/model.albumin.reference,0,model.albumin.maxFraction);
  next.effectiveVolume=Math.min(model.albumin.volumeMax,next.effectiveVolume+model.albumin.volumeGain*factor);
  next.renalReserve=Math.min(model.albumin.renalMax,next.renalReserve+model.albumin.renalGain*factor);
 }
 if(row.id==='furosemide'){
  next.effectiveVolume=Math.max(model.diuretic.volumeMin,next.effectiveVolume-model.diuretic.volumeLoss*doseFraction);next.renalStress=Math.min(model.diuretic.stressMax,next.renalStress+model.diuretic.stressGain*doseFraction);
  if(count>1){next.effectiveVolume=Math.max(model.diuretic.repeatVolumeMin,next.effectiveVolume-model.diuretic.repeatVolumeLoss*(count-1)*doseFraction);next.renalStress=Math.min(model.diuretic.stressMax,next.renalStress+model.diuretic.repeatStressGain*(count-1)*doseFraction);}
 }
 if(['amikacin','gentamicin'].includes(row.id)){
  if(c.physiology.avoid?.includes(row.id))next.renalStress=Math.min(model.aminoglycoside.stressMax,next.renalStress+model.aminoglycoside.avoidStress*doseFraction);
  if(count>1){next.renalStress=Math.min(model.aminoglycoside.stressMax,next.renalStress+model.aminoglycoside.repeatStress*(count-1)*doseFraction);next.renalReserve=Math.max(model.aminoglycoside.renalMin,next.renalReserve-model.aminoglycoside.repeatRenalLoss*(count-1)*doseFraction);}
 }
 // Source control is intentionally absent: no migrated bedside order performs
 // an operation. A handoff also never changes sourceControlled.
 p.phys=next;
}
/** ONE per-patient physiology/vital writer. The guard owns time, while this
 * integrates the original native 60Hz transition, secondary bridge and finite
 * recent-support physiology. It creates neither timer nor clinical authority.
 */
export function advancePeritonitisVitals(p,c,dt,atNativeMinute){
 if(!Number.isFinite(dt)||dt<0||!Number.isFinite(atNativeMinute)||atNativeMinute<p.phys.lastNativeMinute-1e-9)
  throw Error('invalid peritonitis clock');
 if(p.caseEnded||dt===0)return;
 const from=p.phys.lastNativeMinute,view=confirmedSepsisView487(p,atNativeMinute),steps=Math.ceil(dt*60-1e-9);
 let elapsed=0;
 for(let i=0;i<steps;i++){
  const seconds=Math.min(1/60,dt-elapsed);elapsed+=seconds;
  const at=from+(atNativeMinute-from)*(elapsed/dt),dm=at-p.phys.lastNativeMinute;
  const before={...p.phys},coverage=sepsisCoverage487(view,c,at);
  p.phys=advanceLegacySepsisPhysiology487(p.phys,c,at,{coverageScore:coverage.score,coverageRamp:coverage.ramp,
   albuminActive:view.monitorTherapies.has('albumin')});
  view.phys=p.phys;view.gameMinute=at;
  csSecondaryBridgePhysiology487(view,c,before,dm,false);
  csCriticalRescuePhysiology487(view,c,dm,false);
  p.phys=advanceLegacySepsisConvalescence487(p.phys,p.physBaseline,c,dm,{
   coverageScore:coverage.score,coverageRamp:coverage.ramp,
   fluidActive:view.monitorTherapies.has('fluid'),fluidMl:view.therapyTotals.fluidMl,
   albuminDose:view.monitorTherapies.get('albumin')?.dose?.amount||0});
  const progression=legacySepsisVitalsOffsets487(p.phys,p.physBaseline,c),base=initialPeritonitisVitals(c);
  const target=Object.fromEntries(axes.map(axis=>[axis,base[axis]+progression[axis]]));
  p.nativeDiseaseTarget={nativeMinute:at,vitals:{...target}};
  if(view.monitorTherapies.has('oxygen')){target.spo2+=model.oxygen.spo2;target.rr-=model.oxygen.rr;}
  applyConfirmedNativeSupportTargets487(target,p,c,at);
  applyConfirmedMorphineTargetOffsets487(target,p,c,at);
  applyMedicationHarmTargets487(target,p,c,at);
  // Effective native crystalloid toxicity is bounded; the experimental B1
  // volume owner and APP/CIRR's independently validated target are not applied.
  const excess=Math.max(0,view.therapyTotals.fluidMl-Number(c.physiology.fluidOverloadThresholdMl||model.overload.defaultThresholdMl))/model.overload.referenceMl;
  target.rr+=Math.min(model.overload.rrMax,excess*model.overload.rrScale);target.spo2-=Math.min(model.overload.spo2Max,excess*model.overload.spo2Scale);target.sys+=Math.min(model.overload.sysMax,excess*model.overload.sysScale);
  const diureticCount=view.counts.get('furosemide')||0;
  if(diureticCount>1){const n=diureticCount-1;target.sys-=Math.min(model.repeatDiuretic.sysMax,n*model.repeatDiuretic.sysScale);target.dia-=Math.min(model.repeatDiuretic.diaMax,n*model.repeatDiuretic.diaScale);target.hr+=Math.min(model.repeatDiuretic.hrMax,n*model.repeatDiuretic.hrScale);}
  for(const axis of axes)p.liveVitals[axis]+=(clamp(target[axis],...bounds[axis])-p.liveVitals[axis])*Math.min(1,seconds*(axis==='temp'?vitalModel.temperatureRate:vitalModel.otherRate));
  p.hypoperfusionNativeMinutes=p.liveVitals.sys<model.hypoperfusion.sys||p.liveVitals.spo2<model.hypoperfusion.spo2?
   (p.hypoperfusionNativeMinutes||0)+seconds*model.hypoperfusion.gain:Math.max(0,(p.hypoperfusionNativeMinutes||0)-seconds*model.hypoperfusion.recovery);
 }
 p.coverage=sepsisCoverage487(view,c,atNativeMinute);
}

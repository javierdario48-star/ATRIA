// C12.f1b — case-scoped natural history for the V5 APP educational scenario.
// The effective V4 APP reference is STATIC over the short characterization;
// this is an explicitly new, bounded long-horizon game progression, NOT a
// transplant of V4 sepsis/peritonitis physiology.
//
// Returns TARGET offsets only. advanceAppVitals remains the only vital writer.
import {matchesMedicationAllergy487} from './medication-safety-487.js';
import {antimicrobialRegimens487} from './antimicrobial-regimens-487.js';
import {nativeMedicationDoseFraction} from './native-medications.js';
import {APP_DISEASE_V1 as model} from '../content/model-parameters/disease-response-v1.js';
const ZERO=Object.freeze({temp:0,hr:0,rr:0,sys:0,dia:0,spo2:0});
const ramp=(v,from,to)=>Math.max(0,Math.min(1,(v-from)/(to-from)));
function coverageNativeMinute(p,c){
 const regimens=antimicrobialRegimens487(c);
 const completed=[];
 for(const regimen of regimens){
  const ages=[];
  for(const drugId of regimen){
   if(matchesMedicationAllergy487(p,drugId))break;
   const administrations=(p?.administrationLog||[]).filter(a=>
    a.id===drugId&&a.patientUid===p.uid&&nativeMedicationDoseFraction(a,c)>=1&&
    Number.isFinite(a.administeredAtNativeMinute)&&
    (p.treatments||[]).some(t=>t.id===drugId&&t.patientUid===p.uid&&
     t.sourceEventId===a.sourceEventId&&t.administeredAtNativeMinute===a.administeredAtNativeMinute));
   if(!administrations.length)break;
   ages.push(Math.min(...administrations.map(a=>a.administeredAtNativeMinute)));
  }
  if(ages.length===regimen.length)completed.push(Math.max(...ages));
 }
 return completed.length?Math.min(...completed):null;
}
/** At native min <20, APP matches its characterized legacy baseline exactly.
 * Uncontrolled appendicitis may slowly develop greater infection/volume risk.
 * Confirmed dual-drug coverage SLOWS future progression but never claims to
 * cure an unoperated appendix or rewinds already established injury. Partial
 * coverage, an order, or a dose for another patient has no disease credit.
 */
export function appDiseaseTargetOffsets(p,c,atNativeMinute){
 if(c?.id!=='APP-001')throw Error('APP natural progression belongs only to APP-001');
 if(!Number.isFinite(atNativeMinute)||atNativeMinute<0)throw Error('invalid APP disease time');
 if(p?.caseEnded||atNativeMinute<=model.baselineUntil)return ZERO;
 const coveredAt=coverageNativeMinute(p,c);
 const age=coveredAt!==null&&atNativeMinute>coveredAt?
  coveredAt+(atNativeMinute-coveredAt)*model.coveredAgeScale:atNativeMinute;
 const early=ramp(age,...model.early),late=ramp(age,...model.late),severe=ramp(age,...model.severe);
 return {temp:model.temp[0]*early+model.temp[1]*late+model.temp[2]*severe,
  hr:model.hr[0]*early+model.hr[1]*late+model.hr[2]*severe,
  rr:model.rr[0]*early+model.rr[1]*late+model.rr[2]*severe,
  sys:-model.sys[0]*early-model.sys[1]*late-model.sys[2]*severe,
  dia:-model.dia[0]*early-model.dia[1]*late-model.dia[2]*severe,
  spo2:-model.spo2[0]*early-model.spo2[1]*late-model.spo2[2]*severe};
}

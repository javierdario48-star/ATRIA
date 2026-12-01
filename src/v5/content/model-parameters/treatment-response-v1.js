// Existing ATRIA game-model constants, not clinical prescribing guidance.
export const MORPHINE_RESPONSE_V1=Object.freeze({
 renalDefault:.8,renalMin:.1,renalMax:1,halfLife:8,renalHalfLifeScale:.28,lookback:40,maxRows:24,
 referenceAmount:4,decayBase:.5,loadMax:3.6,defaultSys:120,defaultSpo2:98,lowSys:95,lowSpo2:92,
 excessThreshold:1.1,hrMax:7,hrScale:2.6,rrMax:12,rrScale:1.3,rrExcessScale:3,
 pressureThreshold:.55,sysMax:19,sysScale:3,diaMax:10,diaScale:1.5,pressureVulnerable:1.5,pressureRegular:.8,
 spo2Max:12,spo2Threshold:1.2,spo2Scale:4.2,respiratoryVulnerable:1.25,analgesiaScale:.75
});
export const SUPPORT_RESPONSE_V1=Object.freeze({
 effects:Object.freeze({albumin:Object.freeze({sys:5,dia:3,hr:-3}),transfusion:Object.freeze({sys:10,dia:5,hr:-9}),
 vasopressor:Object.freeze({sys:20,dia:10,hr:-4})}),
 pressor:Object.freeze({doseMin:.55,doseMax:1.6,referenceRate:.05,volumeMin:.45,volumeMax:1.05,volumeBase:.35,sys:18,dia:10,hr:-3}),
 albuminToxicity:Object.freeze({threshold:2,rrMax:8,spo2Max:7,scale:2}),
 pressorToxicity:Object.freeze({threshold:.18,step:.05,sysMax:32,sysScale:8,diaMax:20,diaScale:5,hrMax:18,hrScale:4})
});
export const CRYSTALLOID_OVERLOAD_V1=Object.freeze({thresholdMl:2800,minThresholdMl:500,maxThresholdMl:20000,rrPerLiter:4.4,spo2PerLiter:-3.6});
export const POLICY_FLUID_RESPONSE_V1=Object.freeze({maxLiters:1.25,sys:14,dia:7,hr:-11});
export const LEGACY_VITAL_RESPONSE_V1=Object.freeze({
 bounds:Object.freeze({temp:Object.freeze([34.5,41]),hr:Object.freeze([38,175]),rr:Object.freeze([8,42]),sys:Object.freeze([55,190]),dia:Object.freeze([30,115]),spo2:Object.freeze([72,100])}),
 temperatureRate:.08,otherRate:.38,
 appFluid:Object.freeze({sys:14,dia:7,hr:12,rr:1}),
 cirrParacentesis:Object.freeze({hr:3,rr:2})
});

// Game-model calibration copied from existing native V5 owners. No clinical
// recommendations, new effect writer, timer, or disease selection.
export const APP_DISEASE_V1=Object.freeze({
 baselineUntil:20,coveredAgeScale:.45,early:Object.freeze([20,180]),late:Object.freeze([120,480]),severe:Object.freeze([480,720]),
 temp:Object.freeze([.65,.3,.35]),hr:Object.freeze([20,18,28]),rr:Object.freeze([3,4,7]),
 sys:Object.freeze([14,26,29]),dia:Object.freeze([7,13,17]),spo2:Object.freeze([2,5,8])
});
export const PANC_DISEASE_V1=Object.freeze({
 early:Object.freeze([20,200]),late:Object.freeze([200,600]),
 temp:Object.freeze([.18,.25]),hr:Object.freeze([8,7]),rr:Object.freeze([2,2]),sys:Object.freeze([7,8]),dia:Object.freeze([4,4]),spo2:Object.freeze([1.5,1.5]),
 fluid:Object.freeze({referenceMl:1200,maxFraction:1.35,sys:16,dia:8,hr:12,rr:1.5})
});
export const CHOLE_DISEASE_V1=Object.freeze({
 protection:.55,protectionRamp:Object.freeze([5,120]),early:Object.freeze([20,180]),late:Object.freeze([180,600]),
 temp:Object.freeze([.45,.3]),hr:Object.freeze([12,12]),rr:Object.freeze([2,3]),sys:Object.freeze([6,12]),dia:Object.freeze([3,7]),spo2:Object.freeze([1,2])
});
export const SEPSIS_NATIVE_V1=Object.freeze({
 coverageRamp:2.2,fluid:Object.freeze({volumeMax:1.12,gain:.065,referenceMl:500,maxFraction:3,defaultResponsiveness:.75}),
 albumin:Object.freeze({reference:1.5,maxFraction:1.5,volumeMax:1.08,volumeGain:.055,renalMax:1,renalGain:.045}),
 diuretic:Object.freeze({volumeMin:.25,volumeLoss:.07,stressMax:1.5,stressGain:.10,repeatVolumeMin:.22,repeatVolumeLoss:.045,repeatStressGain:.06}),
 aminoglycoside:Object.freeze({stressMax:1.5,avoidStress:.18,repeatStress:.10,renalMin:.10,repeatRenalLoss:.025}),
 oxygen:Object.freeze({spo2:6,rr:2}),
 overload:Object.freeze({defaultThresholdMl:2800,referenceMl:500,rrMax:12,rrScale:2.2,spo2Max:10,spo2Scale:1.8,sysMax:8,sysScale:1.5}),
 repeatDiuretic:Object.freeze({sysMax:24,sysScale:7,diaMax:14,diaScale:4,hrMax:16,hrScale:4}),
 hypoperfusion:Object.freeze({sys:75,spo2:85,gain:.12,recovery:.24})
});
export const ADDITIONAL_RESPONSE_V1=Object.freeze({
 protectionOnset:10,protectionPeak:130,earlyStart:20,
 policyBounds:Object.freeze({temp:Object.freeze([34,41.5]),hr:Object.freeze([20,240]),rr:Object.freeze([4,60]),sys:Object.freeze([40,240]),dia:Object.freeze([20,140]),spo2:Object.freeze([50,100])})
});
// Freeze each authored trajectory and its arrays as well as the registry.
function freezeTrajectoryTree(value){
 if(value!==null&&typeof value==='object'){
  for(const child of Object.values(value))freezeTrajectoryTree(child);
  Object.freeze(value);
 }
 return value;
}
export const ORIGINAL_ADDITIONAL_TRAJECTORIES=freezeTrajectoryTree({
  // Inflammation can improve gradually, without a direct BP/SpO2 bonus or
 // instant IBD remission. These are bounded gameplay changes, not kinetics.
 'CROHN-001':{early:[.25,7,1,-3,-2,-.3],late:[.35,7,1,-4,-2,-.4],earlyEnd:180,lateEnd:600,
  therapy:'steroid',protection:.25,protectionAxes:['temp','hr'],onset:60,peak:240,fluidResponse:0},
 // An IV PPI suppresses acid, not active hemorrhage. Do not grant a
 // false perfusion benefit before endoscopic hemostasis (which is a handoff,
 // NOT a performed operation in this shift).
 'HDA-001':{early:[0,17,3,-13,-7,-.6],late:[0,15,3,-13,-8,-1.2],earlyEnd:130,lateEnd:360,
  therapy:null,protection:0,fluidResponse:1.0},
 // Colon neoplasm/anemia is NOT reversed by an ED encounter or imaging.
 'COLON-001':{early:[0,3,0,-1,0,0],late:[0,3,0,-2,-1,0],earlyEnd:360,lateEnd:1000,
  therapy:null,protection:0,fluidResponse:0},
 // Bowel obstruction: vomiting and third-space losses can cause depletion.
 // NG decompression is documented, not a replacement for volume or surgery.
 'ILEO-001':{early:[.18,14,2,-12,-7,-.4],late:[.5,16,3,-15,-8,-1],earlyEnd:170,lateEnd:500,
  therapy:'ngt',protection:0,fluidResponse:.9},
 // Mesenteric ischemia: anticoagulation is part of care but must not imply
 // reperfusion of this arterial ischemia or reverse ongoing bowel injury.
 'MESI-001':{early:[.25,15,3,-11,-6,-1],late:[.85,19,4,-18,-10,-2],earlyEnd:100,lateEnd:300,
  therapy:'anticoagulation',protection:0,fluidResponse:.65}
});

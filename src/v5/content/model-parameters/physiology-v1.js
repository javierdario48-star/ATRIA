// ATRIA game-model calibration, NOT clinical treatment recommendations.
 // Values extracted unchanged from the V5 native owners. One versioned data
 // module, shared by browser/server/offline builds. Never fetch inside a tick.
export const SEPSIS_MODEL_V1=Object.freeze({
 initial:Object.freeze({inflammation:.3,effectiveVolume:.85,svr:.9,contractility:.95,oxygenation:.96,renalReserve:.85}),
 progression:Object.freeze({maxStep:1.5,sourceGrowth:.015,inflammationGrowth:.025,nonSurgicalSource:.55,
 recovery:.075,uncontrolledRecovery:.28,antimicrobialGrowthRelief:.55,inflammationMin:.12,inflammationMax:1.35,
 reliefThreshold:.8,controlledRelief:.35,thirdSpaceRate:.008,volumeInflammationBase:.55,volumeMin:.28,volumeMax:1.12,
 renalVolumeThreshold:.72,renalVolumeHit:.018,renalStressHit:.014,albuminProtection:.55,renalMin:.10,renalMax:1,
 stressDecay:.006,svrDecay:.012,svrInflammationThreshold:.45,svrRecovery:.006,svrMin:.42,svrMax:1.15,
 contractilityDecay:.006,contractilityThreshold:.75,contractilityMin:.50,contractilityMax:1.08,
 oxygenationDecay:.005,oxygenationThreshold:.65,oxygenationRecovery:.004,oxygenationMin:.62,oxygenationMax:1.02}),
 vitals:Object.freeze({tempInflammation:1.45,hrInflammation:34,hrVolume:62,hrContractility:12,hrRenal:5,
 rrInflammation:11,rrOxygenation:8,sysVolume:82,sysSvr:42,sysContractility:28,sysInflammation:18,
 diaVolume:38,diaSvr:32,diaInflammation:8,spo2Oxygenation:23,spo2Inflammation:2.5}),
 convalescence:Object.freeze({fluidDefault:500,fluidFraction:.5,coverageMin:.8,inflammationFraction:.7,albuminMin:.75,
 volumeRate:.12,volumeTarget:.86,svrRate:.08,svrTarget:.92,contractilityRate:.05,contractilityTarget:.95,
 oxygenationRate:.05,oxygenationTarget:1,renalRate:.02,renalReserveGain:.05,renalMax:1})
});
export const OXYGEN_MODEL_V1=Object.freeze({
 supportedFlows:Object.freeze([2,4]),lowerFlow:2,lowerFlowScale:.65,fullFlowScale:1,maxSaturationOffset:7
});

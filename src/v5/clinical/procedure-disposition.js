// R10U native procedure disposition guard. Only confirmed, patient-owned
// procedure receipts can exclude a redundant referral.
import {confirmedClinicalTreatment} from './receipts.js';
export function completedProcedureDisposition(p,c,minute){
 const rule=c.clinicalPolicy?.procedureDisposition;
 return rule&&confirmedClinicalTreatment(p,rule.procedureId,minute,t=>t.kind==='procedure.performed')?rule.completedDestination:null;
}
export function procedureDispositionBlock(p,c,minute,destination){
 const rule=c.clinicalPolicy?.procedureDisposition;if(!rule)return null;
 if(p.pendingTreatments?.some(t=>t.id===rule.procedureId&&t.patientUid===p.uid&&t.status==='executing'))
  return {reason:'procedure-in-progress',message:'El procedimiento ya está en ejecución. Esperá su confirmación y reevaluá antes de cerrar la atención.'};
 if(destination===rule.transferDestination&&completedProcedureDisposition(p,c,minute))
  return {reason:'procedure-already-completed',message:'El procedimiento ya se realizó. No corresponde derivar para repetirlo. Reevaluá y coordiná el ingreso al servicio posprocedimiento.'};
 return null;
}

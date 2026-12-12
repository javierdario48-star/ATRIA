// Read-only sampling of the authored R10U chest phases. The existing
// treatment receipt validator remains the only authority for interventions.
import {confirmedClinicalTreatment} from './receipts.js';
function episode(p,id,minute){
 return (p.policyState?.complications||[]).find(x=>x.id===id&&Number.isFinite(x.onsetAt)&&x.onsetAt<=minute&&['active','recovering','incipient'].includes(x.status));
}
export function chestAcquisition(s,p,minute,control,matching){
 const d=s?.chestAcquisition;if(!d)return null;
 if(d.kind==='baseline'){
  if(d.episodes.some(id=>episode(p,id,minute)))return {unavailable:true,message:'No hay un informe radiológico modelado para la complicación actual.'};
  if(control||matching.some(o=>o.status==='done'))return {unavailable:true,message:'No hay una evolución radiográfica de control modelada para este escenario.'};
  return {key:'baseline',result:s.result};
 }
 if(d.kind!=='pleural')throw Error('Unknown authored chest acquisition');
 const confirmed=id=>confirmedClinicalTreatment(p,id,minute,r=>r.kind==='procedure.performed');
 const drain=confirmed(d.procedure),bridge=confirmed(d.bridge),recur=episode(p,d.recurrence,minute);
 if(drain){
  const elapsed=minute-(drain.completedAtNativeMinute??drain.administeredAtNativeMinute);
  if(recur&&recur.status==='active'||p.liveVitals?.sys<90&&elapsed>=d.settleMinutes)return {key:'drain-persistent',result:d.persistent};
  if(elapsed<d.settleMinutes||recur)return {key:'drain-early',result:d.earlyDrain};
  return {key:'drain-response',result:d.resolvedTension};
 }
 if(bridge)return recur?{key:'recurrent',result:d.persistent}:{key:'bridge',result:d.bridgeReport};
 return {key:'baseline',result:d.baseline};
}

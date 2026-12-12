// R10U bounded repeat-sample contract: no invented trend or laboratory kinetics.
const routine=new Set(['cbc','hb','platelets','wbc','neutrophils','creatinine','urea','renal','electrolytes','sodium','potassium','magnesium','inr','coag','aptt']);
const limits={hr:5,rr:2,sys:8,dia:8,spo2:1,temp:.2};
const dangerous=new Set(['bleed','tensionPneumothorax','obstructiveShock','aorticDissection','bleedingRisk','coronaryOcclusion']);
export function stableControlContext(c,p,s){
 if(!c.r10uStudyRevision||!routine.has(s?.protocolKey)||!p.policyState||p.patientDied||p.caseEnded||c.clinicalPolicy?.traits?.some(t=>dangerous.has(t)))return null;
 const v=p.liveVitals;if(!v||Object.keys(limits).some(k=>!Number.isFinite(v[k]))||v.sys<100||v.spo2<94||v.hr>110||v.rr>24)return null;
 if((p.treatments||[]).length||(p.administrationLog||[]).length||Object.values(p.procedures||{}).some(x=>x?.performed)||(p.adverseEvents||[]).length||(p.policyState.complications||[]).some(x=>['incipient','active','recovering','recovered'].includes(x.status)))return null;
 return {vitals:Object.fromEntries(Object.keys(limits).map(k=>[k,v[k]]))};
}
export function stableControlResult(c,p,s,minute,orders){
 if(!s||s.dynamic||!routine.has(s.protocolKey))return null;
 const previous=[...orders].reverse().find(o=>o.status==='done'),current=stableControlContext(c,p,s);
 if(!previous?.controlContext||!current||!Number.isFinite(previous.sampledAtNativeMinute)||minute<=previous.sampledAtNativeMinute||minute-previous.sampledAtNativeMinute>30||typeof previous.result!=='string')return null;
 const anchor=orders.find(o=>o.controlContext&&o.status==='done');
 if(!anchor||minute-anchor.sampledAtNativeMinute>30)return null;
 if(Object.keys(limits).some(k=>Math.abs(current.vitals[k]-anchor.controlContext.vitals[k])>limits[k]))return null;
 return s.result;
}

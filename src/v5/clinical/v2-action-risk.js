// Three-outcome V2 policy. Never use a hidden diagnosis as an action permission.
// See docs/v5/clinical-freedom-and-release-contract.md.
const norm=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const isV2=c=>c?.clinicalRevision==='v2-candidate';
const specialty=Object.freeze({coronary_reperfusion:'cardiologia',aortic_surgery:'cardiovascular',valve_surgery:'cardiovascular',thrombectomy:'neurology',aneurysm_control:'neurosurgery',plasma_exchange:'neurology'});
export const specialistService=id=>specialty[id]||null;
export function procedureRisk(d){
 if(!d||!['procedure','conduct'].includes(d.kind))return 'none';
 if(specialistService(d.id))return 'specialist';
 return d.kind==='procedure'?'higher':'routine';
}
export function studyRisk(d){
 const label=norm(d?.label),id=norm(d?.id);
 if(/^(?:tc|tac|tomografia|rm|resonancia|radiografia|ecografia|eco[ -]doppler)\b/.test(label))return /^(?:tc|tac|tomografia|radiografia)\b/.test(label)?'radiation':'routine';
 if(/\b(?:puncion lumbar|paracentesis|toracocentesis|biopsia|(?:video)?endoscopia|colonoscopia|broncoscopia|coronariografia|cateterismo|angiografia invasiva)\b/.test(label)||/(?:^|_)(?:lcr|csf|paracentesis|biopsia|egd|eda)(?:_|$)/.test(id))return 'invasive';
 if(/\b(?:angio[- ]?tc|tomografia|radiografia|tac)\b/.test(label))return 'radiation';
 return 'routine';
}
const evidenceOnly=['clinical-evidence-required','clinical-treatment-required','clinical-post-treatment-study-required'];
export function procedureReview(p,c,d,authored,advisory){
 if(!isV2(c))return advisory?[{code:advisory.reason,message:advisory.message}]:[];
 if(advisory&&!evidenceOnly.includes(advisory.reason)&&procedureRisk(d)==='higher')return [{code:'dangerous-procedure',message:advisory.message}];
 if(procedureRisk(d)!=='higher')return [];
 if(authored&&(!advisory||evidenceOnly.includes(advisory.reason)))return [];
 const traits=new Set([...(c.clinicalPolicy?.traits||[]),...(p.clinicalTraits||[])]),v=p.liveVitals||{};
 if(d.indications?.some(t=>traits.has(t)))return [];
 if(['intubation','niv'].includes(d.id)&&(v.spo2<90||v.rr>=35))return [];
 if(d.id==='cardioversion'&&['ventricular_tachycardia','atrial_fibrillation','svt'].includes(p.ecg?.rhythm)&&(v.sys<90||v.hr>=150))return [];
 if(d.id==='temporary_pacing'&&v.hr<45&&v.sys<90)return [];
 return [{code:'unjustified-invasive-procedure',message:'Exposición a un procedimiento de riesgo sin indicación clínica establecida. Revisá el beneficio esperado y las alternativas.'}];
}
export function studyReview(c,d,native){
 if(!isV2(c)||studyRisk(d)!=='invasive'||native)return [];
 if(c.id==='VARIX-001'&&/^(?:video)?endoscopia digestiva alta|^eda$/.test(norm(d.label)))return [];
 return [{code:'unjustified-invasive-study',message:'Estudio invasivo sin indicación clínica establecida en el modelo. Revisá su beneficio y los riesgos antes de repetirlo.'}];
}
export function actionableAdvisories(rows=[]){
 return rows.filter(a=>a?.message&&!evidenceOnly.includes(a.code));
}
export const dangerousActionAdvisories=rows=>actionableAdvisories(rows).filter(a=>['unjustified-invasive-procedure','unjustified-invasive-study','dangerous-procedure'].includes(a.code));

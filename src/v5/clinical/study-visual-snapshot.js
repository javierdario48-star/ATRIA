// Capture once at the existing specimen acquisition. No clinical writer.
// Only enum data is persisted, never external URLs or generated image bytes.
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const patterns=new Set(['sinus','stemi-anterior','lvh-voltage','stemi-inferior','stemi-right-negative','stemi-posterior','stemi-posterior-negative','stemi-posterior-positive']);
const active=new Set(['active','recovering']);
export function captureStudyVisual({caseData:c,patient:p,definition:d,native,minute,result,eventId}){
 const rules=c.visualStudies;if(!rules)return null;
 const explicit=rules.studies[native?.id??d.id],label=norm(d.label);
 const ecg=/\b(?:ecg|ekg|electrocardiograma)\b/.test(label),chest=/\b(?:radiografia|rx|placa)\b/.test(label)&&/\btorax\b/.test(label);
 const rule=explicit??(!native&&ecg&&rules.ecgFallback==='sinus'?{kind:'ecg',pattern:'sinus'}:
  !native&&chest&&rules.chestFallback!=='none'?{kind:'image',asset:rules.chestFallback}:null);
 if(!rule||rule.kind==='text')return null;
 const common={version:1,patientUid:p.uid,eventId,studyId:native?.id??d.id,sampledAtNativeMinute:minute};
 if(rule.kind==='ecg'){
  const hr=Math.round(p.liveVitals?.hr);
  if(!patterns.has(rule.pattern)||!Number.isFinite(hr)||hr<35||hr>180)return null;
  // No conversion of an explicit pathological rhythm into a normal trace.
  if(['sinus','lvh-voltage'].includes(rule.pattern)&&p.ecg?.rhythm&&!['sinus','sinus_tachycardia','sinus_bradycardia'].includes(p.ecg.rhythm))return null;
  return {visual:{...common,kind:'ecg',pattern:rule.pattern,hr},
   result:rule.pattern==='sinus'?'Ritmo sinusal a '+hr+'/min. Sin cambios agudos específicos modelados en este registro.':result};
 }
 if(rule.kind==='image'){
  let asset=rule.asset,report=result;
  if(rule.episode){
   const e=p.policyState?.complications?.find(x=>x.id===rule.episode.id&&Number.isFinite(x.onsetAt)&&x.onsetAt<=minute);
   if(e&&active.has(e.status)&&e.severity>0){asset=rule.episode.asset;report=rule.episode.report;}
   else if(e&&e.status==='recovered')return {visual:null,result:'Control radiológico no modelado tras recuperación del episodio. No se presume resolución radiológica.'};
  }
  return {visual:{...common,kind:'image',asset},result:report};
 }
 return null;
}

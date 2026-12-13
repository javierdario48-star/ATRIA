// R10U shared order vocabulary: deliberately no patient result on any row.
const entries=[
 ['cbc','Hemograma','lab',['hemograma','hemograma completo','biometría hemática','cbc']],
 ['hb','Hemoglobina','lab',['hemoglobina','hb']],
 ['platelets','Recuento de plaquetas','lab',['plaquetas','recuento de plaquetas','recuento plaquetario']],
 ['wbc','Recuento de leucocitos','lab',['leucocitos','recuento de leucocitos','recuento leucocitario']],
 ['neutrophils','Recuento de neutrófilos','lab',['neutrófilos','recuento de neutrófilos']],
 ['creatinine','Creatinina sérica','lab',['creatinina','creatininemia']],
 ['urea','Urea sanguínea','lab',['urea','uremia']],
 ['renal','Función renal','lab',['función renal','perfil renal']],
 ['electrolytes','Ionograma','lab',['ionograma','electrolitos','electrolitos séricos']],
 ['sodium','Sodio sérico','lab',['sodio','natremia']],
 ['potassium','Potasio sérico','lab',['potasio','kalemia','potasemia']],
 ['magnesium','Magnesio sérico','lab',['magnesio sérico','magnesemia']],
 ['inr','INR','lab',['inr','razón internacional normalizada']],
 ['coag','Coagulograma','lab',['coagulograma','coagulograma urgente','coagulograma urgente e inr','coagulación','perfil de coagulación']],
 ['aptt','TTPa','lab',['ttpa','aptt','tiempo de tromboplastina parcial activada']],
 ['ddimer','Dímero D','lab',['dímero d','d dímero','d-dímero','dímero']],
 ['bnp','BNP','lab',['bnp','péptido natriurético tipo b']],
 ['ntprobnp','NT-proBNP','lab',['nt-probnp','nt probnp']],
 ['lactate','Lactato','lab',['lactato','lactato arterial','ácido láctico']],
 ['abg','Gasometría arterial','lab',['gasometría','gasometría arterial','gases arteriales']],
 ['ecg','Electrocardiograma de 12 derivaciones','procedure',['ecg','ekg','electrocardiograma','ecg de 12 derivaciones','ekg de 12 derivaciones']],
 ['right_ecg','ECG de precordiales derechas V3R y V4R','procedure',['ecg derecho','ecg precordiales derechas','precordiales derechas','derivaciones derechas','v3r','v4r','v3r y v4r']],
 ['posterior_ecg','ECG de derivaciones posteriores V7 a V9','procedure',['ecg posterior','derivaciones posteriores','precordiales posteriores','v7 v8 v9','v7 a v9','v7','v8','v9']],
 ['cxr','Radiografía de tórax','imaging',['radiografía de tórax','radiografía torácica','radiografía tórax','rx tórax','rx de tórax','placa de tórax']],
 ['echo','Ecocardiograma a pie de cama','imaging',['ecocardiograma','ecocardiografía cardíaca','ecografía cardíaca','eco cardíaco']],
 ['lung_us','Ecografía pulmonar','imaging',['ecografía pulmonar','pocus pulmonar','ecografía de tórax']],
 ['cardiopulmonary_us','Ecografía pulmonar y cardíaca a pie de cama','imaging',['ecografía cardiopulmonar','pocus cardiopulmonar','ecografía pulmonar y cardíaca a pie de cama']],
 ['leg_doppler','Eco-Doppler venoso de miembros inferiores','imaging',['doppler venoso','ecodoppler de miembros inferiores','eco doppler venoso']]
];
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export const R10U_PROTOCOLS=Object.freeze(entries.map(([protocolKey,label,type,aliases])=>Object.freeze({id:'v2_protocol_'+protocolKey,protocolKey,label,type,aliases:Object.freeze([...new Set([label,...aliases])]),gameHours:type==='procedure'?1/6:type==='imaging'?1:.7,universalProtocol:true})));
const byAlias=new Map();const byKey=new Map(R10U_PROTOCOLS.map(d=>[d.protocolKey,d]));
for(const d of R10U_PROTOCOLS)for(const a of d.aliases){const k=norm(a);if(byAlias.has(k)&&byAlias.get(k)!==d)throw Error('ambiguous universal protocol '+k);byAlias.set(k,d);}
export const hasR10UProtocols=native=>native.some(s=>s.v2ProtocolContext);
// Opt-in for newly authored V2 revisions. Only unambiguous exact aliases
// map to a protocol; a multi-analyte panel is not a single-analyte result.
// Older certified revisions retain their exact serialized definitions.
export function withUniversalStudyProtocols(studies){
 const matches=studies.map(s=>{
  const keys=new Set([s.label,...(s.aliases||[])].map(a=>byAlias.get(norm(a))?.protocolKey).filter(Boolean));
  return s.protocolKey??(keys.size===1?[...keys][0]:null);
 });
 return studies.map((s,i)=>({...s,v2ProtocolContext:true,
  ...(matches[i]&&matches.filter(k=>k===matches[i]).length===1?{protocolKey:matches[i]}:{})}));
}
export function appendR10UProtocols(rows,cases){
 if(!cases.some(c=>c.r10uStudyRevision||hasR10UProtocols(c.studies||[])))return rows;
 const known=new Set(rows.map(s=>s.id));
 return [...rows,...R10U_PROTOCOLS.filter(s=>!known.has(s.id))];
}
export function resolveR10UProtocol(native,catalog,query){
 if(!hasR10UProtocols(native))return null;
 const d=byAlias.get(query);if(!d)return null;
 return native.find(s=>s.protocolKey===d.protocolKey)??catalog.find(s=>s.id===d.id)??null;
}
export function visibleR10UProtocol(native,study){
 if(!hasR10UProtocols(native))return !study.universalProtocol||!native.some(s=>s.protocolKey===study.protocolKey);
 if(native.some(s=>s.id===study.id))return true;
 const key=study.protocolKey??byAlias.get(norm(study.label))?.protocolKey;
 if(!key)return true;
 const def=byKey.get(key);return !!def&&study.id===(native.find(s=>s.protocolKey===key)?.id??def.id);
}

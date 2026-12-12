// One deterministic clinical definition per admission UID. No random rolls,
// client input, state mutation, or second clinical engine.
export const R10U_PROFILE_REVISION=2;
function hash(s){let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;return h>>>0;}
const allowed=new Set(['vitals','examFindings','exam','studies','title','dx','visual','graphLabels']);
function validate(base,list){
 if(!Array.isArray(list)||!list.length)throw Error('invalid R10U clinical profiles');
 const ids=new Set(),studies=new Set(base.studies.map(s=>s.id));
 for(const p of list){
  if(typeof p.id!=='string'||!p.id||ids.has(p.id)||!Number.isFinite(p.weight)||p.weight<=0||!p.patch||typeof p.patch!=='object')throw Error('invalid R10U clinical profile');
  ids.add(p.id);
  for(const key of Object.keys(p.patch))if(!allowed.has(key))throw Error('unsupported R10U profile field '+key);
  for(const id of [...Object.keys(p.patch.studies||{}),...Object.keys(p.patch.visual||{})])if(!studies.has(id))throw Error('unknown R10U profile study '+id);
  for(const v of Object.values(p.patch.studies||{}))if(typeof v.result!=='string'||Object.keys(v).some(k=>k!=='result'))throw Error('unsupported R10U profile study override');
 }
}
export function installR10UProfile(base,definition){
 if(!definition)return base;
 const c=structuredClone(base);c.clinicalProfiles=structuredClone(definition);validate(c,c.clinicalProfiles.profiles);
 const add=c.clinicalProfiles.catalog;if(!add)return c;
 for(const id of Object.keys(add.visual))if(!c.studies.some(s=>s.id===id))throw Error('unknown R10U catalog study '+id);
 c.visualStudies={...c.visualStudies,studies:{...c.visualStudies.studies,...Object.fromEntries(Object.entries(add.visual).map(([id,pattern])=>[id,{kind:'ecg',pattern}]))}};
 c.title=add.title;
 c.clinicalPolicy.closure.relevantStudies=[...new Set([...c.clinicalPolicy.closure.relevantStudies,...add.relevant])];
 c.dx=[...new Set(definition.profiles.flatMap(p=>p.patch.dx||c.dx))];
 return c;
}
export function resolveR10UProfile(base,uid){
 const list=base?.clinicalRevision==='v2-candidate'?base.clinicalProfiles?.profiles:undefined;
 if(!list)return {caseData:base,profile:null};
 if(typeof uid!=='string'||!uid)throw Error('R10U patient UID required');
 validate(base,list);
 let ticket=hash(base.id+':profile:'+uid)/4294967296*list.reduce((s,p)=>s+p.weight,0);
 const selected=list.find(p=>(ticket-=p.weight)<0)||list.at(-1),c=structuredClone(base),p=selected.patch;
 if(p.vitals)c.vitals={...c.vitals,...p.vitals};
 if(p.examFindings){c.examFindings={...c.examFindings,...p.examFindings};c.physicalExam={...c.physicalExam,...p.examFindings};}
 if(p.exam)c.exam=p.exam;
 if(p.studies)c.studies=c.studies.map(s=>({...s,...p.studies[s.id]}));
 if(p.title)c.title=p.title;if(p.dx)c.dx=[...p.dx];
 if(p.visual)for(const [id,pattern] of Object.entries(p.visual))c.visualStudies.studies[id]={kind:'ecg',pattern};
 if(p.graphLabels){c.clinicalGraph.nodes=c.clinicalGraph.nodes.map(n=>({...n,label:p.graphLabels[n.id]||n.label}));if(p.graphLabels.E0)c.clinicalGraph.evolutionFamilies.E0=p.graphLabels.E0;}
 return {caseData:c,profile:{id:selected.id,revision:R10U_PROFILE_REVISION}};
}
export function bindR10UProfile(base,uid,checkpoint){
 const resolved=resolveR10UProfile(base,uid);
 if(checkpoint&&JSON.stringify(checkpoint.caseProfile??null)!==JSON.stringify(resolved.profile))throw Error('incompatible R10U clinical profile checkpoint');
 return resolved;
}

// Case-owned study revisions. Pure composition, no runtime receipts or timers.
export function applyR10UStudyRevision(base,authored){
 if(base.clinicalRevision!=='v2-candidate')throw Error('R10U requires an explicit V2 revision');
 const c=structuredClone(base),originalIds=new Set(c.studies.map(s=>s.id));
 if(Object.keys(authored.overrides).some(id=>!originalIds.has(id)))throw Error('R10U study override missing');
 c.studies=c.studies.map(s=>({...s,...authored.overrides[s.id]})).concat(structuredClone(authored.additions));
 const ids=new Set(c.studies.map(s=>s.id));
 if(ids.size!==c.studies.length)throw Error('duplicate R10U study ID');
 const protocols=new Set(),eq={...c.clinicalPolicy.closure.studyEquivalences,...authored.legacyEquivalences};
 for(const s of c.studies)if(s.protocolKey){
  if(protocols.has(s.protocolKey))throw Error('duplicate R10U protocol '+s.protocolKey);
  protocols.add(s.protocolKey);eq['v2_protocol_'+s.protocolKey]=s.id;
 }
 const groups=structuredClone(authored.groups);
 for(const [parent,children] of Object.entries(groups)){
  if(!ids.has(parent)||children.length<2||children.includes(parent)||new Set(children).size!==children.length||children.some(id=>!ids.has(id)||Object.hasOwn(groups,id)))throw Error('invalid R10U panel '+parent);
 }
 if(Object.values(eq).some(id=>!ids.has(id)))throw Error('unknown study equivalence');
 c.studyOrderGroups=groups;
 c.studyPanelCoverage=structuredClone(groups);
 c.studyGasPanel=structuredClone(authored.gasPanel);
 c.r10uStudyRevision=1;
 c.clinicalPolicy={...c.clinicalPolicy,closure:{...c.clinicalPolicy.closure,studyEquivalences:eq}};
 return c;
}

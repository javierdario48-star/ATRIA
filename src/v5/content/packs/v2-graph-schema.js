// Canonical reusable V2 graph shape. Pure authoring data, never authority.
const destinations=['alta','observacion','sala','uti','procedimiento','quirofano'];
const nodes=[['encounter','Ingreso'],['triage','Triaje'],['history','Anamnesis'],['exam','Exploración'],
 ['hypothesis','Hipótesis'],['studies','Estudios pendientes'],['results','Resultados'],['nursing','Enfermería pendiente'],
 ['treated','Tratamiento confirmado'],['evolution','Evolución temporal'],['complication','Complicación'],
 ['iatrogenia','Iatrogenia'],['rescue','Rescate confirmado'],['reassessment','Reevaluación'],['mentor','Dr. Vega'],
 ['unsafe','Decisión insegura'],['recoverable','Atención recuperable'],['receiver','Recepción solicitada'],
 ['accepted','Servicio acepta'],['rejected','Servicio rechaza'],['unsupported','Destino no indicado'],
 ['death','Muerte'],['recovery','Recuperación de sesión'],['reward','Cierre y XP']];
const edges=[['triage','encounter','triage','measured'],['history','encounter','history','history'],
 ['examination','encounter','exam','examined'],['hypothesis','encounter','hypothesis','hypothesis'],
 ['study-request','hypothesis','studies','ordered'],['study-result','studies','results','results'],
 ['nursing-pending','encounter','nursing','nursing'],['administration','nursing','treated','administered'],
 ['time','encounter','evolution','elapsed'],['deterioration','evolution','complication','complication'],
 ['iatrogenia','treated','iatrogenia','iatrogenia'],['rescue','complication','rescue','rescued'],
 ['reevaluation','evolution','reassessment','reassessed'],['vega','encounter','mentor','mentor'],
 ['unsafe-alta','encounter','unsafe','unsafeAlta'],['unsafe-observation','encounter','unsafe','unsafeObservation'],
 ['unsafe-recoverable','unsafe','recoverable','recoverable'],['receiver-request','reassessment','receiver','requestedReceiver'],
 ['receiver-accepted','receiver','accepted','acceptedReceiver'],['receiver-rejected','receiver','rejected','rejectedReceiver'],
 ['unsupported-destination','encounter','unsupported','unsupportedDestination'],['death','evolution','death','death'],
 ['checkpoint','encounter','recovery','recoveredCheckpoint'],['xp-once','encounter','reward','reward']];
const terminalIds={alta:'close-alta',observacion:'close-observation',sala:'close-ward',uti:'close-uti',procedimiento:'close-procedure',quirofano:'close-surgery'};
export function makeV2Graph(c,{labels={},evolutionFamilies,treatmentFamilies}){
 const allowed=c.clinicalPolicy.closure.destinations;
 if(!allowed.length||allowed.some(d=>!destinations.includes(d)))throw Error('invalid V2 destinations');
 if(!['E0','E1','E2','E3','E4'].every(k=>typeof evolutionFamilies?.[k]==='string')||
  !['T1','T2','T3','T4','T5','T6'].every(k=>typeof treatmentFamilies?.[k]?.applicable==='boolean'))throw Error('missing V2 families');
 return {schemaVersion:1,id:c.id+'@v2:clinical-graph:1',semantics:'observational; independent edges; native executor authoritative',
  evolutionFamilies,treatmentFamilies,destinations:Object.fromEntries(destinations.map(d=>[d,allowed.includes(d)?'native-safety-and-closure':(['alta','observacion'].includes(d)?'unsafe':'unsupported')])),
  nodes:[...nodes,...allowed.map(d=>[d,d])].map(([id,label])=>({id,label:labels[id]||label})),
  edges:[...edges,...allowed.map(d=>[terminalIds[d],c.clinicalPolicy.closure.consult?.[d]?.length?'accepted':'reassessment',d,d])].map(([id,from,to,when])=>({id,from,to,when}))};
}

// Historical descriptive labels are frozen for reproducible revision bytes.
// Classify these exact authored labels, never infer authority from prose.
// New graphs use only the three canonical declarations in makeV2Graph.
const destinationDeclarationKinds=Object.freeze({
 'native-safety-and-closure':'native-safety-and-closure',
 'blind-receiver-and-native-closure':'native-safety-and-closure',
 'native-gastro-receiver; procedure-not-performed':'native-safety-and-closure',
 'native-uti-receiver; bleeding-not-cured':'native-safety-and-closure',
 'native-cardiovascular-receiver; surgery-not-performed':'native-safety-and-closure',
 'unsafe':'unsafe',
 'unsafe-during-active-hemorrhage':'unsafe',
 'unsafe-during-shock':'unsafe',
 'unsupported':'unsupported',
 'reject-unless-public-evidence-supports-another-protocol':'unsupported',
 'unsupported-without-new-public-evidence':'unsupported',
 'receiver-and-unstable-transfer-gate':'unsupported'
});
const nonblank=v=>typeof v==='string'&&v.trim().length>0;
/** Stronger authoring gate; historical graph bytes remain unchanged. */
export function validateV2GraphStructure(graph,caseData){
 const errors=[],requiredNodes=new Map(nodes),requiredEdges=new Map(edges.map(e=>[e[0],e]));
 const allowed=caseData?.clinicalPolicy?.closure?.destinations||[];
 if(graph?.id!==caseData?.id+'@v2:clinical-graph:1')errors.push('wrong V2 graph identity');
 if(!nonblank(graph?.semantics))errors.push('missing observational semantics');
 const ns=Array.isArray(graph?.nodes)?graph.nodes:[],es=Array.isArray(graph?.edges)?graph.edges:[];
 const uniqueNodes=new Set(ns.map(n=>n?.id));
 const uniqueEdges=new Set(es.map(e=>e?.id));
 if(uniqueEdges.size!==es.length||es.some(e=>!nonblank(e?.id)))errors.push('duplicate or missing graph edge identity');
 if(uniqueNodes.size!==ns.length||ns.some(n=>!nonblank(n?.id)||!nonblank(n?.label)))errors.push('duplicate or unlabeled graph nodes');
 for(const id of requiredNodes.keys())if(!uniqueNodes.has(id))errors.push('missing common node '+id);
 for(const [id,expected] of requiredEdges){const actual=es.find(e=>e?.id===id);
  if(!actual||actual.from!==expected[1]||actual.to!==expected[2]||actual.when!==expected[3])errors.push('missing or incompatible common edge '+id);
 }
 for(const d of destinations){
  const expected=allowed.includes(d)?'native-safety-and-closure':(['alta','observacion'].includes(d)?'unsafe':'unsupported');
  if(!Object.hasOwn(destinationDeclarationKinds,graph?.destinations?.[d])||destinationDeclarationKinds[graph.destinations[d]]!==expected)errors.push('missing or contradictory destination declaration '+d);
  const terminal=es.filter(e=>e?.when===d);
  if(allowed.includes(d)){
   const source=caseData.clinicalPolicy.closure.consult?.[d]?.length?'accepted':'reassessment';
   if(terminal.length!==1||terminal[0].id!==terminalIds[d]||terminal[0].to!==d||terminal[0].from!==source)errors.push('invalid unique native closure edge '+d);
  }else if(terminal.length)errors.push('unsupported terminal '+d);
 }
 for(const k of ['E0','E1','E2','E3','E4'])if(!nonblank(graph?.evolutionFamilies?.[k]))errors.push('missing evolution family '+k);
 for(const k of ['T1','T2','T3','T4','T5','T6']){const row=graph?.treatmentFamilies?.[k];if(typeof row?.applicable!=='boolean'||!nonblank(row.applicable?row.meaning:row.reason))errors.push('missing treatment family rationale '+k);}
 return errors;
}

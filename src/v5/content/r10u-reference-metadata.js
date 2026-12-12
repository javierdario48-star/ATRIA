// Reference metadata extracted from the original R10U HTML (SHA-256
// 372f67773c3918f2edec7f89e322189c424989858d92c7426c03cdbf363582a1).
// Translate legacy study names to native IDs before validating the pack.
const relevant={
 'VARIX-001':['inr','coagulograma'],
 'RESP-01':['creatinina','urea','potasio'],
 'RESP-03':['creatinina','potasio'],
 'RESP-04':['creatinina','potasio','magnesio'],
 'RESP-05':['inr','coagulograma','creatinina'],
 'CARD-01':['creatinina','potasio','magnesio'],
 'CARD-03':['g_card03_echo_component','creatinina','potasio','sodio','g_v2_routine_card_03_cbc','g_v2_routine_card_03_gas_lactate'],
 'CARD-08':['inr','coagulograma','creatinina'],
 'NEUR-01':['inr','coagulograma','creatinina','sodio']
};
const extremities={
 'RESP-05':{inspection:'Pantorrilla izquierda discretamente aumentada de volumen respecto de la derecha.',palpation:'Dolor a la palpación de pantorrilla izquierda; pulsos distales presentes.'},
 'CARD-03':{inspection:'Edema maleolar bilateral.',palpation:'Edema con fóvea bilateral en tobillos; valorar perfusión según evolución.'},
 'CARD-08':{inspection:'Sin asimetría macroscópica marcada de los miembros.',palpation:'Pulso radial izquierdo disminuido respecto del derecho; reevaluar perfusión.'},
 'NEUR-01':{inspection:'Asimetría motora derecha en la presentación inicial.',palpation:'La fuerza se cuantifica en la exploración neurológica.'}
};
const partial={label:'componente torácico',note:'Solo se informa el componente torácico; la radiografía abdominal no está modelada.'};
export function applyR10UReferenceMetadata(base){
 const c=structuredClone(base),rule=c.clinicalPolicy.closure;
 if(relevant[c.id]){
  const resolve=id=>rule.studyEquivalences?.[id]??id;
  rule.relevantStudies=[...new Set([...(rule.relevantStudies||[]),...relevant[c.id]].map(resolve))];
  if(rule.relevantStudies.some(id=>!c.studies.some(s=>s.id===id)))throw Error('Unknown reference relevance: '+c.id+' '+rule.relevantStudies.join(','));
 }
 if(extremities[c.id])c.physicalExam={...c.physicalExam,extremities:extremities[c.id]};
 c.studyPartialCoverage={...c.studyPartialCoverage,peri_rx:partial};
 if(!['VARIX-001','RESP-07'].includes(c.id))c.opening=c.variation.openings[0];
 if(c.id==='CARD-01'){
  c.clinicalPolicy.procedureDisposition={procedureId:'coronary_reperfusion',transferDestination:'procedimiento',completedDestination:'uti'};
  c.interventions=c.interventions.map(i=>i.id==='coronary_reperfusion'?{...i,label:'Angioplastia coronaria urgente'}:i);
 }
 if(c.id==='RESP-01')c.studies=c.studies.map(s=>s.id==='ldh'?{...s,gameHours:35/60}:s);
 return c;
}

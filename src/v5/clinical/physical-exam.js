// Effective ns421-clinical-exam findings, deliberately limited to the
// migrated cases. Neither undefined findings nor an untouched organ are normal.
import {EXAM_TECHNIQUES,EXAM_REGIONS,GLASGOW_COMPONENTS,validExamSelection} from './exam-contract.js';
import {readNeurologicalState,readPatientObservations,readRespiratoryObservation,readClinicalComplications} from './patient-observations.js';
import {GASTRO_PHYSICAL_FINDINGS} from './gastro-expansion-presentations.js';
export {EXAM_TECHNIQUES,EXAM_REGIONS,GLASGOW_COMPONENTS,validExamSelection} from './exam-contract.js';
const unspecified='Sin hallazgo específico modelado en este escenario.';
const findings={
 ...GASTRO_PHYSICAL_FINDINGS,
 'CROHN-001':{appearance:'Paciente adelgazado, sin signos de shock.',
  inspection:'Abdomen sin distensión importante.',
  palpation:'Dolor profundo en fosa ilíaca derecha, sin defensa ni irritación peritoneal.',
  bowel:'Ruidos intestinales presentes.',perineum:'Sin lesión perianal visible en esta semilla.'},
 'HDA-001':{appearance:'Palidez, sudoración y signos de hipovolemia.',
  skin:'Palidez cutaneomucosa.',inspection:'Abdomen sin distensión importante.',
  palpation:'Abdomen blando, sin defensa ni Blumberg.',bowel:'Ruidos presentes.'},
 'COLON-001':{appearance:'Palidez y cansancio, sin compromiso respiratorio.',
  skin:'Mucosas pálidas.',inspection:'Abdomen sin distensión importante.',
  palpation:'Molestia discreta en fosa ilíaca derecha, sin masa palpable documentada ni signos peritoneales.',
  bowel:'Ruidos hidroaéreos conservados.'},
 'ILEO-001':{appearance:'Deshidratado, taquicárdico y con vómitos persistentes.',
  inspection:'Distensión abdominal y cicatriz quirúrgica antigua.',
  palpation:'Dolor difuso, sin contractura generalizada al inicio.',
  percussion:'Timpanismo sobre asas distendidas.',
  bowel:'Ruidos de tono metálico en fases iniciales; vigilar deterioro.'},
 'MESI-001':{appearance:'Dolor intenso desproporcionado a la exploración inicial.',
  inspection:'Abdomen con escasa distensión y signos de mala perfusión.',
  palpation:'Dolor referido intenso con escasos hallazgos iniciales; la ausencia de defensa NO descarta isquemia.',
  bowel:'Ruidos variables, sin valor para excluir necrosis.'},
 'PANC-001':{appearance:'Dolor intenso, taquicardia y signos de hipoperfusión en el ingreso.',
  inspection:'Respiración rápida; abdomen distendido predominantemente en epigastrio.',
  palpation:'Dolor a la palpación epigástrica, sin signos de irritación peritoneal generalizada documentados.',
  bowel:'Ruidos hidroaéreos disminuidos por íleo reflejo en esta semilla.'},
 'CHOLE-001':{appearance:'Febril, dolorida, mantiene la mano sobre el hipocondrio derecho.',
  skin:'Sin ictericia manifiesta en el examen inicial documentado.',
  inspection:'Abdomen sin distensión marcada; respiración superficial por dolor.',
  palpation:'Dolor localizado en hipocondrio derecho; Murphy clínico positivo con interrupción inspiratoria. Sin contractura difusa.',
  bowel:'Ruidos hidroaéreos presentes.',
  liver:'Dolor en proyección vesicular, sin hepatomegalia palpable documentada.'},
 'CHOLANG-001':{appearance:'Febril, sudoroso y decaído; compromiso del estado general.',
  skin:'Escleras y piel ictéricas.',
  inspection:'Coloración amarillenta visible; respiración rápida.',
  palpation:'Dolor a la palpación del hipocondrio derecho, sin rigidez abdominal generalizada.',
  bowel:'Ruidos hidroaéreos presentes.',liver:'Dolor en proyección hepática.'},
 'PERI-TER-001':{appearance:'Aspecto muy comprometido; múltiples operaciones previas.',
  inspection:'Abdomen distendido; heridas quirúrgicas recientes.',palpation:'Dolor difuso; sin colección focal palpable.'},
 'PERI-PBE-001':{appearance:'Respuestas lentas al ingreso.',inspection:'Abdomen distendido por ascitis abundante.',
  palpation:'Molestia difusa leve; sin defensa ni Blumberg franco.',percussion:'Matidez por líquido abdominal.',
  neuro:'Atención enlentecida, sin focalidad neurológica modelada.'},
 'CIRR-001':{appearance:'Adelgazado.',skin:'Arañas vasculares y eritema palmar.',
  inspection:'Abdomen globoso, con distensión por líquido.',palpation:'Ascitis moderada; abdomen globoso.',
  // Ecografía inicial: hígado pequeño, nodular y ascitis. Examinar el hígado
  // no equivale a afirmar hepatomegalia palpable en un abdomen ascítico.
  liver:'Borde hepático difícil de delimitar por la ascitis. No se documenta hepatomegalia palpable; el tamaño y la morfología se precisan con ecografía.',
  liverPercussion:'Matidez hepática presente, con límites inferiores difíciles de precisar por ascitis; no permite medir con fiabilidad el tamaño hepático.',
  spleen:'Esplenomegalia.',percussion:'Matidez compatible con líquido abdominal.'},
 'PERI-SEC-001':{appearance:'Permanece inmóvil para evitar dolor.',
  inspection:'Abdomen distendido; respiración costal y superficial.',
  palpation:'Defensa y contractura difusas, Blumberg positivo.',bowel:'Ruidos hidroaéreos muy disminuidos.'},
 'APP-001':{appearance:'Molestia con el movimiento.',
  palpation:'Dolor máximo en fosa ilíaca derecha y punto de McBurney; defensa localizada y Blumberg positivo. Dolor con maniobra del psoas. Sin contractura generalizada.'}
};
const row=(regionId,organ,text)=>({regionId,organ,text:text||unspecified});
export function initializeExamination(p){Object.assign(p,{exam:{},examFindings:{},examLog:[],examDone:false,glasgow:null});}
/** Pure observation of the authorized patient's present state. No clock or treatment writes. */
export function physicalExamRows(caseId,p,technique,regionId=null,atNativeMinute=0,caseData=null){
 const authored=caseData?.id===caseId&&caseData.clinicalPolicy?caseData.physicalExam:null,
  f=authored||findings[caseId];if(!f)throw Error('exam-case-not-migrated');
 const v=p.liveVitals,observed=readPatientObservations(p,caseId,atNativeMinute),n=observed.neuro,
  respiratory=readRespiratoryObservation(p,atNativeMinute),fatigue=respiratory.fatigue,
  seizureControlled=f.neurology?.seizureActive===true&&n.seizureActive===false,
  thoracic=!!authored&&!authored.neurology,bronchospasm=caseData?.clinicalPolicy?.traits?.includes('bronchospasm');let rows=[];
 if(technique==='general')rows=[row('general','Aspecto general',fatigue>=.6?
  'Agotamiento respiratorio, somnolencia y dificultad para mantener un esfuerzo ventilatorio eficaz.':
  seizureControlled?'Sin actividad convulsiva motora actual; persiste compromiso posictal de conciencia y necesidad de vigilancia.':
  n.seizureActive&&f.neurology?.seizureActive!==true?'Actividad convulsiva actual con deterioro de conciencia.':f.appearance),
  row('general','Consciencia y orientación',n.verbal==null?'Respuesta verbal no evaluable.':n.verbal<4?'Respuesta verbal muy limitada.':
   n.verbal===4?authored?.neurology?.language&&!n.infectiousConfusion?
    'Respuesta verbal limitada por el trastorno del lenguaje; evaluar orientación mediante respuestas adaptadas.':
    'Comunica frases, pero no está bien orientado; pregunta dónde está.':'Alerta y orientado en esta evaluación.'),
  row('general','Perfusión y respiración',v.sys<90?'Perfusión comprometida; requiere reevaluación inmediata.':
   v.spo2<90?'Compromiso de la oxigenación.':observed.trend==='better'?authored?
    'Mejoría clínica respecto del ingreso; reevaluar perfusión y respiración con los signos actuales.':
    'Mejor perfusión clínica que al ingreso; persiste necesidad de seguimiento.':'Valorar en conjunto con los signos actuales.'),
  row('general','Dolor observado',observed.pain==null?null:'Refiere '+observed.pain+'/10 en este momento.')];
 if(technique==='inspection')rows=[row('skin','Piel y mucosas',f.skin),
  row('thorax','Tórax / patrón respiratorio',fatigue>=.4?
   'Signos de agotamiento: menor esfuerzo respiratorio útil, respiración superficial y entrada de aire reducida.':
   thoracic?f.inspection:v.rr>=26?'Respiración rápida, '+Math.round(v.rr)+' por minuto.':null),
  row('abdomen','Abdomen',thoracic?f.abdomenInspection:f.inspection),row('perineum','Periné',f.perineum)];
 if(technique==='auscultation')rows=[row('abdomen','Intestino / abdomen',f.bowel),row('thorax','Corazón',f.heart),
  row('thorax','Pulmones',readClinicalComplications(p,atNativeMinute).some(e=>e.type==='pulmonary-edema')?'Crepitantes bilaterales de nueva aparición, compatibles con congestión pulmonar; valorar esfuerzo ventilatorio.':fatigue>=.75&&bronchospasm?'Entrada de aire mínima bilateral: tórax silente o casi silente; dato de alarma por agotamiento ventilatorio.':
   fatigue>=.4?(f.lungs?f.lungs+' ':'')+'Menor ventilación útil y signos de fatiga ventilatoria.':
   seizureControlled?'Sin convulsión motora durante esta evaluación; reevaluar entrada de aire y protección de vía aérea.':f.lungs)];
 if(technique==='percussion')rows=[...(thoracic?[row('thorax','Tórax',f.percussion)]:[]),
  row('abdomen','Abdomen',thoracic?f.abdomenPercussion:f.percussion),row('liver','Hígado',f.liverPercussion),row('spleen','Bazo'),row('renal','Región renal')];
 if(technique==='palpation')rows=[...(thoracic?[row('thorax','Tórax / pulsos',f.palpation)]:[]),
  row('abdomen','Abdomen',thoracic?f.abdomenPalpation:f.palpation),row('liver','Hígado',f.liver),
  row('spleen','Bazo',f.spleen),row('pulses','Pulsos periféricos',v.sys<90?'Pulso débil con compromiso de perfusión.':null)];
 if(technique==='neurological'){
  const scores=[n.eye,n.verbal,n.motor],total=scores.every(Number.isFinite)?scores.reduce((a,b)=>a+b,0):null;
  rows=[row('neurological','Hallazgos neurológicos de referencia',f.neuro),
   row('neurological','Consciencia actual','Glasgow E'+(n.eye??'no evaluable')+' V'+(n.verbal??'no evaluable')+
    ' M'+(n.motor??'no evaluable')+(total==null?'; total no calculable. '+(n.reason||''):' = '+total+'.'))];
  const labels={pupils:'Pupilas',language:'Lenguaje',strength:'Fuerza',sensation:'Sensibilidad',gait:'Marcha',
   gaze:'Mirada',neglect:'Atención espacial',reflexes:'Reflejos',bulbar:'Función bulbar',ocular:'Función ocular',
   memory:'Memoria',meningism:'Signos meníngeos',meningeal:'Signos meníngeos'};
  for(const [key,label] of Object.entries(labels))if(typeof f.neurology?.[key]==='string')
   rows.push(row('neurological',label,seizureControlled&&['pupils','strength'].includes(key)?
    'Crisis motora controlada; requiere nueva evaluación dirigida durante la recuperación posictal, sin presumir normalidad.':f.neurology[key]));
  if(typeof n.seizureActive==='boolean')rows.push(row('neurological','Actividad convulsiva actual',n.seizureActive?
   'Actividad convulsiva presente; requiere control y vigilancia de vía aérea.':
   'Sin movimientos convulsivos en esta evaluación.'+(n.postictal?' Persiste estado posictal; el cese motor no excluye actividad electrográfica.':'')));
  if(Number.isFinite(n.nihss))rows.push(row('neurological','NIHSS','NIHSS '+n.nihss+'.'));
  if(n.verbal==null)rows.push(row('neurological','Evaluabilidad',n.reason));
 }
 if(technique==='rectal')rows=[row('perineum','Tacto rectal',caseId==='FECAL-001'?
  observed.bowelImpactionResolved?'Ampolla rectal sin fecaloma palpable tras la desimpactación confirmada; continuar vigilancia y prevención.':
   'Ampolla rectal con materia fecal dura; sin masa evidente.':null)];
 if(['general','neurological'].includes(technique))for(const episode of readClinicalComplications(p,atNativeMinute))
  if(typeof episode.manifestation==='string')rows.push(row(technique==='general'?'general':'neurological',
   'Evolución clínica actual',(episode.status==='recovering'?'En recuperación parcial; persisten hallazgos del episodio: ':'')+episode.manifestation));
 return regionId?rows.filter(r=>r.regionId===regionId):rows;
}
const response=(p,cmd,data)=>({status:'executed',eventId:cmd.eventId,patientUid:p.uid,
 receipt:{patientUid:p.uid,eventId:cmd.eventId,actorId:cmd.actorId,kind:cmd.intent.kind,id:cmd.intent.id,...data}});
const reject=(p,cmd)=>({status:'rejected',patientUid:p.uid,eventId:cmd.eventId,reason:'unknown-exam'});
const glasgowLabels={
 eye:{4:'Abre los ojos espontáneamente.',3:'Abre los ojos a la voz.',2:'Abre los ojos a la presión.',1:'Sin apertura ocular.'},
 verbal:{5:'Orientado: informa persona, lugar y tiempo.',4:'Conversación coherente, pero desorientado.',3:'Palabras aisladas.',2:'Solo sonidos.',1:'Sin respuesta verbal.'},
 motor:{6:'Obedece una orden de dos pasos.',5:'Localiza el estímulo.',4:'Flexión normal / retirada.',3:'Flexión anormal.',2:'Extensión.',1:'Sin respuesta motora.'}
};
/** Called by either case policy inside the existing native clinical port. */
export function executePhysicalExam(p,c,cmd,clock){
 const {intent}=cmd;if(!['exam.record','exam.glasgow'].includes(intent.kind))return null;
 if(intent.kind==='exam.glasgow'){
  const parts=intent.id==='all'?Object.keys(GLASGOW_COMPONENTS):[intent.id];
  if(parts.some(k=>!Object.hasOwn(GLASGOW_COMPONENTS,k)))return reject(p,cmd);
  const n=readNeurologicalState(p,clock.nativeMinute),g=p.glasgow||(p.glasgow={total:null});
  for(const k of parts){const score=glasgowLabels[k][n[k]]?n[k]:null;
   g[k]={score,text:score==null?'No evaluable'+(n.reason?': '+n.reason:'.'):glasgowLabels[k][score],
    patientUid:p.uid,eventId:cmd.eventId,nativeMinute:clock.nativeMinute};}
  const components=Object.keys(GLASGOW_COMPONENTS).map(k=>g[k]);
  g.total=components.every(x=>x&&x.score!=null)?components.reduce((sum,x)=>sum+x.score,0):null;
  return response(p,cmd,{glasgow:structuredClone(g),message:'Glasgow · '+parts.map(k=>GLASGOW_COMPONENTS[k]+': '+g[k].text).join(' · ')});
 }
 const region=intent.regionId,technique=intent.id==='all'&&region==='neurological'?'neurological':
  intent.id==='all'&&region==='general'?'general':intent.id;
 if(!Object.hasOwn(EXAM_TECHNIQUES,technique)||region&&!validExamSelection(region,technique))return reject(p,cmd);
 const rows=physicalExamRows(c.id,p,technique,region,clock.nativeMinute,c);
 for(const id of new Set(rows.map(r=>r.regionId))){
  p.examFindings[id]??={};p.examFindings[id][technique]={rows:rows.filter(r=>r.regionId===id),
   patientUid:p.uid,eventId:cmd.eventId,nativeMinute:clock.nativeMinute};
 }
 p.examLog.push({patientUid:p.uid,eventId:cmd.eventId,regionId:region||null,technique,
  nativeMinute:clock.nativeMinute,rows:structuredClone(rows)});
 p.exam[technique]={rows:Object.values(p.examFindings).flatMap(techs=>techs[technique]?.rows||[]),
  eventId:cmd.eventId,nativeMinute:clock.nativeMinute};
 if(c.clinicalPolicy){
  const required=c.clinicalPolicy.closure?.requiredExams||[],has=(anatomy,tech)=>{
   if(['heart','lungs'].includes(anatomy))anatomy='thorax';
   if(tech==='all')return anatomy==='general'?!!p.examFindings.general?.general:
    anatomy==='neurological'?!!p.examFindings.neurological?.neurological:
    !!EXAM_REGIONS[anatomy]?.techniques.length&&EXAM_REGIONS[anatomy].techniques.every(t=>p.examFindings[anatomy]?.[t]);
   return !!p.examFindings[anatomy]?.[tech];
  };
  const directed=required.length?required.every(id=>has(...id.split(':'))):
   !!p.examFindings.thorax?.auscultation||!!p.examFindings.neurological?.neurological;
  p.examDone=!!p.examFindings.general?.general&&directed;
 }else p.examDone=!!p.examFindings.general?.general&&EXAM_REGIONS.abdomen.techniques.every(k=>p.examFindings.abdomen?.[k]);
 return response(p,cmd,{rows:structuredClone(rows),regionId:region||null,
  message:EXAM_TECHNIQUES[technique]+(region?' · '+EXAM_REGIONS[region].label:'')+': '+rows.map(x=>x.organ+': '+x.text).join(' · ')});
}

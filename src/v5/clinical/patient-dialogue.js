import {csAnamnesisFact} from '../../clinical/anamnesis-intents.js';
import {PATIENT_PROFILES} from './patient-profiles.js';
import {readPatientObservations} from './patient-observations.js';
import {readLegacyPersonalHistory} from '../content/legacy-patient-variation.js';
import {discloseAllergies,normalizePatientPersonality} from '../content/patient-variation.js';
import {speakPatientHistory} from '../content/patient-language.js';
import {patientRelationship,spontaneousHistory,composePatientConversation} from './patient-conversation.js';
import {normalizePatientQuestion as normalize,medicationIntent,selectMedicationHistory,unknownMedicationHistory,
 followUpQuestion,followUpDetail} from './patient-question-context.js';

const sensitiveTopics=new Set(['allergies','meds','drugs','anticoagulants','anticoagulation','medications','familyHistory']);
const unavailable=text=>!text||/^(?:no se|no lo se|no me acuerdo|no lo recuerdo)\s*$/.test(normalize(text))||/^(?:no recuerdo todos los medicamentos puedo explicar|puedo comentarle mis antecedentes si me pregunta|no se documentaron otros antecedentes|no (?:puedo (?:precisar|ponerle un numero|describirlo con mas precision)|tengo claro))\b/.test(normalize(text))||
 /^no (?:recuerdo|me acuerdo de) (?:que|cuales)(?: son)?(?: los)? medicamentos(?: tomo(?: habitualmente)?)?$/.test(normalize(text));
// Open-ended bedside questions are a distinct HISTORY intent, not a guessed
// organ finding. Matching only broad question shapes prevents stealing
// specific history, pain, orientation or treatment inquiries.
export function openHistoryIntent(raw){
 const n=normalize(raw).replace(/^(?:hola|buenas|buenos dias|buen dia|doctor|doctora)\s+/,'');
 if(/^(?:por que|porque|para que)\s+(?:(?:te|lo|la|le)\s+)?(?:trajeron|trajiste|viniste|vino|esta|estas|se encuentra)\s+(?:(?:aca|aqui|al hospital|en el hospital|a la guardia|en la guardia))?$/.test(n))return 'reason';
 if(/^(?:que|cuales|cual)\s+(?:(?:te|le|se)\s+)?(?:pasa|paso|sucede|ocurrio|trae|trajo|sientes|sentis|siente|molesta|molestias|sintomas|problema|tienes|tenes|tiene)(?:\s+(?:ahora|hoy|actualmente|por aqui|por aca|aca|para venir|en este momento))?$/.test(n))return 'reason';
 if(/^(?:sintomas|molestias|motivo de consulta|queja principal|enfermedad actual|que le ocurre|que te ocurre|que le pasa|que te pasa)$/.test(n))return 'reason';
 if(/^(?:que|cuales?) (?:son )?(?:(?:tus|sus|los|las) )?(?:sintomas|molestias|problemas)(?: (?:tenes|tienes|tiene|presentas|presenta|sentis|sientes|siente|ahora|hoy))?$/.test(n))return 'reason';
 if(/^(?:me podes|me puedes|puedes|podes) (?:decir|contar|explicar)(?:me)? (?:que te pasa|que te paso|que le pasa|que siente|que sentis|que sientes)$/.test(n))return 'reason';
 if(/^(?:contame|cuentame|digame|decime) (?:que te pasa|que te paso|que le pasa|que siente|que sentis|que sientes|por que viniste|por que vino)$/.test(n))return 'reason';
 if(/^(?:en que puedo ayudarte|en que puedo ayudarle|para que viniste|para que vino|que motivo te trajo)$/.test(n))return 'reason';
 if(/^(?:como (?:se )?(?:iniciaron|empezaron|comenzaron)|de que manera (?:empezaron|comenzaron)) (?:los|tus|sus|estos) sintomas(?: de la enfermedad)?$/.test(n))return 'onset';
 if(/^(?:como|que tal)\s+(?:(?:te|se)\s+)?(?:encuentras|encuentra|estas|esta|sentis|sientes|siente|andas)(?:\s+(?:ahora|hoy|desde que llegaste|actualmente))?$/.test(n))return 'status';
 return null;
}
const dimensions=[
 ['place',/que (?:te |le )?duele|(?:donde|en que (?:parte|lugar)) (?:te |le )?(?:duele|molesta)|donde siente|donde es el dolor|^donde$|que dolor|que le molesta/],
 ['onset',/hace cuanto|desde cuando|cuanto (?:tiempo|hace)|cuando (?:empezo|comenzo|arranco)|hace mucho|desde hace/],
 ['radiation',/se (?:te |le )?(?:corre|va|movio)|(?:hacia|a) (?:donde|otro lado)|irradia|irradiacion|cambio de lugar|se extendio/],
 ['character',/como (?:es|siente|sentis).*dolor|tipo de dolor|caracter|punz|quem|ardor|colico|continuo|retortij/],
 ['intensity',/intensidad|cuanto (?:te |le )?duele|cero al diez|0 al 10|escala|cuan fuerte/],
 ['worse',/empeora|agrava|mas dolor|mas fuerte|cuando.*(?:duele|molesta)|(?:caminar|mover|toser).*(?:duele|molesta)/],
 ['relief',/alivi|atenua|calma|mejora el dolor|menos dolor|posicion.*mejor/]
];
const symptomQuestions=[
 ['fever',/\b(fiebre|febricula|febril|temperatura|escalofrios)\b/,'la fiebre'],
 ['vomit',/\b(vomit\w*|nause\w*|arcadas|devolviste)\b/,'los vómitos'],
 ['diarrhea',/\b(diarrea|deposiciones liquidas|heces liquidas)\b/,'la diarrea'],
 ['jaundice',/\b(amarill\w*|ictericia|orina oscura|pis oscuro)\b/,'el color amarillo']
];
function lay(text){
 let result=text.replace(/(?:Comorbilidad|Contexto etiológico|Dato acompañante):[^.]*\.\s*/gi,'');
 result=result.replace(/\ben la fosa il[ií]aca derecha\b/gi,'abajo a la derecha de la panza')
  .replace(/\ben el hipocondrio derecho\b/gi,'debajo de las costillas a la derecha')
  .replace(/\ben el epigastrio\b/gi,'en la boca del estómago');
 for(const [re,to] of [[/\bhipocondrio derecho\b/gi,'debajo de las costillas a la derecha'],[/\bfosa il[ií]aca derecha\b/gi,'abajo a la derecha de la panza'],
  [/\bepigastrio\b/gi,'boca del estómago'],[/\bictericia\b/gi,'piel y ojos amarillos'],[/\bcoluria\b/gi,'pis muy oscuro'],
  [/\bhematemesis\b/gi,'vómitos con sangre'],[/\bmelena\b/gi,'caca negra'],[/\bdisnea\b/gi,'falta de aire'],
  [/\banorexia\b/gi,'falta de ganas de comer'],[/\bastenia\b/gi,'cansancio'],[/\bedema\b/gi,'hinchazón'],[/\bascitis\b/gi,'hinchazón por líquido en la panza']])result=result.replace(re,to);
 return result;
}
function exactFact(c,text){
 const inflect=x=>x.replace(/\banticoagulantes\b/g,'anticoagulante').replace(/\bregurgita\b/g,'regurgitacion');
 text=inflect(text);
 return c.intents.filter(i=>i.keys.some(k=>(' '+text+' ').includes(' '+inflect(normalize(k))+' ')))
  .sort((a,b)=>Math.max(...b.keys.map(k=>normalize(k).length))-Math.max(...a.keys.map(k=>normalize(k).length)))[0];
}
function authoredProfile(c){
 if(!c.clinicalPolicy||!c.history)return null;
 const h=c.history;
 return {symptoms:c.opening||h.symptoms||c.chief,
  onset:h.onset,place:h.location||h.pain||'No sé dónde me duele.',
  radiation:h.radiation||'No sé si se corre a otro lugar.',
  character:h.character||h.pain||'No sé cómo describirlo.',
  worse:h.worse||'No tengo claro qué lo empeora.',relief:h.relief||'No tengo claro qué lo alivia.'};
}
function knownAllergyAnswer(p){
 const disclosures=discloseAllergies(p,true);
 const reactionType=a=>a?.type??a?.reactionType;
 const isSevere=a=>a?.severity==='severe'||reactionType(a)==='severe';
 const allergyDisclosures=disclosures.filter(a=>reactionType(a)!=='intolerance');
 const covered=new Set(allergyDisclosures.map(a=>a.drugId)),coveredSevere=new Set(allergyDisclosures.filter(isSevere).map(a=>a.drugId));
 const documented=[...(p.allergies||[]),...(p.clinicalFlags?.drugAllergies||[])];
 const severe=[...(p.severeAllergies||[]),...(p.clinicalFlags?.severeAllergies||[]),...documented.filter(isSevere)];
 const idOf=a=>typeof a==='string'?a:a?.drugId??a?.groupId;
 const needsFallback=!disclosures.length||documented.some(a=>reactionType(a)!=='intolerance'&&!covered.has(idOf(a)))||
  severe.some(a=>!coveredSevere.has(idOf(a)));
 const knownAllergy=documented.some(a=>reactionType(a)!=='intolerance'&&idOf(a))||severe.some(a=>idOf(a));
 const fallback=p.allergyHistoryAnswer||(knownAllergy?'Tuve reacciones a medicamentos, pero no puedo precisar el detalle ahora.':null);
 return [...new Set([...disclosures.map(a=>a.answer),
  ...(needsFallback&&fallback?[fallback]:[])])].join(' ');
}
/** Case-bound conversation context is not a second chat or clinical executor.
 * The authority records one global utterance/reply; this function only acquires
 * history and subjective observations. It never measures, treats or reassesses.
 */
// Indirect history must not pass the witness off as the patient. Convert
// authored common first-person phrases, preserve unrecognized quotations.
export function companionWording(value){
 let t=String(value||'').replace(/^(?:Familiar(?: acompañante)?|Acompañante)(?: \(anamnesis indirecta\))?:\s*/i,'');
 const rules=[
 [/\bHace cinco años tuve un esguince/gi,'Hace cinco años tuvo un esguince'],
 [/\bme recuperé por completo y no tenía/gi,'se recuperó por completo y no tenía'],
 [/\bMe operaron una catarata/gi,'Le operaron una catarata'],
 [/\bTuve reacciones a medicamentos/gi,'Tuvo reacciones a medicamentos'],
 [/\btuve una reacción grave/gi,'tuvo una reacción grave'],
 [/\btuve ronchas/gi,'tuvo ronchas'],[/\bme indicaron evitarla/gi,'le indicaron evitarla'],
 [/\bme cayó mal/gi,'le cayó mal'],[/\bNo tengo alergias/gi,'No tiene alergias conocidas'],
 [/^Última vez sin déficit hace (\d+ minutos), presenciada por familiar; inicio brusco\. No es un ACV al despertar\.$/i,'Hace $1 estaba bien. Lo vi cuando empezó de golpe; estaba despierto.'],
 [/^Losartán y atorvastatina\./i,'Toma losartán y atorvastatina.'],
 [/^Independiente previamente, mRS basal 0\./i,'Antes hacía todo por su cuenta.'],
 [/\bNiega sangrado activo\b/gi,'No ha tenido sangrado activo'],
 [/\bNo tomo\b/gi,'No toma'],[/\bNo conozco alergias medicamentosas/gi,'No conozco alergias medicamentosas del paciente']
 ];
 for(const [re,to] of rules)t=t.replace(re,to);
 // Do not invent gender, identity, or a verb conjugation. Explicitly quote
 // any remaining first-person patient history instead of misattributing it.
 if(/\b(?:me operaron|me recuperé|tuve|tomo|mi medicación|me duele|me cuesta|me siento)\b/i.test(t))
  return 'Lo que sé por el paciente es: «'+t+'»';
 return t;
}

export function executePatientDialogue(p,c,cmd,clock){
 if(cmd.intent.kind!=='history.ask')return null;
 const profile=PATIENT_PROFILES[c.id]??authoredProfile(c);if(!profile)return null;
 const raw=cmd.intent.sourceText,n=normalize(raw),observed=readPatientObservations(p,c.id,clock.nativeMinute),
  verbal=observed.neuro.verbal,informant=c.clinicalPolicy?.historySource;
 const addressedCompanion=cmd.intent.historyTarget==='companion';
 const companionPresent=informant?.kind==='companion'&&!!informant.label;
 if(addressedCompanion&&!companionPresent){
  const {eventId,actorId,intent}=cmd,patientUid=p.uid;
  return {status:'rejected',patientUid,eventId,reason:'companion-not-available',
   receipt:{patientUid,eventId,actorId,kind:intent.kind,id:intent.id,responseSource:{kind:'observation'},
    message:'No hay un acompañante disponible para este paciente.'}};
 }
 const proxyHistory=addressedCompanion||(verbal==null||verbal<=3)&&
  ['companion','clinical-record'].includes(informant?.kind)&&!!informant.label;
 const companion=proxyHistory&&companionPresent;
 p.interview??={lastSymptom:null,dimensions:{},symptoms:{},subjective:null};
 const context=p.interview,answers=[],disclosures=[];
 const history=p.backgroundHistory?.history;
 const personalBackground=readLegacyPersonalHistory(c,p.backgroundHistory);
 const backgroundFor=id=>id==='pmh'?personalBackground:history?.[id];
 const speechContext=new Map();
 let sensitiveHistory=false;
 // A case's acquired history is shared. The conversational reference belongs
 // to the authenticated speaker and lives in the existing patient checkpoint.
 context.speakers??={};
 if(!Object.hasOwn(context.speakers,cmd.actorId))
  Object.defineProperty(context.speakers,cmd.actorId,{value:{topic:null,entry:null},enumerable:true});
 const doctor=context.speakers[cmd.actorId];
 // Older checkpoints kept an indirect reply in the doctor's only thread.
 if(doctor.entry?.historySource?.kind==='companion'){
  doctor.companion??={topic:doctor.topic,entry:doctor.entry};
  doctor.topic=null;doctor.entry=null;delete doctor.medicationIntent;
 }
 const speaker=companion?(doctor.companion??={topic:null,entry:null}):doctor;
 function remember(topic,entry=null){
  speaker.topic=topic;speaker.entry=entry;context.lastSymptom=topic;
 }
 function note(id,answer,source,domain=id?.replace(/^anamnesis:/,''),history,firstClauses){
  const entry={id,answer:lay(answer),source,eventId:cmd.eventId,patientUid:p.uid,nativeMinute:clock.nativeMinute};
  if(proxyHistory){
   entry.historySource={kind:informant.kind,label:informant.label};
   if(source&&!source.startsWith('indirect-history:'))entry.source='indirect-history:'+source;
  }
  disclosures.push(entry);
  speechContext.set(entry,{domain,history,firstClauses});
  if(id&&!p.intentHistory.some(x=>x.id===id))p.intentHistory.push(entry);
  return entry;
 }
 function disclose(topic,id,text,source,history,firstClauses){
  const entry=note(id,text,source,topic,history,firstClauses);
  remember(topic,entry);answers.push(entry.answer);
 }
 function follow(kind,topic,entry=speaker.entry){
  if(sensitiveTopics.has(topic))sensitiveHistory=true;
  if(topic==='pmh'&&entry?.source?.endsWith('patient.backgroundHistory')&&personalBackground!==history?.pmh&&
    entry.answer===lay(history.pmh))entry={...entry,answer:lay(personalBackground)};
  const detail=followUpDetail(entry?.id?entry:null,kind,topic);
  // Rephrasing or narrowing a previously acquired fact cannot award a new one.
  const answer=companion&&!detail.source?'No sé.':detail.answer;
  answers.push(note(null,answer,detail.source||'native.history-detail-unavailable',topic,entry?.answer).answer);
 }
 function symptom(id,duration){
  const def=symptomQuestions.find(s=>s[0]===id),fact=c.intents.find(i=>i.id===id||id==='diarrhea'&&i.id==='bowel');
  const timed=fact?.answers.find(a=>/\b(hace|ayer|anoche|hoy|desde|semana\w*|hora\w*|dia\w*)\b|no (?:tuve|tengo|note)/.test(normalize(a)));
  const text=duration?timed||'No recuerdo exactamente cuándo empezó '+(def?.[2]||'ese síntoma')+'.':
   fact?.answers[0]||'No puedo precisar bien '+(def?.[2]||'ese síntoma')+' ahora.';
  const known=!!fact&&(!duration||!!timed);
  const entry=note(known?fact.id:null,text,known?'case.intents.'+fact.id:'native.symptom-unknown');
  remember(id,known?entry:speaker.topic===id?speaker.entry:null);
  context.symptoms[id]=entry;answers.push(entry.answer);
 }
 function subjective(){
  let text;
  if(p.liveVitals.spo2<90)text='Me cuesta respirar, siento que me falta el aire. No me siento bien.';
  else if(observed.bowelImpactionResolved)text='Pude evacuar después de la desimpactación. Tengo menos presión y menos dolor en la panza.';
  else if(observed.bowelDecompressed)text='Con la sonda tengo menos náuseas y menos distensión, aunque todavía me duele y necesito que me sigan controlando.';
  else if(observed.trend==='worse')text='Me siento peor, estoy muy débil y más mareado que antes.';
  else if(observed.trend==='better')text='Me siento un poco mejor y menos mareado, aunque '+(profile.intensity>3?'la panza todavía me duele.':'todavía tengo molestias.');
  else if(p.treatments.length)text='Por ahora me siento parecido; todavía no noto una mejoría clara. '+profile.place;
  else text='Sigo como cuando llegué. '+profile.symptoms;
  context.subjective={answer:text,patientUid:p.uid,eventId:cmd.eventId,nativeMinute:clock.nativeMinute};return text;
 }
 const greeting=/^(hola|hpla|holq|ola|buenas|buen dia|buenos dias|buenas tardes|buenas noches)\b/.test(n);
 if((verbal==null||verbal<=3)&&!proxyHistory)answers.push(verbal==null?'(No puede dar una respuesta verbal evaluable en este momento.)':
  verbal===3?'(Pronuncia palabras sueltas, sin poder precisar lo que siente.)':verbal===2?'Mmm…':'(No responde.)');
 else{
  // Preserve actual questions after greetings and independently process each
  // question/conjunction; a special answer must not swallow another domain.
  const clauses=String(raw||'').split(/[?¿;]+/).flatMap(x=>normalize(x).replace(/^y /,'').split(/\s+(?:y|ademas|tambien)\s+/)).filter(Boolean);
  for(const clause of clauses){
   // Bedside empathy/explanations are relationship input, not evidence that
   // the patient answered a symptom question ("con calma" is not analgesia).
   if(/^(?:le escucho|te escucho|le explico|te explico|estas preguntas ayudan|tomese su tiempo|tomate tu tiempo|necesito precisar|conteste rapido|no tengo tiempo|por favor sea breve)\b/.test(clause))continue;
   const openQuestion=openHistoryIntent(clause);
   if(openQuestion==='reason'){
    disclose('chiefComplaint','interview:symptoms',profile.symptoms,'native.patient-profile.symptoms');continue;
   }
   if(openQuestion==='status'){remember('status');answers.push(companion?'Lo veo con los síntomas que motivaron la consulta; no puedo decir cómo se siente por dentro.':subjective());continue;}
   if(openQuestion==='onset'){
    disclose('chiefComplaint','onset',profile.onset,'case.history.onset');continue;
   }
   if(!companion&&/como (?:estas|esta|te (?:sientes|sentis)|se siente)\b|(?:te|se) (?:sientes|sentis|siente) (?:mejor|peor)\b|estas (?:mejor|peor)\b|como (?:sigues|sigue|vas)\b|\b(?:mejoraste|mejoro)\b/.test(clause)){
    remember('status');answers.push(subjective());continue;
   }
   if(!companion&&/(?:sabes|sabe|decime|digame|en que lugar|donde).*(?:estas|esta|estamos)|(?:estas|esta) (?:orientad[oa]|confus[oa]|confundid[oa])|que (?:dia|fecha) es|como (?:te llamas|se llama)/.test(clause)){
    answers.push(verbal===4?'No sé bien… ¿estoy en mi casa? ¿Dónde estamos?':/como.*llama/.test(clause)?'Me llamo '+(p.name||c.common?.name||'Paciente')+'.':
     /dia|fecha/.test(clause)?'Sé qué día es; me acuerdo de haber venido hoy a la guardia.':'Estoy en la guardia del hospital, para que me atiendan.');continue;
   }
   const reactionQuestion=/\breaccion(?:es)?\b/.test(clause)&&/\b(?:medicamentos?|farmacos?|antibioticos?)\b/.test(clause);
   const personalHistory=/\bantecedentes?\b/.test(clause)&&!/alerg|reacci|quirurg|cirugi|operaci|familiar|medic|farmac/.test(clause);
   const historyQuestion=reactionQuestion?'alergias':personalHistory?'antecedentes personales':clause;
   const exact=exactFact(c,clause),duration=dimensions[1][1].test(clause);
   // A case may distinguish a directed anticoagulation safety history from
   // its ordinary medication list. Preserve that authored domain before the
   // broad medication interpreter; otherwise its valid answer is unreachable.
   if(!companion&&exact&&['anticoagulation','anticoagulants'].includes(exact.id)){
    disclose(exact.id,exact.id,exact.answers[0],'case.intents.'+exact.id);continue;
   }
   const topic=speaker.topic,shorthand=followUpQuestion(clause,topic);
   let fact=csAnamnesisFact(c,historyQuestion);
   const medicine=(!fact||fact.intent==='meds'||/ para /.test(clause)&&
    !['allergies','drugs','alcohol','surgeries'].includes(fact.intent))&&medicationIntent(clause,topic);
   if(medicine&&fact?.intent!=='meds')fact=csAnamnesisFact(c,'medicación');
   if(companion){
    const id=openQuestion==='reason'||fact?.intent==='reason'?'onset':
     fact?.intent==='otherSymptoms'&&c.history?.associated?'associated':exact?.id??fact?.intent;
    if(topic&&shorthand&&(!id||id==='onset'&&topic!=='onset')){
     follow(shorthand,topic);continue;
    }
    // The witness can describe history authored for the case. Patient
    // sensations, orientation and clinical advice are different sources.
    const background=backgroundFor(id);
    const allergy=id==='allergies'&&knownAllergyAnswer(p);
    const authored=c.history?.[id]||exact?.answers?.find(a=>!unavailable(a));
    const text=allergy||background||authored;
    const source=allergy?'patient.allergies':background?'patient.backgroundHistory':'case.history.'+id;
    const known=id==='meds'&&text?selectMedicationHistory(text,medicine||'routine',clause):null;
    if(known)disclose(id,known.complete?id:'anamnesis:meds:'+medicine,known.answer,source);
    else if(id!=='meds'&&!unavailable(text))disclose(id,id,text,source);
    else answers.push('No sé.');
    continue;
   }
   const explicitPain=!medicine&&/\b(dolor|duele|molesta|hinchazon|hinchando)\b/.test(clause);
   const named=medicine?[]:symptomQuestions.filter(([,re])=>re.test(clause));
   // A composite authored symptom (for example vomiting blood) carries
   // more information than the generic symptom word it contains.
   if(exact&&named.length&&!duration&&exact.keys.some(key=>normalize(key).includes(' ')&&
    (' '+clause+' ').includes(' '+normalize(key)+' '))){
    disclose(exact.id,exact.id,exact.answers[0],'case.intents.'+exact.id);continue;
   }
   // Explicit postoperative history must not be swallowed by the generic
   // "surgeries" domain. A bare pain/fever duration follow-up still follows
   // its current symptom and cannot earn a postoperative-course fact.
   if(exact&&!medicine&&!explicitPain&&(exact.id==='surgery_history'||exact.id==='course'&&!duration)){
    disclose(exact.id,exact.id,exact.answers[0],'case.intents.'+exact.id);continue;
   }
   const identityAge=fact?.intent==='age'&&Number.isInteger(p.age)?'Tengo '+p.age+' años.':null;
   const historyIntent=fact?.intent??exact?.id;
   if(sensitiveTopics.has(historyIntent))sensitiveHistory=true;
   const timedSymptom=shorthand==='when'&&symptomQuestions.some(([id])=>id===topic);
   if(!explicitPain&&!named.length&&topic&&shorthand&&!timedSymptom&&
     (medicine||!exact||['onset','course','meds'].includes(exact.id))&&
     !(shorthand==='when'&&['pain','chiefComplaint'].includes(topic))&&
     !(topic==='pain'&&shorthand==='amount')&&(!medicine||topic==='meds')){
    if(shorthand==='course'&&topic==='surgery_history'){
     const course=c.intents.find(i=>i.id==='course');
     if(course){answers.push(note(course.id,course.answers[0],'case.intents.course').answer);continue;}
    }
    follow(shorthand,topic);continue;
   }
   const backgroundAnswer=backgroundFor(historyIntent);
   const authoredFact=c.intents.find(i=>i.id===historyIntent);
   const defaultFact=fact?.text;
   const authoredAnswer=c.history?.[historyIntent]||authoredFact?.answers?.find(answer=>!unavailable(answer));
   const familyHistory=historyIntent==='familyHistory';
   if((!named.length||familyHistory)&&fact&&!['onset','radiation','location','features','intensity','otherSymptoms','reason'].includes(historyIntent)&&
     (defaultFact||identityAge||backgroundAnswer||authoredAnswer||familyHistory||['meds','drugs','alcohol'].includes(historyIntent))){
    const id=exact?.id===historyIntent||historyIntent==='meds'&&authoredFact?historyIntent:'anamnesis:'+historyIntent;
    const allergyAnswer=historyIntent==='allergies'?knownAllergyAnswer(p):null;
    const selected=[
     [identityAge,'patient.identity'],[backgroundAnswer,'patient.backgroundHistory'],
     [historyIntent==='allergies'&&allergyAnswer,'patient.allergies'],
     [!unavailable(defaultFact)&&defaultFact,fact?.source],
     [authoredAnswer,c.history?.[historyIntent]?'case.history.'+historyIntent:'case.intents.'+historyIntent]
    ].find(([text])=>!unavailable(text)&&typeof text==='string'&&text.trim());
    if(historyIntent==='meds'){
     const kind=medicine||'routine',known=selected&&selectMedicationHistory(selected[0],kind,clause);
     speaker.medicationIntent=kind;
     if(known)disclose('meds',known.complete?id:'anamnesis:meds:'+kind,known.answer,selected[1],selected[0],known.firstClauses);
     else disclose('meds',null,unknownMedicationHistory[kind],'native.history-detail-unavailable');
    }
    else if(selected)disclose(historyIntent,id,...selected);
    else{
     const answer=familyHistory?'No sé qué enfermedades hubo en mi familia.':'No me acuerdo.';
     disclose(historyIntent,null,answer,'native.history-detail-unavailable');
    }
    continue;
   }
   // If a doctor asks when the presenting symptom began, return the authored
   // onset rather than an unrelated generic symptom-duration fallback. A
   // separate, secondary fever/vomiting question still uses its own fact.
   const chief=normalize(c.chief+' '+c.opening);
   const primary={fever:/fiebre|febril|escalofri/,vomit:/vomit|nause|hematemes|arcadas/,
    diarrhea:/diarrea|deposiciones liquidas|heces liquidas/,jaundice:/icteric|amarill/};
   if(duration&&!explicitPain&&/\b(?:empezo|comenzo|arranco|inicio)\b/.test(clause)&&
    named.some(([id])=>primary[id]?.test(chief))&&profile.onset){
    disclose('chiefComplaint','onset',profile.onset,'case.history.onset');continue;
   }
   if(named.length){for(const [id] of named)symptom(id,duration);if(!explicitPain)continue;}
   let matches=dimensions.filter(([,re])=>re.test(clause));
   if(!matches.length&&speaker.topic==='pain'&&/^(como es|que tan fuerte|cuanto)$/.test(clause))
    matches=[dimensions.find(d=>d[0]===(clause==='como es'?'character':'intensity'))];
   if(matches.length===1&&matches[0][0]==='onset'&&!explicitPain){
    if(speaker.topic==='chiefComplaint'){
     if(profile.onset)disclose('chiefComplaint','onset',profile.onset,'case.history.onset');
     else follow('when','chiefComplaint');
     continue;
    }
    if(symptomQuestions.some(([id])=>id===speaker.topic)){symptom(speaker.topic,true);continue;}
   }
   if(matches.length){
    for(const [key] of matches){
     const text=key==='intensity'?(Number.isFinite(observed.pain)?'Ahora lo siento como '+observed.pain+' de 10.':
      c.history?.intensity||'No puedo ponerle un número exacto ahora.'):profile[key];
     // Original markHistory could credit onset on a greeting, or migration on
     // intensity alone. Only a dimension that actually discloses it earns that fact.
     const historyId=key==='onset'?'onset':['place','radiation'].includes(key)?(c.intents.some(i=>i.id==='pain')?'pain':'migration'):'interview:'+key;
     context.dimensions[key]=note(unavailable(text)?null:historyId,text||'No sé.',
      'native.patient-profile.'+key);
     answers.push(context.dimensions[key].answer);
    }
    remember('pain',context.dimensions[matches.at(-1)[0]]);continue;
   }
   if(exact){disclose(exact.id,exact.id,exact.answers[0],'case.intents.'+exact.id);continue;}
   if(fact?.text){disclose(fact.intent,'anamnesis:'+fact.intent,fact.text,fact.source);continue;}
   if(/que (?:te |le )?pasa|que mas (?:sentis|siente|sientes)|otros? sintomas?|que (?:te |lo |la )?trajo|por que vin|motivo de consulta/.test(clause)){
    answers.push(note('interview:symptoms',profile.symptoms,'native.patient-profile.symptoms').answer);
   }
  }
  if(greeting&&!proxyHistory){
   if(!answers.length)answers.push(note('interview:symptoms',profile.symptoms,'native.patient-profile.symptoms').answer);
   answers[0]='Hola, doctor. '+answers[0];
  }
  if(companion&&!answers.length)answers.push('No sé.');
 }
 // Register and personality apply only to the outward utterance. Indirect
 // reports and impaired speech retain their own speaker and wording.
 const rawAnswer=lay([...new Set(answers)].join(' '));
 const personality=normalizePatientPersonality(p.personality);
 const directSpeech=!proxyHistory&&verbal>=4;
 const fluent=directSpeech&&verbal>=5&&rawAnswer;
 const protectedAnswer=sensitiveHistory||/alergia|urticaria|anafilaxia/i.test(rawAnswer);
 const canStyle=fluent&&!protectedAnswer;
 const prefix={anxious:'Estoy preocupado. ',reserved:'Bueno… ',talkative:'Le cuento, doctor. ',
  irritable:'Esto me tiene molesto. ',scared:'Tengo miedo. ',uncooperative:'No tengo muchas ganas de hablar. '}[personality];
 const facts=[...new Set(answers)].map((text,i)=>{
  const canonical=lay(text.replace(/^Hola, doctor\. /,'')),entry=disclosures.find(e=>e.answer===canonical);
  return {id:entry?.id??'interview:response:'+i,canonical,
   source:entry?.source??(companion?'native.history-detail-unavailable':verbal<4||verbal==null?'native.impaired-speech':'native.patient-observation'),
   ...speechContext.get(entry)};
 });
 let dialogue=null;
 let answer=rawAnswer;
 if(fluent&&p.behavior){
  const interaction=patientRelationship(context,cmd.actorId,p.behavior,raw),r=interaction.relationship;
  const topic=disclosures.some(e=>e.id==='interview:symptoms')?'reason':
   disclosures.some(e=>e.id==='onset')?'onset':disclosures[0]?.id??'observation';
  const limited=p.liveVitals.spo2<90||p.liveVitals.sys<80||p.liveVitals.rr>=32;
  if(!protectedAnswer&&!limited&&!p.treatments.length&&observed.trend==='unchanged')for(const extra of spontaneousHistory(c,p.behavior,r,topic,facts)){
   const domain=extra.id==='interview:associated'?'associated':null;
   const entry=note(extra.id,extra.canonical,extra.source,domain);facts.push({...extra,canonical:entry.answer,domain});
  }
  const composed=composePatientConversation(facts,{behavior:p.behavior,seed:p.variation?.seed??p.uid,
   relationship:r,topic,question:raw,interaction,sensitive:protectedAnswer,greeting,limited});
  answer=composed.answer;dialogue=composed.evidence;
 }
 if(answer&&!dialogue){
  const realized=facts.map(({domain,history,firstClauses,...fact})=>({...fact,...(directSpeech?speakPatientHistory(fact.canonical,{domain,history,firstClauses,source:fact.source}):
   {spoken:companion?companionWording(fact.canonical):fact.canonical,rules:[]})}));
  const lead=proxyHistory?'':
   (canStyle&&!p.behavior&&prefix?prefix:'')+(greeting&&verbal>=4?'Hola, doctor. ':'');
  answer=lead+realized.map(f=>f.spoken).join(' ');
  dialogue={facts:realized,remark:null,limited:true,styleApplied:false,prefix:lead};
 }
 const responseSource=proxyHistory?{kind:informant.kind,label:informant.label}:
  {kind:directSpeech?'patient':'observation'};
 const receipt={patientUid:p.uid,eventId:cmd.eventId,actorId:cmd.actorId,kind:cmd.intent.kind,id:cmd.intent.id,responseSource,
  source:'native.patient-dialogue',...(answer?{answer}:{}),...(dialogue?{dialogue}:{}),message:answer||'No entendí la pregunta. Podés preguntarme por el inicio, síntomas o antecedentes.'};
 return {status:answer?'executed':'rejected',patientUid:p.uid,eventId:cmd.eventId,
  ...(!answer?{reason:'unknown-question'}:{}),receipt};
}

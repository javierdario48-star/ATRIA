// Reproducible comparisons. Greetings, punctuation and emotional wrappers
// cannot earn substantive diversity. Medical content is never scored by length.
export const normalizeText=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const unavailableSource=source=>['native.history-detail-unavailable','native.symptom-unknown']
 .includes(String(source??'').replace(/^indirect-history:/,''));
const conversationalRemarks=new Set([
 'Ya se lo había contado; voy a repetirlo.','¿Necesita que lo diga de otra manera?',
 '¿Hay algo que no haya quedado claro?','¿Necesita que vuelva al principio?',
 'Voy a contarlo otra vez.','Le cuento de nuevo cómo fue.','Lo aclaro otra vez.',
 'Así entiendo para qué me pregunta.','Con esa explicación puedo seguirle mejor.',
 'Prefiero ir respondiendo de a poco.','Me cuesta hablar de esto; pregúnteme de a una cosa.',
 'Antes de seguir, quisiera saber para qué son estas preguntas.','¿Me cuenta por qué necesita saber estos detalles?',
 '¿Qué van a hacer ahora?','Me cuesta no pensar en lo que puede estar pasando.',
 'Necesito que me vaya explicando los pasos.','Necesito un momento para responderle.',
 'Puedo contestar, pero me cuesta si me apura.'
]);
export function stripSurface(text){
 return String(text).replace(/^(?:(?:Hola, doctor\.|Estoy preocupado\.|Bueno…|Le cuento, doctor\.|Esto me tiene molesto\.|Tengo miedo\.|No tengo muchas ganas de hablar\.|(?:Mire|Bueno|A ver|Le cuento|Doctor):)\s*)+/i,'')
  .replace(/\s*(?:¿Me explica qué puede ser\?|Estoy un poco preocupado\.|Gracias por escucharme\.)\s*$/i,'');
}
export function substantiveBody(row,{primaryOnly=false}={}){
 return normalizeText(row.rows.map(t=>t.evidence?t.evidence.facts?.filter(f=>
  !unavailableSource(f.source)&&
  String(t.answer??'').includes(f.spoken)&&(!primaryOnly||!f.spontaneous)).map(f=>f.spoken).join(' ')||'':stripSurface(t.answer)).join(' '));
}
export const expressiveInterview=row=>row.rows.some(t=>t.evidence&&t.evidence.styleApplied!==false&&!t.evidence.limited);
const shingles=text=>{const words=normalizeText(text).split(' '),set=new Set();for(let i=0;i<words.length-2;i++)set.add(words.slice(i,i+3).join(' '));return set;};
export function jaccard(a,b){let n=0;for(const x of a)if(b.has(x))n++;return a.size+b.size-n?n/(a.size+b.size-n):1;}
export function compareConversations(rows,options={}){
 const bodies=rows.map(row=>substantiveBody(row,options)),sets=bodies.map(shingles);let pairs=0,sum=0,near=0,exact=0;
 for(let i=0;i<rows.length;i++)for(let j=0;j<i;j++){
  if(rows[i].caseId!==rows[j].caseId||rows[i].clinicalInvariant!==rows[j].clinicalInvariant)continue;
  const score=jaccard(sets[i],sets[j]);pairs++;sum+=score;if(score>=.94)near++;if(bodies[i]===bodies[j])exact++;
 }
 return {pairs,meanTrigramJaccard:pairs?sum/pairs:null,nearIdenticalPairs:near,exactBodyPairs:exact,
  uniqueSubstantiveBodies:new Set(bodies).size};
}
// Independent semantic guard for the deliberately finite language vocabulary.
// Clause order may change; clinical tokens, negations and values may not.
export function clinicalMeaning(text){
 const clauses=String(text).split(/(?<=[.!?])\s+/).map(clause=>{
 let n=normalizeText(clause);
 for(const [re,to] of [
  [/\b(?:panza|barriga)\b/g,'belly'],[/\b(?:abdomen|vientre)\b/g,'abdomen'],
  [/\b(?:empezo|comenzo|arranco)\b/g,'start'],[/\bde (?:golpe|repente)\b/g,'sudden'],
  [/\bme (?:siento|encuentro)\b/g,'feel'],[/\b(?:deposiciones|evacuaciones)\b/g,'stools'],
  [/\b(?:por|al) dia\b/g,'daily'],[/\b(?:tengo|siento) nauseas\b/g,'nausea'],
  [/\bse me (?:corre|extiende)\b/g,'radiates'],[/\bno se me (?:pasa|quita)\b/g,'persists'],
  [/\bno (?:recuerdo|me acuerdo de)\b/g,'no recall'],[/\bno (?:tengo claro|se bien)\b/g,'unclear'],
  [/\bno puedo (?:precisar|decir con precision)\b/g,'imprecise'],
  [/\b(?:cuando camino|al caminar)\b/g,'walking'],[/\brespirar (?:hondo|profundamente)\b/g,'deepbreath'],
  [/\b(?:varias veces|en varias ocasiones)\b/g,'occasions'],[/\b(?:todos los dias|a diario)\b/g,'everyday'],
  [/\b(?:estoy muy cansad[oa]|siento mucho cansancio)\b/g,'verytired'],
  [/\b(?:estoy cansad[oa]|siento cansancio)\b/g,'tired'],
  [/\b(?:me duele|siento el dolor|tengo dolor en)\b/g,'pain']
 ])n=n.replace(re,to);
 n=n.replace(/^hace (.+?) que start\b/,'start hace $1');
 n=n.replace(/^desde que start no tengo nada de hambre$/,'no tengo nada de hambre desde que start')
  .replace(/^vomite una vez y nausea$/,'nausea y vomite una vez');
 return n;
 });
 // Sentence permutations are allowed; polarity and numbers stay attached to
 // their original propositions. A global word bag would miss reassignment.
 return clauses.sort().join(' | ');
}
// Only the documented direct-speech forms can count as equivalent. In
// particular, compare medication tense before folding accents (tomó ≠ tomo).
function patientHistoryMeaning(text){
 text=text.replace(/no sé exactamente cuándo empezaron estos latidos desparejos; podrían llevar más de (\d+) horas/gi,
  'duración de FA mayor de $1 h o incierta');
 const clauses=text.split(/(?<=[.!?;])\s+/).map(clause=>clause.toLowerCase().replace(/[.!?;]$/,'')
  .replace(/^no he tenido sangrados, no me caí recientemente ni me operaron$/,'sin hemorragia previa, caída reciente ni cirugía')
  .replace(/^hoy no tomé (.+)$/,'no $1 hoy')
  .replace(/^((?:aún )?(?:no |nunca )?)(?:tomó|tomé) /,'$1past use ')
  .replace(/^((?:aún )?(?:no |nunca )?)(?:recibió|recibí) /,'$1received ')
  .replace(/^((?:no |nunca )?)(?:suspendió|suspendí) (?:el )?/,'$1held ')
  .replace(/^(no )(?:usa|uso|toma|tomo) /,'$1')
  .replace(/^no (.+) y no tomé antibióticos antes$/,'no $1 ni antibióticos previos')
  .replace(/^no past use antibióticos antes$/,'no antibióticos previos')
  .replace(/^(?:(?:toma|tomo|usa|uso) |mi medicación habitual es )/,'')
  .replace(/^([^,]+), última dosis (.+)$/,'last dose of $1 at $2')
  .replace(/^la última dosis de (.+?) la tomé (.+)$/,'last dose of $1 at $2')
  .replace(/^(.+) y ([^, ]+) (?:de forma irregular|irregular)$/,'$1, y tomo $2 irregular')
  .replace(/^(.+?) y ([^, ]+), y tomo ([^, ]+) de forma irregular$/,'$1, $2, y tomo $3 irregular')
  .replace(/^no past use (antibióticos previos\b.*)$/,'no $1')
  .replace(/^niega (inhibidores pde5)$/,'no usé $1')
  .replace(/^(?:niega (sildenafil, vardenafil, tadalafil) o (avanafil) recientes|no past use (sildenafil, vardenafil, tadalafil) ni (avanafil) recientemente)$/,
   (_,a,b,c,d)=>'no recent use '+(a??c)+' ni '+(b??d))
  .replace(/^(?:fue llamado|me llamaron) por /,'called because ')
  .replace(/^(past use .+) por (?:su|mi) cuenta$/,'$1 por cuenta propia')
  .replace(/ (?:de forma irregular|tomad[oa] irregularmente|irregular)$/,' irregular')
  .replace(/ (?:de vez en cuando|ocasional)$/,' ocasional')
  .replace(/^(?:niega|no (?:reconoce|conoce|conozco|refiere|se conocen)) (alergias?\b.*)$/,'no known $1')
  .replace(/^(?:niega|no tuve) (reacción alérgica\b.*)$/,'no reaction $1')
  .replace(/^(?:no tengo|sin) (alergias?\b.*)$/,'no $1')
  .replace(/^(?:sin antecedentes?|no tengo antecedentes) de (?=trombocitopenia)/,'no antecedente de ')
  .replace(/^no tengo antecedentes de /,'no ')
  .replace(/^(?:tengo|siento) (?=hipertensión|diabetes|dislipidemia|miocardiopatía|fibrilación|inmunosupresión|sudor|náuseas|sensación de falta de aire|falta de aire|fatiga|escalofríos|mareo|ortopnea|fotofobia|dolor de cuello)/,'')
  .replace(/^tengo un problema (leve|moderad[oa]|grave) en mi propia válvula (aórtica|mitral|tricuspídea|pulmonar)(?: y me hicieron un procedimiento en las vías urinarias hace (\d+ (?:días?|semanas?|meses?)))?$/,
   (_,severity,valve,interval)=>'valvulopatía '+valve+' nativa '+severity.replace(/o$/,'a')+(interval?' y procedimiento urinario hace '+interval:''))
  .replace(/^no tengo una válvula artificial ni ningún dispositivo dentro del corazón$/,'no prótesis valvular ni dispositivo intracardíaco')
  .replace(/\bme hicieron varias cirugías recientes\b/,'múltiples cirugías recientes')
  .replace(/, y ya había recibido (antibióticos .+)$/,', con exposición previa a $1')
  .replace(/^no tuve (dolor máximo instantáneo hacia espalda, síncope) ni (déficit focal)$/,'niega $1 o $2')
  .replace(/^(?:no he tenido|no tuve|no tengo) ((?:fiebre|síncope|cefalea|convulsión|dolor)\b.*)$/,'no $1')
  .replace(/^no me operaron recientemente$/,'no cirugía reciente')
  .replace(/^no tengo (sangrado activo|hemorragia activa), no me operaron recientemente ni (?:tengo|tuve) (.+)$/,
   (_,bleeding,prior)=>'no '+bleeding+', cirugía reciente '+(prior.endsWith(' previa')?'o':'ni')+' '+prior)
  .replace(/^sin /,'no '));
 return clinicalMeaning(clauses.join('. '));
}
export function interviewQuality(row){
 const failures=[],remarks=new Map();let spontaneous=0,facts=0,realizations=0,unavailable=0;
 for(const [i,t] of row.rows.entries()){
  const e=t.evidence;
  for(const f of e?.facts??[]){
   const delivered=!!f.spoken&&String(t.answer??'').includes(f.spoken),unknown=unavailableSource(f.source);
   if(delivered){if(unknown)unavailable++;else facts++;if(f.spontaneous&&!unknown)spontaneous++;}
   else failures.push('lost-spoken-fact:'+i+':'+f.id);
   // Numeric, dose and named entities must survive the bounded language rules.
   const nums=x=>(x.match(/\d+(?:[.,]\d+)?/g)||[]).sort().join('|');
   if(nums(f.canonical)!==nums(f.spoken))failures.push('changed-number:'+i+':'+f.id);
   const meaning=f.rules?.includes('patient-voice')?patientHistoryMeaning:clinicalMeaning;
   // Removing a redundant authored witness label changes no proposition.
   const canonical=String(f.canonical??'');
   const indirect=String(f.source??'').startsWith('indirect-history:');
   const withoutLabel=canonical.replace(/^Familiar(?: acompañante)?:\s*/i,'');
   const equivalent=meaning(canonical)===meaning(f.spoken)||
    (indirect&&withoutLabel!==canonical&&meaning(withoutLabel)===meaning(f.spoken));
   if(!equivalent)failures.push('changed-clinical-content:'+i+':'+f.id);
   if(delivered&&!unknown&&normalizeText(f.canonical)!==normalizeText(f.spoken))realizations++;
  }
  if(e?.remark){
   if(!conversationalRemarks.has(e.remark))failures.push('non-conversational-remark:'+i);
   const n=normalizeText(e.remark);remarks.set(n,(remarks.get(n)||0)+1);
  }
  if(e?.facts?.length){
   const declared=[...e.facts.map(f=>f.spoken),...(e.remark?[e.remark]:[])].join(' ');
   const actual=t.answer.replace(/^Hola, doctor\. /,'').replace(/^\(Responde con pausas\.\) /,'');
   if(actual!==declared&&t.answer!==String(e.prefix??'')+declared)failures.push('untracked-answer-content:'+i);
  }
  else if(t.status==='executed')failures.push('missing-clinical-evidence:'+i);
  if(/(?:doctor|mire|bueno)[:.]\s*(?:doctor|mire|bueno)[:.]/i.test(t.answer))failures.push('stacked-marker:'+i);
  if(/\b(?:en en|que que|de de|el el)\b/i.test(t.answer))failures.push('doubled-grammar:'+i);
  if(/en la abajo|en el debajo|(?:comenzó|arrancó) doliendo/i.test(t.answer))failures.push('artificial-grammar:'+i);
 }
 const repeatedRemarks=[...remarks.values()].filter(n=>n>1).reduce((a,n)=>a+n-1,0);
 if(repeatedRemarks)failures.push('repeated-emotional-phrase');
 return {failures,facts,unavailable,spontaneous,realizations,emotionalRemarks:[...remarks.values()].reduce((a,n)=>a+n,0),repeatedRemarks};
}

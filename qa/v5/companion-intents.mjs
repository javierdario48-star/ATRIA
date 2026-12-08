// Local conversation rules. No hidden diagnosis, case policy or clinical engine.
export const companions=Object.freeze([
 Object.freeze({name:'Dr. Martín (bot)',alias:'martin',role:'monitor',greeting:'Hola, soy Martín. Si hacemos guardia juntos puedo ocuparme del monitor y las reevaluaciones.'}),
 Object.freeze({name:'Dra. Lucía (bot)',alias:'lucia',role:'history',greeting:'¡Hola! Soy Lucía. Me sumo a la guardia y puedo tomar la historia o pedir estudios.'})
]);
export const normal=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function intent(text,bot){
 const raw=String(text??'').trim(),n=normal(raw);
 if(!new RegExp('\\b'+bot.alias+'\\b').test(n))return null;
 const body=raw.replace(/^(?:dr\.?|dra\.?)?\s*(?:Mart[ií]n|Luc[ií]a)(?:\s*\(bot\))?\s*[,!:;-]?\s*/i,'').trim(),v=normal(body);
 if(/^(?:espera|espera un momento|no hagas nada|quedate|detente|para)\b/.test(v))return {kind:'hold'};
 if(/^(?:segui|continua|retoma|ayudame)\b/.test(v))return {kind:'resume'};
 if(/^(?:hola|buenas|gracias|dale|perfecto)\b/.test(v))return {kind:'social'};
 if(/^(?:conecta(?:r)?|pone(?:r)?|coloca(?:r)?)?\s*(?:el\s+)?monitor\b/.test(v))return {kind:'clinical',command:'/monitor conectar',label:'conectar el monitor'};
 if(/^(?:toma(?:r)?|medi(?:r)?|controla(?:r)?)?\s*(?:los\s+)?signos(?: vitales)?\b/.test(v))return {kind:'clinical',command:'/signos',label:'medir los signos'};
 if(/^reevalua(?:r)?\b/.test(v))return {kind:'clinical',command:'/reevaluar',label:'reevaluar al paciente'};
 const question=body.match(/^(?:pregunt[aá](?:le)?|interroga)\s*[:,-]?\s+(.{2,160})$/i);
 if(question)return {kind:'clinical',command:question[1].endsWith('?')?question[1]:'¿'+question[1].replace(/^¿/,'')+'?',label:'preguntar al paciente'};
 const study=body.match(/^(?:ped[ií]|solicit[aá]|pide)\s+(?:un |una |el |la )?(.{2,90})$/i);
 if(study)return {kind:'study',query:study[1],label:'buscar '+study[1]};
 const close=v.match(/^(?:cerra(?:r)?|deriva(?:r)?)\s+(?:el caso\s+)?(?:a\s+)?(alta|observacion|sala|uti|quirofano|procedimiento)$/);
 if(close)return {kind:'clinical',command:'/disposicion '+close[1],label:'solicitar destino '+close[1]};
 // Explicit simulated nurse order, not a diagnosis or dosing recommendation.
 if(/^enfermer[ao]\b/i.test(body)&&body.length<=180)return {kind:'clinical',command:body,label:'transmitir tu orden a Enfermería'};
 return {kind:'clarify'};
}
export function socialReply(bot,text){
 return /gracias/i.test(text)?(bot.role==='monitor'?'De nada, seguimos.':'¡De nada! Avisame si necesitás algo más.'):(bot.role==='monitor'?'Acá estoy. ¿Qué querés que haga?':'¡Dale! Decime qué tarea me toca.');
}

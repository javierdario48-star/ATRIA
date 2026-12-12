// Authored dialogue, opening and mentor data transcribed from R10U.
// No clinical decisions, study results or treatments are implemented here.
const speech={
 'CARD-01':{
 onset:'Hace 70 minutos, estando en reposo, empecé a sentir una presión muy fuerte en el pecho. Se me corre al brazo izquierdo y a la mandíbula; no se me pasa aunque descanse.',
 symptoms:'Estoy transpirando frío, tengo náuseas y me falta el aire. No me desmayé ni sentí un dolor súbito que se fuera a la espalda, ni perdí fuerza.',
 pmh:'Tengo hipertensión, colesterol alto y diabetes tipo 2. No tuve un ACV ni sangrado digestivo, y no conozco problemas de riñón.',
 meds:'Tomo losartán y metformina. No tomo anticoagulantes ni antiagregantes. No tomé sildenafil, vardenafil, tadalafil ni avanafil recientemente.',
 allergies:'No conozco alergias a medicamentos, aspirina ni contraste.',
 risk:'Fumo, llevo unos 25 paquetes-año. Mi padre tuvo un infarto antes de los 60 años.',
 bleeding:'No estoy sangrando, no me operaron hace poco y nunca tuve una hemorragia dentro del cráneo.'},
 'CARD-03':{
 onset:'Hace dos días que me cuesta cada vez más respirar, y hace unas dos horas empeoré de golpe. Duermo sentado porque me falta el aire y esta semana subí tres kilos.',
 symptoms:'Me falta el aire al acostarme, me despierto de noche ahogado y se me hincharon los tobillos. No tengo fiebre, flema con pus ni dolor de pecho ahora.',
 pmh:'Tengo una enfermedad del corazón por la presión alta. Me dijeron que la fuerza de bombeo es del 35%. Ya estuve internado por acumulación de líquido. Nunca me dijeron que tuviera estrechamiento de la válvula aórtica.',
 meds:'Tomo furosemida de 20 mg al día, enalapril y carvedilol. Dejé de tomar la furosemida hace tres días. No tomé inhibidores PDE5.',
 allergies:'No conozco alergias a medicamentos.',
 risk:'Comí bastante sal y dejé de tomar el diurético. No estuve inmovilizado ni tuve trombosis antes.'},
 'CARD-08':{
 onset:'Hace 45 minutos sentí de golpe un dolor fortísimo en el pecho, que se me fue entre los omóplatos. Desde el primer segundo fue intenso, nunca me había pasado algo así.',
 symptoms:'Estoy mareado y transpirando. No venía teniendo dolor de pecho al hacer esfuerzo. No tuve golpes, no consumí cocaína ni me desmayé.',
 pmh:'Tengo la presión alta mal controlada y me dijeron que la aorta ascendente está dilatada. No me habían diagnosticado una insuficiencia aórtica grave.',
 meds:'Tomo losartán, pero no todos los días. No tomo anticoagulantes ni antiagregantes.',
 allergies:'No conozco alergias a medicamentos ni contraste.',
 risk:'Tengo hipertensión y me habían dicho que tengo un aneurisma en la aorta ascendente.'}
};
const variants={
 'VARIX-001':[['Vomité mucha sangre y estoy muy mareado.','Me salió sangre roja al vomitar y ahora me siento débil.','Doctor, estoy mareado después de vomitar sangre.'],['anxious','scared','calm','reserved'],'Tengo cirrosis; no puedo precisar todas mis internaciones anteriores.'],
 'RESP-01':[['Tengo fiebre y me duele un costado al toser.','Llevo unos días con fiebre y tos; me duele al respirar profundo.','Estoy con tos y fiebre, y me molesta el costado derecho.'],['calm','talkative','anxious','reserved'],'Nunca me internaron por una infección.'],
 'RESP-03':[['Me falta el aire y los inhaladores ya no me alcanzan. Me cambió la flema.','Estos días estoy respirando peor y tengo más flema.','La flema se puso verde y me cuesta respirar más que de costumbre.'],['reserved','anxious','irritable','calm'],'Estuve internado hace dos años y me pusieron una máscara de ventilación.'],
 'RESP-04':[['Me cuesta mucho respirar y siento el pecho apretado.','No consigo respirar bien. Tengo el pecho muy cerrado.','Me falta mucho el aire y siento opresión en el pecho.'],['scared','anxious','reserved','calm'],'Una vez estuve en terapia intensiva por asma, sin intubación.'],
 'RESP-05':[['Me empezó a faltar el aire de golpe y me duele al respirar.','De repente me faltó el aire y me duele el pecho cuando respiro.','Me cuesta respirar; empezó de golpe, junto con un dolor al inspirar.'],['anxious','scared','calm','talkative'],null],
 'RESP-07':[['Me dio un dolor fuerte en el pecho y me falta el aire.','De golpe me empezó a doler el pecho y no puedo respirar bien.','Tengo mucho dolor de pecho y me cuesta respirar.'],['scared','anxious','reserved','calm'],null],
 'CARD-01':[['Tengo una presión muy fuerte en el pecho.','Siento como un peso que me aprieta el pecho.','Me empezó una opresión muy intensa en el pecho.'],['anxious','reserved','scared','calm'],null],
 'CARD-03':[['Me falta el aire, sobre todo al acostarme.','Me cuesta respirar cuando me acuesto.','Estoy muy ahogado y al acostarme empeora.'],['anxious','reserved','calm','irritable'],'Ya estuve internado por congestión.'],
 'CARD-08':[['Me empezó un dolor muy fuerte de golpe y se me fue a la espalda.','Sentí un dolor repentino e intenso en el pecho y la espalda.','De un momento a otro me agarró un dolor muy fuerte que pasó a la espalda.'],['scared','anxious','reserved','calm'],null],
 'NEUR-01':[['Hace poco hablaba normalmente y de golpe no pudo hablar bien ni mover el brazo derecho.','Estaba hablando bien y de repente le costó hablar y mover el brazo derecho.','Lo vi cuando empezó: no podía decir bien las palabras ni mover el brazo derecho.'],['calm','anxious','reserved','scared'],null]
};
const directed={
 'VARIX-001':{bleeding:'Pregunta por cantidad y aspecto del vómito, deposiciones negras y síntomas de hipoperfusión.',cirrhosis:'Pregunta por cirrosis conocida, ascitis, episodios previos de sangrado y tratamiento endoscópico previo.',meds:'Pregunta por anticoagulantes y medicación habitual.'},
 'RESP-01':{onset:'Pregunta desde cuándo tiene fiebre y tos, y cuándo comenzó la expectoración o el dolor al respirar.',support:'Pregunta si puede comer, obtener la medicación y volver a control.',pmh:'Pregunta por enfermedades cardíacas, pulmonares, renales y diabetes.'},
 'RESP-03':{baseline:'Pregunta cómo respiraba habitualmente, si usaba oxígeno domiciliario y qué puede hacer hoy.',meds:'Pregunta qué inhaladores usa habitualmente y cuáles utilizó durante esta crisis.',onset:'Pregunta por duración, aumento de disnea y cambios en cantidad o color de esputo.'},
 'RESP-04':{response:'Pregunta qué medicación de rescate usó y si mejoró tras administrarla.',pmh:'Pregunta por crisis previas, internaciones en UTI e intubaciones.',meds:'Pregunta por tratamiento controlador, inhalador de rescate y dosis recientes.'},
 'RESP-05':{risk:'Pregunta por inmovilización, cirugía reciente, cáncer y trombosis previa; explora síntomas de TVP.',bleeding:'Pregunta por sangrado actual o antecedentes hemorrágicos que cambien la seguridad de anticoagular.',onset:'Pregunta por inicio brusco o gradual y relación del dolor con la respiración.'},
 'RESP-07':{onset:'Pregunta por inicio brusco del dolor y disnea, sin retrasar el tratamiento urgente.',pmh:'Pregunta por neumotórax previo, traumatismo reciente y enfermedad pulmonar.'},
 'CARD-01':{onset:'Pregunta cuándo empezó la opresión, si es continua y cuánto tiempo lleva con síntomas.',meds:'Pregunta por medicación habitual y reciente, antiagregantes, anticoagulantes y fármacos que condicionen nitratos.',bleeding:'Pregunta por sangrado activo o reciente y antecedentes hemorrágicos relevantes.'},
 'CARD-03':{onset:'Pregunta cuándo aumentó la disnea, si empeora al acostarse y si apareció edema.',pmh:'Pregunta por insuficiencia cardíaca previa, FEVI conocida e internaciones por congestión.',meds:'Pregunta por diuréticos, antihipertensivos, adherencia y cambios recientes.'},
 'CARD-08':{onset:'Pregunta si el dolor fue máximo al inicio, cuándo comenzó y si se irradia a espalda.',pmh:'Pregunta por hipertensión, enfermedad aórtica y antecedentes cardiovasculares.',meds:'Pregunta por antihipertensivos y medicación antitrombótica habitual.'},
 'NEUR-01':{onset:'Pregunta la última vez que fue visto sin déficit y si alguien presenció el inicio.',meds:'Pregunta por anticoagulantes, antiagregantes, última dosis y medicación habitual.',risk:'Pregunta por independencia funcional previa, sangrado activo, cirugía mayor reciente y punción arterial no compresible. No presupongas las respuestas.'}
};
const surgical={
 'RESP-03':{'catarata-remota':'Me operaron una catarata hace ocho años. No puedo precisar otras cirugías.'},
 'CARD-01':{'catarata-remota':'Me operaron una catarata hace siete años. No puedo precisar otras operaciones.'},
 'RESP-05':{'fractura-antigua':'No tuve cirugía reciente. No puedo precisar otras operaciones.','colico-renal-remoto':'No tuve cirugía reciente. No puedo precisar otras operaciones.'},
 'NEUR-01':{'catarata-operada':'Me operaron una catarata hace seis años. No hubo cirugía reciente.','esguince-remoto':'No tuve cirugía intracraneal reciente; no puedo precisar otras operaciones.'}
};
export function applyR10UDialogue(c){
 const row=variants[c.id];if(!row)throw Error('Missing R10U dialogue: '+c.id);
 const voice=speech[c.id];
 const bg=c.variation.backgroundHistory.map(b=>({...b,history:{...b.history,...(row[2]?{hospitalizations:row[2]}:{}),...(surgical[c.id]?.[b.id]?{surgeries:surgical[c.id][b.id]}:{})}}));
 const intents=c.intents.map(i=>voice?.[i.id]?{...i,answers:[voice[i.id]]}:i).map(i=>c.id==='NEUR-01'&&i.id==='risk'?{...i,keys:['factores de riesgo','riesgos','contraindicaciones','sangrado activo','cirugia mayor','cirugia reciente','operacion reciente','puncion arterial','independencia funcional','independiente','estado funcional previo','mrs basal','antes hacia todo por su cuenta']}:i);
 return {...c,...(voice?{history:{...c.history,...voice}}:{}),intents,variation:{...c.variation,openings:[...row[0]],personalities:[...row[1]],backgroundHistory:bg},mentorHistory:{...directed[c.id]}};
}

// Authored R10U admission variants. Source: original R10U HTML (SHA-256
// 372f67773c3918f2edec7f89e322189c424989858d92c7426c03cdbf363582a1).
const diagnosis=['iam con elevacion del st','sindrome coronario agudo con elevacion del st','infarto agudo de miocardio','iamcest','stemi'];
const territory=(name)=>[...diagnosis,'iamcest '+name,'stemi '+name,'infarto agudo de miocardio '+name,'iam '+name];
const graph=name=>({encounter:'IAM '+name,results:'ECG '+name+' y estudios adquiridos',E0:'Isquemia '+name+' por oclusión coronaria aguda'});
export const R10U_PROFILES={
 'RESP-05':{profiles:[{id:'baseline',weight:1,patch:{}},{id:'stable-hypoxemic',weight:1,patch:{
  vitals:{bp:'124/78',hr:112,rr:28,spo2:89},
  examFindings:{appearance:'Alerta, disneico, con presión arterial conservada.',inspection:'Taquipnea sin asimetría torácica.'},
  exam:'Paciente alerta, disneico, con taquipnea y presión arterial conservada. Sin asimetría torácica; pantorrilla izquierda dolorosa.',
  studies:{
   g_v2_routine_resp_05_abg:{result:'Aire ambiente: pH 7,46, PaCO2 31 mmHg, PaO2 58 mmHg, HCO3 21 mmol/L.'},
   g_v2_routine_resp_05_gas_lactate:{result:'Aire ambiente: pH 7,46, PaCO2 31 mmHg, PaO2 58 mmHg, HCO3 21 mmol/L. Lactato 1,4 mmol/L.'}
  }}}]},
 'CARD-01':{catalog:{title:'IAM por oclusión coronaria aguda',visual:{
  g_card01_ecg_right:'stemi-right-negative',g_card01_ecg_posterior:'stemi-posterior-negative'
 },relevant:['g_card01_ecg_right','g_card01_ecg_posterior']},
 profiles:[
  {id:'anterior',weight:1,patch:{title:'IAM con elevación del ST anterior',dx:territory('anterior'),
   studies:{g_card01_ecg:{result:'Elevación ST en V2–V5 (3 mm) e I (1,5 mm), con descenso recíproco inferior. IAM anterior.'}},graphLabels:graph('anterior')}},
  {id:'inferior',weight:1,patch:{title:'IAM con elevación del ST inferior',dx:territory('inferior'),
   studies:{g_card01_ecg:{result:'Elevación ST en II, III y aVF, con descenso recíproco en I/aVL. IAM inferior; obtener V3R y V4R para valorar compromiso derecho.'},g_card01_echo:{result:'Hipocinesia inferior, FEVI estimada 40%, función ventricular derecha conservada, sin derrame pericárdico ni insuficiencia mitral aguda. No retrasa hemodinamia.'}},
   visual:{g_card01_ecg:'stemi-inferior'},graphLabels:graph('inferior')}},
  {id:'posterior',weight:1,patch:{title:'IAM posterior por oclusión coronaria aguda',dx:[...territory('posterior'),'oclusion coronaria posterior','infarto posterior'],
   studies:{g_card01_ecg:{result:'Descenso del ST en V1–V3 con ondas R relativamente prominentes y T positivas, sugestivo de oclusión coronaria posterior. Registrar V7–V9 sin retrasar activación de Hemodinamia.'},
    g_card01_ecg_posterior:{result:'Elevación ST de aproximadamente 1,2–1,5 mm en V7–V9, concordante con oclusión coronaria posterior aguda.'},
    g_card01_echo:{result:'Hipocinesia inferolateral basal, FEVI estimada 40%, función ventricular derecha conservada, sin derrame pericárdico ni insuficiencia mitral aguda. No retrasa hemodinamia.'}},
   visual:{g_card01_ecg:'stemi-posterior',g_card01_ecg_posterior:'stemi-posterior-positive'},graphLabels:graph('posterior')}}
 ]}}

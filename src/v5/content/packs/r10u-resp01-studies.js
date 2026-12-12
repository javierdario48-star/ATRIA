// Exact synthetic RESP-01 laboratory values from R10U, SHA-256
// 372f67773c3918f2edec7f89e322189c424989858d92c7426c03cdbf363582a1.
// These are authored simulation specimens, not generic reference ranges.
const root='g_v2_routine_resp_01_';
const part='g_r9_resp_01_';
const row=(id,label,aliases,result,delay,protocolKey,extra={})=>({id,label,aliases,result,delay,type:'lab',protocolKey,v2ProtocolContext:true,repeatable:true,...extra});
export const resp01R10UStudies=Object.freeze({
 overrides:{
  g_resp01_cxr:{protocolKey:'cxr',v2ProtocolContext:true,repeatable:true,dynamic:'chest-baseline',chestAcquisition:{kind:'baseline',episodes:[]}},
  g_resp01_cbc:{protocolKey:'cbc',v2ProtocolContext:true,repeatable:true,aliases:['hemograma','hemograma completo'],result:'Hemoglobina 13,1 g/dL; hematocrito 39%; VCM 89 fL; leucocitos 12.800/µL; neutrófilos 80% (10.240/µL); plaquetas 245.000/µL.'},
  g_resp01_renal:{v2ProtocolContext:true,routinePanelKey:'g_resp01_renal',aliases:['urea, creatinina e ionograma','función renal e ionograma','perfil renal e ionograma']},
  g_resp01_v2_gas:{protocolKey:'abg',v2ProtocolContext:true},
  g_resp01_v2_lactate:{protocolKey:'lactate',v2ProtocolContext:true}
 },
 additions:[
  row('creatinina','Creatinina sérica',['creatinina','creatininemia'],'Creatinina 0,8 mg/dL.',8,'creatinine',{exactComponent:true}),
  row('urea','Urea sanguínea',['urea','uremia'],'Urea 28 mg/dL.',8,'urea',{exactComponent:true}),
  row('potasio','Potasio sérico',['potasio','kalemia','potasemia'],'Potasio 4 mmol/L.',8,'potassium',{exactComponent:true}),
  row(part+'hemoglobina','Hemoglobina',['hemoglobina','hb'],'Hemoglobina 13,1 g/dL.',8,'hb',{exactComponent:true,componentId:'hemoglobina',parentStudyId:'g_resp01_cbc'}),
  row(part+'plaquetas','Recuento de plaquetas',['plaquetas','recuento plaquetario'],'Plaquetas 245.000/µL.',8,'platelets',{exactComponent:true,componentId:'plaquetas',parentStudyId:'g_resp01_cbc'}),
  row(part+'leucocitos','Recuento de leucocitos',['leucocitos','recuento leucocitario'],'Leucocitos 12.800/µL.',8,'wbc',{exactComponent:true,componentId:'leucocitos',parentStudyId:'g_resp01_cbc'}),
  row(part+'sodio','Sodio sérico',['sodio','natremia'],'Sodio 138 mmol/L.',8,'sodium',{exactComponent:true,componentId:'sodio',parentStudyId:'g_resp01_renal'}),
  row(part+'renal','Función renal',['función renal','perfil renal','urea y creatinina','urea creatinina'],'Urea 28 mg/dL; creatinina 0,8 mg/dL.',8,'renal',{exactComponent:true,componentId:'renal',parentStudyId:'g_resp01_renal'}),
  row(part+'ionograma','Ionograma',['ionograma','electrolitos','electrolitos séricos'],'Sodio 138 mmol/L; potasio 4 mmol/L; magnesio 2 mg/dL.',8,'electrolytes',{exactComponent:true,componentId:'ionograma',parentStudyId:'g_resp01_renal'}),
  row(root+'neutrophils','Recuento de neutrófilos',['neutrófilos'],'Neutrófilos 80% (10.240/µL).',35,'neutrophils'),
  row(root+'magnesium','Magnesio sérico',['magnesio','magnesemia'],'Magnesio 2 mg/dL.',35,'magnesium'),
  row(root+'inr','INR',['inr','razón internacional normalizada'],'INR 1.',35,'inr'),
  row(root+'aptt','TTPa',['ttpa','aptt','tiempo de tromboplastina parcial activada'],'TTPa 29 s.',35,'aptt'),
  row(root+'coag','Coagulograma',['coagulograma','coagulograma urgente','coagulación','perfil de coagulación'],'INR 1; TTPa 29 s.',35,'coag'),
  {id:root+'gas_lactate',label:'Gasometría arterial + lactato',aliases:['gasometría arterial + lactato','gasometría y lactato','gases arteriales y lactato'],type:'lab',delay:12,result:'Aire ambiente: pH 7,41, PaCO2 36 mmHg, PaO2 84 mmHg, HCO3 23 mmol/l. Lactato 1,2 mmol/L.',v2ProtocolContext:true,repeatable:true,dynamic:true,routinePanelKey:'gas_lactate'},
  {id:'ldh',label:'LDH sérica',aliases:['ldh','lactato deshidrogenasa','ldh sérica'],type:'lab',delay:35,result:'LDH 235 U/L. Valor basal simulado; interpretar según el contexto clínico.',v2ProtocolContext:true}
 ],
 groups:{g_resp01_renal:[part+'renal',part+'ionograma'],[root+'gas_lactate']:['g_resp01_v2_gas','g_resp01_v2_lactate']},
 gasPanel:{id:root+'gas_lactate',abg:'g_resp01_v2_gas',lactate:'g_resp01_v2_lactate'},
 legacyEquivalences:{hemograma:'g_resp01_cbc',renal:part+'renal',ionograma:part+'ionograma',sodio:part+'sodio',magnesio:root+'magnesium',inr:root+'inr',coagulograma:root+'coag',lactato:'g_resp01_v2_lactate'}
});

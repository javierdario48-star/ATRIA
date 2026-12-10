// Case-authored basal educational profiles. Never borrow a foreign case's result.
// These are supplemental reference samples, not dynamic follow-up or closure evidence.
// Preserve exact authored values where the native panel documents them.
const profiles=Object.freeze({
 'RESP-01':{cbc:'Leucocitos 12.800/µL con neutrofilia; Hb 13,1 g/dL; plaquetas normales.',urea:28,cr:.8,na:138,k:4,glu:105,ldh:240},
 'RESP-03':{cbc:'Leucocitos 13.600/µL; Hb 14,8 g/dL; plaquetas 245.000/µL.',urea:32,cr:.9,na:139,k:3.8,glu:118,ldh:225},
 'RESP-04':{cbc:'Leucocitos 9.800/µL; Hb 13,8 g/dL; plaquetas 260.000/µL.',urea:24,cr:.8,na:139,k:3.5,mg:1.8,glu:112,ldh:205},
 'RESP-05':{cbc:'Hb 13,5 g/dL; plaquetas 238.000/µL; leucocitos 10.200/µL.',urea:26,cr:.8,na:140,k:4.1,glu:110,ldh:265},
 'RESP-07':{cbc:'Hb 14,2 g/dL; leucocitos 11.400/µL; plaquetas 240.000/µL.',urea:28,cr:1.0,na:138,k:4.2,glu:145,ldh:290},
 'CARD-01':{cbc:'Hb 14,1 g/dL; plaquetas 238.000/µL; leucocitos 11.300/µL.',urea:29,cr:.9,na:139,k:4.1,mg:2,glu:148,ldh:230},
 'CARD-03':{cbc:'Hb 13,6 g/dL; leucocitos 10.400/µL; plaquetas 232.000/µL.',urea:39,cr:1.1,na:138,k:4.2,glu:128,ldh:245},
 'CARD-08':{cbc:'Hb 13,0 g/dL; plaquetas 240.000/µL; leucocitos 11.500/µL.',urea:30,cr:1.0,na:139,k:4.1,glu:132,ldh:260},
 'NEUR-01':{cbc:'Plaquetas 224.000/µL; Hb 13,9 g/dL; leucocitos 8.900/µL.',urea:28,cr:.9,na:139,k:4.0,glu:114,ldh:210},
 'VARIX-001':{cbc:'Hb 7,2 g/dL; plaquetas 78.000/µL; leucocitos 9.600/µL.',urea:58,cr:1.2,na:133,k:4.0,glu:108,ldh:255}
});
const defs=[
 {id:'hemograma',label:'Hemograma',aliases:['hemograma','hemograma completo'],type:'lab',gameHours:35/60},
 {id:'bioquimica',label:'Bioquímica básica',aliases:['bioquimica','bioquimica basica','perfil bioquimico','quimica sanguinea'],type:'lab',gameHours:45/60},
 {id:'ldh',label:'LDH sérica',aliases:['ldh','ldh serica','lactato deshidrogenasa','deshidrogenasa lactica'],type:'lab',gameHours:1},
 {id:'renal',label:'Función renal',aliases:['funcion renal','urea y creatinina'],type:'lab',gameHours:45/60},
 {id:'ionograma',label:'Ionograma',aliases:['ionograma','electrolitos'],type:'lab',gameHours:30/60}
];
export function v2SupplementalCatalog(catalog,cases){
 if(!cases.some(c=>c.clinicalRevision==='v2-candidate'))return catalog;
 const known=new Set(catalog.map(s=>s.id));
 return [...catalog,...defs.filter(s=>!known.has(s.id))];
}
const num=n=>String(n).replace('.',',');
export function v2SupplementalResult(c,id){
 if(c.clinicalRevision!=='v2-candidate')return null;
 const p=profiles[c.id];if(!p)return null;
 const renal='Urea '+num(p.urea)+' mg/dL; creatinina '+num(p.cr)+' mg/dL.',
 ion='Na '+num(p.na)+' mmol/L; K '+num(p.k)+' mmol/L.'+(p.mg?' Mg '+num(p.mg)+' mg/dL.':''),
 glucose='Glucemia '+num(p.glu)+' mg/dL.';
 const reports={hemograma:p.cbc,bioquimica:renal+' '+ion+' '+glucose,renal,ionograma:ion,
  glucemia:glucose,creatinina:'Creatinina '+num(p.cr)+' mg/dL.',urea:'Urea '+num(p.urea)+' mg/dL.',
  sodio:'Na '+num(p.na)+' mmol/L.',potasio:'K '+num(p.k)+' mmol/L.',
  ldh:'LDH sérica '+num(p.ldh)+' U/L; hallazgo inespecífico.'};
 return Object.hasOwn(reports,id)?reports[id]+' Perfil basal simulado; sin cinética seriada modelada.':null;
}

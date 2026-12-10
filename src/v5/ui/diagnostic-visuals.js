// Educational 12-lead paper, static at acquisition; no monitor state mutation.
const leads=['I','aVR','V1','V4','II','aVL','V2','V5','III','aVF','V3','V6'];
const amp={I:.9,II:1.1,III:.45,aVR:-.85,aVL:.45,aVF:.75,V1:-.55,V2:.35,V3:.8,V4:1.2,V5:1.25,V6:.95};
const anterior={V2:.3,V3:.3,V4:.3,V5:.3,I:.15,aVL:.15,III:-.10,aVF:-.10};
const g=(x,c,w)=>Math.exp(-.5*((x-c)/w)**2);
const sigmoid=x=>1/(1+Math.exp(-x));
export function diagnosticEcgSvg(v){
 if(v?.kind!=='ecg'||!['sinus','stemi-anterior'].includes(v.pattern)||!Number.isFinite(v.hr)||v.hr<35||v.hr>180)return '';
 const cycle=60/v.hr,scale=25,gain=10;
 const beat=(t,lead)=>{
  const phase=((t+.16)%cycle+cycle)%cycle,r=amp[lead],qrs=Math.min(.17,cycle*.38),tw=Math.min(.32,cycle*.65);
  const p=.12*(lead==='aVR'?-1:lead==='V1'?.45:1)*g(phase,qrs-.105,.025);
  const q=-.13*Math.abs(r)*g(phase,qrs-.018,.008),R=r*g(phase,qrs,.012),S=-.23*Math.abs(r)*g(phase,qrs+.026,.012);
  const st=v.pattern==='stemi-anterior'?(anterior[lead]||0):0;
  return p+q+R+S+.23*r*g(phase,tw,.055)+st*(sigmoid((phase-qrs-.045)/.008)-sigmoid((phase-tw-.075)/.015));
 };
 const trace=(lead,start,duration,x,y)=>{
  let path='';for(let i=0;i<=duration*250;i++){const t=i/250;path+=(i?'L':'M')+(x+t*scale).toFixed(2)+' '+(y-beat(start+t,lead)*gain).toFixed(2)+' ';}
  return '<path data-lead="'+lead+'" d="'+path+'" fill="none" stroke="#222" stroke-width=".25" stroke-linejoin="round"/>';
 };
 let grid='';for(let x=0;x<=260;x++)grid+='<path d="M'+x+' 0V130" stroke="'+(x%5?'#f3d4d4':'#e7a1a1')+'" stroke-width="'+(x%5?.08:.15)+'"/>';
 for(let y=0;y<=130;y++)grid+='<path d="M0 '+y+'H260" stroke="'+(y%5?'#f3d4d4':'#e7a1a1')+'" stroke-width="'+(y%5?.08:.15)+'"/>';
 let paths='';for(let i=0;i<12;i++){const lead=leads[i],col=i%4,row=Math.floor(i/4),x=5+62.5*col,y=20+28*row;
  paths+='<text x="'+x+'" y="'+(y-12)+'" font-size="3.1" fill="#222">'+lead+'</text>'+trace(lead,col*2.5,2.5,x,y);}
 paths+='<text x="5" y="96" font-size="3.1">II</text>'+trace('II',0,10,5,108);
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 130" role="img" aria-label="ECG educativo de 12 derivaciones" style="width:100%;min-width:620px;height:auto;display:block;background:#fff9f7"><rect width="260" height="130" fill="#fff9f7"/>'+grid+paths+
 '<path d="M2 126h2v-10h5v10h2" stroke="#222" fill="none" stroke-width=".35"/><text x="15" y="126" font-size="3.3">25 mm/s · 10 mm/mV · '+Math.round(v.hr)+' lpm · trazado simulado</text></svg>';
}
const assets={
 'cxr-normal-v1':{label:'Mikael Häggström · CC0 1.0',source:'https://commons.wikimedia.org/wiki/File:Normal_posteroanterior_(PA)_chest_radiograph_(X-ray).jpg'},
 'cxr-edema-v1':{label:'Frank Gaillard · CC BY-SA 3.0 · original sin cambios',source:'https://commons.wikimedia.org/wiki/File:Pulmonary_oedema.jpg'}
};
export function diagnosticVisualHTML(order,urls={}){
 if(order.status!=='done'||!order.visual||order.visual.patientUid!==order.patientUid||order.visual.eventId!==order.sourceEventId)return '';
 const v=order.visual;
 if(v.kind==='ecg'){const svg=diagnosticEcgSvg(v);return svg?'<div class="diagnostic-visual" style="overflow:auto;margin:8px 0">'+svg+'</div>':'';}
 const meta=assets[v.asset],url=urls[v.asset];
 // Only a known bundled JPEG can be displayed. Never load a URL from an
 // order, never substitute a normal image for a missing pathological asset.
 if(v.kind!=='image'||!meta||typeof url!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(url))return '';
 return '<figure style="margin:8px 0"><img alt="Radiografía docente representativa" style="width:100%;max-width:680px;height:auto" src="'+url+'"><figcaption style="font-size:11px">Imagen docente representativa · <a href="'+meta.source+'" target="_blank" rel="noopener noreferrer">'+meta.label+'</a></figcaption></figure>';
}

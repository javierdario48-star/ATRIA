// Educational 12-lead paper, static at acquisition; no monitor state mutation.
const leads=['I','aVR','V1','V4','II','aVL','V2','V5','III','aVF','V3','V6'];
// Lead-specific signed P/Q/R/S/T amplitudes (mV). Educational morphology,
// not a diagnostic vectorcardiographic model. Limb leads derive from I and II.
const chest={
 V1:[.045,-.02,.18,-.85,-.10],V2:[.09,-.025,.35,-.95,.22],
 V3:[.11,-.05,.75,-.65,.30],V4:[.12,-.08,1.15,-.35,.33],
 V5:[.11,-.08,1.25,-.18,.30],V6:[.10,-.07,.95,-.12,.23]};
const limbI=[.10,-.07,.72,-.15,.22],limbII=[.13,-.08,1.05,-.20,.29];
// R10U diagnostic territories and dedicated complementary lead strips.
const patterns=['sinus','stemi-anterior','lvh-voltage','stemi-inferior','stemi-right-negative','stemi-posterior','stemi-posterior-negative','stemi-posterior-positive'];
const right=['V3R','V4R'],posterior=['V7','V8','V9'];
const supplemental=pattern=>pattern==='stemi-right-negative'?right:pattern.startsWith('stemi-posterior-')?posterior:null;
const limb=pattern=>pattern==='stemi-inferior'?[-.08,.23]:pattern==='stemi-anterior'?[.15,-.02]:[0,0];
function chestST(pattern,lead){if(pattern==='stemi-anterior')return ['V2','V3','V4','V5'].includes(lead)?.30:0;if(pattern==='stemi-posterior')return ({V1:-.17,V2:-.22,V3:-.18})[lead]??0;if(pattern==='stemi-posterior-positive')return ({V7:.12,V8:.15,V9:.12})[lead]??0;return 0;}
function chestShape(lead,normal,pattern){if(right.includes(lead))return normal.V1;if(posterior.includes(lead))return normal.V6;if(pattern==='stemi-posterior'&&['V1','V2','V3'].includes(lead))return [.07,-.02,.9,-.3,.25];return normal[lead];}
const lvhChest={V1:[.045,-.02,.18,-1.65,-.10],V2:[.09,-.025,.35,-1.7,.22],V3:[.11,-.05,.75,-1.1,.30],V4:[.12,-.08,1.6,-.40,.33],V5:[.11,-.08,2.1,-.18,.30],V6:[.10,-.07,1.95,-.12,.23]};
const g=(x,c,w)=>Math.exp(-.5*((x-c)/w)**2);
const sigmoid=x=>1/(1+Math.exp(-x));
export function diagnosticEcgSample(pattern,hr,t,lead){
 if(!patterns.includes(pattern)||!Number.isFinite(hr)||hr<35||hr>180||![...leads,...right,...posterior].includes(lead)||!Number.isFinite(t))return null;
 const cycle=60/hr,phase=((t+.16)%cycle+cycle)%cycle;
 // Maintain PR and QRS at high rates by shortening the recovery interval.
 const qrs=.16,tw=Math.min(.34,cycle-.045),widthT=Math.min(.045,cycle*.10);
 const waveform=(a,st)=>a[0]*g(phase,qrs-.115,.021)+a[1]*g(phase,qrs-.023,.008)+a[2]*g(phase,qrs,.011)+a[3]*g(phase,qrs+.025,.012)+a[4]*g(phase,tw,widthT)+st*(sigmoid((phase-qrs-.047)/.006)-sigmoid((phase-tw-.04)/.011));
 const [si,sii]=limb(pattern);
 const i=waveform(limbI,si),ii=waveform(limbII,sii);
 if(lead==='I')return i;if(lead==='II')return ii;if(lead==='III')return ii-i;
 if(lead==='aVR')return -(i+ii)/2;if(lead==='aVL')return i-ii/2;if(lead==='aVF')return ii-i/2;
 return waveform(chestShape(lead,pattern==='lvh-voltage'?lvhChest:chest,pattern),chestST(pattern,lead));
}
function supplementalSvg(v){
 const rows=supplemental(v.pattern),height=14+30*rows.length;let paths='',grid='';
 for(let x=0;x<=135;x++)grid+='<path d="M'+x+' 0V'+height+'" stroke="'+(x%5?'#f3d4d4':'#e7a1a1')+'" stroke-width=".12"/>';
 for(let y=0;y<=height;y++)grid+='<path d="M0 '+y+'H135" stroke="'+(y%5?'#f3d4d4':'#e7a1a1')+'" stroke-width=".12"/>';
 for(let j=0;j<rows.length;j++){const lead=rows[j],y=23+j*30;let d='';for(let i=0;i<=1250;i++){const t=i/250;d+=(i?'L':'M')+(5+t*25).toFixed(2)+' '+(y-10*diagnosticEcgSample(v.pattern,v.hr,t,lead)).toFixed(2)+' ';}paths+='<text x="5" y="'+(y-14)+'" font-size="3.4">'+lead+'</text><path data-lead="'+lead+'" d="'+d+'" fill="none" stroke="#222" stroke-width=".25"/>';}
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 135 '+height+'" role="img" aria-label="ECG de derivaciones complementarias" style="width:100%;height:auto;display:block;background:#fff9f7"><rect width="135" height="'+height+'" fill="#fff9f7"/>'+grid+paths+'<text x="5" y="'+(height-4)+'" font-size="3.2">25 mm/s · 10 mm/mV · trazado simulado</text></svg>';
}
const ecgSvgCache=new Map();
export function diagnosticEcgSvg(v){
 if(v?.kind!=='ecg'||diagnosticEcgSample(v.pattern,v.hr,0,'I')===null)return '';
 const cacheKey=v.pattern+':'+v.hr;
 if(ecgSvgCache.has(cacheKey))return ecgSvgCache.get(cacheKey);
 if(supplemental(v.pattern)){const svg=supplementalSvg(v);if(ecgSvgCache.size>=16)ecgSvgCache.delete(ecgSvgCache.keys().next().value);ecgSvgCache.set(cacheKey,svg);return svg;}
 const scale=25,gain=10;
 const beat=(t,lead)=>diagnosticEcgSample(v.pattern,v.hr,t,lead);
 const trace=(lead,start,duration,x,y)=>{
  let path='';for(let i=0;i<=duration*250;i++){const t=i/250;path+=(i?'L':'M')+(x+t*scale).toFixed(2)+' '+(y-beat(start+t,lead)*gain).toFixed(2)+' ';}
  return '<path data-lead="'+lead+'" d="'+path+'" fill="none" stroke="#222" stroke-width=".25" stroke-linejoin="round"/>';
 };
 let grid='';for(let x=0;x<=260;x++)grid+='<path d="M'+x+' 0V156" stroke="'+(x%5?'#f3d4d4':'#e7a1a1')+'" stroke-width="'+(x%5?.08:.15)+'"/>';
 for(let y=0;y<=156;y++)grid+='<path d="M0 '+y+'H260" stroke="'+(y%5?'#f3d4d4':'#e7a1a1')+'" stroke-width="'+(y%5?.08:.15)+'"/>';
 let paths='';for(let i=0;i<12;i++){const lead=leads[i],col=i%4,row=Math.floor(i/4),x=5+62.5*col,y=25+35*row;
  paths+='<text x="'+x+'" y="'+(y-12)+'" font-size="3.1" fill="#222">'+lead+'</text>'+trace(lead,col*2.5,2.5,x,y);}
 paths+='<text x="5" y="117" font-size="3.1">II</text>'+trace('II',0,10,5,131);
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 156" role="img" aria-label="ECG educativo de 12 derivaciones" style="width:100%;min-width:620px;height:auto;display:block;background:#fff9f7"><rect width="260" height="156" fill="#fff9f7"/>'+grid+paths+
 '<path d="M2 152h2v-10h5v10h2" stroke="#222" fill="none" stroke-width=".35"/><text x="15" y="152" font-size="3.3">25 mm/s · 10 mm/mV · '+Math.round(v.hr)+' lpm · trazado simulado</text></svg>';
 if(ecgSvgCache.size>=16)ecgSvgCache.delete(ecgSvgCache.keys().next().value);
 ecgSvgCache.set(cacheKey,svg);return svg;
}
const assets={
 'cxr-copd-lateral-v1':{label:'James Heilman, MD · CC BY-SA 3.0 · versión retocada de Hellerhoff, sin cambios adicionales',source:'https://commons.wikimedia.org/wiki/File:Barrowchest.JPG'},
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
 return '<figure style="margin:8px 0"><img alt="Imagen diagnóstica docente representativa" style="width:100%;max-width:680px;height:auto" src="'+url+'"><figcaption style="font-size:11px">Imagen docente representativa · <a href="'+meta.source+'" target="_blank" rel="noopener noreferrer">'+meta.label+'</a></figcaption></figure>';
}

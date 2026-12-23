// Passive input-to-presentation observers shared by isolated and live-provider acceptance.
export const q=values=>{const s=values.slice().sort((a,b)=>a-b);return Object.fromEntries([50,95,99].map(p=>['p'+p,s[Math.max(0,Math.ceil(s.length*p/100)-1)]??null]));};
export async function observe(page){await page.evaluate(()=>{
 window.__propagation={at:0,motion:[],messages:[],known:new Set(),last:new Map()};
 for(const p of atriaV5.snapshot({sceneOnly:true}).others)window.__propagation.last.set(p.id,{x:p.x,y:p.y,moving:p.moving});
 if(window.__propagationInstalled)return;window.__propagationInstalled=true;
 const stamp=()=>performance.timeOrigin+performance.now();
 addEventListener('keydown',e=>{if(e.key.startsWith('Arrow')&&!/INPUT|TEXTAREA/.test(document.activeElement?.tagName))window.__propagation.at=stamp();},{capture:true});
 document.getElementById('chatForm').addEventListener('submit',()=>window.__propagation.at=stamp(),{capture:true});
 const step=()=>{const o=window.__propagation,s=atriaV5.snapshot({sceneOnly:true});
  for(const p of s.others){const before=o.last.get(p.id);if(before&&Math.hypot(p.x-before.x,p.y-before.y)>1||p.moving&&!before?.moving)o.motion.push({actorId:p.id,x:p.x,y:p.y,animated:p.moving,at:stamp()});o.last.set(p.id,{x:p.x,y:p.y,moving:p.moving});}
  const visible=document.getElementById('chatHistory').innerText;
  for(const text of visible.match(/prop-[a-z0-9-]+/g)||[])if(!o.known.has(text)){o.known.add(text);o.messages.push({text,at:stamp()});}
  requestAnimationFrame(step);
 };requestAnimationFrame(step);
});}

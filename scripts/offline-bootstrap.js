// The only network interface in the single-file build. Fail closed.
const bytes=b64=>Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
const urls=new Map();
Object.defineProperty(globalThis,'__atriaOfflineAsset',{value:path=>{
 const record=assets[path];if(!record)throw Error('Recurso local no encontrado: '+path);
 if(!urls.has(path))urls.set(path,'data:'+record[0]+';base64,'+record[1]);return urls.get(path);
}});
const imports={};
for(const [name,b64] of Object.entries(modules))imports[name]=URL.createObjectURL(new Blob([bytes(b64)],{type:'text/javascript'}));
for(const [name,record] of Object.entries(assets))if(name.endsWith('.json'))imports['atria/'+name]=URL.createObjectURL(new Blob([bytes(record[1])],{type:'application/json'}));
const map=document.createElement('script');map.type='importmap';map.textContent=JSON.stringify({imports});document.head.append(map);
let doctor={id:'offline-doctor',name:'Médico',userId:'offline-doctor'};let messages=[];
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
Object.defineProperty(window,'fetch',{value:async(input,opts={})=>{
 opts.signal?.throwIfAborted();
 const raw=typeof input==='string'?input:input instanceof URL?input.href:input.url;
 if(raw.startsWith('data:')){const match=/^data:([^;,]+);base64,(.*)$/s.exec(raw);if(match)return new Response(bytes(match[2]),{headers:{'Content-Type':match[1]}});}
 if(raw.startsWith('https://atria-offline.invalid/')){const p=new URL(raw).pathname.slice(1),record=assets[p];return record?new Response(bytes(record[1]),{headers:{'Content-Type':record[0]}}):reply({error:'Recurso local no encontrado'},404);}
 const p=raw.split('?')[0];let body={};try{body=JSON.parse(opts.body||'{}');}catch{}
 if(p==='/api/account/session'||p==='/api/account/logout')return reply({account:null,enabled:false});
 if(p==='/api/resume'){doctor={...doctor,name:String(body.name||'Médico')};return reply({user:doctor,token:'local-only'});}
 if(p==='/api/lobby')return reply({players:[],wardPlayers:[],messages});
 if(p==='/api/lobby-sync')return reply({directory:{players:[],wardPlayers:[],messages}});
 if(p==='/api/me')return reply({user:doctor,invites:[],friends:[],requests:{incoming:[],outgoing:[]}});
 if(p==='/api/lobby/chat'){const message={userId:doctor.id,name:doctor.name,text:String(body.text||''),messageId:body.messageId,createdAt:Date.now()};messages=[...messages,message].slice(-90);return reply({message});}
 return reply({error:'Esta copia es offline. No hay conexión con cuentas ni servidores.'},503);
},writable:false,configurable:false});
try{Object.defineProperty(window,'RTCPeerConnection',{value:undefined,writable:false,configurable:false});}catch{}
import('atria/src/v5/app/main.js').catch(error=>{document.body.dataset.boot='failed';document.getElementById('fatalText').textContent=error.message;document.getElementById('fatal').hidden=false;console.error(error);});

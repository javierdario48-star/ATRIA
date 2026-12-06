// Dedicated local QA entry point served ONLY by the explicitly opted-in harness.
const abort=new AbortController();
try{
 const [{loadContent},{createApplication}]=await Promise.all([import('../content/load.js'),import('./application.js')]);
 const base=await loadContent(undefined,abort.signal);
 const response=await fetch('/__qa/v2-cases.json',{signal:abort.signal,cache:'no-store'});
 if(!response.ok)throw Error('No se pudo cargar el catálogo V2 local');
 const cases=await response.json();
 if(!Array.isArray(cases)||cases.length!==4||new Set(cases.map(c=>c.id)).size!==4||cases.some(c=>c.clinicalRevision!=='v2-candidate'))throw Error('Catálogo V2 local inválido');
 // QA-only HTTP LAN: secure random bytes are still available where randomUUID is absent.
 if(typeof crypto.randomUUID!=='function')Object.defineProperty(crypto,'randomUUID',{value:()=>{
  const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const h=[...bytes].map(x=>x.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
 }});
 const application=await createApplication({document,window,content:{...base,cases},signal:abort.signal,localLab:{storageScope:'v2-lan-qa',buildId:'v2-lan-qa',label:'Laboratorio V2 · Red privada'}});
 Object.defineProperty(window,'atriaV5',{value:application,writable:false,configurable:false});document.body.dataset.boot='ready';
}catch(error){abort.abort();document.body.dataset.boot='failed';document.getElementById('fatalText').textContent=error.message;document.getElementById('fatal').hidden=false;console.error('ATRIA local V2 boot failed',error);}

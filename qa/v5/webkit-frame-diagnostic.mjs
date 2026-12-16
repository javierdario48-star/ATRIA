// Focused WebKit diagnostic. Production CSS, mechanics and runtime stay intact.
// Compare application JS against static and repainting copies of its exact DOM
// and lossless Canvas bitmap. Copies have no clinical engine or transport.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import os from 'node:os';
import {roomWorkerdHarness} from './room-workerd-harness.mjs';
import {clickHudAction} from './hud-actions.mjs';
const pw=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const mode=process.env.ATRIA_WEBKIT_DIAGNOSTIC_MODE||'callbacks';assert(['callbacks','copy-filters','composition','incremental'].includes(mode));
const seconds=8,sourceSha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const report={sourceSha,productionModified:mode==='incremental',physicalDevice:false,networkThrottle:false,localProviderSimulation:true,
 mode,platform:process.platform,cpus:os.availableParallelism(),browser:'webkit',seconds,profiles:[]};
if(process.env.ATRIA_WEBKIT_DIAGNOSTIC_RESUME){
 assert.equal(mode,'incremental');const prior=JSON.parse(await readFile(process.env.ATRIA_WEBKIT_DIAGNOSTIC_RESUME,'utf8'));
 const changed=execFileSync('git',['diff','--name-only',prior.sourceSha,'HEAD','--','src','api','cloudflare','supabase','scripts','wrangler.jsonc','package.json','package-lock.json','vercel.json'],{encoding:'utf8'}).trim();
 assert.equal(changed,'','completed samples can only be reused with identical production owners');
 report.resumedFrom={sourceSha:prior.sourceSha,workflowRun:prior.workflowRun};
 report.profiles.push(...prior.profiles.filter(p=>p.passed).map(p=>({...p,sourceSha:prior.sourceSha})));
}
function instrument(){
 const raw=requestAnimationFrame.bind(window),data={enabled:false,callbacks:[],canvas:{},layout:{},mutations:0};
 window.__webkitCost=data;
 window.requestAnimationFrame=callback=>raw(time=>{const at=performance.now();try{return callback(time);}finally{if(data.enabled)data.callbacks.push({name:callback.name,ms:performance.now()-at});}});
 function wrap(proto,key,target){const original=proto[key];if(typeof original!=='function')return;proto[key]=function(...args){
  if(!data.enabled)return original.apply(this,args);const at=performance.now();try{return original.apply(this,args);}finally{const row=data[target][key]??={count:0,ms:0};row.count++;row.ms+=performance.now()-at;}
 };}
 for(const key of ['drawImage','fillText','measureText','clearRect','fillRect','stroke','fill'])wrap(CanvasRenderingContext2D.prototype,key,'canvas');
 for(const key of ['getBoundingClientRect','getClientRects'])wrap(Element.prototype,key,'layout');
 new MutationObserver(rows=>{if(data.enabled)data.mutations+=rows.length;}).observe(document,{attributes:true,childList:true,subtree:true,characterData:true});
}
async function sample(page,label,duration=seconds*1000){
 const value=await page.evaluate(ms=>new Promise(resolve=>{
  const d=window.__webkitCost;if(d){d.callbacks=[];d.canvas={};d.layout={};d.mutations=0;d.enabled=true;}
  const frames=[],started=performance.now();let last=started;
  // Named separately so application frame costs do not include the observer.
  function diagnosticFrame(now){frames.push(now-last);last=now;if(now-started<ms){requestAnimationFrame(diagnosticFrame);return;}
   if(d)d.enabled=false;
   const quantiles=rows=>{const s=[...rows].sort((a,b)=>a-b),q=p=>s[Math.ceil(s.length*p)-1]??null;return {n:s.length,p50:q(.5),p95:q(.95),p99:q(.99),total:s.reduce((a,b)=>a+b,0)};};
   const app=d?.callbacks.filter(r=>r.name==='frame').map(r=>r.ms)||[];
   resolve({fps:1000*frames.length/(now-started),frameMs:quantiles(frames),applicationCallbackMs:quantiles(app),
    allCallbackMs:quantiles(d?.callbacks.filter(r=>r.name!=='diagnosticFrame').map(r=>r.ms)||[]),canvas:d?.canvas??{},layout:d?.layout??{},mutations:d?.mutations??null,
    visibility:document.visibilityState,pixelRatio:devicePixelRatio,viewport:[innerWidth,innerHeight],canvasSize:[document.getElementById('game')?.width,document.getElementById('game')?.height]});
  }requestAnimationFrame(diagnosticFrame);
 }),duration);
 return {label,...value};
}
async function presentationCopy(page,base){
 return page.evaluate(base=>{
  const root=document.documentElement.cloneNode(true);root.querySelectorAll('script').forEach(s=>s.remove());
  const baseTag=document.createElement('base');baseTag.href=base;root.querySelector('head').prepend(baseTag);
  const canvases=[...document.querySelectorAll('canvas')].map((c,i)=>{
   const clone=root.querySelectorAll('canvas')[i];clone.dataset.diagnosticCanvas=String(i);
   return {index:i,width:c.width,height:c.height,bitmap:c.width&&c.height?c.toDataURL('image/png'):null};
  });
  return {html:'<!doctype html>'+root.outerHTML,canvases};
 },base);
}
async function drawCopy(page,canvases,repaint){
 await page.evaluate(async({canvases,repaint})=>{
  const targets=[];
  for(const saved of canvases){if(!saved.bitmap)continue;const c=document.querySelector('[data-diagnostic-canvas="'+saved.index+'"]');
   c.width=saved.width;c.height=saved.height;const image=new Image();image.src=saved.bitmap;await image.decode();const ctx=c.getContext('2d');ctx.drawImage(image,0,0);targets.push({ctx,image});
  }
  if(repaint){function repaintCopy(){for(const {ctx,image} of targets)ctx.drawImage(image,0,0);requestAnimationFrame(repaintCopy);}requestAnimationFrame(repaintCopy);}
 },{canvases,repaint});
}
const compositionStyles=[
 ['original',''],
 ['filter-layers','.patient-wheel,.patient-clinical-actions{will-change:transform}'],
 ['backdrop-layers','#hud,#chatForm,.bedside-checklist,.guard-scoreboard{will-change:transform}'],
 ['bounded-layers','.patient-wheel,.patient-clinical-actions,#hud,#chatForm,.bedside-checklist,.guard-scoreboard{will-change:transform}'],
 ['filter-cache','.patient-wheel,.patient-clinical-actions{will-change:filter}'],
 ['original-restored','']
];
async function compositionSamples(page,row,scope){
 let reference=null;const PNG=mode==='composition'?createRequire(import.meta.url)(process.env.ATRIA_PNG_MODULE||'pngjs').PNG:null;
 for(const [label,css] of compositionStyles){
  const style=css?await page.addStyleTag({content:css}):null;
  try{
   row.samples.push(await sample(page,scope+'-'+label));
   if(scope==='copy'){
    const bytes=await page.screenshot(),png=PNG.sync.read(bytes);let changedPixels=0,maxChannelDifference=0;
    if(!reference)reference=png;
    assert.equal(png.width,reference.width);assert.equal(png.height,reference.height);
    for(let i=0;i<png.data.length;i+=4){let changed=false;for(let c=0;c<4;c++){const difference=Math.abs(png.data[i+c]-reference.data[i+c]);maxChannelDifference=Math.max(maxChannelDifference,difference);changed ||= difference>0;}if(changed)changedPixels++;}
    (row.pixelComparisons??=[]).push({label,changedPixels,maxChannelDifference,totalPixels:png.width*png.height});
    await writeFile('qa/webkit-diagnostic-results/'+row.name+'-'+label+'.png',bytes);
   }
  }finally{if(style)await style.evaluate(s=>s.remove());}
 }
}
await mkdir('qa/webkit-diagnostic-results',{recursive:true});
let h=null;
try{
 for(const [name,options] of [['desktop',{viewport:{width:1280,height:960}}],['pixel5-emulated',pw.devices['Pixel 5']]]){
  const variants=(mode==='incremental'?(name==='desktop'?['baseline','candidate','baseline-restored']:['candidate','baseline','candidate-restored']):['current']).filter(variant=>!report.profiles.some(p=>p.name===name&&p.variant===variant&&p.passed));
  if(!variants.length)continue;
  // A profile owns its synthetic gateway. Preserve the production registration
  // limit instead of registering six accounts against one test origin.
  h=await roomWorkerdHarness({https:true});
  try{for(const variant of variants){
  const browser=await pw.webkit.launch({headless:true}),row={name,variant,sourceSha,browserVersion:browser.version(),samples:[],errors:[]};report.profiles.push(row);
  try{
   const context=await browser.newContext({ignoreHTTPSErrors:true,...options}),page=await context.newPage();page.setDefaultTimeout(90000);
   if(mode==='incremental'&&variant.startsWith('baseline')){
    const original=new Map(['patient-actions','diagnostic-impression','clinical-hint-presenter','bedside-guidance'].map(name=>{
     const file='src/v5/ui/'+name+'.js';return ['/'+file,execFileSync('git',['show','bfeb0bc33cdeda064fb893b32236382b59b1a3b7:'+file],{encoding:'utf8'})];
    }));
    await page.route('**/src/v5/ui/*.js',route=>{const body=original.get(new URL(route.request().url()).pathname);return body?route.fulfill({status:200,contentType:'text/javascript',body}):route.continue();});
   }
   page.on('pageerror',e=>row.errors.push(e.message));await page.addInitScript(instrument);
   if(mode==='callbacks'){await page.goto('about:blank');row.samples.push(await sample(page,'empty-document-control'));}
   const cookie=h.newCookie(),at=cookie.indexOf('=');await context.addCookies([{name:cookie.slice(0,at),value:cookie.slice(at+1),url:h.url+'/',secure:true,httpOnly:true,sameSite:'Strict'}]);
   await page.goto(h.url);await page.waitForFunction(()=>document.body.dataset.boot==='ready');
   await page.locator('#doctorName').fill('WebKit '+(name==='desktop'?'A':'B')+' '+variant);await page.locator('#welcomeNameForm button').click();
   await page.locator('#enterButton').click();await page.locator('#newDoctorPassword').fill('safe-test-password-123');await page.locator('#welcomePasswordForm button').click();
   await page.waitForFunction(()=>atriaV5.snapshot().phase==='lobby'&&document.getElementById('splash').hidden);
   if(mode==='callbacks')row.samples.push(await sample(page,'unmodified-lobby'));
   await clickHudAction(page,'guardButton');await page.locator('[data-mode="solo"]').click();
   await page.locator('input[name="guardScope"][value="specific"]').check();await page.locator('#caseChoice').selectOption('RESP-01');await page.locator('[data-action="start-guard"]').click();
   await page.waitForFunction(()=>atriaV5.snapshot().phase==='guard'&&atriaV5.diagnostics().cooperative.durable);
   await clickHudAction(page,'receptionButton');await page.locator('[data-action="reception-approach"]').first().click();
   await page.waitForFunction(()=>{const s=atriaV5.snapshot(),p=s.entities.find(e=>e.kind==='patient');return p&&!s.player.moving&&Math.hypot(p.x-s.player.x,p.y-s.player.y)<100;});
   if(await page.locator('#patientWheel [data-patient-action="talk"]').isVisible())await page.locator('#patientWheel [data-patient-action="talk"]').click();
   if(mode==='incremental'){
    await sample(page,'warmup',1500);row.samples.push(await sample(page,'native-guard-'+variant));
    assert.deepEqual(row.errors,[]);row.passed=true;console.log('ATRIA_WEBKIT_DIAGNOSTIC_PROFILE '+JSON.stringify(row));continue;
   }
   if(mode==='callbacks')row.samples.push(await sample(page,'unmodified-guard'));
   if(mode==='composition')await compositionSamples(page,row,'live');
   const copy=await presentationCopy(page,h.url+'/');
   // The guard is already measured. Close its page so the copies do not share
   // the runner with an otherwise active simulation; no state is injected.
   await page.close();
   for(const repaint of mode==='callbacks'?[false,true]:[]){
    const p=await context.newPage();await p.setContent(copy.html,{waitUntil:'load'});await drawCopy(p,copy.canvases,repaint);
    row.samples.push(await sample(p,repaint?'exact-presentation-repainting-copy':'exact-presentation-static-copy'));await p.close();
   }
   if(mode==='composition'){const p=await context.newPage();await p.setContent(copy.html,{waitUntil:'load'});await drawCopy(p,copy.canvases,true);await compositionSamples(p,row,'copy');await p.close();}
   if(mode==='copy-filters'){
    const p=await context.newPage();await p.setContent(copy.html,{waitUntil:'load'});await drawCopy(p,copy.canvases,true);
    for(const [label,css] of [
     ['copy-original',''],
     ['copy-without-backdrop','*,*::before,*::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'],
     ['copy-without-filter','*,*::before,*::after{filter:none!important}'],
     ['copy-without-shadows','*,*::before,*::after{box-shadow:none!important;text-shadow:none!important}'],
     ['copy-without-masks','*,*::before,*::after{mask-image:none!important;-webkit-mask-image:none!important}'],
     ['copy-original-restored','']
    ]){
     const style=css?await p.addStyleTag({content:css}):null;
     try{row.samples.push(await sample(p,label));}finally{if(style)await style.evaluate(s=>s.remove());}
    }
    await p.close();
   }
   assert.deepEqual(row.errors,[]);row.passed=true;
   console.log('ATRIA_WEBKIT_DIAGNOSTIC_PROFILE '+JSON.stringify(row));
  }finally{await browser.close();}
  }}finally{await h.close();h=null;}
 }
 report.passed=report.profiles.every(p=>p.passed);
}finally{
 if(h)await h.close();await mkdir('qa/webkit-diagnostic-results',{recursive:true});await writeFile('qa/webkit-diagnostic-results/'+mode+'.json',JSON.stringify(report,null,2));
 console.log('ATRIA_WEBKIT_DIAGNOSTIC '+JSON.stringify(report));
}

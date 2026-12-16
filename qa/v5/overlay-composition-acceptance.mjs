// Isolated presentation acceptance: original DOM/CSS and owner modules. There
// is no clinical engine, provider, guard, network throttle or physical device.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import path from 'node:path';
const require=createRequire(import.meta.url),pw=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright'),{PNG}=require(process.env.ATRIA_PNG_MODULE||'pngjs');
const baselineSHA='bfeb0bc33cdeda064fb893b32236382b59b1a3b7',baseline=new Map();
for(const name of ['patient-actions','diagnostic-impression','clinical-hint-presenter','bedside-guidance']){
 const file='src/v5/ui/'+name+'.js';baseline.set('/'+file,execFileSync('git',['show',baselineSHA+':'+file],{encoding:'utf8'}));
}
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp'};
const server=createServer(async(req,res)=>{try{
 const pathname=new URL(req.url,'http://local').pathname,relative=pathname==='/'?'index.html':pathname.slice(1),file=path.resolve('out-v5',relative);
 if(!file.startsWith(path.resolve('out-v5')+path.sep)){res.writeHead(404).end();return;}
 let data=await readFile(file);if(relative==='index.html')data=data.toString().replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'');
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'}).end(data);
}catch{res.writeHead(404).end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url='http://127.0.0.1:'+server.address().port;
const report={baselineSHA,sourceSHA:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),presentationOnly:true,physicalDevice:false,clinicalGuardRepeated:false,networkThrottle:false,rows:[]};
await mkdir('qa/overlay-composition-results',{recursive:true});
try{
 for(const engine of ['webkit','chromium'])for(const [profile,options] of [
  ['desktop',{viewport:{width:1280,height:960}}],['portrait',pw.devices['Pixel 5']],['landscape',{...pw.devices['Pixel 5'],viewport:{width:727,height:393}}]
 ]){
  const browser=await pw[engine].launch({headless:true}),references=new Map();
  try{for(const variant of ['baseline','candidate']){
   const context=await browser.newContext(options),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   if(variant==='baseline')await page.route('**/src/v5/ui/*.js',route=>{
    const source=baseline.get(new URL(route.request().url()).pathname);return source?route.fulfill({status:200,contentType:'text/javascript',body:source}):route.continue();
   });
   await page.goto(url);await page.evaluate(async()=>{
    document.getElementById('splash').hidden=true;document.getElementById('titleMusicSlot').hidden=true;document.getElementById('hud').hidden=false;
    const {createPatientActionWheel}=await import('/src/v5/ui/patient-actions.js'),{createPatientClinicalOverlay}=await import('/src/v5/ui/diagnostic-impression.js'),
     {createVegaHintCard}=await import('/src/v5/ui/clinical-hint-presenter.js'),{createUnassignedPatientGlow}=await import('/src/v5/ui/bedside-guidance.js');
    const assets=await (await fetch('/src/v5/content/assets.json')).json(),canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
    canvas.width=innerWidth*devicePixelRatio;canvas.height=innerHeight*devicePixelRatio;const background=new Image();background.src='/src/v5/content/'+assets.hospital.path;await background.decode();
    const paint=()=>ctx.drawImage(background,0,0,canvas.width,canvas.height),point={x:innerWidth/2,y:innerHeight/2},renderer={screen:(x,y)=>[x,y],metrics:()=>({scale:1})};
    const patient={uid:'synthetic-layout',bedId:'A',...point},wheel=createPatientActionWheel({document,window}),badge=createPatientClinicalOverlay({document,window,cases:[]}),
     hint=createVegaHintCard({document,portraitUrl:'/src/v5/content/'+assets.vega.path}),glow=createUnassignedPatientGlow({document});
    wheel.show(patient);wheel.guide('talk');badge.update(patient,{patient:{uid:patient.uid,diagnosis:''}});
    hint.show({text:'Pista de presentación',patientUid:patient.uid,encounterId:'layout'},'A');
    glow.update('guard','solo',[{uid:'other',x:innerWidth-70,y:innerHeight/2}],[{uid:'other'}]);
    const hud=document.getElementById('hud'),dock=document.getElementById('chatDock');let mode='wheel',stopped=false;
    function position(){const top=hud.getBoundingClientRect().bottom,bottom=dock.getBoundingClientRect().top;
     wheel.position(renderer,top,bottom);hint.position(top);glow.position(renderer,top,bottom);badge.position(renderer,top,bottom,{obscured:mode==='wheel'});
    }
    function frame(){if(stopped)return;paint();position();requestAnimationFrame(frame);}paint();position();requestAnimationFrame(frame);
    window.overlayAcceptance={async sample(){let mutations=0;const observer=new MutationObserver(rows=>mutations+=rows.length);observer.observe(document.body,{attributes:true,subtree:true});
     const frames=[],start=performance.now();let last=start;
     await new Promise(resolve=>requestAnimationFrame(function observe(now){frames.push(now-last);last=now;if(now-start<8000)requestAnimationFrame(observe);else resolve();}));observer.disconnect();
     const sorted=frames.slice().sort((a,b)=>a-b),q=p=>sorted[Math.ceil(sorted.length*p)-1];
     return {frames:frames.length,fps:1000*frames.length/(last-start),frameMs:{p50:q(.5),p95:q(.95),p99:q(.99)},mutations};
    },scene(next){mode=next;if(mode==='wheel')wheel.show(patient);else wheel.hide();position();},freeze(){stopped=true;for(const animation of document.getAnimations()){animation.pause();animation.currentTime=0;}position();paint();}};
    await document.fonts.ready;
   });
   const cost=await page.evaluate(()=>window.overlayAcceptance.sample());await page.evaluate(()=>window.overlayAcceptance.freeze());
   const pixels=[];
   for(const scene of ['wheel','badge']){
    await page.evaluate(scene=>window.overlayAcceptance.scene(scene),scene);const bytes=await page.screenshot(),png=PNG.sync.read(bytes);let changedPixels=0,maxChannelDifference=0;
    if(variant==='baseline')references.set(scene,png);const ref=references.get(scene);assert.equal(png.width,ref.width);assert.equal(png.height,ref.height);
    for(let i=0;i<png.data.length;i+=4){let changed=false;for(let c=0;c<4;c++){const d=Math.abs(png.data[i+c]-ref.data[i+c]);maxChannelDifference=Math.max(d,maxChannelDifference);changed ||= d>0;}if(changed)changedPixels++;}
    pixels.push({scene,changedPixels,maxChannelDifference,totalPixels:png.width*png.height});
    await writeFile('qa/overlay-composition-results/'+engine+'-'+profile+'-'+variant+'-'+scene+'.png',bytes);
   }
   assert.deepEqual(errors,[]);const row={engine,profile,variant,cost,pixels};report.rows.push(row);console.log('ATRIA_OVERLAY_COMPOSITION_ROW '+JSON.stringify(row));await context.close();
  }}finally{await browser.close();}
 }
 for(const row of report.rows.filter(r=>r.variant==='candidate')){
  assert(row.pixels.every(p=>p.changedPixels===0),'overlay geometry and filters must retain exact pixels');
  const prior=report.rows.find(r=>r.variant==='baseline'&&r.engine===row.engine&&r.profile===row.profile);
  assert(row.cost.mutations<prior.cost.mutations,'stationary overlays must stop invalidating unchanged properties');
 }
 report.passed=true;
}finally{server.close();await writeFile('qa/overlay-composition-results/comparison.json',JSON.stringify(report,null,2));console.log('ATRIA_OVERLAY_COMPOSITION '+JSON.stringify(report));}

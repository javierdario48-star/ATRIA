import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {browserHarness} from './browser-harness.mjs';
import {roomWorkerdHarness} from './room-workerd-harness.mjs';
import {accountGatewayFixture} from './account-fixture.mjs';
import {clickHudAction} from './hud-actions.mjs';
import {send} from './cooperative-ui.mjs';
const variant=process.env.ATRIA_RUNTIME_VARIANT||'integral',count=Number(process.env.ATRIA_PLAYERS||4),browserName=process.env.ATRIA_BROWSER||'chromium',hostIndex=Number(process.env.ATRIA_HOST_INDEX||0),seconds=Number(process.env.ATRIA_BROWSER_SECONDS||12);
assert([1,2,3,4].includes(count));assert(hostIndex>=0&&hostIndex<count);assert(['baseline','client','resident','integral'].includes(variant));
const pw=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const h=variant==='integral'?await roomWorkerdHarness({https:true}):await browserHarness({durable:true,r10u:true,accounts:accountGatewayFixture(),launchBrowser:false,resident:variant==='resident',pauseWhenDisconnected:true,
 assets:variant==='baseline'?process.env.ATRIA_BASELINE_ASSETS||'../ATRIA-baseline/out-v5':'out-v5'});
const browser=await pw[browserName].launch({headless:true,...(browserName==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-timer-throttling'],...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{})}:{})});
console.log('ATRIA_RUNTIME_BROWSER_START '+JSON.stringify({variant,count,browserName,url:h.url}));
const pages=[],contexts=[],cdps=[],errors=[],failedApi=[],traffic={requests:0,bytes:0,clinical:0},report={variant,players:count,browser:browserName,hostIndex,seconds,sourceSha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
 physicalDevice:false,networkThrottle:false,localProviderSimulation:true,stages:[]};let stage='entry';
function observe(){
 const m={frames:[],input:[],longTasks:[],operations:{},longTasksSupported:PerformanceObserver.supportedEntryTypes?.includes('longtask')===true,last:performance.now()};window.__runtimeSample=m;
 // Fixture-only CPU instrumentation. Canvas submission time does not include
 // asynchronous raster/compositor time; layout calls may include forced work.
 const wrap=(prototype,key,label)=>{const original=prototype[key];if(typeof original!=='function')return;
  prototype[key]=function(...args){const at=performance.now();try{return original.apply(this,args);}finally{
   const row=m.operations[label]??={calls:0,totalMs:0,maxMs:0},ms=performance.now()-at;row.calls++;row.totalMs+=ms;row.maxMs=Math.max(row.maxMs,ms);
  }};
 };
 const raf=window.requestAnimationFrame.bind(window);
 window.requestAnimationFrame=callback=>raf(t=>{
  const at=performance.now();try{return callback(t);}finally{
   const row=m.operations['raf.callback']??={calls:0,totalMs:0,maxMs:0},ms=performance.now()-at;
   row.calls++;row.totalMs+=ms;row.maxMs=Math.max(row.maxMs,ms);
  }
 });
 for(const key of ['drawImage','fill','stroke','fillText','createRadialGradient'])wrap(CanvasRenderingContext2D.prototype,key,'canvas.'+key);
 wrap(Element.prototype,'getBoundingClientRect','layout.rect');
 function frame(t){m.frames.push(t-m.last);m.last=t;requestAnimationFrame(frame);}requestAnimationFrame(frame);
 for(const type of ['pointerdown','keydown'])addEventListener(type,e=>{const at=e.timeStamp;requestAnimationFrame(()=>m.input.push(performance.now()-at));},{capture:true});
 if(m.longTasksSupported)try{new PerformanceObserver(list=>{for(const entry of list.getEntries())m.longTasks.push(entry.duration);}).observe({type:'longtask',buffered:false});}catch{m.longTasksSupported=false;}
}
async function enter(page,index){
 await page.goto(h.url);await page.waitForFunction(()=>document.body.dataset.boot==='ready');
 await page.locator('#doctorName').fill('Doctor Runtime '+String.fromCharCode(65+index));await page.locator('#welcomeNameForm button').click();
 await page.locator('#enterButton').click();await page.locator('#newDoctorPassword').fill('safe-test-password-123');await page.locator('#welcomePasswordForm button').click();
 await page.waitForFunction(()=>atriaV5.snapshot().phase==='lobby'&&document.getElementById('splash').hidden);
}
async function sample(label,exercise=false){
 await Promise.all(pages.map(p=>p.evaluate(()=>{const m=window.__runtimeSample;m.frames=[];m.input=[];m.longTasks=[];m.operations={};m.last=performance.now();})));
 const before=structuredClone(traffic);
 const cpuBefore=await Promise.all(cdps.map(c=>c?c.send('Performance.getMetrics').then(v=>Object.fromEntries(v.metrics.map(m=>[m.name,m.value]))):null));
 const duration=new Promise(resolve=>setTimeout(resolve,seconds*1000));
 if(exercise)for(const page of pages){await page.locator('#dieInput').click();for(let i=0;i<12;i++)await page.keyboard.press('ArrowLeft');}
 await duration;
 const rows=await Promise.all(pages.map(p=>p.evaluate(()=>{
  const m=window.__runtimeSample,q=(rows,p)=>{const s=rows.slice().sort((a,b)=>a-b);return s[Math.max(0,Math.ceil(s.length*p)-1)]??null;};
  return {frameMs:{p50:q(m.frames,.5),p95:q(m.frames,.95),p99:q(m.frames,.99)},fps:1000/(m.frames.reduce((a,b)=>a+b,0)/m.frames.length),
   inputMs:{p50:q(m.input,.5),p95:q(m.input,.95),p99:q(m.input,.99),n:m.input.length},longTasks:{supported:m.longTasksSupported,count:m.longTasksSupported?m.longTasks.length:null,maxMs:m.longTasksSupported?Math.max(0,...m.longTasks):null},operations:m.operations,heapBytes:performance.memory?.usedJSHeapSize??null,diagnostics:atriaV5.diagnostics()};
 })));
 const cpuAfter=await Promise.all(cdps.map(c=>c?c.send('Performance.getMetrics').then(v=>Object.fromEntries(v.metrics.map(m=>[m.name,m.value]))):null));
 for(let i=0;i<rows.length;i++)rows[i].cpu=cpuAfter[i]?{taskMs:(cpuAfter[i].TaskDuration-cpuBefore[i].TaskDuration)*1000,heapBytes:cpuAfter[i].JSHeapUsedSize}:null;
 report.stages.push({label,rows,traffic:{requests:traffic.requests-before.requests,bytes:traffic.bytes-before.bytes,clinical:traffic.clinical-before.clinical}});
}
try{
 for(let i=0;i<count;i++){
  const context=await browser.newContext({ignoreHTTPSErrors:variant==='integral',...(i===count-1?pw.devices['Pixel 5']:{viewport:{width:1280,height:960}})});contexts.push(context);
  if(h.cookie){const cookie=h.newCookie?.()??h.cookie,at=cookie.indexOf('=');await context.addCookies([{name:cookie.slice(0,at),value:cookie.slice(at+1),url:h.url.replace('http:','https:')+'/',secure:true,httpOnly:true,sameSite:'Strict'}]);}
  const page=await context.newPage();pages.push(page);page.setDefaultTimeout(90000);page.on('pageerror',e=>errors.push(e.message));
  const cdp=browserName==='chromium'?await context.newCDPSession(page):null;if(cdp)await cdp.send('Performance.enable');cdps.push(cdp);
  page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')){traffic.requests++;if(new URL(r.url()).pathname==='/api/clinical')traffic.clinical++;}});
  page.on('response',async r=>{if(new URL(r.url()).pathname.startsWith('/api/'))try{
   const raw=await r.body();traffic.bytes+=raw.length;
   if(r.status()>=400&&failedApi.length<32){let body;try{body=JSON.parse(raw.toString());}catch{}failedApi.push({path:new URL(r.url()).pathname,status:r.status(),action:JSON.parse(r.request().postData()||'{}').action??null,code:body?.code,error:body?.error});}
  }catch{}});
  page.on('websocket',ws=>ws.on('framereceived',({payload})=>{traffic.bytes+=typeof payload==='string'?Buffer.byteLength(payload):payload.length;}));
  await page.addInitScript(observe);await enter(page,i);
  console.log('ATRIA_RUNTIME_BROWSER_ENTERED '+i);
 }
 stage='lobby';await sample('lobby');
 const host=pages[hostIndex],names=Array.from({length:count},(_,i)=>'Doctor Runtime '+String.fromCharCode(65+i));
 if(count>1)await host.waitForFunction(n=>atriaV5.snapshot().others.length===n-1,count);
 await clickHudAction(host,'guardButton');await host.locator('[data-mode="'+(count===1?'solo':'coop')+'"]').click();
 await host.locator('input[name="guardScope"][value="specific"]').check();await host.locator('#caseChoice').selectOption('RESP-01');
 if(count>1)for(const [i,name] of names.entries())if(i!==hostIndex)await host.locator('#coopDoctors label').filter({hasText:name}).locator('input').check();
 await host.locator('[data-action="start-guard"]').click();
 if(count>1){await host.getByRole('heading',{name:'Invitación enviada',exact:true}).waitFor();for(const [i,page] of pages.entries())if(i!==hostIndex){await clickHudAction(page,'peopleButton');await page.locator('[data-action="join-coop"]').click();}}
 await Promise.all(pages.map(p=>p.waitForFunction(()=>atriaV5.snapshot().phase==='guard'&&atriaV5.diagnostics().cooperative.durable)));
 stage='navigation';
 await Promise.all(pages.map(async page=>{
  await clickHudAction(page,'receptionButton');await page.locator('[data-action="reception-approach"]').first().click();
  await page.waitForFunction(()=>{const s=atriaV5.snapshot(),p=s.entities.find(e=>e.kind==='patient');return p&&!s.player.moving&&Math.hypot(p.x-s.player.x,p.y-s.player.y)<100;});
  if(await page.locator('#patientWheel [data-patient-action="talk"]').isVisible())await page.locator('#patientWheel [data-patient-action="talk"]').click();
 }));
 stage='idle';await sample('guard-idle');
 stage='clinical';const latencies=[];
 for(const page of pages){
  const text='¿Tiene alergias?',at=performance.now();await send(page,text);
  await page.waitForFunction(text=>atriaV5.snapshot().clinical.room.transcript.some(row=>row.text===text),text);latencies.push(performance.now()-at);
 }
 report.clinicalInputToTranscriptMs=latencies;
 await Promise.all(pages.map(page=>send(page,'Enfermera, hemograma')));
 await sample('nursing-and-keyboard',true);
 stage='study';await Promise.all(pages.map(page=>page.waitForFunction(()=>atriaV5.snapshot().clinical.patient.orders.some(o=>o.id==='g_resp01_cbc'&&o.status==='done'))));
 const views=await Promise.all(pages.map(page=>page.evaluate(()=>atriaV5.snapshot().clinical)));
 assert(views.every(v=>v.patient.orders.filter(o=>o.id==='g_resp01_cbc').length===1),'one completed hemogram across doctors');
 assert(views.every(v=>v.room.transcript.filter(row=>row.text==='Enfermera, hemograma').length===count),'each doctor command retained');
 assert.deepEqual(errors,[]);report.passed=true;report.uniqueHemogram=true;report.traffic=traffic;
 const active=report.stages.filter(s=>s.label!=='lobby').flatMap(s=>s.rows),inputs=active.filter(r=>r.inputMs.n>0);
 report.performanceAcceptance={inputLocalP95AtMost50ms:inputs.length===count&&inputs.every(r=>r.inputMs.p95<=50),atLeast30fps:active.every(r=>r.fps>=30),noRecurrentLongTasks:active.every(r=>r.longTasks.supported)?active.every(r=>r.longTasks.count<=1):null};
 report.performanceAccepted=Object.values(report.performanceAcceptance).every(v=>v===true);
 await host.screenshot({path:'qa/runtime-browser-results/'+variant+'-'+count+'-'+browserName+'-host'+hostIndex+'.png'}).catch(()=>{});
}catch(error){report.passed=false;report.error=String(error.stack||error);report.stage=stage;report.errors=errors;report.failedApi=failedApi;report.providerBoundary=h.stats??null;
 report.ui=await Promise.all(pages.map(p=>p.evaluate(()=>({phase:document.body.dataset.phase,panel:document.getElementById('modal')?.dataset.panel,modal:document.getElementById('modalContent')?.textContent,toast:document.getElementById('toast')?.textContent})).catch(()=>null)));throw error;}
finally{
 await mkdir('qa/runtime-browser-results',{recursive:true});await writeFile('qa/runtime-browser-results/'+variant+'-'+count+'-'+browserName+'-host'+hostIndex+'.json',JSON.stringify(report,null,2));
 console.log('ATRIA_RUNTIME_BROWSER '+JSON.stringify(report));await browser.close();await h.close();
}

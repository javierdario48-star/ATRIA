// Private LAN QA, four V2 cases, real controls and independent browser processes.
// Observe only: no injected clinical state, movement, clock, receipts or XP.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {browserHarness} from './browser-harness.mjs';
import {clickHudAction} from './hud-actions.mjs';
import {clinical,send} from './cooperative-ui.mjs';
const mode=process.env.V5_LAB_MODE||'solo',shared=['coop','competitive'].includes(mode),sweep=process.env.V5_MULTIPLAYER_BUTTONS==='1';
assert(['solo','apprentice','coop','competitive'].includes(mode));
const cases=['RESP-01','VARIX-001','CARD-08','NEUR-01'],out='qa/v5-local-v2-platform-results/'+mode;
const report={sha:process.env.GITHUB_SHA||null,mode,realBrowser:true,physicalDevice:false,server:'temporary local SQLite',cases:[]};
await mkdir(out,{recursive:true});
async function dismissWheel(page){
 const wheel=page.locator('#patientWheel [data-patient-action="talk"]');
 if(await wheel.isVisible())await wheel.click();
}
async function submit(page,text){
 await page.locator('#dieInput').fill(text);await page.locator('#chatForm [type="submit"]').click();await page.locator('#dieInput').blur();
 if(await page.locator('#keyboardToggleButton').getAttribute('aria-pressed')==='true')await page.locator('#keyboardToggleButton').click();
}
async function frameSample(page){
 return page.evaluate(async()=>{
  const start=performance.now(),before=atriaV5.diagnostics(),intervals=[];
  let previous=start;
  await new Promise(resolve=>{function next(t){intervals.push(t-previous);previous=t;if(t-start>=2500)resolve();else requestAnimationFrame(next);}requestAnimationFrame(next);});
  const after=atriaV5.diagnostics(),elapsed=performance.now()-start,sorted=intervals.slice(1).sort((a,b)=>a-b);
  return {elapsedMs:Math.round(elapsed),appFrameCallbacks:after.frames-before.frames,callbacksPerSecond:Math.round((after.frames-before.frames)*1000/elapsed),
   p95AnimationIntervalMs:Math.round(sorted[Math.max(0,Math.ceil(sorted.length*.95)-1)]||0),frameErrors:after.frameErrors.count,
   heapBytes:performance.memory?.usedJSHeapSize??null,oneFrameLoop:after.raf===1,viewport:[innerWidth,innerHeight]};
 });
}
for(const [index,caseId] of cases.entries()){
 const players=shared?[2,3,4,4][index]:1,apiLatency=sweep?0:shared?[0,150,300,150][index]:0;
 let h;const browsers=[],contexts=[],pages=[],errors=[];
 let stage='boot';const result={caseId,players,apiLatency,passed:false};
 try{
  h=await browserHarness({durable:true,localV2:true,apiLatency});browsers.push(h.browser);
  const names=Array.from({length:players},(_,i)=>'Médico QA '+(i+1));
  for(let i=0;i<players;i++){
   if(i)browsers.push(await h.newBrowser());
   const mobile=shared?i===players-1:index%2===1;
   const ctx=await browsers[i].newContext(mobile?h.devices['Pixel 5']:{viewport:{width:1280,height:960}});
   contexts.push(ctx);const page=await ctx.newPage();pages.push(page);page.setDefaultTimeout(60000);
   page.on('pageerror',e=>errors.push({actor:i,type:e.name||'Error'}));
   await page.goto(h.url);await page.waitForFunction(()=>document.body.dataset.boot==='ready');
   await page.locator('#playerName').fill(names[i]);await page.locator('#enterButton').click();
   await page.waitForFunction(()=>atriaV5.snapshot().phase==='lobby');
   if(shared){await clickHudAction(page,'peopleButton');await page.locator('#modalClose').click();}
  }
  let host=pages[0];
  if(shared)await host.waitForFunction(n=>atriaV5.snapshot().others.length===n-1,players,{timeout:90000});
  stage='select V2 and mode';
  await clickHudAction(host,'guardButton');await host.locator('[data-mode="'+mode+'"]').click();
  await host.locator('input[name="guardScope"][value="specific"]').check();
  assert.deepEqual((await host.locator('#caseChoice option').evaluateAll(options=>options.map(o=>o.value))).sort(),cases.slice().sort());
  assert.equal(await host.locator('[data-guard-case]').count(),4);
  await host.locator('#caseChoice').selectOption(caseId);
  if(shared)for(const name of names.slice(1))await host.locator('#coopDoctors label').filter({hasText:name}).locator('input').check();
  await host.locator('[data-action="start-guard"]').click();
  if(shared){
   await host.getByRole('heading',{name:'Invitación enviada'}).waitFor();
   for(const guest of pages.slice(1)){await clickHudAction(guest,'peopleButton');await guest.locator('[data-action="join-coop"]').click();}
  }
  await Promise.all(pages.map(p=>p.waitForFunction(({mode,caseId,players,shared})=>{
   const s=atriaV5.snapshot(),d=atriaV5.diagnostics();
   return s.phase==='guard'&&s.mode===mode&&s.clinical?.patient.caseId===caseId&&(!shared||d.cooperative.durable&&s.clinical.room.members.length===players);
  },{mode,caseId,players,shared},{timeout:120000})));
  const initial=await clinical(host),uid=initial.patient.uid,roomId=initial.room.roomId;
  result.admitted=true;
  if(shared){assert(initial.shift.patients.every(p=>p.caseId===caseId));}
  stage='public reception and actual clinical order';
  await clickHudAction(host,'receptionButton');
  await host.locator('[data-action="reception-approach"][data-patient-uid="'+uid+'"]').click();
  await host.waitForFunction(({uid,shared})=>{
   const s=atriaV5.snapshot(),p=s.patients.find(p=>p.uid===uid);
   return p&&!s.player.moving&&Math.hypot(s.player.x-p.x,s.player.y-p.y)<100&&
    s.clinical?.patient.uid===uid&&(!shared||s.clinical.shift.confirmedFocusPatientUid===uid);
  },{uid,shared},{timeout:90000});
  await dismissWheel(host);
  const commandAt=Date.now();
  await send(host,'/monitor conectar');
  await host.waitForFunction(uid=>atriaV5.snapshot().clinical?.patient.uid===uid&&
   atriaV5.snapshot().clinical.patient.procedures?.monitor?.connected===true,uid,{timeout:120000});
  result.monitorConfirmedMs=Date.now()-commandAt;
  if(mode==='coop'){
   await Promise.all(pages.map(p=>p.waitForFunction(uid=>atriaV5.snapshot().clinical?.patient.uid===uid&&
    atriaV5.snapshot().clinical.patient.procedures?.monitor?.connected===true,uid,{timeout:90000})));
   stage='private team chat';
   const guest=pages.at(-1),message='Equipo V2 '+caseId;
   await guest.locator('[data-guard-channel="team"]').click();
   const started=Date.now();await submit(guest,message);
   await Promise.all(pages.map(p=>p.waitForFunction(text=>atriaV5.snapshot().clinical.communication.team.some(x=>x.text===text),message)));
   result.teamConfirmedMs=Date.now()-started;
  }
  if(mode==='competitive'){
   stage='ownership visibility';
   const owner=(await clinical(host)).competition.ownerId;assert(owner);
   await Promise.all(pages.slice(1).map(p=>p.waitForFunction(({uid,owner})=>
    atriaV5.snapshot().clinical?.shift.patients.some(x=>x.uid===uid&&x.ownerId===owner),{uid,owner})));
   for(const guest of pages.slice(1)){
    const s=await clinical(guest);
    if(s.patient.uid===uid)assert(!s.patient.administrationLog?.length&&s.canEdit===false,'rival clinical chart must remain private');
   }
  }
  if(sweep){
   stage='actual public clinical buttons';result.buttonChecks=[];
   // Test every clinical chart surface. Read-only opening is not a claim
   // that its associated medication, study, or disposition was executed.
   for(const [action,selector] of [['examination','#examRegions'],['clinical-history','#fullClinicalHistory'],['studies','#studyChoice'],['treatment','#therapyOrder']]){
    await clickHudAction(host,'peopleButton');await host.locator('[data-action="'+action+'"]').click();
    await host.locator(selector).waitFor({state:'visible'});
    if(action==='examination'){
     await host.locator('#examRegions [data-exam-region="general"]').click();
    }
    await host.locator('#modalClose').click();result.buttonChecks.push(action);
   }
   await clickHudAction(host,'peopleButton');await host.locator('[data-action="record-vitals"]').click();
   if(await host.locator('#modalClose').isVisible())await host.locator('#modalClose').click();
   result.buttonChecks.push('record-vitals');
   const tapPatient=async()=>{
    const xy=await host.evaluate(uid=>{
     const p=atriaV5.snapshot().patients.find(x=>x.uid===uid),r=atriaV5.diagnostics().renderer,b=document.getElementById('game').getBoundingClientRect();
     return {x:b.left+(p.x-r.camera.x)*r.scale+r.anchorX,y:b.top+(p.y-r.camera.y)*r.scale+r.anchorY};
    },uid);
    await host.mouse.click(xy.x,xy.y);await host.locator('#patientWheel').waitFor({state:'visible'});
   };
   for(const [action,selector] of [['diagnosis','#diagnosisInput'],['patient','#caseClosureOptions']]){
    await tapPatient();await host.locator('#patientWheel [data-patient-action="'+action+'"]').click();
    await host.locator(selector).waitFor({state:'visible'});await host.locator('#modalClose').click();result.buttonChecks.push(action);
   }
   await tapPatient();await host.locator('#patientWheel [data-patient-action="hint"]').click();
   await host.locator('#vegaClinicalHint').waitFor({state:'visible'});
   await host.waitForFunction(()=>atriaV5.snapshot().clinical.hintCount>=1);
   await host.locator('#vegaClinicalHint button').click();result.buttonChecks.push('hint');
   await host.screenshot({path:out+'/'+caseId+'-buttons.png'});
  }
  stage='sample frame cadence';
  result.frames=await Promise.all(pages.map(frameSample));assert(result.frames.every(x=>x.oneFrameLoop&&x.frameErrors===0));
  stage='recovery';
  if(shared){
   // Close only the original host tab; other real clients and SQLite remain.
   await host.close();host=await contexts[0].newPage();pages[0]=host;host.setDefaultTimeout(60000);
   host.on('pageerror',e=>errors.push({actor:'recovered',type:e.name||'Error'}));
   await host.goto(h.url);await host.waitForFunction(()=>document.body.dataset.boot==='ready');await host.locator('#enterButton').click();
   await host.waitForFunction(roomId=>atriaV5.diagnostics().cooperative.durable&&atriaV5.snapshot().clinical?.room.roomId===roomId,roomId,{timeout:120000});
   // Competitive recovery may select a read-only patient: confirm owner and exact monitor
   // through the public reception selection again, rather than assigning focus in QA.
   if(mode==='competitive'&&(await clinical(host)).patient.uid!==uid){
    await clickHudAction(host,'receptionButton');await host.locator('[data-action="reception-approach"][data-patient-uid="'+uid+'"]').click();
    await host.waitForFunction(uid=>atriaV5.snapshot().clinical?.patient.uid===uid&&atriaV5.snapshot().clinical?.shift.confirmedFocusPatientUid===uid,uid,{timeout:90000});
   }
  }else{
   await clickHudAction(host,'guardButton');await host.waitForFunction(()=>atriaV5.snapshot().phase==='lobby');
   await host.reload();await host.waitForFunction(()=>document.body.dataset.boot==='ready');await host.locator('#enterButton').click();
   await clickHudAction(host,'guardButton');await host.locator('[data-action="resume-local-guard"]').click();
   await host.waitForFunction(()=>atriaV5.snapshot().phase==='guard');
  }
  const recovered=await clinical(host);assert.equal(recovered.patient.uid,uid);assert.equal(recovered.room.roomId,roomId);
  assert.equal(recovered.patient.procedures?.monitor?.connected,true);assert.equal(recovered.progress.receipts.length,0);
  assert.deepEqual(errors,[]);result.recoveredSamePatient=true;result.passed=true;
 }catch(error){result.stage=stage;result.error=String(error?.message||error).slice(0,600);result.errors=errors;}
 finally{
  result.http=h?.requests.filter(r=>r.path==='/api/clinical').reduce((a,r)=>{const key=String(r.status);a[key]=(a[key]||0)+1;return a;},{})||{};
  report.cases.push(result);await writeFile(out+'/summary.json',JSON.stringify(report,null,2)+'\n');
  console.log('ATRIA_V2_LOCAL_PLATFORM '+JSON.stringify(result));
  for(const ctx of contexts)await ctx.close().catch(()=>{});
  for(const browser of browsers.slice(1))await browser.close().catch(()=>{});
  await h?.close().catch(()=>{});
 }
}
assert.equal(report.cases.length,4);
assert(report.cases.every(x=>x.passed),'V2 local browser findings remain; inspect summary');

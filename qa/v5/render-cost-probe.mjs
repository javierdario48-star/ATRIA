// Presentation-only ablations. The production sources and clinical state are
// unchanged; every temporary style is removed before the next measurement.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {roomWorkerdHarness} from './room-workerd-harness.mjs';
import {clickHudAction} from './hud-actions.mjs';
const players=Number(process.env.ATRIA_PLAYERS||1),browserName=process.env.ATRIA_BROWSER||'webkit',seconds=12;
assert([1,4].includes(players));
const pw=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const h=await roomWorkerdHarness({https:true}),browser=await pw[browserName].launch({headless:true});
const pages=[],cdps=[],errors=[],report={sourceSha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),players,browser:browserName,seconds,
 physicalDevice:false,networkThrottle:false,localProviderSimulation:true,productionModified:false,samples:[]};
async function sample(phase,probe,css=''){
 const styles=css?await Promise.all(pages.map(p=>p.addStyleTag({content:css}))):[];
 try{
  const before=await Promise.all(cdps.map(c=>c?.send('Performance.getMetrics')));
  const rows=await Promise.all(pages.map(p=>p.evaluate(ms=>new Promise(resolve=>{
   const started=performance.now(),frames=[];let last=started;
   function frame(now){frames.push(now-last);last=now;if(now-started<ms){requestAnimationFrame(frame);return;}
    const sorted=frames.slice().sort((a,b)=>a-b),q=p=>sorted[Math.ceil(sorted.length*p)-1]??null;
    resolve({fps:1000*frames.length/(last-started),frameMs:{p50:q(.5),p95:q(.95),p99:q(.99)},frames:frames.length,elapsedMs:last-started});
   }requestAnimationFrame(frame);
  }),seconds*1000)));
  const after=await Promise.all(cdps.map(c=>c?.send('Performance.getMetrics')));
  for(let i=0;i<rows.length;i++)if(after[i]){
   const a=Object.fromEntries(after[i].metrics.map(m=>[m.name,m.value])),b=Object.fromEntries(before[i].metrics.map(m=>[m.name,m.value]));
   rows[i].browserCpuMs=1000*(a.TaskDuration-b.TaskDuration);rows[i].heapBytes=a.JSHeapUsedSize;
  }
  report.samples.push({phase,probe,rows});console.log('ATRIA_RENDER_COST_SAMPLE '+JSON.stringify({phase,probe,rows}));
 }finally{await Promise.all(styles.map(s=>s.evaluate(s=>s.remove())));}
}
try{
 for(let i=0;i<players;i++){
  const context=await browser.newContext({ignoreHTTPSErrors:true,...(i===players-1?pw.devices['Pixel 5']:{viewport:{width:1280,height:960}})});
  const cookie=h.newCookie(),at=cookie.indexOf('=');await context.addCookies([{name:cookie.slice(0,at),value:cookie.slice(at+1),url:h.url+'/',secure:true,httpOnly:true,sameSite:'Strict'}]);
  const p=await context.newPage();pages.push(p);p.setDefaultTimeout(90000);p.on('pageerror',e=>errors.push(e.message));
  const c=browserName==='chromium'?await context.newCDPSession(p):null;if(c)await c.send('Performance.enable');cdps.push(c);
  await p.goto(h.url);await p.waitForFunction(()=>document.body.dataset.boot==='ready');
  await p.locator('#doctorName').fill('Doctor Cost '+String.fromCharCode(65+i));await p.locator('#welcomeNameForm button').click();
  await p.locator('#enterButton').click();await p.locator('#newDoctorPassword').fill('safe-test-password-123');await p.locator('#welcomePasswordForm button').click();
  await p.waitForFunction(()=>atriaV5.snapshot().phase==='lobby'&&document.getElementById('splash').hidden);
 }
 await sample('lobby','original');
 const host=pages[0];if(players>1)await host.waitForFunction(n=>atriaV5.snapshot().others.length===n-1,players);
 await clickHudAction(host,'guardButton');await host.locator('[data-mode="'+(players===1?'solo':'coop')+'"]').click();
 await host.locator('input[name="guardScope"][value="specific"]').check();await host.locator('#caseChoice').selectOption('RESP-01');
 if(players>1)for(let i=1;i<players;i++)await host.locator('#coopDoctors label').filter({hasText:'Doctor Cost '+String.fromCharCode(65+i)}).locator('input').check();
 await host.locator('[data-action="start-guard"]').click();
 if(players>1){await host.getByRole('heading',{name:'Invitación enviada',exact:true}).waitFor();for(const p of pages.slice(1)){await clickHudAction(p,'peopleButton');await p.locator('[data-action="join-coop"]').click();}}
 await Promise.all(pages.map(p=>p.waitForFunction(()=>atriaV5.snapshot().phase==='guard'&&atriaV5.diagnostics().cooperative.durable)));
 await Promise.all(pages.map(async p=>{
  await clickHudAction(p,'receptionButton');await p.locator('[data-action="reception-approach"]').first().click();
  await p.waitForFunction(()=>{const s=atriaV5.snapshot(),patient=s.entities.find(e=>e.kind==='patient');return patient&&!s.player.moving&&Math.hypot(patient.x-s.player.x,patient.y-s.player.y)<100;});
  if(await p.locator('#patientWheel [data-patient-action="talk"]').isVisible())await p.locator('#patientWheel [data-patient-action="talk"]').click();
 }));
 for(const [probe,css] of [
  ['original',''],
  ['without-backdrop','*,*::before,*::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'],
  ['canvas-layer','#game{transform:translateZ(0)}'],
  ['canvas-hidden','#game{visibility:hidden!important}'],
  ['original-restored','']
 ])await sample('guard',probe,css);
 assert.deepEqual(errors,[]);assert(pages.length===players);report.passed=true;
}finally{
 await mkdir('qa/render-cost-results',{recursive:true});await writeFile('qa/render-cost-results/'+players+'-'+browserName+'.json',JSON.stringify(report,null,2));
 console.log('ATRIA_RENDER_COST '+JSON.stringify(report));await browser.close();await h.close();
}

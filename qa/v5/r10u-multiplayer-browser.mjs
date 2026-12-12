// Real Chromium processes, production HTTP controllers, isolated account
// gateway + SQLite CAS fixture. This does not claim Supabase SQL reward credit.
import assert from 'node:assert/strict';
import {browserHarness} from './browser-harness.mjs';
import {accountGatewayFixture} from './account-fixture.mjs';
import {clickHudAction} from './hud-actions.mjs';
import {clinical,send} from './cooperative-ui.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const count=Number(process.env.R10U_PLAYERS);
assert([2,3,4].includes(count));
const h=await browserHarness({durable:true,r10u:true,accounts:accountGatewayFixture(),apiLatency:50});
const browsers=[h.browser],contexts=[],pages=[],errors=[];
const names=Array.from({length:count},(_,i)=>'Doctor R10U '+String.fromCharCode(65+i));
const report={players:count,sourceSha:process.env.GITHUB_SHA,isolated:true,liveSupabase:false,accountRewardCreditTested:false};
let stage='register accounts';
const account=p=>p.evaluate(async()=>{const r=await fetch('/api/account/session');return (await r.json()).account;});
async function enter(page,name){
 await page.goto(h.url);await page.waitForFunction(()=>document.body.dataset.boot==='ready');
 await page.locator('#doctorName').fill(name);await page.locator('#welcomeNameForm button').click();
 await page.locator('#enterButton').click();await page.locator('#newDoctorPassword').fill('safe-test-password-123');
 await page.locator('#welcomePasswordForm button').click();await page.waitForFunction(()=>atriaV5.snapshot().phase==='lobby'&&document.getElementById('splash').hidden);
 assert((await account(page))?.name===name);
}
async function approach(page,uid){
 await clickHudAction(page,'receptionButton');
 await page.locator('[data-action="reception-approach"]').first().click();
 await page.waitForFunction(uid=>{const s=atriaV5.snapshot(),p=s.entities.find(e=>e.kind==='patient'&&e.uid===uid)||s.entities.find(e=>e.kind==='patient');return p&&!s.player.moving&&Math.hypot(p.x-s.player.x,p.y-s.player.y)<100;},uid,{timeout:90000});
 if(await page.locator('#patientWheel [data-patient-action="talk"]').isVisible())await page.locator('#patientWheel [data-patient-action="talk"]').click();
}
try{
 for(let i=0;i<count;i++){
  if(i)browsers.push(await h.newBrowser());
  const ctx=await browsers[i].newContext(i===count-1?h.devices['Pixel 5']:{viewport:{width:1280,height:960}});contexts.push(ctx);
  const page=await ctx.newPage();pages.push(page);page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.message));await enter(page,names[i]);
 }
 report.accounts=count;
 stage='room invitation';
 let host=pages[0];
 await host.waitForFunction(n=>atriaV5.snapshot().others.length===n-1,count,{timeout:90000});
 await clickHudAction(host,'guardButton');await host.locator('[data-mode="coop"]').click();await host.locator('input[name="guardScope"][value="specific"]').check();await host.locator('#caseChoice').selectOption('RESP-01');
 for(const name of names.slice(1))await host.locator('#coopDoctors label').filter({hasText:name}).locator('input').check();
 await host.locator('[data-action="start-guard"]').click();await host.getByRole('heading',{name:'Invitación enviada',exact:true}).waitFor();
 for(const p of pages.slice(1)){await clickHudAction(p,'peopleButton');await p.locator('[data-action="join-coop"]').click();}
 await Promise.all(pages.map(p=>p.waitForFunction(n=>{const s=atriaV5.snapshot();return s.mode==='coop'&&s.clinical?.room.members.length===n&&atriaV5.diagnostics().cooperative.durable;},count,{timeout:120000})));
 const uid=(await clinical(host)).patient.uid;report.uid=uid;
 assert((await Promise.all(pages.map(clinical))).every(s=>s.patient.uid===uid));
 stage='real navigation';
 await Promise.all(pages.map(p=>approach(p,uid)));
 stage='concurrent nursing orders';
 const started=Date.now(),before=h.requests.length,storeBefore=h.persistence();
 await Promise.all(pages.map(p=>send(p,'Enfermera, hemograma')));
 await Promise.all(pages.map(p=>p.waitForFunction(()=>atriaV5.snapshot().clinical?.patient.orders.some(o=>o.id==='g_resp01_cbc'&&o.status==='done'),null,{timeout:90000})));
 const views=await Promise.all(pages.map(clinical));
 assert(views.every(v=>v.patient.uid===uid&&v.patient.orders.filter(o=>o.id==='g_resp01_cbc').length===1));
 assert(views.every(v=>v.patient.orders.find(o=>o.id==='g_resp01_cbc').sourceEventId===views[0].patient.orders.find(o=>o.id==='g_resp01_cbc').sourceEventId));
 assert(views.every(v=>v.room.transcript.filter(m=>m.text==='Enfermera, hemograma').length===count));
 report.nursing={elapsedMs:Date.now()-started,distinctAcquisitions:1,commands:count,requests:h.requests.length-before,persistenceBefore:storeBefore,persistenceAfter:h.persistence()};
 stage='idle traffic measurement';
 const start=Date.now(),index=h.requests.length,storeStart=h.persistence();await new Promise(resolve=>setTimeout(resolve,12000));
 const traffic=h.requests.slice(index).filter(x=>x.path.startsWith('/api/')),elapsedMs=Date.now()-start,storeEnd=h.persistence();
 report.idle={elapsedMs,requests:traffic.length,byRoute:Object.fromEntries([...new Set(traffic.map(x=>x.path+':'+(x.action||'')))].map(k=>[k,traffic.filter(x=>x.path+':'+(x.action||'')===k).length])),responseBytes:traffic.reduce((n,x)=>n+(x.responseBytes||0),0),writes:storeEnd.writes-storeStart.writes,reads:storeEnd.reads-storeStart.reads,conflicts:storeEnd.conflicts-storeStart.conflicts};
 stage='reconnect';
 await host.close();host=await contexts[0].newPage();pages[0]=host;host.on('pageerror',e=>errors.push(e.message));await host.goto(h.url);await host.waitForFunction(()=>document.body.dataset.boot==='ready');await host.locator('#welcomeContinue').click();
 await host.locator('[data-action="account-recover"]').click();
 await host.waitForFunction(uid=>atriaV5.snapshot().clinical?.patient.uid===uid&&atriaV5.snapshot().clinical.patient.orders.some(o=>o.id==='g_resp01_cbc'&&o.status==='done'),uid,{timeout:120000});
 assert.equal((await clinical(host)).patient.orders.filter(o=>o.id==='g_resp01_cbc').length,1);
 report.recovered=true;assert.deepEqual(errors,[]);report.passed=true;
} catch(error){report.passed=false;report.stage=stage;report.error=String(error.stack||error);throw error;}
finally{
 await mkdir('qa/r10u-browser-results',{recursive:true});await writeFile('qa/r10u-browser-results/'+count+'.json',JSON.stringify({...report,errors},null,2));console.log('ATRIA_R10U_BROWSER '+JSON.stringify({...report,errors}));
 for(const ctx of contexts)await ctx.close().catch(()=>{});for(const b of browsers.slice(1))await b.close().catch(()=>{});await h.close();
}

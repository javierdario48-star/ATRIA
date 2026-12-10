import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const {chromium,devices}=createRequire(import.meta.url)(process.env.ATRIA_PLAYWRIGHT_MODULE);
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']});
const ten=process.env.ATRIA_VISUAL_LAB==='ten';
const url=pathToFileURL(resolve(ten?'out-solo-html/ATRIA-5-V2-Diez-Visual.html':'out-solo-html/ATRIA-5-V2-Ocho-Visual.html')).href;
try{
 for(const caseId of (ten?['RESP-05','RESP-07','RESP-03','CARD-03']:['CARD-01','CARD-03']))for(const mobile of [false,true]){
  const ctx=await browser.newContext(mobile?devices['Pixel 5']:{viewport:{width:1280,height:960}});
  try{
   const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(60000);
   await page.goto(url);await page.waitForFunction(()=>document.body.dataset.boot==='ready');
   assert.equal(await page.locator('meta[name="atria-clinical-revision"]').getAttribute('content'),ten?'ten-v2-visual':'eight-v2-visual');
   await page.locator('#enterButton').click();
   await page.locator('#guardButton').click();await page.locator('[data-mode="solo"]').click();
   await page.locator('input[name="guardScope"][value="specific"]').check();assert.equal(await page.locator('#caseChoice option').count(),55);
   await page.locator('#caseChoice').selectOption(caseId);await page.locator('[data-action="start-guard"]').click();
   await page.waitForFunction(caseId=>atriaV5.snapshot().clinical?.patient.caseId===caseId,caseId);
   const uid=await page.evaluate(()=>atriaV5.snapshot().clinical.patient.uid);
   await page.locator('#receptionButton').click();await page.locator('[data-action="reception-approach"]').first().click();
   await page.waitForFunction(()=>{const s=atriaV5.snapshot(),p=s.entities.find(e=>e.kind==='patient');return p&&!s.player.moving&&Math.hypot(p.x-s.player.x,p.y-s.player.y)<100;});
   if(await page.locator('#patientWheel [data-patient-action="talk"]').isVisible())await page.locator('#patientWheel [data-patient-action="talk"]').click();
   await page.locator('#dieInput').fill('/signos');await page.locator('#chatForm [type="submit"]').click();
   await page.waitForFunction(()=>!!atriaV5.snapshot().clinical.patient.lastVitalsKnown);
   assert.equal(await page.evaluate(()=>atriaV5.snapshot().clinical.patient.uid),uid);
   const order=({'CARD-01':'g_card01_ecg','CARD-03':'g_card03_ecg','RESP-05':'g_resp05_ecg','RESP-07':'electrocardiograma','RESP-03':'g_resp03_cxr'})[caseId];
   await page.locator('#dieInput').fill('/estudio '+order);await page.locator('#chatForm [type="submit"]').click();
   await page.waitForFunction(id=>atriaV5.snapshot().clinical.patient.orders.some(o=>o.id===id&&o.status==='done'&&o.visual),order,{timeout:90000});
   const study=await page.evaluate(id=>atriaV5.snapshot().clinical.patient.orders.find(o=>o.id===id),order);
   assert.equal(study.visual.kind,caseId==='RESP-03'?'image':'ecg');
   if(caseId==='CARD-03')assert.equal(study.visual.pattern,'lvh-voltage');
   if(caseId==='RESP-03')assert.equal(study.visual.asset,'cxr-copd-lateral-v1');
   assert.deepEqual(errors,[]);console.log('ATRIA_OBSTRUCTIVE_OFFLINE_PASS '+JSON.stringify({caseId,mobile,uid}));
  }finally{await ctx.close();}
 }
}finally{await browser.close();}

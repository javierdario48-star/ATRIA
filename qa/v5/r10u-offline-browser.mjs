// Real file:// controls, native authority, no injected clinical commands.
import assert from 'node:assert/strict';
import {clickHudAction} from './hud-actions.mjs';
import {mkdir} from 'node:fs/promises';
await mkdir('out-solo-html/browser-evidence',{recursive:true});
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const {chromium,devices}=createRequire(import.meta.url)(process.env.ATRIA_PLAYWRIGHT_MODULE);
const url=pathToFileURL(resolve('out-solo-html/ATRIA-5-R10U-Staging.html')).href;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']});
try{
 for(const [mode,mobile] of [['solo',false],['apprentice',true]]){
  const ctx=await browser.newContext(mobile?devices['Pixel 5']:{viewport:{width:1280,height:960}});
  try{
   const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(60000);
   await page.goto(url);await page.waitForFunction(()=>document.body.dataset.boot==='ready');
   assert.equal(await page.locator('meta[name="atria-clinical-revision"]').getAttribute('content'),'r10u-ten-staging');
   await page.locator('#enterButton').click();
   await page.waitForFunction(()=>atriaV5.snapshot().phase==='lobby');
   assert.equal(await page.locator('#offlineTeamLab').isVisible(),false);
   await page.locator('#hudMenu > summary').click();
   await page.locator('#offlineTeamLabButton').click();
   assert.equal(await page.locator('#offlineTeamLab').isVisible(),true);
   await page.locator('#offlineTeamLabClose').click();
   assert.equal(await page.locator('#offlineTeamLab').isVisible(),false);
   await page.locator('#hudMenu > summary').click();
   await page.locator('#guardButton').click();
   await page.locator('[data-mode="'+mode+'"]').click();await page.locator('input[name="guardScope"][value="specific"]').check();
   assert.equal(await page.locator('#caseChoice option').count(),55);
   await page.locator('#caseChoice').selectOption('RESP-01');await page.locator('[data-action="start-guard"]').click();
   await page.waitForFunction(()=>atriaV5.snapshot().clinical?.patient.caseId==='RESP-01');
   const uid=await page.evaluate(()=>atriaV5.snapshot().clinical.patient.uid);
   await clickHudAction(page,'receptionButton');await page.locator('[data-action="reception-approach"]').first().click();
   await page.waitForFunction(()=>{const s=atriaV5.snapshot(),p=s.entities.find(e=>e.kind==='patient');return p&&!s.player.moving&&Math.hypot(p.x-s.player.x,p.y-s.player.y)<100;});
   if(await page.locator('#patientWheel [data-patient-action="talk"]').isVisible())await page.locator('#patientWheel [data-patient-action="talk"]').click();
   await page.locator('#dieInput').fill('/estudio hemograma');await page.locator('#chatForm [type="submit"]').click();
   await page.waitForFunction(()=>atriaV5.snapshot().clinical.patient.orders.some(o=>o.status==='done'&&o.result&&/hemograma/i.test(o.label)),null,{timeout:90000});
   assert.equal(await page.evaluate(()=>atriaV5.snapshot().clinical.patient.uid),uid);
   assert.deepEqual(errors,[]);
   await page.screenshot({path:'out-solo-html/browser-evidence/'+mode+'.png'});
   console.log('R10U_OFFLINE_PASS '+JSON.stringify({mode,mobile,uid}));
  }finally{await ctx.close();}
 }
}finally{await browser.close();}

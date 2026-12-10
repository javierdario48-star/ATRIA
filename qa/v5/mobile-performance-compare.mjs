import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium,devices}=createRequire(import.meta.url)(process.env.ATRIA_PLAYWRIGHT_MODULE);
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']});
const paths={old:process.env.ATRIA_PERF_OLD,recent:process.env.ATRIA_PERF_RECENT,fixed:process.env.ATRIA_PERF_FIXED};
const rows=[],out='qa/v5-mobile-performance-results';
await mkdir(out,{recursive:true});
const sample=page=>page.evaluate(async()=>{
 const before=atriaV5.diagnostics().frames, gaps=[];
 const start=performance.now();let prior=start;
 await new Promise(done=>{function frame(t){gaps.push(t-prior);prior=t;if(performance.now()-start>=4000)done();else requestAnimationFrame(frame);}requestAnimationFrame(frame);});
 const elapsed=performance.now()-start,frames=atriaV5.diagnostics().frames-before;
 const sorted=gaps.slice(1).sort((a,b)=>a-b);
 const q=p=>sorted[Math.min(sorted.length-1,Math.floor(sorted.length*p))]??null;
 return {elapsed,frames,fps:1000*frames/elapsed,medianMs:q(.5),p95Ms:q(.95),longFrames:sorted.filter(x=>x>50).length,keyboard:atriaV5.diagnostics().keyboard.open};
});
try{
 // Same case, viewport and throttling; rotated test order limits warmup bias.
 for(const [index,caseId] of ['RESP-01','CARD-08'].entries()){
  const versions=index===0?['old','recent','fixed']:['fixed','recent','old'];
  for(const version of versions){
   const ctx=await browser.newContext(devices['Pixel 5']);
   try{
    const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(60000);
    const cdp=await ctx.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
    await page.goto(pathToFileURL(resolve(paths[version])).href);
    await page.waitForFunction(()=>document.body.dataset.boot==='ready');
    const sha=await page.locator('meta[name="atria-source-sha"]').getAttribute('content');
    await page.locator('#enterButton').click();await page.locator('#guardButton').click();
    await page.locator('[data-mode="solo"]').click();await page.locator('input[name="guardScope"][value="specific"]').check();
    await page.locator('#caseChoice').selectOption(caseId);await page.locator('[data-action="start-guard"]').click();
    await page.waitForFunction(id=>atriaV5.snapshot().clinical?.patient.caseId===id,caseId);
    await page.locator('#receptionButton').click();await page.locator('[data-action="reception-approach"]').first().click();
    await page.waitForFunction(()=>{const s=atriaV5.snapshot(),p=s.entities.find(e=>e.kind==='patient');return p&&!s.player.moving&&Math.hypot(p.x-s.player.x,p.y-s.player.y)<100;});
    if(await page.locator('#patientWheel [data-patient-action="talk"]').isVisible())await page.locator('#patientWheel [data-patient-action="talk"]').click();
    await page.waitForTimeout(1000);
    const idle=await sample(page);
    await page.locator('#dieInput').click();
    await page.locator('#dieInput').fill('Enfermera, Hemograma + bioquímica + LDH');
    await page.waitForTimeout(600);
    const typing=await sample(page);
    assert.equal(typing.keyboard,true,'custom mobile keyboard must be open');
    await page.locator('#chatForm [type="submit"]').click();
    await page.waitForTimeout(3000);
    const orders=await page.evaluate(()=>atriaV5.snapshot().clinical.patient.orders.map(o=>({id:o.id,label:o.label,status:o.status,reason:o.reason})));
    const afterOrder=await sample(page);
    rows.push({version,sha,caseId,idle,typing,afterOrder,orders,errors,physicalAndroid:false,cpuThrottle:4});
    console.log('ATRIA_MOBILE_PERF '+JSON.stringify(rows.at(-1)));
    await writeFile(out+'/comparison.json',JSON.stringify(rows,null,2));
    assert.deepEqual(errors,[]);
    if(version==='fixed'){
     assert(orders.some(o=>o.id==='bioquimica'&&o.status!=='unavailable'),'bioquímica must be independently acquired');
     assert(orders.some(o=>o.id==='ldh'&&o.status!=='unavailable'),'LDH must be independently acquired');
     assert(orders.some(o=>/hemograma/i.test(o.label)&&o.status!=='unavailable'),'hemogram must be acquired');
    }
   }finally{await ctx.close();}
  }
 }
 console.log('ATRIA_MOBILE_PERF_COMPLETE '+JSON.stringify(rows.map(({version,caseId,idle,typing,afterOrder})=>({version,caseId,idleFPS:idle.fps,typingFPS:typing.fps,afterOrderFPS:afterOrder.fps,typingP95:typing.p95Ms}))));
}finally{await browser.close();}

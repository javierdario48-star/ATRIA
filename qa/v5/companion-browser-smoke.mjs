// Same driver used against the existing Codespaces server, tested in CI.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {browserHarness} from './browser-harness.mjs';
import {companions} from './companion-intents.mjs';
import {startCompanion} from './companion-player.mjs';
import {createCompanionAudit} from './companion-audit.mjs';
import {runLivePlayer} from './companion-live-player.mjs';
const audit=createCompanionAudit(),out='qa/v5-companion-results';
const h=await browserHarness({durable:true,localV2:true,apiLatency:0});
const browsers=[h.browser],contexts=[],bots=[];
try{
 const result=await runLivePlayer({browser:h.browser,url:h.url,audit,afterEnter:async()=>{
  for(const bot of companions){
   const browser=await h.newBrowser();browsers.push(browser);const c=await browser.newContext({viewport:{width:1280,height:960}});contexts.push(c);
   bots.push(await startCompanion({page:await c.newPage(),bot,audit,url:h.url,pace:.6}));
  }
 }});
 assert(result.passed,JSON.stringify({stage:result.stage,error:result.error,checks:result.checks}));
 const report=audit.report();
 assert(report.coverage['friend-request-accepted']>=2);
 assert(report.coverage['invitation-accepted']>=2);
 assert(report.coverage['companion-entered-guard']>=2);
 assert(report.coverage['companion-task-receipt']>=2);
 assert.deepEqual(report.findings,[]);
 console.log('ATRIA COMPANIONS PASS '+JSON.stringify(report.coverage));
}finally{
 for(const c of contexts)await c.close().catch(()=>{});
 await Promise.allSettled(bots.map(b=>b.stop()));
 for(const b of browsers.slice(1))await b.close().catch(()=>{});
 await h.close();await mkdir(out,{recursive:true});await writeFile(out+'/summary.json',JSON.stringify(audit.report(),null,2)+'\n');
}

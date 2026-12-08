// A real third browser drives the same UI as a human. No route mocks.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {browserHarness} from './browser-harness.mjs';
import {companions} from './companion-intents.mjs';
import {startCompanion,observeCompanionClient} from './companion-player.mjs';
import {createCompanionAudit} from './companion-audit.mjs';
import {clickHudAction} from './hud-actions.mjs';
const audit=createCompanionAudit(),out='qa/v5-companion-results';
const h=await browserHarness({durable:true,localV2:true,apiLatency:0});
const browsers=[h.browser],contexts=[],bots=[];
let stage='boot';
try{
 const ctx=await h.browser.newContext({viewport:{width:1280,height:960}});contexts.push(ctx);
 const human=await ctx.newPage();human.setDefaultTimeout(60000);observeCompanionClient(human,'Jugador QA',audit);
 await human.goto(h.url);await human.waitForFunction(()=>document.body.dataset.boot==='ready');
 await human.locator('#playerName').fill('Jugador QA');await human.locator('#enterButton').click();
 for(const bot of companions){
  const browser=await h.newBrowser();browsers.push(browser);const c=await browser.newContext({viewport:{width:1280,height:960}});contexts.push(c);
  bots.push(await startCompanion({page:await c.newPage(),bot,audit,url:h.url,pace:.6}));
 }
 stage='visible roster and friendship';
 await human.waitForFunction(()=>atriaV5.snapshot().others.length===2);
 for(const bot of companions){
  await clickHudAction(human,'peopleButton');
  await human.locator('#lobbyContacts [data-action="inspect-player"]').filter({hasText:bot.name}).click();
  await human.locator('[data-action="add-friend"]').click();await human.locator('#modalClose').click();
  await clickHudAction(human,'peopleButton');
  await human.locator('#lobbyContacts [data-action="inspect-player"]').filter({hasText:bot.name+' · disponible · Amigo'}).waitFor({timeout:45000});
  await human.locator('#modalClose').click();
 }
 stage='real cooperative invitation';
 await clickHudAction(human,'guardButton');await human.locator('[data-mode="coop"]').click();
 await human.locator('input[name="guardScope"][value="specific"]').check();
 await human.locator('#caseChoice').selectOption('RESP-01');
 for(const bot of companions)await human.locator('#coopDoctors label').filter({hasText:bot.name}).locator('input').check();
 await human.locator('[data-action="start-guard"]').click();
 await human.waitForFunction(()=>atriaV5.snapshot().clinical?.room.members.length===3&&atriaV5.diagnostics().cooperative.durable,null,{timeout:120000});
 const room=await human.evaluate(()=>atriaV5.snapshot().clinical.room.roomId);
 await Promise.all(bots.map(b=>b.page.waitForFunction(room=>atriaV5.snapshot().clinical?.room.roomId===room,room,{timeout:120000})));
 stage='human directs companion by real team chat';
 await human.locator('[data-guard-channel="team"]').click();
 await human.locator('#dieInput').fill('Martín, toma signos');await human.locator('#chatForm [type="submit"]').click();
 await human.waitForFunction(()=>atriaV5.snapshot().clinical.communication.team.some(r=>r.text.includes('medir los signos')),null,{timeout:90000});
 stage='native clinical receipts and shared state';
 await human.waitForFunction(()=>atriaV5.snapshot().clinical.patient.procedures?.monitor?.connected===true,null,{timeout:120000});
 await human.waitForFunction(()=>atriaV5.snapshot().clinical.room.transcript.some(x=>x.text==='¿Tiene alergias?'),null,{timeout:90000});
 const report=audit.report();
 assert(report.coverage['friend-request-accepted']>=2);
 assert(report.coverage['invitation-accepted']>=2);
 assert(report.coverage['companion-entered-guard']>=2);
 assert(report.coverage['companion-task-receipt']>=2);
 assert.deepEqual(report.findings,[]);
 console.log('ATRIA COMPANIONS PASS '+JSON.stringify(report.coverage));
}catch(e){audit.botIssue('test-driver',stage,e.message);throw e;}
finally{
 for(const c of contexts)await c.close().catch(()=>{});
 await Promise.allSettled(bots.map(b=>b.stop()));
 for(const b of browsers.slice(1))await b.close().catch(()=>{});
 await h.close();await mkdir(out,{recursive:true});await writeFile(out+'/summary.json',JSON.stringify(audit.report(),null,2)+'\n');
}

// Independent player against the already-running private QA server.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import {companions} from './companion-intents.mjs';
import {observeCompanionClient} from './companion-player.mjs';
import {createCompanionAudit} from './companion-audit.mjs';
import {clickHudAction} from './hud-actions.mjs';
export async function runLivePlayer({browser,url,audit=createCompanionAudit(),name='Jugador QA',afterEnter=async()=>{},presenceTimeout=45000}){
 const checks=[];let stage='inicio',room=null,availability=null;
 const ok=label=>{checks.push(label);console.log('OK: '+label);};
 const ctx=await browser.newContext({viewport:{width:1280,height:960}});
 try{
  const human=await ctx.newPage();human.setDefaultTimeout(60000);observeCompanionClient(human,name,audit);
  await human.goto(url);await human.waitForFunction(()=>document.body.dataset.boot==='ready');
  await human.locator('#playerName').fill(name);await human.locator('#enterButton').click();
  await afterEnter();
  stage='presencia de ambos compañeros';
  try{
   await human.waitForFunction(names=>names.every(name=>atriaV5.snapshot().others.some(x=>x.name===name)),companions.map(x=>x.name),{timeout:presenceTimeout});
  }catch(error){
   // A doctor in a previous guard may be absent from the lobby roster.
   // This is a precondition failure, not proof of a network or engine defect.
   const visiblePeers=await human.evaluate(()=>atriaV5.snapshot().others.map(x=>x.name)).catch(()=>[]);
   let directory=[];
   try{await clickHudAction(human,'peopleButton');directory=await human.locator('#lobbyContacts [data-action="inspect-player"]').allTextContents();}catch{}
   availability=companions.map(bot=>({name:bot.name,visibleInLobby:visiblePeers.includes(bot.name),contact:directory.find(row=>row.startsWith(bot.name+' · '))||null}));
   throw Error('Compañeros no disponibles en el lobby. Pueden estar en una guardia previa o desconectados. '+JSON.stringify(availability));
  }
  ok('Ambos compañeros visibles desde un cliente nuevo');
  stage='amistades';
  for(const bot of companions){
   await clickHudAction(human,'peopleButton');
   const contact=human.locator('#lobbyContacts [data-action="inspect-player"]').filter({hasText:bot.name});
   await contact.waitFor({timeout:15000});
   assert.match(await contact.innerText(),/ · disponible(?: · Amigo)?$/,'El compañero debe estar libre en el lobby: '+bot.name);
   await contact.click();
   await human.locator('[data-action="add-friend"]').click();await human.locator('#modalClose').click();
   await clickHudAction(human,'peopleButton');
   await human.locator('#lobbyContacts [data-action="inspect-player"]').filter({hasText:bot.name+' · disponible · Amigo'}).waitFor({timeout:45000});
   await human.locator('#modalClose').click();
   ok('Amistad aceptada por '+bot.name);
  }
  stage='invitación cooperativa';
  await clickHudAction(human,'guardButton');await human.locator('[data-mode="coop"]').click();
  await human.locator('input[name="guardScope"][value="specific"]').check();
  await human.locator('#caseChoice').selectOption('RESP-01');
  for(const bot of companions)await human.locator('#coopDoctors label').filter({hasText:bot.name}).locator('input').check();
  await human.locator('[data-action="start-guard"]').click();
  await human.waitForFunction(()=>atriaV5.snapshot().clinical?.room.members.length===3&&atriaV5.diagnostics().cooperative.durable,null,{timeout:120000});
  room=await human.evaluate(()=>atriaV5.snapshot().clinical.room.roomId);
  ok('Guardia cooperativa de tres miembros, autoridad persistente');
  stage='chat de equipo';
  await human.locator('[data-guard-channel="team"]').click();
  await human.locator('#dieInput').fill('Martín, toma signos');await human.locator('#chatForm [type="submit"]').click();
  await human.waitForFunction(()=>atriaV5.snapshot().clinical.communication.team.some(r=>r.text.includes('medir los signos')),null,{timeout:90000});
  ok('Martín responde a la indicación por Equipo');
  stage='monitor y anamnesis';
  await human.waitForFunction(()=>atriaV5.snapshot().clinical.patient.procedures?.monitor?.connected===true,null,{timeout:120000});
  ok('Monitor confirmado por el servidor y visible en el tercer cliente');
  await human.waitForFunction(()=>atriaV5.snapshot().clinical.room.transcript.some(x=>x.text==='¿Tiene alergias?'),null,{timeout:90000});
  ok('Anamnesis de Lucía visible en el tercer cliente');
  stage='auditor del jugador';
  assert.deepEqual(audit.report().findings,[]);
  return {passed:true,checks,room,audit:audit.report(),note:'Solo comprueba el recorrido descrito; no certifica cierres, muerte, XP ni WAN.'};
 }catch(error){
  return {passed:false,stage,error:String(error.message).slice(0,700),checks,room,availability,audit:audit.report()};
 }finally{await ctx.close().catch(()=>{});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 if(process.env.CODESPACES!=='true')throw Error('Ejecutar solo en Codespaces con el laboratorio ya iniciado.');
 const url='http://127.0.0.1:8080';
 const require=createRequire(import.meta.url);
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||process.env.HOME+'/.cache/atria-companions-tools/node_modules/playwright');
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-timer-throttling']});
 let report;
 try{report=await runLivePlayer({browser,url,name:'Jugador QA '+Date.now().toString(36).slice(-6)});}
 finally{await browser.close();}
 await mkdir('qa/v5-companion-results',{recursive:true});
 await writeFile('qa/v5-companion-results/live-player.json',JSON.stringify(report,null,2)+'\n');
 console.log('\n'+(report.passed?'PRUEBA APROBADA':'PRUEBA NO COMPLETADA: '+report.stage+' · '+report.error));
 console.log('Informe: qa/v5-companion-results/live-player.json');
 console.log('Servidor y compañeros siguen activos. Esta prueba creó una guardia de QA independiente, no utilizó tu identidad.');
 if(!report.passed)process.exitCode=1;
}

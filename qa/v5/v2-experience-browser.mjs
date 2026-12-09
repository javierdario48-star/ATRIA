// End-to-end acceptance, not an artificial clinical-state injector.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {browserHarness} from './browser-harness.mjs';
import {clickHudAction} from './hud-actions.mjs';
import {clinical,send,chooseDestination} from './cooperative-ui.mjs';
const mode=process.env.V5_EXPERIENCE_MODE;
assert(['coop','competitive'].includes(mode));
const h=await browserHarness({durable:true,localV2:true,apiLatency:0});
const browsers=[h.browser],contexts=[],pages=[],errors=[],names=['Dra. Ana QA','Dr. Bruno QA'];
const out='qa/v5-v2-experience/'+mode,report={sha:process.env.GITHUB_SHA||null,mode,caseId:'RESP-01',passed:false,checks:[],errors};
await mkdir(out,{recursive:true});
let stage='boot';
const mark=label=>{report.checks.push(label);console.log('ATRIA EXPERIENCE OK '+mode+' '+label);};
async function closeDialog(p){if(await p.locator('#modalClose').isVisible())await p.locator('#modalClose').click();}
async function keyboard(p){if(await p.locator('#keyboardToggleButton').getAttribute('aria-pressed')==='true')await p.locator('#keyboardToggleButton').click();}
async function text(p,value){await p.locator('#dieInput').fill(value);await p.locator('#chatForm [type="submit"]').click();await p.locator('#dieInput').blur();await keyboard(p);}
async function lobbyChat(value,sender){
 await text(sender,value);
 await Promise.all(pages.map(p=>p.waitForFunction(value=>[...document.querySelectorAll('#chatHistory .line')].filter(x=>x.textContent.includes(value)).length===1,value)));
}
async function roster(){
 await Promise.all(pages.map((p,i)=>p.waitForFunction(name=>atriaV5.snapshot().phase==='lobby'&&atriaV5.snapshot().others.some(x=>x.name===name),names[1-i],{timeout:90000})));
}
async function invite(caseId,oldRoom=null){
 const [host,guest]=pages;
 await clickHudAction(host,'guardButton');await host.locator('[data-mode="'+mode+'"]').click();
 await host.locator('input[name="guardScope"][value="specific"]').check();await host.locator('#caseChoice').selectOption(caseId);
 await host.locator('#coopDoctors label').filter({hasText:names[1]}).locator('input').check();
 await host.locator('[data-action="start-guard"]').click();
 await host.getByRole('heading',{name:'Invitación enviada'}).waitFor();
 await guest.locator('#coopInviteNotice').waitFor({state:'visible',timeout:45000});
 await guest.locator('#coopInviteAccept').click();
 await Promise.all(pages.map(p=>p.waitForFunction(({mode,caseId,oldRoom})=>{
  const s=atriaV5.snapshot();
  return s.phase==='guard'&&s.mode===mode&&atriaV5.diagnostics().cooperative.durable&&s.clinical?.room.members.length===2&&s.clinical.patient.caseId===caseId&&s.clinical.room.roomId!==oldRoom;
 },{mode,caseId,oldRoom},{timeout:120000})));
 return (await clinical(host)).room.roomId;
}
async function approach(p,uid){
 await closeDialog(p);await keyboard(p);await clickHudAction(p,'receptionButton');
 await p.locator('[data-action="reception-approach"][data-patient-uid="'+uid+'"]').click();
 await p.waitForFunction(uid=>{
  const s=atriaV5.snapshot();return s.clinical?.shift.confirmedFocusPatientUid===uid&&s.clinical.patient.uid===uid&&!s.player.moving;
 },uid,{timeout:90000});
 if(await p.locator('#patientWheel [data-patient-action="talk"]').isVisible())await p.locator('#patientWheel [data-patient-action="talk"]').click();
}
async function care(p,value){await send(p,value);await keyboard(p);}
try{
 browsers.push(await h.newBrowser());
 for(let i=0;i<2;i++){
  const ctx=await browsers[i].newContext(i?h.devices['Pixel 5']:{viewport:{width:1280,height:960}});
  contexts.push(ctx);const p=await ctx.newPage();pages.push(p);p.setDefaultTimeout(60000);
  p.on('pageerror',e=>errors.push({actor:i,error:e.message}));
  await p.goto(h.url);await p.waitForFunction(()=>document.body.dataset.boot==='ready');
  await p.locator('#playerName').fill(names[i]);await p.locator('#enterButton').click();
  await p.waitForFunction(()=>atriaV5.snapshot().phase==='lobby');
  await clickHudAction(p,'peopleButton');await closeDialog(p);
 }
 const [host,guest]=pages;
 stage='lobby presence and bidirectional conversation';await roster();
 await lobbyChat('Hola Bruno, vamos a la guardia',host);await lobbyChat('Hola Ana, listo para jugar',guest);mark(stage);
 stage='friendship and notifications';
 await clickHudAction(host,'peopleButton');
 await host.locator('#lobbyContacts [data-action="inspect-player"]').filter({hasText:names[1]}).click();
 await host.locator('[data-action="add-friend"]').click();await closeDialog(host);
 await guest.locator('#friendRequestNotice').waitFor({state:'visible',timeout:45000});
 await guest.locator('#friendRequestAccept').click();await guest.locator('#friendRequestNotice').waitFor({state:'hidden'});
 await clickHudAction(host,'peopleButton');await host.locator('#lobbyContacts [data-action="inspect-player"]').filter({hasText:names[1]+' · disponible · Amigo'}).waitFor();await closeDialog(host);mark(stage);
 stage='accepted invitation, shared ward';const room=await invite('RESP-01');
 const opening=(await clinical(host)).shift.patients,uid=opening[0].uid;
 assert(opening.every(x=>x.caseId==='RESP-01'));assert.equal(opening.length,mode==='coop'?1:2);
 assert.equal(new Set(opening.map(x=>x.uid)).size,opening.length);
 assert.equal(new Set(opening.map(x=>x.bedId)).size,opening.length);mark(stage);
 stage='patient allocation';
 await approach(host,uid);
 if(mode==='coop'){
  await approach(guest,uid);
  assert.equal((await clinical(guest)).patient.uid,uid);
  await guest.locator('[data-guard-channel="team"]').click();await text(guest,'Ana, me encargo de la anamnesis');
  await host.waitForFunction(()=>atriaV5.snapshot().clinical.communication.team.some(x=>x.text==='Ana, me encargo de la anamnesis'));
  await guest.locator('[data-guard-channel="clinical"]').click();
 }else{
  await approach(guest,opening[1].uid);
  const hs=await clinical(host),gs=await clinical(guest);
  assert.notEqual(hs.competition.ownerId,gs.competition.ownerId);assert.equal(gs.patient.uid,opening[1].uid);
  assert.equal(gs.room.transcript.some(x=>x.patientUid===uid),false);
 }
 mark(stage);
 stage='clinical care through public controls';
 for(const value of ['¿Desde cuándo?','¿Antecedentes?','¿Tiene alergias?','¿Con quién vive?'])await care(mode==='coop'?guest:host,value);
 for(const value of ['/monitor conectar','/examen general','/examen inspection','/examen auscultation','/examen percussion','/examen palpation','/diagnostico neumonía adquirida en la comunidad','/estudio g_resp01_cxr','Enfermera amoxicilina 1000 mg oral'])await care(host,value);
 await host.waitForFunction(()=>atriaV5.snapshot().clinical.patient.administrationLog.some(x=>x.id==='amoxicillin'),null,{timeout:90000});
 mark(stage);
 stage='patient stabilization and native closure eligibility';let oxygen=false,ready=false;
 const deadline=Date.now()+260000;
 while(Date.now()<deadline){
  const s=await clinical(host);assert(!s.patient.patientDied,'native death during positive scenario');
  if(s.eligibleDestinations.includes('alta')){ready=true;break;}
  if(!oxygen&&(s.patient.policyState?.complications||[]).some(x=>x.status!=='recovered')){await care(host,'Enfermera oxígeno 4 L/min');oxygen=true;}
  await care(host,'/reevaluar');await host.waitForTimeout(2500);
 }
 assert(ready,'native alta not eligible');mark(stage);
 stage='actual closure button and scoreboard';await chooseDestination(host,'alta');
 await host.waitForFunction(()=>atriaV5.snapshot().clinical.patient.caseEnded,null,{timeout:60000});
 await host.locator('#caseResult').waitFor({state:'visible'});
 const final=await clinical(host);assert(final.patient.closure.closed);assert.equal(final.patient.closure.destination,'alta');
 const receipt=final.progress.receipts.find(r=>r.patientUid===uid);assert(receipt);assert(receipt.xp>0);
 await guest.waitForFunction(uid=>atriaV5.snapshot().clinical.shift.outcomes.some(o=>o.patientUid===uid&&o.closed),uid);
 const peer=await clinical(guest);
 if(mode==='coop'){
  assert.equal(peer.patient.uid,uid);
  assert.equal(peer.progress.receipts.filter(r=>r.patientUid===uid).length,1);
  assert.equal(peer.progress.receipts.find(r=>r.patientUid===uid).xp,receipt.xp);
  for(const p of pages)await p.waitForFunction(()=>document.querySelector('#guardScoreboard .guard-score-metrics b')?.textContent==='1');
 }else{
  assert.equal(peer.progress.receipts.filter(r=>r.patientUid===uid).length,0);
  assert.equal(peer.patient.uid,opening[1].uid);
  for(const p of pages)await p.waitForFunction(name=>[...document.querySelectorAll('#guardScoreboard .guard-score-player')].some(x=>x.textContent.includes(name)&&x.textContent.includes('Casos 1')),names[0]);
 }
 report.reward={score:final.patient.closure.quality.score,xp:receipt.xp,peerXP:peer.progress.receipts.find(r=>r.patientUid===uid)?.xp??0};
 await host.screenshot({path:out+'/closure.png'});mark(stage);
 stage='reload after reward';
 const oldXP=final.progress.xp;
 await host.reload();await host.waitForFunction(()=>document.body.dataset.boot==='ready');await host.locator('#enterButton').click();
 await host.waitForFunction(room=>atriaV5.snapshot().clinical?.room.roomId===room,room,{timeout:120000});
 const resumed=await clinical(host);
 assert.equal(resumed.progress.xp,oldXP);assert.equal(resumed.progress.receipts.filter(r=>r.patientUid===uid).length,1);mark(stage);
 stage='both return to lobby with persistent XP';
 for(const p of pages){await closeDialog(p);await clickHudAction(p,'guardButton');await p.waitForFunction(()=>atriaV5.snapshot().phase==='lobby');}
 await roster();await lobbyChat('Guardia terminada, vamos otra vez',host);
 await host.waitForFunction(xp=>document.getElementById('playerProgress').textContent.includes(String(xp)),oldXP);mark(stage);
 stage='new invitation without restarting the game';const nextRoom=await invite('VARIX-001',room);assert.notEqual(nextRoom,room);mark(stage);
 assert.deepEqual(errors,[]);report.passed=true;
}catch(e){
 report.failedStage=stage;report.error=String(e.stack||e).slice(0,2200);
 for(let i=0;i<pages.length;i++)await pages[i].screenshot({path:out+'/failed-'+i+'.png'}).catch(()=>{});
}finally{
 await writeFile(out+'/summary.json',JSON.stringify(report,null,2)+'\n');console.log('ATRIA_EXPERIENCE_SUMMARY '+JSON.stringify(report));
 for(const c of contexts)await c.close().catch(()=>{});for(const b of browsers.slice(1))await b.close().catch(()=>{});await h.close();
}
assert(report.passed,'experience flow not certified: '+report.failedStage);

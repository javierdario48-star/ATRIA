import {setTimeout as delay} from 'node:timers/promises';
import {clickHudAction} from './hud-actions.mjs';
import {intent,socialReply,companions,normal} from './companion-intents.mjs';
const visible=async(p,s)=>p.locator(s).first().isVisible();
const button=async(p,s)=>{const b=p.locator(s).first();if(!await b.isVisible()||!await b.isEnabled())return false;await b.click({timeout:5000});return true;};
export function observeCompanionClient(page,name,audit){
 page.on('pageerror',e=>audit.error(name,e.message));
 page.on('response',async response=>{
  try{
   if(new URL(response.url()).pathname!=='/api/clinical')return;
   const body=await response.json().catch(()=>null);
   audit.response(name,response.status(),body,response.request().postDataJSON());
  }catch{/* HTTP event can expire when page closes. */}
 });
}
async function closeModal(p){if(await visible(p,'#modalClose'))await button(p,'#modalClose');}
async function keyboard(p){if(await p.locator('#keyboardToggleButton').getAttribute('aria-pressed')==='true')await button(p,'#keyboardToggleButton');}
async function channel(p,name){if(await visible(p,'[data-guard-channel="'+name+'"]'))await button(p,'[data-guard-channel="'+name+'"]');}
async function chat(p,text,ch=null){
 if(ch)await channel(p,ch);
 await p.locator('#dieInput').fill(text,{timeout:5000});await p.locator('#chatForm [type="submit"]').click({timeout:5000});await p.locator('#dieInput').blur();await keyboard(p);
}
async function rows(p){
 // Only player-visible DOM transcript. No access to hidden diagnosis, engine,
 // case IDs, future vitals, session internals or another player's memory.
 return p.locator('#chatHistory .line').evaluateAll(items=>items.map((el,i)=>{
  const name=el.querySelector('b')?.textContent?.replace(/:$/,'')||'';
  return {id:el.dataset.messageId||i+':'+el.textContent,role:el.dataset.role||'',name,text:[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim()};
 }));
}
async function clinicalCommand(page,text){
 // Watch the real outbound command and its server ACK, not a local echo.
 const response=page.waitForResponse(async res=>{
  try{
   if(new URL(res.url()).pathname!=='/api/clinical'||res.status()!==200)return false;
   const command=res.request().postDataJSON()?.commands?.find(c=>c.text===text&&c.channel!=='team');
   if(!command)return false;
   const body=await res.json();
   return body.acknowledgements?.some(a=>a.commandId===command.id);
  }catch{return false;}
 },{timeout:18000});
 response.catch(()=>{});
 await chat(page,text,'clinical');
 const res=await response,command=res.request().postDataJSON().commands.find(c=>c.text===text&&c.channel!=='team');
 const data=await res.json();return data.acknowledgements.find(a=>a.commandId===command.id);
}
export async function startCompanion({page,bot,audit,url,pace=1}){
 if(!companions.includes(bot))throw Error('Unknown QA companion');
 observeCompanionClient(page,bot.name,audit);
 page.setDefaultTimeout(18000);
 await page.goto(url);await page.waitForFunction(()=>document.body.dataset.boot==='ready');
 await page.locator('#playerName').fill(bot.name);await page.locator('#enterButton').click();
 await page.waitForFunction(()=>document.body.dataset.phase==='lobby');
 const seen=new Set();let stopped=false,held=false,wasGuard=false,greeted=false,approached=false,baselineDone=false,stage='lobby',hasTeam=false,nextAct=0;
 const handled=(row)=>{if(seen.has(row.id))return true;seen.add(row.id);if(seen.size>800)seen.delete(seen.values().next().value);return false;};
 const other=row=>row.name&&!companions.some(c=>c.name===row.name)&&!['ATRIA','Enfermera','Dr. Vega'].includes(row.name)&&!row.id.startsWith('pending:');
 async function say(text){if(hasTeam)await chat(page,text,'team');}
 async function approach(){
  if(approached)return true;
  stage='reception';await closeModal(page);await keyboard(page);await clickHudAction(page,'receptionButton');
  const choices=page.locator('.reception-patient button[data-action="reception-approach"]:not([disabled])');
  if(!await choices.count()){await closeModal(page);return false;}
  // In cooperative play choose the first active patient. In competitive
  // play prefer different unassigned boxes according to the visible board.
  const competitive=(await page.locator('#status').innerText()).includes('Competitivo');
  let choice=choices.first();
  if(competitive&&bot.role==='history')choice=choices.last();
  await choice.click();
  const talk=page.locator('#patientWheel [data-patient-action="talk"]');
  await talk.waitFor({state:'visible',timeout:30000});await talk.click();
  approached=true;audit.event('bedside-ui',bot.name);return true;
 }
 async function act(task){
  if(task.kind==='hold'){held=true;await say('De acuerdo, espero tu indicación.');return;}
  if(task.kind==='resume'){held=false;await say('Perfecto, retomo la atención.');return;}
  if(task.kind==='social'){await say(socialReply(bot,task.raw||''));return;}
  if(task.kind==='clarify'){await say('No entendí bien. Decime si querés que tome signos, pregunte algo, pida un estudio o transmita una orden.');return;}
  held=false;
  if(!await approach()){await say('No encuentro un box disponible para esa tarea.');return;}
  await say(bot.role==='monitor'?'Me ocupo de '+task.label+'.':'Dale, voy a '+task.label+'.');
  stage='clinical '+task.kind;
  if(task.kind==='study'){
   await channel(page,'clinical');await clickHudAction(page,'peopleButton');
   await button(page,'[data-action="studies"]');await page.locator('#studySearch').fill(task.query);
   const options=page.locator('#studyChoice option');
   // Require an unambiguous search match; don't silently choose a different study.
   const choices=await options.evaluateAll(a=>a.filter(o=>o.value).map(o=>({value:o.value,label:o.textContent})));
   if(choices.length!==1){await closeModal(page);await say(choices.length?'Hay varias opciones. Especificame el nombre del estudio.':'No lo encontré en el catálogo. ¿Me confirmás el nombre?');return;}
   await page.locator('#studyChoice').selectOption(choices[0].value);
   const command='/estudio '+choices[0].value;
   const receipt=page.waitForResponse(async res=>{try{
    if(new URL(res.url()).pathname!=='/api/clinical'||res.status()!==200)return false;
    const order=res.request().postDataJSON()?.commands?.find(x=>x.text===command);
    return !!order&&(await res.json()).acknowledgements?.some(a=>a.commandId===order.id);
   }catch{return false;}},{timeout:18000});receipt.catch(()=>{});
   await button(page,'[data-action="request-study"]');const res=await receipt,order=res.request().postDataJSON().commands.find(x=>x.text===command);
   const ack=(await res.json()).acknowledgements.find(a=>a.commandId===order.id);await closeModal(page);
   await say(ack.status==='rejected'?'El servidor rechazó el pedido. Revisemos el motivo.':'Pedido registrado; falta esperar el resultado.');
  }else{
   const ack=await clinicalCommand(page,task.command);
   audit.event('companion-task-receipt',bot.name,{task:task.label,status:ack.status});
   await say(ack.status==='rejected'?'No se confirmó la indicación. Revisemos qué falta.':'La indicación llegó al servidor. Revisemos la respuesta en la historia.');
  }
 }
 async function tick(){
  if(stopped||page.isClosed())return;
  const phase=await page.locator('body').getAttribute('data-phase');
  if(phase==='lobby'){
   if(wasGuard){wasGuard=false;approached=false;baselineDone=false;held=false;hasTeam=false;}
   stage='friendship';
   if(await button(page,'#friendRequestAccept')){audit.event('friend-request-accepted',bot.name);return;}
   stage='invitation';
   if(await button(page,'#coopInviteAccept')){audit.event('invitation-accepted',bot.name);return;}
   if(!greeted){
    // Open real directory to establish a visible roster, then close it.
    await clickHudAction(page,'peopleButton');
    const peers=await page.locator('#lobbyContacts [data-action="inspect-player"]').count();
    await closeModal(page);
    if(peers){await chat(page,bot.greeting);greeted=true;audit.event('lobby-greeting',bot.name);}
   }
   for(const row of (await rows(page)).filter(other)){
    if(handled(row))continue;const task=intent(row.text,bot);if(task){await chat(page,task.kind==='social'?socialReply(bot,row.text):'Sí, invitame a la guardia y nos repartimos las tareas.');break;}
   }
   return;
  }
  if(phase!=='guard')return;
  if(!wasGuard){wasGuard=true;approached=false;baselineDone=false;held=false;seen.clear();nextAct=Date.now()+5000*pace;audit.event('companion-entered-guard',bot.name);}
  // Never dismiss a turn decision or continue without a human choosing a turn.
  if(await visible(page,'[data-action="continue-shift"]')||await visible(page,'[data-action="resume-shift"]'))return;
  if(await visible(page,'#caseResult')||await visible(page,'#modal[data-panel="death-result"]')){
   await closeModal(page);approached=false;baselineDone=false;held=true;
  }
  hasTeam=await visible(page,'[data-guard-channel="team"]');
  if(hasTeam){
   await channel(page,'team');
   const incoming=(await rows(page)).filter(other).filter(row=>!handled(row));
   for(const row of incoming){
    const task=intent(row.text,bot);
    if(task){await act({...task,raw:row.text});nextAct=Date.now()+5000*pace;return;}
   }
  }
  if(!baselineDone&&!held&&Date.now()>=nextAct){
   if(!await approach())return;
   baselineDone=true;
   // Two complementary roles; autonomous tasks are deliberately limited to
   // collecting data. Treatment, diagnosis and destination use human requests.
   if(bot.role==='monitor'){
    await say('Me encargo del monitor y te aviso cuando haya una indicación registrada.');
    const ack=await clinicalCommand(page,'/monitor conectar');
    audit.event('companion-task-receipt',bot.name,{task:'monitor',status:ack.status});
   }else{
    await say('Voy a preguntar por el inicio de los síntomas y las alergias.');
    for(const question of ['¿Desde cuándo empezaron los síntomas?','¿Tiene alergias?']){
     await delay(1800*pace);const ack=await clinicalCommand(page,question);
     audit.event('companion-task-receipt',bot.name,{task:'anamnesis',status:ack.status});
    }
   }
   if(hasTeam){await say('Te leo por Equipo si necesitás otra cosa.');}
  }
 }
 const loop=(async()=>{
  while(!stopped&&!page.isClosed()){
   try{await tick();}catch(e){if(!stopped){audit.botIssue(bot.name,stage,e.message);await closeModal(page).catch(()=>{});await keyboard(page).catch(()=>{});}}
   await delay(Math.max(300,1800*pace));
  }
 })();
 return {stop:async()=>{stopped=true;await loop;},page};
}

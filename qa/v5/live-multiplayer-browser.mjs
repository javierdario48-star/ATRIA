// Explicit real-deployment acceptance. Existing QA accounts only; no fixture
// endpoints, new accounts, simulated latency or credentials in artifacts.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {clickHudAction} from './hud-actions.mjs';
import {q,observe} from './propagation-observer.mjs';
import {openLiveQaSession} from './live-provider-session.mjs';
assert.equal(process.env.ATRIA_LIVE_MULTIPLAYER,'1','explicit live QA authorization required');
const directory=process.env.ATRIA_LIVE_QA_DIRECTORY;
assert(directory?.startsWith('/')&&!directory.includes('/ATRIA/'));
const state=JSON.parse(await readFile(directory+'/participants.json','utf8'));
const live=await openLiveQaSession(directory,process.env.ATRIA_VERCEL_ACCESS_FILE);
assert.equal(state.bots.length,4);assert(state.bots.every(b=>b.username.startsWith('qa_rt_')));
const count=Number(process.env.ATRIA_PLAYERS||4),samples=Number(process.env.ATRIA_PROPAGATION_SAMPLES||3),label=process.env.ATRIA_PROPAGATION_LABEL||'live-baseline';
const runNonce=Date.now();
assert([2,4].includes(count));
const pw=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const proxyURL=process.env.HTTPS_PROXY?new URL(process.env.HTTPS_PROXY):null;
const browser=await pw.chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,
 args:['--no-sandbox','--disable-dev-shm-usage'],...(proxyURL?{proxy:{server:proxyURL.origin,...(proxyURL.username?{username:decodeURIComponent(proxyURL.username),password:decodeURIComponent(proxyURL.password)}:{})}}:{})});
const pages=[],contexts=[],network=[],sockets=[],errors=[],bots=state.bots.slice(0,count),report={sourceSha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),label,realProviders:true,physicalDevice:false,networkThrottle:false,browser:'chromium',players:count,origin:state.origin,lobby:[],lobbyMessages:[],teamMessages:[],messages:[],movement:[],cleanup:[]};
let roomId=null,stage='entry';
const safeError=e=>String(e?.message||e).split('\n')[0].replace(/([?&]ticket=)[^\s&]+/g,'$1[redacted]');
async function api(index,path,body){return live.api(live.state.bots[index],path,body);}
async function exchange(rows,prefix,iterations){
 for(let n=0;n<iterations;n++)for(let i=0;i<count;i++){
  const p=pages[i],text=prefix+'-'+runNonce+'-'+i+'-'+n;await p.locator('#dieInput').fill(text);await p.locator('#chatForm [type="submit"]').click();await p.locator('#dieInput').blur();const at=await p.evaluate(()=>window.__propagation.at);
  for(let j=0;j<count;j++)if(j!==i){try{
   await pages[j].waitForFunction(t=>window.__propagation.messages.some(r=>r.text===t),text,{timeout:12000});
   const r=await pages[j].evaluate(t=>window.__propagation.messages.find(r=>r.text===t),text),frame=await pages[j].evaluate(t=>window.__liveNetwork.frames.find(f=>f.messages?.includes(t)),text);
   rows.push({from:i,to:j,text,ms:r.at-at,...(frame?{inputToFrameMs:frame.at-at,frameToPresentationMs:r.at-frame.at}:{})});
  }catch{rows.push({from:i,to:j,text,missing:true});}}
 }
}
try{
 const protection=JSON.parse(await readFile(process.env.ATRIA_VERCEL_ACCESS_FILE||directory+'/vercel-access.json','utf8')).cookies;
 for(let i=0;i<count;i++){
  const context=await browser.newContext({ignoreHTTPSErrors:true,...(i===count-1?pw.devices['Pixel 5']:{viewport:{width:1280,height:960}})});contexts.push(context);
  await context.addCookies(Object.entries({...protection,...bots[i].cookies}).map(([name,value])=>({name,value,url:state.origin+'/',secure:true,httpOnly:true,sameSite:'Lax'})));
  const p=await context.newPage();pages.push(p);p.setDefaultTimeout(60000);p.on('pageerror',e=>errors.push({player:i,message:e.message}));
  await p.addInitScript(key=>{localStorage.setItem('atria.v5.social.client',key);window.__liveRtc=0;const Peer=window.RTCPeerConnection;if(Peer)window.RTCPeerConnection=new Proxy(Peer,{construct(t,a,n){window.__liveRtc++;return Reflect.construct(t,a,n);}});},bots[i].key);
  await p.addInitScript(()=>{
   window.__liveNetwork={sockets:[],frames:[],longTasks:[]};const Socket=window.WebSocket;
   window.WebSocket=new Proxy(Socket,{construct(t,a,n){const row={path:new URL(a[0],location.href).pathname,createdAt:performance.timeOrigin+performance.now()};window.__liveNetwork.sockets.push(row);const socket=Reflect.construct(t,a,n);socket.addEventListener('open',()=>row.openedAt=performance.timeOrigin+performance.now());socket.addEventListener('message',e=>{if(typeof e.data==='string'){const markers=e.data.match(/prop-(?:live|lobby|team)-[0-9-]+/g);if(markers)window.__liveNetwork.frames.push({at:performance.timeOrigin+performance.now(),messages:markers});}});return socket;}});
   try{new PerformanceObserver(list=>{for(const e of list.getEntries())window.__liveNetwork.longTasks.push({at:performance.timeOrigin+e.startTime,ms:e.duration});}).observe({type:'longtask',buffered:true});}catch{}
  });
  p.on('response',async r=>{const path=new URL(r.url()).pathname;if(!path.startsWith('/api/'))return;await r.finished().catch(()=>{});const row={player:i,path,status:r.status(),timing:r.request().timing()};if(path==='/api/clinical'){try{row.action=r.request().postDataJSON().action;if(r.status()>=400){const body=await r.json();row.error={code:body.code,message:body.error};}}catch{}}network.push(row);});
  p.on('websocket',ws=>{const row={player:i,path:new URL(ws.url()).pathname,createdAt:Date.now(),sent:[],received:[]};sockets.push(row);ws.on('framesent',f=>{try{const m=JSON.parse(String(f.payload));row.sent.push({id:m.id,action:m.action,clinical:!!m.body?.commands?.length,at:Date.now()});}catch{}});ws.on('framereceived',f=>{try{const raw=String(f.payload),m=JSON.parse(raw);row.received.push({requestId:m.requestId,kind:m.kind,channel:m.channel,at:Date.now(),messages:raw.match(/prop-(?:live|lobby|team)-[0-9-]+/g)||[]});}catch{}});});
  await p.goto(state.origin,{waitUntil:'domcontentloaded',timeout:90000});await p.waitForFunction(()=>document.body.dataset.boot==='ready');
  await p.locator('#welcomeContinue').click();const joined=performance.now();
  await p.waitForFunction(()=>atriaV5.snapshot({sceneOnly:true}).phase==='lobby'&&document.getElementById('splash').hidden);
  if(i)for(let j=0;j<i;j++){
   await Promise.all([pages[j].waitForFunction(name=>atriaV5.snapshot({sceneOnly:true}).others.some(p=>p.name===name),bots[i].account.name),p.waitForFunction(name=>atriaV5.snapshot({sceneOnly:true}).others.some(p=>p.name===name),bots[j].account.name)]);
   report.lobby.push({from:i,to:j,visibleBothDirectionsMs:performance.now()-joined});
  }
  console.log('ATRIA_LIVE_ENTRY '+JSON.stringify({player:i,phase:'lobby'}));
 }
 if(process.env.ATRIA_LIVE_ENTRY_ONLY==='1'){report.entryOnly=true;report.passed=true;}
 else {
  await Promise.all(pages.map(observe));stage='lobby-conversation';await exchange(report.lobbyMessages,'prop-lobby',1);
  report.lobbySockets=pages.map((_,i)=>({player:i,receivedNativeState:sockets.some(s=>s.player===i&&s.path==='/api/lobby-socket'&&s.received.some(f=>f.kind==='state'))}));
  assert(report.lobbySockets.every(s=>s.receivedNativeState),'all lobbies must receive real native WebSocket state');
  stage='guard';const host=pages[0];await clickHudAction(host,'guardButton');await host.locator('[data-mode="coop"]').click();
  await host.locator('input[name="guardScope"][value="specific"]').check();await host.locator('#caseChoice').selectOption('RESP-01');
  for(let i=1;i<count;i++)await host.locator('#coopDoctors label').filter({hasText:bots[i].account.name}).locator('input').check();
  await host.locator('[data-action="start-guard"]').click();await host.getByRole('heading',{name:'Invitación enviada',exact:true}).waitFor();
  for(const p of pages.slice(1)){await clickHudAction(p,'peopleButton');await p.locator('[data-action="join-coop"]').click();}
  await Promise.all(pages.map(p=>p.waitForFunction(()=>atriaV5.snapshot({sceneOnly:true}).phase==='guard'&&atriaV5.diagnostics().cooperative.durable)));
  const clients=await Promise.all(pages.map(p=>p.evaluate(()=>atriaV5.diagnostics().cooperative)));roomId=clients[0].roomId;assert(clients.every(c=>c.roomId===roomId));
  report.roomId=roomId;console.log('ATRIA_LIVE_GUARD '+JSON.stringify({players:count,roomId}));
  await Promise.all(pages.map(p=>p.waitForFunction(()=>atriaV5.diagnostics().cooperative.transport?.open)));
  const actors=await Promise.all(pages.map(p=>p.evaluate(()=>atriaV5.snapshot().clinical.hintBinding.actorId)));
  await Promise.all(pages.map(observe));stage='speech';
  await exchange(report.messages,'prop-live',samples);
  stage='team';await Promise.all(pages.map(p=>p.locator('[data-guard-channel="team"]').click()));
  await exchange(report.teamMessages,'prop-team',1);
  await Promise.all(pages.map(p=>p.locator('[data-guard-channel="clinical"]').click()));
  stage='motion';
  for(let n=0;n<samples;n++)for(let i=0;i<count;i++){
   await pages[i].waitForFunction(()=>!atriaV5.snapshot({sceneOnly:true}).player.moving);await pages[i].locator('#dieInput').blur();
   await Promise.all(pages.map(p=>p.waitForFunction(id=>!atriaV5.snapshot({sceneOnly:true}).others.find(p=>p.id===id)?.moving,actors[i])));
   await Promise.all(pages.map(p=>p.evaluate(()=>window.__propagation.motion=[])));
   await pages[i].keyboard.press(n%2?'ArrowRight':'ArrowLeft');const at=await pages[i].evaluate(()=>window.__propagation.at);
   for(let j=0;j<count;j++)if(j!==i){try{await pages[j].waitForFunction(({id,at})=>window.__propagation.motion.some(r=>r.actorId===id&&r.at>=at),{id:actors[i],at},{timeout:12000});const r=await pages[j].evaluate(({id,at})=>window.__propagation.motion.find(r=>r.actorId===id&&r.at>=at),{id:actors[i],at});report.movement.push({from:i,to:j,ms:r.at-at,animatedAtFirstRepresentation:r.animated});}catch{report.movement.push({from:i,to:j,missing:true});}}
  }
  report.clients=await Promise.all(pages.map(p=>p.evaluate(()=>atriaV5.diagnostics().cooperative)));report.rtcConstructions=await Promise.all(pages.map(p=>p.evaluate(()=>window.__liveRtc)));
  report.summary={messages:q(report.messages.filter(x=>!x.missing).map(x=>x.ms)),teamMessages:q(report.teamMessages.filter(x=>!x.missing).map(x=>x.ms)),lobbyMessages:q(report.lobbyMessages.filter(x=>!x.missing).map(x=>x.ms)),movement:q(report.movement.filter(x=>!x.missing).map(x=>x.ms)),missingMessages:[...report.messages,...report.lobbyMessages,...report.teamMessages].filter(x=>x.missing).length,missingMovement:report.movement.filter(x=>x.missing).length};
  report.measurement={observer:'scene-only, one RAF',uniqueMarkersPerRun:true,receiveTimestamp:'browser WebSocket event',physicalDevice:false};
  report.passed=report.summary.missingMessages===0&&report.summary.missingMovement===0&&errors.length===0&&[...report.messages,...report.lobbyMessages,...report.teamMessages].every(r=>r.ms>=0);
  console.log('ATRIA_LIVE_PROPAGATION '+JSON.stringify(report.summary));
 }
}catch(error){report.error=safeError(error);report.stage=stage;throw Error(report.error);}
finally{
 for(let i=0;i<contexts.length;i++){
  const context=contexts[i];try{
   report.browserTiming??=[];report.browserTiming.push({player:i,...await pages[i].evaluate(()=>window.__liveNetwork)});
   const current=pages[i]&&!pages[i].isClosed()?await pages[i].evaluate(()=>({cooperative:atriaV5.diagnostics().cooperative,turn:atriaV5.snapshot().clinical?.shift?.turn})).catch(()=>null):null;
   const jar=await context.cookies(state.origin);for(const cookie of jar)if(cookie.name==='__Host-atria_v5')live.state.bots[i].cookies[cookie.name]=cookie.value;
   await pages[i]?.close();const id=current?.cooperative?.roomId??roomId;
   if(id&&current?.turn){const left=await api(i,'/api/clinical',{action:'sync',roomId:id,clientKey:bots[i].key,expectedActorId:bots[i].account.actorId,commands:[],shiftRequest:{op:'leave',turnId:current.turn.id,requestId:randomUUID()}});assert.equal(left.status,200);assert.equal(left.body.shiftAcknowledgement?.status,'accepted');const released=await api(i,'/api/account/release-guard',{roomId:id,expectedActorId:bots[i].account.actorId});assert.equal(released.status,200);assert.equal(released.body.account.activeGuardId,null);report.cleanup.push({player:i,released:true});}
  }catch(e){report.cleanup.push({player:i,released:false,error:safeError(e)});}
 }
 if(roomId)for(let i=1;i<contexts.length;i++)await api(i,'/api/rooms/'+roomId+'/leave',{}).catch(()=>{});
 if(roomId)await api(0,'/api/rooms/'+roomId+'/cancel',{}).catch(()=>{});
 report.errors=errors;report.network=network;report.sockets=sockets;
 if(roomId)report.passed=report.passed&&report.cleanup.length===count&&report.cleanup.every(c=>c.released);
 await live.save();await mkdir('qa/propagation-results',{recursive:true});await writeFile('qa/propagation-results/'+label+'-'+count+'-chromium.json',JSON.stringify(report,null,2));
 await browser.close();
}

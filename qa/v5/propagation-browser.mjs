// Full input -> remote presentation, using the production Worker/room and UI.
// Auth/PostgREST are isolated fixtures; no network throttling or physical claim.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {roomWorkerdHarness} from './room-workerd-harness.mjs';
import {clickHudAction} from './hud-actions.mjs';
const count=Number(process.env.ATRIA_PLAYERS||2),browserName=process.env.ATRIA_BROWSER||'chromium',samples=Number(process.env.ATRIA_PROPAGATION_SAMPLES||6),motionOnly=process.env.ATRIA_PROPAGATION_STAGE==='motion';
const pw=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const h=await roomWorkerdHarness({https:true}),browser=await pw[browserName].launch({headless:true,...(browserName==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-timer-throttling'],...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{})}:{})});
const pages=[],contexts=[],errors=[],sockets=[],requests=[],report={sourceSha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),label:process.env.ATRIA_PROPAGATION_LABEL||'candidate',players:count,browser:browserName,physicalDevice:false,networkThrottle:false,authAndPostgres:'isolated fixture',lobby:[],messages:[],movement:[]};
let stage='entry';
const q=values=>{const s=values.slice().sort((a,b)=>a-b);return Object.fromEntries([50,95,99].map(p=>['p'+p,s[Math.max(0,Math.ceil(s.length*p/100)-1)]??null]));};
async function observe(page){await page.evaluate(()=>{
 window.__propagation={at:0,motion:[],messages:[],known:new Set(),last:new Map()};
 for(const p of atriaV5.snapshot().others)window.__propagation.last.set(p.id,{x:p.x,y:p.y,moving:p.moving});
 const stamp=()=>performance.timeOrigin+performance.now();
 addEventListener('keydown',e=>{if(e.key.startsWith('Arrow')&&!/INPUT|TEXTAREA/.test(document.activeElement?.tagName))window.__propagation.at=stamp();},{capture:true});
 document.getElementById('chatForm').addEventListener('submit',()=>window.__propagation.at=stamp(),{capture:true});
 const step=()=>{const o=window.__propagation,s=atriaV5.snapshot();
  for(const p of s.others){const before=o.last.get(p.id);if(before&&Math.hypot(p.x-before.x,p.y-before.y)>1||p.moving&&!before?.moving)o.motion.push({actorId:p.id,x:p.x,y:p.y,animated:p.moving,at:stamp()});o.last.set(p.id,{x:p.x,y:p.y,moving:p.moving});}
  const visible=document.getElementById('chatHistory').innerText;
  for(const text of visible.match(/prop-[a-z0-9-]+/g)||[])if(!o.known.has(text)){o.known.add(text);o.messages.push({text,at:stamp()});}
  requestAnimationFrame(step);
 };requestAnimationFrame(step);
});}
try{
 for(let i=0;i<count;i++){
  const context=await browser.newContext({ignoreHTTPSErrors:true,...(i===count-1?pw.devices[browserName==='webkit'?'iPhone 13':'Pixel 5']:{viewport:{width:1280,height:960}})});contexts.push(context);
  const raw=h.newCookie(),at=raw.indexOf('=');await context.addCookies([{name:raw.slice(0,at),value:raw.slice(at+1),url:h.url+'/',secure:true,httpOnly:true,sameSite:'Strict'}]);
  const p=await context.newPage();pages.push(p);p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push({message:e.message,stack:e.stack}));
  await p.addInitScript(()=>{window.__propagationRtcCount=0;const Peer=window.RTCPeerConnection;
   if(Peer)window.RTCPeerConnection=new Proxy(Peer,{construct(target,args,newTarget){window.__propagationRtcCount++;return Reflect.construct(target,args,newTarget);}});
  });
  p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/'))requests.push({player:i,path:new URL(r.url()).pathname,action:r.postDataJSON?.()?.action});});
  p.on('websocket',ws=>{const log={player:i,path:new URL(ws.url()).pathname,sent:[],received:[]};sockets.push(log);
   ws.on('framesent',({payload})=>{try{const f=JSON.parse(String(payload));log.sent.push({action:f.action,at:performance.now()});}catch{}});
   ws.on('framereceived',({payload})=>{try{const f=JSON.parse(String(payload));log.received.push({kind:f.kind,channel:f.channel});}catch{}});
  });
  await p.goto(h.url);await p.waitForFunction(()=>document.body.dataset.boot==='ready');
  await p.locator('#doctorName').fill('Doctor Propagation '+String.fromCharCode(65+i));await p.locator('#welcomeNameForm button').click();await p.locator('#enterButton').click();
  await p.locator('#newDoctorPassword').fill('safe-test-password-123');await p.locator('#welcomePasswordForm button').click();
  const joined=performance.now();await p.waitForFunction(()=>atriaV5.snapshot().phase==='lobby'&&document.getElementById('splash').hidden);
  if(i)for(let j=0;j<i;j++){
   await Promise.all([pages[j].waitForFunction(name=>atriaV5.snapshot().others.some(p=>p.name===name),'Doctor Propagation '+String.fromCharCode(65+i)),p.waitForFunction(name=>atriaV5.snapshot().others.some(p=>p.name===name),'Doctor Propagation '+String.fromCharCode(65+j))]);
   report.lobby.push({from:i,to:j,visibleBothDirectionsMs:performance.now()-joined});
  }
 }
 stage='guard';const host=pages[0];await clickHudAction(host,'guardButton');await host.locator('[data-mode="coop"]').click();
 await host.locator('input[name="guardScope"][value="specific"]').check();await host.locator('#caseChoice').selectOption('RESP-01');
 for(let i=1;i<count;i++)await host.locator('#coopDoctors label').filter({hasText:'Doctor Propagation '+String.fromCharCode(65+i)}).locator('input').check();
 await host.locator('[data-action="start-guard"]').click();await host.getByRole('heading',{name:'Invitación enviada',exact:true}).waitFor();
 for(const p of pages.slice(1)){await clickHudAction(p,'peopleButton');await p.locator('[data-action="join-coop"]').click();}
 await Promise.all(pages.map(p=>p.waitForFunction(()=>atriaV5.snapshot().phase==='guard'&&atriaV5.diagnostics().cooperative.durable)));
 const socketDeadline=Date.now()+10000;
 while(!pages.every((_,i)=>sockets.some(s=>s.player===i&&s.path.startsWith('/api/guard-socket/')&&s.received.some(f=>f.kind==='state')))){
  assert(Date.now()<socketDeadline,'each client must receive actual resident WebSocket state');await new Promise(r=>setTimeout(r,20));
 }
 const actors=await Promise.all(pages.map(p=>p.evaluate(()=>atriaV5.snapshot().clinical.hintBinding.actorId)));
 const streamingRequestStart=requests.length;
 await Promise.all(pages.map(observe));stage='speech';
 if(!motionOnly)for(let n=0;n<samples;n++)for(let i=0;i<count;i++){
  const p=pages[i],text='prop-'+i+'-'+n;
  await p.locator('#dieInput').fill(text);await p.locator('#chatForm [type="submit"]').click();await p.locator('#dieInput').blur();
  const at=await p.evaluate(()=>window.__propagation.at);
  for(let j=0;j<count;j++)if(j!==i){
   try{await pages[j].waitForFunction(text=>window.__propagation.messages.some(r=>r.text===text),text,{timeout:8000});
    const row=await pages[j].evaluate(text=>window.__propagation.messages.find(r=>r.text===text),text);report.messages.push({from:i,to:j,text,ms:row.at-at});
   }catch{report.messages.push({from:i,to:j,text,missing:true});}
  }
 }
 stage='motion';
 for(let n=0;n<samples;n++)for(let i=0;i<count;i++){
  const p=pages[i];await p.waitForFunction(()=>!atriaV5.snapshot().player.moving);await p.locator('#dieInput').blur();
  await Promise.all(pages.map(remote=>remote.waitForFunction(actor=>!atriaV5.snapshot().others.find(p=>p.id===actor)?.moving,actors[i])));
  await Promise.all(pages.map(p=>p.evaluate(()=>window.__propagation.motion=[])));
  await p.keyboard.press(n%2?'ArrowRight':'ArrowLeft');const at=await p.evaluate(()=>window.__propagation.at);
  for(let j=0;j<count;j++)if(j!==i){
   try{await pages[j].waitForFunction(({actor,at})=>window.__propagation.motion.some(r=>r.actorId===actor&&r.at>=at),{actor:actors[i],at},{timeout:8000});
    const row=await pages[j].evaluate(({actor,at})=>window.__propagation.motion.find(r=>r.actorId===actor&&r.at>=at),{actor:actors[i],at});report.movement.push({from:i,to:j,ms:row.at-at,animatedAtFirstRepresentation:row.animated});
   }catch{report.movement.push({from:i,to:j,missing:true});}
  }
 }
 assert.deepEqual(errors,[]);assert(sockets.filter(s=>s.path.startsWith('/api/guard-socket/')).length>=count);
 report.socketClients=await Promise.all(pages.map(p=>p.evaluate(()=>atriaV5.diagnostics().cooperative)));
 report.rtcConstructions=await Promise.all(pages.map(p=>p.evaluate(()=>window.__propagationRtcCount)));
 report.clinicalHttpSyncsDuringStreaming=requests.slice(streamingRequestStart).filter(r=>r.path==='/api/clinical'&&r.action==='sync').length;
 if(process.env.ATRIA_PROPAGATION_BASELINE!=='1'){
  assert(report.socketClients.every(s=>s.transport.mode==='room-websocket'&&s.transport.open),'every actual client must remain on resident WebSocket');
  assert.equal(report.clinicalHttpSyncsDuringStreaming,0,'no hidden HTTP fallback during resident play');
  assert(report.rtcConstructions.every(n=>n===0),'resident admission must not construct a provisional RTC transport');
 }
 report.sockets=sockets;report.requestsByPath=Object.fromEntries([...new Set(requests.map(r=>r.path))].map(path=>[path,requests.filter(r=>r.path===path).length]));
 report.summary={messages:q(report.messages.filter(x=>!x.missing).map(x=>x.ms)),movement:q(report.movement.filter(x=>!x.missing).map(x=>x.ms)),missingMessages:report.messages.filter(x=>x.missing).length,missingMovement:report.movement.filter(x=>x.missing).length,
  firstRepresentationAlreadyStopped:report.movement.filter(x=>!x.missing&&x.animatedAtFirstRepresentation===false).length,motionOnly};
 report.passed=report.summary.missingMessages===0&&report.summary.missingMovement===0;
 console.log('ATRIA_PROPAGATION '+JSON.stringify({label:report.label,players:count,browser:browserName,...report.summary}));
 if(process.env.ATRIA_PROPAGATION_BASELINE!=='1')assert(report.passed,'every directed input must reach the other presentation');
}catch(error){report.error=String(error.stack);report.stage=stage;report.errors=errors;throw error;}
finally{await mkdir('qa/propagation-results',{recursive:true});await writeFile('qa/propagation-results/'+report.label+'-'+count+'-'+browserName+'.json',JSON.stringify(report,null,2));await browser.close();await h.close();}

import assert from 'node:assert/strict';
import {roomWorkerdHarness} from './room-workerd-harness.mjs';
import {createGuardViewReceiver,guardRequest} from '../../src/v5/core/guard-protocol.js';
import {signGuardBridge} from '../../src/v5/server/guard-bridge.js';
import {clinicalContent} from '../../src/v5/server/content.js';
import {createWorld} from '../../src/v5/app/world.js';
const h=await roomWorkerdHarness(),cookies=new Map([h.cookie.split('=')]),roomId='workerd-personal-guard';
const post=async body=>{
 const r=await fetch(h.url+'/api/clinical',{method:'POST',headers:{Cookie:[...cookies].map(([k,v])=>k+'='+v).join('; '),'Content-Type':'application/json',origin:h.url},body:JSON.stringify(body)});return {status:r.status,body:await r.json()};
};
try{
 const res=await fetch(h.url+'/api/account/register',{method:'POST',headers:{Cookie:h.cookie,'Content-Type':'application/json',origin:h.url},
  body:JSON.stringify({name:'Doctor Workerd',username:'workerd',password:'safe-test-password-123',clientKey:'w'.repeat(40),sex:'male',scrubColor:'navy',newCharacter:true})});
 const account=await res.json();assert.equal(res.status,200,JSON.stringify(account));
 for(const row of res.headers.getSetCookie()){const pair=row.split(';')[0],at=pair.indexOf('=');cookies.set(pair.slice(0,at),pair.slice(at+1));}
 const start=await post({action:'start',roomId,clientKey:'w'.repeat(40),mode:'solo',caseId:'RESP-01',guardSelection:{scope:'specific',selection:'RESP-01'}});
 assert.equal(start.status,200,JSON.stringify(start.body));assert.equal(start.body.roomTransport,'room-websocket');
 const ticket=await post({action:'socket',roomId,clientKey:'w'.repeat(40)});assert.equal(ticket.status,200,JSON.stringify(ticket.body));
 const response=await h.mf.dispatchFetch(ticket.body.socket.url.replace(/^ws/,'http'),{headers:{Upgrade:'websocket',Origin:h.url}});
 assert.equal(response.status,101);const socket=response.webSocket;socket.accept();
 const receiver=createGuardViewReceiver(roomId),frames=[],received=[];
 socket.addEventListener('message',event=>{const frame=JSON.parse(event.data);frames.push(frame);if(['state','delta'].includes(frame.kind))received.push(receiver.accept(frame));});
 const until=async(predicate,timeout=15000)=>{const stop=Date.now()+timeout;while(!predicate()){if(Date.now()>stop)throw Error('workerd response timeout');await new Promise(r=>setTimeout(r,20));}};
 await until(()=>received.length>0);
 socket.send(JSON.stringify(guardRequest({roomId,id:'one',action:'sync',body:{commands:[{id:'team-one',text:'Hola desde workerd',channel:'team'}]}})));
 await until(()=>frames.some(f=>f.requestId==='one'));
 assert(frames.some(f=>f.kind==='delta'));assert.equal(receiver.read().clinical.room.roomId,roomId);
 const bed=clinicalContent.beds.find(b=>b.id===receiver.read().clinical.shift.patients[0].bedId),target=createWorld(clinicalContent,{id:'N',name:'N'}).navigation.center(...bed.approach);
 socket.send(JSON.stringify(guardRequest({roomId,id:'walk',action:'motion',body:{motion:[target.x,target.y],motionSequence:1}})));
 await until(()=>frames.some(f=>f.requestId==='walk'&&f.channel==='spatial'));
 assert(receiver.read().spatial.doctors[0].moving,'the accepted route starts before the next native quantum');
 await until(()=>receiver.read().spatial.doctors.some(d=>Math.hypot(d.x-target.x,d.y-target.y)<3&&!d.moving),30000);
 const command={id:'study-once',text:'Enfermera monitor y hemograma',targetPatientUid:roomId+':patient'};
 socket.send(JSON.stringify(guardRequest({roomId,id:'order',action:'sync',body:{commands:[command]}})));
 await until(()=>frames.some(f=>f.requestId==='order'));
 const before=receiver.read().clinical.room.revision;
 socket.send(JSON.stringify(guardRequest({roomId,id:'say',action:'speech',body:{id:'speech-once',text:'Hola desde la guardia'}})));
 await until(()=>frames.some(f=>f.requestId==='say'&&f.channel==='speech'));
 assert.equal(receiver.read().wardSpeech.filter(m=>m.id==='speech-once').length,1);
 h.failNextGuardAuthorization();
 const retrySpeech={id:'speech-retry',text:'Voz retenida ante error del proveedor'};
 socket.send(JSON.stringify(guardRequest({roomId,id:'provider-failure',action:'speech',body:retrySpeech})));
 await until(()=>frames.some(f=>f.requestId==='provider-failure'));
 const failed=frames.find(f=>f.requestId==='provider-failure');assert.equal(failed.code,'unavailable');assert.equal(failed.retryable,true);
 socket.send(JSON.stringify(guardRequest({roomId,id:'provider-retry',action:'speech',body:retrySpeech})));
 await until(()=>frames.some(f=>f.requestId==='provider-retry'));
 assert.equal(receiver.read().wardSpeech.filter(m=>m.id==='speech-retry').length,1);
 await h.mf.unsafeEvictDurableObject('atria-runtime','AtriaGuardRoom',{name:'guard:'+roomId,webSockets:'hibernate'});
 socket.send(JSON.stringify(guardRequest({roomId,id:'retry',action:'sync',body:{commands:[command]}})));
 await until(()=>frames.some(f=>f.requestId==='retry'));
 socket.send(JSON.stringify(guardRequest({roomId,id:'say-again',action:'speech',body:{id:'speech-once',text:'Hola desde la guardia'}})));
 await until(()=>frames.some(f=>f.requestId==='say-again'));
 assert.equal(receiver.read().wardSpeech.filter(m=>m.id==='speech-once').length,1);
 assert.equal(receiver.read().clinical.patient.orders.filter(o=>o.id==='g_resp01_cbc').length,1);
 assert.equal(receiver.read().clinical.room.transcript.filter(row=>row.id==='study-once').length,1);
 assert(receiver.read().clinical.room.revision>=before);
 const replay=await h.mf.dispatchFetch(ticket.body.socket.url.replace(/^ws/,'http'),{headers:{Upgrade:'websocket',Origin:h.url}});assert.equal(replay.status,403);
 const badOrigin=await h.mf.dispatchFetch(h.url+'/api/guard-socket/'+roomId,{headers:{Upgrade:'websocket',Origin:'https://evil.example'}});assert.equal(badOrigin.status,403);
 const replacementCookies=new Map([h.cookie.split('=')]);
 const replacement=async(path,body)=>{
  const r=await fetch(h.url+path,{method:'POST',headers:{Cookie:[...replacementCookies].map(([k,v])=>k+'='+v).join('; '),'Content-Type':'application/json',Origin:h.url},body:JSON.stringify(body)});
  for(const raw of r.headers.getSetCookie()){const pair=raw.split(';')[0],at=pair.indexOf('=');replacementCookies.set(pair.slice(0,at),pair.slice(at+1));}
  return {status:r.status,body:await r.json()};
 };
 const login=await replacement('/api/account/login',{username:'workerd',password:'safe-test-password-123',remember:false});assert.equal(login.status,200);
 const transferred=await replacement('/api/account/take-control',{roomId,expectedActorId:account.account.actorId});assert.equal(transferred.status,200,JSON.stringify(transferred.body));
 const retired=await post({action:'socket',roomId,clientKey:'w'.repeat(40)});
 assert.equal(retired.status,403,'an old controller is denied rather than retried as an outage');assert.equal(retired.body.code,'forbidden');
 const resumed=await replacement('/api/clinical',{action:'socket',roomId,clientKey:'w'.repeat(40)});assert.equal(resumed.status,200);
 socket.close(1000,'test complete');
 console.log('ATRIA_WORKERD_PASS '+JSON.stringify({frames:frames.length,deltas:frames.filter(f=>f.kind==='delta').length,source:'production Worker and room class',sqlite:true,hibernationRecovery:true,studyRetryUnique:true,controllerTransfer:true,oldControllerStatus:retired.status,syntheticAuthAndPostgres:true,providerBilling:false,backend:h.stats}));
}finally{await h.close();}

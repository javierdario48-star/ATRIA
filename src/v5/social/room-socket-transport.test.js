import test from 'node:test';
import assert from 'node:assert/strict';
import {createDurableCooperativeReplica} from './durable-cooperative-replica.js';
import {createGuardViewStream} from '../core/guard-protocol.js';
const turn=()=>new Promise(r=>setImmediate(r));
async function fixture(options={}){
 const sent=[],http=[],sockets=[],encoder=createGuardViewStream('R');let epoch=1;
 const view=(extra={})=>({epoch,roomTransport:'room-websocket',clinical:{room:{roomId:'R'},patient:{uid:'P'}},catalog:[],spatial:{nurses:[],doctors:[{id:'other',x:1,y:1}]},...extra});
 class Socket{
  constructor(){this.readyState=0;this.bufferedAmount=0;sockets.push(this);queueMicrotask(()=>{this.readyState=1;this.onopen?.();this.receive(view());});}
  send(raw){sent.push(JSON.parse(raw));}
  receive(value,requestId=null,channel=null){this.onmessage?.({data:JSON.stringify(encoder.encode(value,requestId,channel))});}
  close(){this.readyState=3;}
 }
 const client=createDurableCooperativeReplica({roomId:'R',clientKey:'a'.repeat(40),window:{WebSocket:Socket,performance,location:{href:'https://game.test'},fetch:async(_,o)=>{
  const body=JSON.parse(o.body);http.push(body.action);return {ok:true,json:async()=>body.action==='socket'?{transport:'room-websocket',capabilities:['motion','team'],socket:{url:'wss://game.test/api/guard-socket/R?ticket=one'}}:view()};
 }},...options});
 await client.start('RESP-01');await turn();
 return {client,sent,http,socket:sockets[0],view,advance:()=>++epoch};
}
test('resident movement is sent while a clinical request remains unacknowledged',async()=>{
 const f=await fixture();try{
  const command=f.client.post({id:'clinical-one',text:'Enfermera hemograma'});await turn();
  assert(f.sent.some(m=>m.action==='sync'));
  f.client.motion([30,40],1);f.client.maintain(performance.now(),{moving:true});await turn();
  assert(f.sent.some(m=>m.action==='motion'&&m.body.motionSequence===1),'a clinical ACK must not gate a destination');
  const req=f.sent.find(m=>m.action==='sync');f.advance();f.socket.receive(f.view({acknowledgements:[{commandId:'clinical-one',status:'executed'}]}),req.id);await command;
 }finally{f.client.dispose();}
});
test('speech in a state frame sees that frame spatial state before acoustic presentation',async()=>{
 let painted=null,heard=null;const f=await fixture({onSnapshot:v=>painted=v.spatial.doctors[0].x,onWardSpeech:()=>heard=painted});
 try{f.advance();f.socket.receive(f.view({spatial:{nurses:[],doctors:[{id:'other',x:80,y:1}]},wardSpeech:[{id:'hello',text:'Hola'}]}));assert.equal(heard,80);}
 finally{f.client.dispose();}
});
test('a delayed clinical receipt cannot rewind a newer spatial frame at the same durable epoch',async()=>{
 const f=await fixture();try{
  const command=f.client.post({id:'care-delayed',text:'Enfermera hemograma'});await turn();
  const request=f.sent.find(m=>m.action==='sync');
  f.socket.receive(f.view({acknowledgements:[{commandId:'care-delayed',status:'executed'}]}),request.id);
  f.socket.receive(f.view({spatial:{nurses:[],doctors:[{id:'other',x:80,y:1}]}}),null,'spatial');
  await command;await turn();
  assert.equal(f.client.snapshotSpatial().doctors[0].x,80);
 }finally{f.client.dispose();}
});
test('team chat bypasses a held clinical request and a late clinical view cannot erase the conversation',async()=>{
 let presented=0;const f=await fixture({onConversation:()=>presented++});try{
  const clinical=f.client.post({id:'care',text:'Enfermera hemograma'});await turn();
  const team=f.client.post({id:'conversation',channel:'team',text:'Estoy en recepción'});await turn();
  const request=f.sent.find(m=>m.action==='team');assert(request,'team input cannot wait for the care receipt');
  assert(f.client.pendingCommands().some(m=>m.id==='conversation'));
  const communication={teamRevision:1,activityRevision:0,revision:1,team:[{id:'received',commandId:'conversation',actorId:'a',text:'Estoy en recepción'}]};
  f.socket.receive(f.view({clinical:{room:{roomId:'R'},patient:{uid:'P'},communication},acknowledgements:[{commandId:'conversation',channel:'team',status:'received'}]}),request.id,'conversation');
  assert.equal((await team).status,'received');assert.equal(presented,1);
  const care=f.sent.find(m=>m.action==='sync');f.advance();f.socket.receive(f.view({clinical:{room:{roomId:'R'},patient:{uid:'P'},communication:{teamRevision:0,activityRevision:2,revision:2,team:[]}},acknowledgements:[{commandId:'care',status:'executed'}]}),care.id);await clinical;
  assert.equal(f.client.read().communication.team.length,1);assert.equal(f.client.read().communication.activityRevision,2);
 }finally{f.client.dispose();}
});

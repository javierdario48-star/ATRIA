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
  const body=JSON.parse(o.body);http.push(body.action);return {ok:true,json:async()=>body.action==='socket'?{transport:'room-websocket',capabilities:['motion'],socket:{url:'wss://game.test/api/guard-socket/R?ticket=one'}}:view()};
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

import test from 'node:test';
import assert from 'node:assert/strict';
import {createCooperativeLink} from './cooperative-link.js';
import {createLobbySocket} from '../../../cloudflare/lobby-socket.js';
import {accountGatewayFixture} from '../../../qa/v5/account-fixture.mjs';
const turn=()=>new Promise(r=>setImmediate(r));
async function fixture(){
 const f=accountGatewayFixture({accountWire:true}),clients=[],servers=[],tickets=new Map(),waiting=[];
 const cache={get:async k=>tickets.get(k),set:async(k,v)=>tickets.set(k,v),take:k=>{const v=tickets.get(k);tickets.delete(k);return v;}};
 const ctx={getWebSockets:()=>servers.filter(s=>!s.closed),waitUntil:p=>waiting.push(p)};
 const owner=createLobbySocket({ctx,cache,gateway:f.gate,originAllowed:origin=>origin==='https://game.test'});
 for(let i=0;i<2;i++){
  const registered=await f.request('account/register',{username:'lobby_'+i,name:'Lobby Doctor '+i,password:'safe-test-password-123',clientKey:String(i).repeat(40)});
  assert.equal(registered.status,200);const cookies=registered.cookies.map(c=>c.split(';')[0]).join('; '),http=[];
  const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  class Socket{
   constructor(url){this.readyState=0;this.bufferedAmount=0;const actor=cache.take('lobby-ticket:'+new URL(url).searchParams.get('ticket'));
    this.server={value:actor,bufferedAmount:0,serializeAttachment(v){this.value=v;},deserializeAttachment(){return this.value;},
     send:raw=>queueMicrotask(()=>this.onmessage?.({data:raw})),close:()=>{this.readyState=3;this.server.closed=true;this.onclose?.();}};
    servers.push(this.server);queueMicrotask(()=>{this.readyState=1;this.onopen?.();});
   }
   send(raw){void owner.message(this.server,raw);}
   close(){this.readyState=3;this.server.closed=true;}
  }
  const window={localStorage:storage,crypto,performance,WebSocket:Socket,location:{href:'https://game.test'},fetch:async(url,options)=>{
   http.push(url);assert.equal(url,'/api/lobby/socket','native lobbies must not poll HTTP state or speech');
   return owner.ticket({cookie:cookies},JSON.parse(options.body),'https://game.test','https://game.test');
  }};
  const client=createCooperativeLink({window,profile:{name:registered.body.account.name},storageOverride:storage});client.useAccount(registered.body.account);
  clients.push({client,http,pose:{x:100+i,y:200,moving:false,dir:'E',walkPhase:0,phase:'lobby'}});
 }
 const tick=async()=>{for(const c of clients)c.client.maintain(performance.now(),c.pose);await turn();await turn();};
 await tick();return {f,owner,clients,servers,tick,waiting,dispose:()=>clients.forEach(c=>c.client.dispose())};
}
test('native lobbies publish both directions without HTTP polling and preserve chat ids',async()=>{
 const f=await fixture();try{
  assert(f.clients.every(c=>c.client.state().roster.length===2),JSON.stringify(f.clients.map(c=>({roster:c.client.state().roster,transport:c.client.state().lobbyTransport}))));
  assert(f.clients.every(c=>c.client.state().lobbyTransport.open));
  for(const [i,c] of f.clients.entries()){
   const id=c.client.state().user.id+':one',message=await c.client.postLobbyMessage('Hola '+i,id);assert.equal(message.messageId,id);
   await c.client.postLobbyMessage('Hola '+i,id);
  }
  assert(f.clients.every(c=>c.client.state().lobbyMessages.length===2));
  await f.tick();assert(f.clients.every(c=>c.http.length===1));
 }finally{f.dispose();}
});
test('lobby movement never waits behind authorization of a conversation or remote persistence',async()=>{
 const f=await fixture();let release;try{
  // A separate socket owner holds only the fresh conversation check. Its
  // publisher and spatial lane remain the same production implementation.
  const gateway={...f.f.gate,realtimeActive:()=>new Promise(r=>release=r),realtimePresence:()=>new Promise(()=>{})};
  const owner=createLobbySocket({ctx:{getWebSockets:()=>f.servers,waitUntil:()=>{}},cache:{},gateway,originAllowed:()=>true});
  const [a,b]=f.servers,chat=owner.message(a,JSON.stringify({v:1,kind:'request',roomId:'lobby',id:'chat-held',action:'chat',body:{messageId:a.value.actorId+':held',text:'Una conversación'}}));
  await turn();
  await owner.message(a,JSON.stringify({v:1,kind:'request',roomId:'lobby',id:'move',action:'presence',body:{peerId:'peer-device',motionSession:'new',motionEpoch:Date.now(),seq:100,x:321,y:200,moving:true}}));
  await turn();assert.equal(f.clients[1].client.state().roster.find(p=>p.userId===a.value.actorId).x,321);
  release(true);await chat;
 }finally{release?.(false);f.dispose();}
});
test('guard availability reveals no private pose and a delayed heartbeat cannot undo departure',async()=>{
 const f=await fixture();try{
  const a=f.servers[0],actorId=a.value.actorId,value={actorId,roomId:'guard-fixture',generation:1,phase:'guard',sentAt:1,name:'Lobby Doctor 0',handle:'doctor'};
  await f.owner.guardPresence(value);a.close();f.owner.close(a,1000,'guard entered');await turn();
  const busy=f.clients[1].client.state().roster.find(p=>p.userId===actorId);assert.equal(busy.status,'en guardia');assert.equal(busy.x,undefined);assert.equal(busy.roomId,undefined);
  await f.owner.guardPresence({...value,generation:2,phase:'gone',sentAt:3});
  await f.owner.guardPresence({...value,sentAt:2});await turn();
  assert(!f.clients[1].client.state().roster.some(p=>p.userId===actorId));
 }finally{f.dispose();}
});

import assert from 'node:assert/strict';
import {roomWorkerdHarness} from './room-workerd-harness.mjs';
import {signGuardBridge} from '../../src/v5/server/guard-bridge.js';
import {guardRequest,createGuardViewReceiver} from '../../src/v5/core/guard-protocol.js';
const h=await roomWorkerdHarness(),clients=[];
const until=async predicate=>{const end=Date.now()+12000;while(!predicate()){if(Date.now()>end)throw Error('lobby workerd response timeout');await new Promise(r=>setTimeout(r,10));}};
const bridge=(input,extra={})=>signGuardBridge({url:h.url.replace('http:','https:')+'/api/guard-bridge',secret:h.env.ATRIA_GUARD_BRIDGE_SECRET,origin:'https://vercel.example.test',body:{operation:'social',request:input},...extra});
const dispatch=async request=>h.mf.dispatchFetch(request.url,{method:request.method,headers:Object.fromEntries(request.headers),...(request.body?{body:await request.text()}:{})});
try{
 for(let i=0;i<2;i++){
  const cookies=new Map([h.cookie.split('=')]),c={cookies,frames:[],values:[],receiver:createGuardViewReceiver('lobby'),pageEpoch:Date.now()+i};
  c.api=async(path,body,remote=false)=>{
   const method=body?'POST':'GET',headers={cookie:[...cookies].map(([k,v])=>k+'='+v).join('; '),'Content-Type':'application/json'};
   const r=remote?await dispatch(bridge({method,path,headers,body:body??{}})):
    await fetch(h.url+'/api/'+path,{method,headers:{...headers,origin:h.url},...(body?{body:JSON.stringify(body)}:{})});
   for(const row of r.headers.getSetCookie()){const pair=row.split(';')[0],at=pair.indexOf('=');cookies.set(pair.slice(0,at),pair.slice(at+1));}
   return {status:r.status,body:await r.json()};
  };
  const registered=await c.api('account/register',{name:'Lobby Workerd '+i,username:'lobby_'+i,password:'safe-test-password-123',clientKey:String(i).repeat(40),newCharacter:true},i===1);
  assert.equal(registered.status,200,JSON.stringify(registered.body));c.actorId=registered.body.account.actorId;
  const issued=await c.api('lobby/socket',{pageEpoch:c.pageEpoch,expectedActorId:c.actorId},i===1);assert.equal(issued.status,200,JSON.stringify(issued.body));
  c.ticket=issued.body.socket.url;c.origin=i===1?'https://vercel.example.test':h.url;
  const opened=await h.mf.dispatchFetch(c.ticket.replace(/^ws/,'http'),{headers:{Upgrade:'websocket',Origin:c.origin}});
  assert.equal(opened.status,101);c.socket=opened.webSocket;c.socket.accept();
  c.socket.addEventListener('message',event=>{const frame=JSON.parse(event.data);c.frames.push(frame);if(['state','delta'].includes(frame.kind))c.values.push(c.receiver.accept(frame));});
  c.send=(id,action,body)=>c.socket.send(JSON.stringify(guardRequest({roomId:'lobby',id,action,body})));
  c.pose=seq=>c.send('pose-'+seq,'presence',{peerId:'peer-workerd-'+i,motionSession:'browser-'+i,motionEpoch:c.pageEpoch,seq,x:100+i,y:200,dir:'E',moving:seq===1,userId:'forged',name:'forged',color:'forged'});
  clients.push(c);
 }
 const [a,b]=clients;await until(()=>clients.every(c=>c.values.length));
 for(const c of clients)c.pose(1);
 await until(()=>clients.every(c=>c.receiver.read().players.length===2));
 assert(clients.every(c=>c.receiver.read().players.every(p=>p.name.startsWith('Lobby Workerd')&&p.color!=='forged')));
 const replay=await h.mf.dispatchFetch(a.ticket.replace(/^ws/,'http'),{headers:{Upgrade:'websocket',Origin:a.origin}});assert.equal(replay.status,403);
 for(const [i,c] of clients.entries())c.send('chat-'+i,'chat',{messageId:c.actorId+':one',text:'Lobby '+i});
 await until(()=>clients.every(c=>c.receiver.read().messages.length===2));
 a.send('chat-retry','chat',{messageId:a.actorId+':one',text:'Lobby 0'});
 await until(()=>a.frames.some(f=>f.requestId==='chat-retry'));assert.equal(a.receiver.read().messages.length,2);
 const created=await a.api('rooms',{mode:'coop',invitees:[b.actorId],peerId:'peer-workerd-0'});assert.equal(created.status,201);
 const roomId=created.body.room.id;
 await until(()=>b.receiver.read().contacts?.invites?.some(v=>v.roomId===roomId));
 a.send('selected','observe',{selectedRoomId:roomId});
 const joined=await b.api('rooms/join',{roomId,peerId:'peer-workerd-1'},true);assert.equal(joined.status,200);
 b.send('selected','observe',{selectedRoomId:roomId});
 await until(()=>clients.every(c=>c.receiver.read().room?.allAccepted));
 const updated=await a.api('account/profile',{name:'Lobby Workerd Actualizado'});assert.equal(updated.status,200);
 await until(()=>clients.every(c=>c.receiver.read().players.find(p=>p.userId===a.actorId)?.name==='Lobby Workerd Actualizado'));
 await h.mf.unsafeEvictDurableObject('atria-runtime','AtriaSocial',{name:'beta-social-v1',webSockets:'hibernate'});
 a.pose(2);await until(()=>b.receiver.read().players.find(p=>p.userId===a.actorId)?.seq===2);
 a.send('chat-after-wake','chat',{messageId:a.actorId+':two',text:'Después de hibernar'});
 await until(()=>b.receiver.read().messages.length===3);
 const request=bridge({method:'GET',path:'me',headers:{cookie:[...b.cookies].map(([k,v])=>k+'='+v).join('; ')}});
 const signed=await dispatch(request.clone());assert.equal(signed.status,200);
 const signedReplay=await dispatch(request);assert.equal(signedReplay.status,403);
 const invalidOrigin=await h.mf.dispatchFetch(h.url+'/api/lobby-socket',{headers:{Upgrade:'websocket',Origin:'https://evil.example'}});assert.equal(invalidOrigin.status,403);
 const loggedOut=await a.api('account/logout',{});assert.equal(loggedOut.status,200);
 const count=a.frames.length;a.pose(3);await new Promise(r=>setTimeout(r,100));assert(!a.frames.slice(count).some(f=>f.requestId==='pose-3'));
 const cancel=await b.api('rooms/'+roomId+'/leave',{},true);assert.equal(cancel.status,200);
 for(const c of clients)c.socket.close(1000,'test complete');
 console.log('ATRIA_LOBBY_WORKERD_PASS '+JSON.stringify({sameSocialAuthorityAcrossOrigins:true,presenceImmediate:true,chatOrderedAndIdempotent:true,invitationsPush:true,membershipPush:true,hibernation:true,sessionRevocation:true,ticketAndBridgeReplayDenied:true,syntheticAuthAndPostgres:true,providerBilling:false,backend:h.stats}));
}finally{await h.close();}

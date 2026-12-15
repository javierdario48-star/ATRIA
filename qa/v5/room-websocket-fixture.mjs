import {createRequire} from 'node:module';
import {createGuardViewStream,parseGuardRequest} from '../../src/v5/core/guard-protocol.js';
import {createGuardPublication} from '../../src/v5/server/guard-publication.js';
// Real loopback WebSocket transport for deterministic full-shift bots. The
// production DO boundary is separately exercised by room-workerd-smoke.
export function roomWebsocketFixture({server,authorityFor,authenticate,now}){
 const {WebSocketServer}=createRequire(import.meta.url)(process.env.ATRIA_WS_MODULE||'ws'),wss=new WebSocketServer({noServer:true}),tickets=new Map(),streams=new Map();
 const publications=new Map(),views=new Map();
 const publication=id=>{if(!publications.has(id))publications.set(id,createGuardPublication({now}));return publications.get(id);};
 const stats={requests:0,frames:0,requestBytes:0,responseBytes:0,latencyMs:[],deltaBytesByPath:{}};let base=null;
 function send(socket,view,requestId=null,channel=null){
  const projected=channel?view:{...view,spatial:publication(socket.roomId).spatial(view.spatial,view.epoch).value};views.set(socket,projected);
  if(!channel)publication(socket.roomId).clinicalSent(authorityFor(socket.roomId).publicationRead()?.events);
  const frame=streams.get(socket).encode(projected,requestId,channel),payload=JSON.stringify(frame);
  for(const change of frame.changes||[]){const key=(Array.isArray(change)?change[0]:change.path).slice(0,3).join('.');stats.deltaBytesByPath[key]=(stats.deltaBytesByPath[key]||0)+Buffer.byteLength(JSON.stringify(change));}
  stats.frames++;stats.responseBytes+=Buffer.byteLength(payload);socket.send(payload);
 }
 async function publish(roomId,except=null){for(const socket of wss.clients)if(socket.readyState===1&&socket.roomId===roomId&&socket!==except)
  send(socket,await authorityFor(roomId).observe({roomId,actorId:socket.identity.actorId}));}
 server.on('upgrade',async(req,socket,head)=>{
  try{
   const uri=new URL(req.url,base),id=uri.pathname.slice('/api/guard-socket/'.length),token=uri.searchParams.get('ticket'),entry=tickets.get(token);
   if(!entry||entry.roomId!==id||req.headers.origin!==base)throw Error('invalid socket ticket');tickets.delete(token);
   wss.handleUpgrade(req,socket,head,ws=>{
    ws.roomId=id;ws.identity=entry.identity;streams.set(ws,createGuardViewStream(id));
    ws.on('close',()=>streams.delete(ws));
    ws.on('message',async raw=>{const at=performance.now();let id=null;
     try{
      const m=parseGuardRequest(raw.toString(),ws.roomId);id=m.id;stats.requests++;stats.requestBytes+=raw.length;
      if(m.action==='renew'){const next=tickets.get(m.body.ticket);if(!next||next.identity.actorId!==ws.identity.actorId)throw Error('invalid renewal');tickets.delete(m.body.ticket);ws.send(JSON.stringify({v:1,kind:'renewed',requestId:id}));return;}
      if(m.action==='ping'){await authorityFor(ws.roomId).contact(ws.identity.actorId);ws.send(JSON.stringify({v:1,kind:'pong',requestId:id}));return;}
      const input={...m.body,roomId:ws.roomId,actorId:ws.identity.actorId};
      const view=await authorityFor(ws.roomId)[m.action==='observe'?'observe':'transact'](input);send(ws,view,id);await publish(ws.roomId,ws);stats.latencyMs.push(performance.now()-at);
     }catch(error){ws.send(JSON.stringify({v:1,kind:'error',requestId:id,code:error.code||'invalid',retryable:error.code==='busy'}));}
    });
    authorityFor(id).observe({roomId:id,actorId:entry.identity.actorId}).then(view=>send(ws,view));
   });
  }catch{socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');}
 });
 return {stats,setBase(url){base=url;},async ticket(headers,roomId){
  const identity=await authenticate(headers);if(!identity)throw Error('verified account required');
  await authorityFor(roomId).observe({roomId,actorId:identity.actorId});
  const token=crypto.randomUUID()+crypto.randomUUID();tickets.set(token,{identity,roomId});
  return {transport:'room-websocket',socket:{url:base.replace(/^http/,'ws')+'/api/guard-socket/'+roomId+'?ticket='+token}};
 },publish,
 async tickPublish(roomId){
  const metadata=authorityFor(roomId).publicationRead(),plan=publication(roomId).plan(metadata);
  if(plan.clinical)return publish(roomId);
  if(plan.spatial)for(const socket of wss.clients)if(socket.readyState===1&&socket.roomId===roomId&&views.has(socket))send(socket,{...views.get(socket),epoch:metadata.epoch,spatial:plan.value},null,'spatial');
 },close(){for(const socket of wss.clients)socket.terminate();wss.close();}};
}

import {createGuardViewReceiver,guardRequest,GUARD_MAX_BUFFERED_BYTES} from '../core/guard-protocol.js';
// Socket lifecycle and bounded request correlation. Lease renewal/recovery
// belongs to transport and must survive a suspended or expensive render loop.
export function createRoomSocketTransport({window,roomId,ticket,onPush=()=>{},onSpatial=()=>{},onSpeech=()=>{},onConversation=null,onFrame=()=>{},onOpen=()=>{},onMaintain=()=>{}}){
 let enabled=false,disposed=false,socket=null,connecting=null,nextConnect=0,renewAt=Infinity,renewing=null,serial=0;
 const waiting=new Map(),opening=new Set(),receiver=createGuardViewReceiver(roomId);
 const diagnostics={opens:0,closes:0,lastError:null};
 let capabilities=[],timer=null;
 const now=()=>window.performance.now();
 const unavailable=()=>Object.assign(Error('room connection unavailable'),{code:'unavailable',status:503});
 function rejectAll(error){for(const job of waiting.values())job.reject(error);waiting.clear();}
 function close(error=unavailable()){
  diagnostics.closes++;diagnostics.lastError=String(error?.message||error);
  const old=socket;socket=null;if(old)try{old.close();}catch{}
  rejectAll(error);for(const waiter of opening)waiter.reject(error);opening.clear();nextConnect=now()+1000;
 }
 function request(action,body,{signal}={}){
  if(disposed||socket?.readyState!==1)return null;
  if(waiting.size>=64||socket.bufferedAmount>GUARD_MAX_BUFFERED_BYTES){close(Object.assign(Error('room transport overloaded; command retained'),{code:'busy',status:409}));return null;}
  const id='r'+(++serial),message=guardRequest({roomId,id,action,body});
  return new Promise((resolve,reject)=>{
   const abort=()=>{waiting.delete(id);reject(signal.reason);};
   const job={wallAt:globalThis.performance.now(),resolve:value=>{signal?.removeEventListener('abort',abort);resolve(value);},reject:error=>{signal?.removeEventListener('abort',abort);reject(error);}};
   if(signal?.aborted){reject(signal.reason);return;}
   waiting.set(id,job);signal?.addEventListener('abort',abort,{once:true});
   try{socket.send(JSON.stringify(message));}catch(error){waiting.delete(id);job.reject(error);close();}
  });
 }
 async function connect(){
  if(disposed||!enabled||connecting||socket)return;
  connecting=(async()=>{
   try{
    const value=await ticket();if(disposed)return;
    if(value?.transport!=='room-websocket'||!value.socket?.url){enabled=false;return;}
    capabilities=Array.isArray(value.capabilities)?value.capabilities:[];
    const url=new URL(value.socket.url),host=new URL(window.location?.href||value.socket.url);
    if(!['wss:','ws:'].includes(url.protocol)||url.protocol==='ws:'&&!['localhost','127.0.0.1'].includes(url.hostname)||url.username||url.password)throw Error('invalid room socket origin');
    const candidate=new window.WebSocket(url.href);socket=candidate;
    candidate.onopen=()=>{if(socket!==candidate)return;diagnostics.opens++;renewAt=now()+45000;for(const waiter of opening)waiter.resolve();opening.clear();onOpen();};
    candidate.onmessage=event=>{
     if(socket!==candidate||disposed)return;
     try{
      const frame=JSON.parse(event.data);
      if(frame.kind==='error'){
       const error=Object.assign(Error(frame.code||'room request failed'),{code:frame.code,status:frame.retryable?409:503});
       const job=waiting.get(frame.requestId);if(job){waiting.delete(frame.requestId);job.reject(error);}else close(error);return;
      }
      if(frame.kind==='renewed'||frame.kind==='pong'){const job=waiting.get(frame.requestId);waiting.delete(frame.requestId);job?.resolve(frame);return;}
      const view=receiver.accept(frame),job=waiting.get(frame.requestId);
      onFrame(view,frame);
      if(frame.channel==='spatial')onSpatial(view);
      else if(frame.channel==='speech')onSpeech(view);
      else if(frame.channel==='conversation')(onConversation??onPush)(view);
      else if(!job)onPush(view);
      if(job){waiting.delete(frame.requestId);job.resolve(view);}
     }catch(error){close(error);}
    };
    candidate.onerror=()=>{if(socket===candidate)close();};
    candidate.onclose=()=>{if(socket===candidate)close();};
   }catch{nextConnect=now()+2000;}
   finally{connecting=null;}
  })();return connecting;
 }
 function maintain(at){
   if(disposed||!enabled)return;
   if(!socket&&at>=nextConnect)void connect();
   for(const [id,job] of waiting)if(globalThis.performance.now()-job.wallAt>12000){waiting.delete(id);job.reject(unavailable());close();break;}
   if(socket?.readyState===1&&at>=renewAt&&!renewing){
    renewing=(async()=>{try{
     const value=await ticket(),url=new URL(value.socket.url),token=url.searchParams.get('ticket');
     const result=request('renew',{ticket:token});if(!result)throw unavailable();await result;renewAt=now()+45000;
    }catch{close();}finally{renewing=null;}})();
   }
   onMaintain(at);
 }
 const visible=()=>{if(window.document?.visibilityState==='visible'){nextConnect=0;maintain(now());}};
 window.document?.addEventListener?.('visibilitychange',visible);
 return Object.freeze({
  enable(){if(enabled)return;enabled=true;if(timer===null&&window.setInterval)timer=window.setInterval(()=>maintain(now()),1000);void connect();},isOpen:()=>socket?.readyState===1,
  supports:action=>capabilities.includes(action),
  diagnostics:()=>({...diagnostics,pending:waiting.size,open:socket?.readyState===1,enabled}),
  ready({signal}={}){
   if(signal?.aborted)return Promise.reject(signal.reason);
   if(socket?.readyState===1)return Promise.resolve();
   if(disposed||!enabled)return Promise.reject(unavailable());
   return new Promise((resolve,reject)=>{
    const abort=()=>{opening.delete(waiter);reject(signal.reason);};
    const waiter={resolve:()=>{signal?.removeEventListener('abort',abort);resolve();},reject:e=>{signal?.removeEventListener('abort',abort);reject(e);}};
    opening.add(waiter);signal?.addEventListener('abort',abort,{once:true});
   });
  },
  request,
  maintain,
  dispose(){disposed=true;if(timer!==null)window.clearInterval?.(timer);window.document?.removeEventListener?.('visibilitychange',visible);close(Object.assign(Error('replica-disposed'),{code:'disposed'}));}
 });
}

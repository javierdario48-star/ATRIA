import {createGuardViewReceiver,guardRequest,GUARD_MAX_BUFFERED_BYTES} from '../core/guard-protocol.js';
// Socket lifecycle and bounded request correlation only. Retry deadlines and
// heartbeats are driven by the application's existing RAF, without timers.
export function createRoomSocketTransport({window,roomId,ticket,onPush=()=>{},onSpatial=()=>{}}){
 let enabled=false,disposed=false,socket=null,connecting=null,nextConnect=0,renewAt=Infinity,renewing=null,serial=0;
 const waiting=new Map(),receiver=createGuardViewReceiver(roomId);
 const diagnostics={opens:0,closes:0,lastError:null};
 const now=()=>window.performance.now();
 const unavailable=()=>Object.assign(Error('room connection unavailable'),{code:'unavailable',status:503});
 function rejectAll(error){for(const job of waiting.values())job.reject(error);waiting.clear();}
 function close(error=unavailable()){
  diagnostics.closes++;diagnostics.lastError=String(error?.message||error);
  const old=socket;socket=null;if(old)try{old.close();}catch{}
  rejectAll(error);nextConnect=now()+1000;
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
    const url=new URL(value.socket.url),host=new URL(window.location?.href||value.socket.url);
    if(!['wss:','ws:'].includes(url.protocol)||url.protocol==='ws:'&&!['localhost','127.0.0.1'].includes(url.hostname)||url.username||url.password)throw Error('invalid room socket origin');
    const candidate=new window.WebSocket(url.href);socket=candidate;
    candidate.onopen=()=>{diagnostics.opens++;if(socket===candidate)renewAt=now()+45000;};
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
      if(job){waiting.delete(frame.requestId);job.resolve(view);}else if(frame.channel==='spatial')onSpatial(view);else onPush(view);
     }catch(error){close(error);}
    };
    candidate.onerror=()=>{if(socket===candidate)close();};
    candidate.onclose=()=>{if(socket===candidate)close();};
   }catch{nextConnect=now()+2000;}
   finally{connecting=null;}
  })();return connecting;
 }
 return Object.freeze({
  enable(){enabled=true;void connect();},isOpen:()=>socket?.readyState===1,
  diagnostics:()=>({...diagnostics,pending:waiting.size}),
  request,
  maintain(at){
   if(disposed||!enabled)return;
   if(!socket&&at>=nextConnect)void connect();
   for(const [id,job] of waiting)if(globalThis.performance.now()-job.wallAt>12000){waiting.delete(id);job.reject(unavailable());close();break;}
   if(socket?.readyState===1&&at>=renewAt&&!renewing){
    renewing=(async()=>{try{
     const value=await ticket(),url=new URL(value.socket.url),token=url.searchParams.get('ticket');
     const result=request('renew',{ticket:token});if(!result)throw unavailable();await result;renewAt=now()+45000;
    }catch{close();}finally{renewing=null;}})();
   }
  },
  dispose(){disposed=true;close(Object.assign(Error('replica-disposed'),{code:'disposed'}));}
 });
}

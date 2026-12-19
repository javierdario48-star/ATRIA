import {createGuardRuntime} from '../clinical/guard-runtime.js';
import {applyGuardTransaction,guardEventRevisions} from './guard-transaction.js';
import {connectedElapsed,nextConnectionClock,connectionView,connectionContacts,GUARD_CONNECTION_GRACE_MS} from './guard-connection-clock.js';
import {runtimeMetrics} from '../core/runtime-metrics.js';

const fail=(code,message)=>Object.assign(Error(message),{code});
/** One instance per room DO. SQLite commits effects + receipts atomically.
 * The only runtime factory and transaction interpreter are shared with CAS.
 * A rejected/failed commit discards speculative memory before any publication.
 */
export function createResidentGuardAuthority({roomId,store,content,now=()=>Date.now(),maxSteps=3600,maxQueued=64,
 admit=async()=>{},restore=async()=>null,onCommit=()=>{}}){
 let runtime=null,record=null,etag=null,tail=Promise.resolve(),queued=0,disposed=false;
 const owner={kind:'room-do',version:1,id:roomId};
 function ordered(fn){
  if(disposed)return Promise.reject(fail('unavailable','room authority disposed'));
  if(queued>=maxQueued)return Promise.reject(fail('busy','room input queue full; retry the same event'));
  queued++;const result=tail.then(fn);tail=result.catch(()=>{}).finally(()=>queued--);return result;
 }
 function discard(){runtime?.dispose();runtime=null;record=null;etag=null;}
 async function load(){
  if(runtime)return;
  let saved=await store.read(roomId);
  if(!saved){const recovered=await restore(roomId);if(recovered){const tag=await store.compareAndSwap(roomId,null,recovered);saved=tag?{etag:tag,value:recovered}:await store.read(roomId);}}
  if(!saved)throw fail('missing','clinical guard not found');
  if(saved.value.authority?.kind!=='room-do'||saved.value.authority.id!==roomId)throw fail('fenced','incompatible room authority');
  record=saved.value;etag=saved.etag;
  runtime=await runtimeMetrics.measure('authority.reconstruct',()=>{runtimeMetrics.count('runtime.constructions');return createGuardRuntime({content,roomId,nowMs:now(),checkpoint:record.runtime});});
 }
 function validate(actorId){if(!record.runtime.members.some(m=>m.id===actorId))throw fail('forbidden','not a clinical member');}
 function view(actorId,options={}){
  validate(actorId);
  const result=runtimeMetrics.sync('authority.view',()=>runtime.view(actorId,options));
  result.clinical.shift.connection=connectionView(record,now());
  return {epoch:record.epoch,readOnly:true,recovering:record.runtime.pendingQuanta>=1000,...result};
 }
 async function commit(actorId,at,beforeCommit=()=>{}){
  const state=await runtimeMetrics.measure('authority.checkpoint',()=>runtime.checkpoint());
  const next={...record,epoch:record.epoch+1,committedEpoch:record.epoch+1,lease:null,runtime:state,
   connectionClock:nextConnectionClock(record,state,actorId,at)};
  beforeCommit();
  const nextEtag=await store.compareAndSwap(roomId,etag,next);
  if(!nextEtag)throw fail('fenced','room durable revision changed');
  record=next;etag=nextEtag;onCommit(next);return next;
 }
 function spatialView(){
  const state=record.runtime.world.state;
  return {epoch:record.epoch,motionReceipts:structuredClone(record.runtime.motionReceipts??[]),
   spatial:structuredClone({nurses:state.nurses,doctors:[{...state.player,id:record.runtime.hostId,kind:'doctor'},...state.others],expert:state.expert})};
 }
 return Object.freeze({
  bootstrap(input,{admit:reserve=admit}={}){return ordered(async()=>{
   if(input.roomId!==roomId||input.actorId!==input.hostId)throw fail('forbidden','only verified host may create room');
   if(await store.read(roomId))throw fail('exists','clinical guard already exists');
   const created=await createGuardRuntime({...input,content,nowMs:now()});runtimeMetrics.count('runtime.constructions');
   try{
    const state=await created.checkpoint(),initial={schemaVersion:1,roomId,epoch:0,committedEpoch:0,lease:null,authority:owner,runtime:state,
     connectionClock:{version:1,contacts:[[input.actorId,state.lastWallMs]]}};
    // Reserve the remote routing fence before the room may publish anything.
    // A crash here is recoverable from that exact admission checkpoint.
    await reserve(initial,input.actorId);
    const tag=await store.compareAndSwap(roomId,null,initial);if(!tag)throw fail('exists','clinical guard already exists');
    runtime=created;record=initial;etag=tag;onCommit(record);return view(input.actorId);
   }catch(error){created.dispose();throw error;}
  });},
  observe({roomId:id,actorId,targetPatientUid=null}){return ordered(async()=>{if(id!==roomId)throw fail('forbidden','wrong room');await load();return view(actorId,{patientUid:targetPatientUid});});},
  authorize({roomId:id,actorId}){return ordered(async()=>{if(id!==roomId)throw fail('forbidden','wrong room');await load();validate(actorId);return true;});},
  converse({roomId:id,actorId,message,beforeCommit}){return ordered(async()=>{
   if(id!==roomId||message?.channel!=='team')throw fail('invalid','invalid team envelope');
   await load();validate(actorId);
   try{
    // The existing runtime owns team authorization, participation, ordering,
    // receipts and checkpoint format. Conversation does not advance care.
    const prior=record.runtime.communication.revision,ack=await runtime.post(actorId,message);
    if(ack.status==='received'&&ack.revision>prior)await commit(actorId,record.runtime.lastWallMs,beforeCommit);
    else beforeCommit?.();
    return {epoch:record.epoch,acknowledgements:[ack],conversation:{
     teamRevision:record.runtime.communication.revision,team:structuredClone(record.runtime.communication.team)}};
   }catch(error){discard();throw error;}
  });},
  observeSpatial({roomId:id,actorId}){return ordered(async()=>{
   if(id!==roomId)throw fail('forbidden','wrong room');await load();validate(actorId);
   // Conversation uses the same validated route at the current wall time.
   // This read neither executes nor checkpoints clinical simulation.
   return {...spatialView(),spatialElapsedMs:connectedElapsed(record,Math.max(now(),record.runtime.lastWallMs)).activeElapsedMs,
    recovering:record.runtime.pendingQuanta>=1000};
  });},
  transact(input,{spatialOnly=false}={}){return ordered(async()=>{
   if(input.roomId!==roomId||!Array.isArray(input.commands??[])||(input.commands?.length??0)>16)throw fail('invalid','invalid room command batch');
   await load();validate(input.actorId);
   const at=Math.max(now(),record.runtime.lastWallMs),previous=record;
   try{
    const result=await applyGuardTransaction(runtime,input,{at,maxSteps,clockOptions:connectedElapsed(record,at)});
    await commit(input.actorId,at,input.beforeCommit);
    const commitNotice=!!(input.commands?.length||input.claim||input.hintRequest||input.shiftRequest||guardEventRevisions(previous.runtime)!==guardEventRevisions(record.runtime));
    return {...(spatialOnly?spatialView():view(input.actorId)),readOnly:false,commitNotice,recovering:result.recovery.recovering,
     acknowledgements:result.acknowledgements,confirmationAccepted:result.confirmationAccepted,
     ...(input.hintRequest?{hintAcknowledgement:result.hintAcknowledgement,hintRequestId:input.hintRequest.requestId}:{}),
     ...(input.shiftRequest?{shiftAcknowledgement:result.shiftAcknowledgement,shiftRequestId:input.shiftRequest.requestId}:{})};
   }catch(error){discard();throw error;}
  });},
  tick(){return ordered(async()=>{
   await load();const at=Math.max(now(),record.runtime.lastWallMs),elapsed=connectedElapsed(record,at);
   if(!elapsed.activeElapsedMs&&!record.runtime.pendingQuanta)return false;
   try{await runtime.advanceTo(at,{maxSteps,...elapsed});await commit(null,at);return true;}
   catch(error){discard();throw error;}
  });},
  contact(actorId){return ordered(async()=>{
   await load();validate(actorId);
   // Heartbeats refresh connection evidence only. The next simulation commit
   // persists it; no physiology, view or checkpoint is rebuilt for a ping.
   const at=Math.max(now(),record.runtime.lastWallMs);
   if(at-record.runtime.lastWallMs>GUARD_CONNECTION_GRACE_MS){
    try{await runtime.advanceTo(at,{maxSteps,...connectedElapsed(record,at)});await commit(actorId,at);}
    catch(error){discard();throw error;}
   }else record={...record,connectionClock:nextConnectionClock(record,record.runtime,actorId,record.runtime.lastWallMs)};
   return true;
  });},
  inspect(){return record?{epoch:record.epoch,roomId,queued,active:[...(connectionContacts(record)??[])].some(([,time])=>now()-time<=GUARD_CONNECTION_GRACE_MS),
   running:record.runtime.shift?.elapsedSeconds<record.runtime.shift?.durationSeconds&&!!record.runtime.turn?.participantIds?.length}:null;},
  checkpoint:()=>ordered(async()=>{await load();return structuredClone(record);}),
  publicationRead(){
   if(!record)return null;return {...spatialView(),events:guardEventRevisions(record.runtime)};
  },
  dispose(){disposed=true;return tail.then(discard);}
 });
}

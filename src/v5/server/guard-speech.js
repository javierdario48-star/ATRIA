import {canHearWardDoctor} from '../engine/ward-acoustics.js';
import {createTrajectoryTrack,sampleTrajectory} from '../engine/trajectory.js';
const fail=(code,message)=>Object.assign(Error(message),{code});
// Room speech owns its ordered, bounded admission and durable deduplication.
// Authorization is supplied by the room, independently of clinical requests.
export function createGuardSpeech({store,roomId,navigation,maxQueued=64}){
 const tails=new Map();let queued=0;
 return Object.freeze({
  enqueue(actorId,operation){
   if(queued>=maxQueued)return Promise.reject(fail('busy','room speech queue full'));
   queued++;const previous=tails.get(actorId)??Promise.resolve(),result=previous.catch(()=>{}).then(operation);
   const tail=result.catch(()=>{}).finally(()=>{queued--;if(tails.get(actorId)===tail)tails.delete(actorId);});tails.set(actorId,tail);return result;
  },
  append({actorId,id,text,spatial,epoch,spatialElapsedMs=0}){
   if(typeof id!=='string'||!id||id.length>160||typeof text!=='string'||!text.trim()||text.length>280)throw fail('invalid','invalid ward speech');
   const log=store.getMeta('ward-speech')??{messages:[],receipts:{},sequence:0},key=actorId+':'+id;
   if(Object.hasOwn(log.receipts,key)){
    if(log.receipts[key]!==text)throw fail('invalid','ward speech identity changed');
    return false;
   }
   if(Object.keys(log.receipts).length>=4096)throw fail('busy','ward speech capacity reached');
   // Acoustic projection only: reuse the render path sampler, with native
   // connection-clock elapsed time. No second movement/clinical simulator.
   const doctors=spatial.doctors.map(d=>spatialElapsedMs>0?sampleTrajectory(createTrajectoryTrack(d,navigation,0),spatialElapsedMs):d);
   const audience=doctors.filter(player=>canHearWardDoctor({player,others:doctors},actorId,player.id,navigation)).map(d=>d.id);
   if(!doctors.some(d=>d.id===actorId))throw fail('forbidden','not a room doctor');
   log.receipts[key]=text;log.messages.push({roomId,userId:actorId,id,text,epoch,audience,sequence:++log.sequence});log.messages=log.messages.slice(-90);
   store.setMeta('ward-speech',log);return true;
  },
  read(actorId){return (store.getMeta('ward-speech')?.messages??[]).filter(m=>!Array.isArray(m.audience)||m.audience.includes(actorId));}
 });
}

import {immutableReadModel,freezeReadModelNode} from './immutable-read-model.js';
export const GUARD_PROTOCOL_VERSION=1;
export const GUARD_MAX_INPUT_BYTES=16000;
export const GUARD_MAX_BUFFERED_BYTES=262144;
const forbidden=new Set(['__proto__','prototype','constructor']);
export function guardRequest({roomId,id,action,body={}}){
 const actions=roomId==='lobby'?['presence','chat','observe','ping','renew']:['sync','observe','ping','renew','speech','motion','team'];
 if(typeof roomId!=='string'||!/^[-a-zA-Z0-9_]{1,100}$/.test(roomId)||typeof id!=='string'||!id||id.length>160||
    !actions.includes(action))throw Error('invalid guard request');
 return {v:GUARD_PROTOCOL_VERSION,kind:'request',roomId,id,action,body};
}
export function parseGuardRequest(raw,roomId){
 try{
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>GUARD_MAX_INPUT_BYTES)throw Error('invalid guard message size');
 const m=JSON.parse(raw);if(m.v!==GUARD_PROTOCOL_VERSION||m.kind!=='request'||m.roomId!==roomId||!m.body||typeof m.body!=='object'||Array.isArray(m.body))throw Error('invalid guard protocol');
 return guardRequest(m);
 }catch{throw Object.assign(Error('invalid guard protocol'),{code:'invalid'});}
}
export function guardFailureFrame(roomId,requestId,error){
 const code=error?.code||'unavailable';
 return {v:GUARD_PROTOCOL_VERSION,kind:'error',roomId,requestId,code,retryable:['busy','unavailable','fenced'].includes(code)};
}
export function readModelDelta(before,after,path=[],out=[]){
 if(before===after)return out;
 const object=x=>x!==null&&typeof x==='object';
 if(!object(before)||!object(after)||Array.isArray(before)!==Array.isArray(after)){
  out.push({path,value:after});return out;
 }
 const start=out.length;
 for(const key of Object.keys(before))if(!Object.hasOwn(after,key))out.push({path:[...path,key],remove:true});
 for(const key of Object.keys(after))readModelDelta(before[key],after[key],[...path,key],out);
 if(Array.isArray(after)&&before.length!==after.length)out.push({path:[...path,'length'],value:after.length});
 // A changed small leaf (clock/vitals/position) is cheaper as one object than
 // repeated long JSON paths. Histories, catalogues and clinical aggregates
 // always retain their granular/append deltas. Values remain exact JSON.
 const keys=Object.keys(after);
 const trajectory=path.length===3&&path[0]==='spatial'&&['nurses','doctors'].includes(path[1]);
 if(path.length&&out.length-start>1&&(trajectory||keys.length<=32&&keys.every(k=>!object(after[k])))){
  const replacement={path,value:after};
  if(JSON.stringify(replacement).length<JSON.stringify(out.slice(start)).length)out.splice(start,out.length-start,replacement);
 }
 return out;
}
export function applyReadModelDelta(base,changes){
 if(!Array.isArray(changes)||changes.length>50000)throw Error('invalid guard delta');
 // A frame is one immutable publication. Copy each changed container once,
 // apply its ordered edits privately, then seal the completed frame. Cloning
 // and freezing every ancestor for every leaf made a clinical delta block
 // later movement/conversation on the same browser event loop.
 const drafts=new WeakSet(),changed=[];
 function set(node,path,value,remove){
  if(!path.length){if(remove)throw Error('cannot remove guard root');return immutableReadModel(value);}
  const [key,...rest]=path;
  if(typeof key!=='string'||forbidden.has(key)||path.length>64||!node||typeof node!=='object')throw Error('invalid guard delta path');
  let next=node;
  if(!drafts.has(next)){
   next=Array.isArray(node)?node.slice():{...node};drafts.add(next);changed.push(next);
  }
  if(rest.length)next[key]=set(node[key],rest,value,remove);
  else if(remove)delete next[key];else next[key]=immutableReadModel(value);
  return next;
 }
 let next=base;for(const entry of changes){
  const change=Array.isArray(entry)?{path:entry[0],value:entry[1],remove:entry.length===1}:entry;
  if(Array.isArray(entry)&&(entry.length<1||entry.length>2)||!Array.isArray(change.path))throw Error('invalid guard delta path');
  next=set(next,change.path,change.value,change.remove===true);
 }
 for(const node of changed)freezeReadModelNode(node);
 return next;
}
/** Per-connection revisions, separate from the clinical receipt revision. */
export function createGuardViewStream(roomId){
 let base=null,sequence=0;
 return {read:()=>base,reset(){base=null;},encode(view,requestId=null,channel=null){
  const next=immutableReadModel(view,base),frame={v:GUARD_PROTOCOL_VERSION,roomId,seq:++sequence,requestId,...(channel?{channel}:{})};
  // JSON tuples retain exact paths/values without repeating property names
  // thousands of times. [path] deletes; [path,value] replaces/appends.
  const packet=base?{...frame,kind:'delta',base:sequence-1,changes:readModelDelta(base,next).map(c=>c.remove||c.value===undefined?[c.path]:[c.path,c.value])}:{...frame,kind:'state',value:next};
  base=next;return packet;
 }};
}
export function createGuardViewReceiver(roomId){
 let value=null,sequence=0;
 return {read:()=>value,accept(frame){
  if(frame?.v!==GUARD_PROTOCOL_VERSION||frame.roomId!==roomId||!Number.isSafeInteger(frame.seq)||frame.seq<1)throw Error('invalid guard state frame');
  if(frame.kind==='state'){value=immutableReadModel(frame.value);sequence=frame.seq;return value;}
  if(frame.kind!=='delta'||frame.base!==sequence||frame.seq!==sequence+1||!value)throw Error('guard delta base missing');
  value=applyReadModelDelta(value,frame.changes);sequence=frame.seq;return value;
 }};
}

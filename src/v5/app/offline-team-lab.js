// Offline developer transport. The native guard runtime is the only writer.
// No accounts, network, alternate physiology, or synthetic XP.
// Explicit virtual time: closing/reopening the panel cannot advance care.
import {createGuardRuntime} from '../clinical/guard-runtime.js';
import {createNavigation} from '../engine/navigation.js';

export async function createOfflineTeamLab({content,mode='coop',caseId,roomId,checkpoint=null,createRuntime=createGuardRuntime}){
 const hostId='local-doctor',members=[{id:hostId,name:'Médico local'},{id:'local-bot',name:'Bot de prueba'}];
 if(!['coop','competitive'].includes(mode))throw Error('invalid lab mode');
 const nav=createNavigation(content.map),ids=new Set(members.map(m=>m.id));
 let nowMs=checkpoint?.runtime?.lastWallMs??1700000000000,seq=checkpoint?.seq??0;
 const disconnected=new Set(checkpoint?.disconnected??[]);
 let queue=structuredClone(checkpoint?.queue??[]),last=structuredClone(checkpoint?.last??null);
 let runtime=await createRuntime({content,roomId,caseId,members,hostId,mode,nowMs,checkpoint:checkpoint?.runtime??null});
 const validateActor=id=>{if(!ids.has(id))throw Error('unknown local actor');};
 const nextId=()=>roomId+':local:'+ ++seq;
 let closed=false;
 // Serialize all mutations including time advances and checkpoint restore.
 let serial=Promise.resolve();
 const run=fn=>{const pending=serial.then(()=>{if(closed)throw Error('lab disposed');return fn();});serial=pending.catch(()=>{});return pending;};
 const view=id=>{validateActor(id);return runtime.view(id);};
 const deliver=async packet=>{
  if(disconnected.has(packet.actor))return false;
  const ack=await runtime.post(packet.actor,packet.envelope);
  last={packet:structuredClone(packet),ack:structuredClone(ack)};
  return true;
 };
 const pump=async()=>{for(const p of [...queue].sort((a,b)=>a.at-b.at||a.order-b.order)){
  if(p.at>nowMs||disconnected.has(p.actor))continue;
  await deliver(p);queue=queue.filter(q=>q.order!==p.order);
 }};
 const advance=async seconds=>{
  if(!Number.isFinite(seconds)||seconds<=0||seconds>60)throw Error('advance 0–60 seconds');
  const target=nowMs+Math.round(seconds*1000);
  while(nowMs<target){const due=queue.filter(p=>p.at>nowMs&&!disconnected.has(p.actor)).map(p=>p.at);
   nowMs=Math.min(target,...due);let a=await runtime.advanceTo(nowMs);
   while(a.recovering)a=await runtime.advanceTo(nowMs);
   await pump();
  }
 };
 const enqueue=async(actor,text,{channel='clinical',uid=null,latency=0}={})=>{
  validateActor(actor);
  if(typeof text!=='string'||!text.trim()||text.length>500||!['clinical','team'].includes(channel)||!Number.isFinite(latency)||latency<0||latency>10000)throw Error('invalid lab packet');
  if(channel==='clinical'&&!uid)throw Error('choose a specific patient');
  const packet={actor,envelope:{id:nextId(),text,...(channel==='team'?{channel:'team'}:{targetPatientUid:uid})},at:nowMs+Math.round(latency),order:seq};
  queue.push(packet);await pump();return {id:packet.envelope.id,queued:queue.some(q=>q.order===packet.order),ack:last?.packet?.order===packet.order?structuredClone(last.ack):null};
 };
 const send=(actor,text,options)=>run(()=>enqueue(actor,text,options));
 const approach=async(actor,uid)=>{
   validateActor(actor);if(disconnected.has(actor))return false;
   const record=view(actor).clinical.shift.patients.find(p=>p.uid===uid);
   const bed=content.beds.find(b=>b.id===record?.bedId);if(!bed||record.closed||record.patientDied)return false;
   if(mode==='competitive'&&record.ownerId&&record.ownerId!==actor)return false;
   const target=nav.center(...bed.approach);
   if(!runtime.motion(actor,[target.x,target.y]))return false;
   for(let n=0;n<120;n++){if(runtime.claim(actor,uid))return true;await advance(.25);}
   return false;
 };
 return Object.freeze({
  members:structuredClone(members),mode,caseId,roomId,
  view,
  transport:()=>({nowMs,disconnected:[...disconnected],pending:queue.map(p=>({actor:p.actor,id:p.envelope.id,at:p.at})),last:structuredClone(last)}),
  approach:(actor,uid)=>run(()=>approach(actor,uid)),
  send,advance:seconds=>run(()=>advance(seconds)),
  connect:(actor,connected)=>run(async()=>{validateActor(actor);if(connected)disconnected.delete(actor);else disconnected.add(actor);await pump();}),
  replay:()=>run(async()=>{if(!last)throw Error('no delivered packet');const p=structuredClone(last.packet);if(disconnected.has(p.actor))throw Error('actor disconnected');await deliver(p);return structuredClone(last.ack);}),
  // A deterministic assessment strategy only; no fabricated treatments or XP.
  // In competition the bot chooses an unowned/own patient and never reads a
  // rival chart. In coop the operator may designate an existing patient.
  botAssess:(uid,latency=0)=>run(async()=>{
   const actor='local-bot',state=view(actor).clinical;
   const candidates=state.shift.patients.filter(p=>!p.closed&&!p.patientDied&&(mode==='coop'||!p.ownerId||p.ownerId===actor));
   const target=candidates.find(p=>p.uid===uid)||candidates[0];
   if(!target||disconnected.has(actor))return {status:'unavailable'};
   if(!await approach(actor,target.uid))return {status:'unreachable'};
   const actions=['/signos','¿Desde cuándo empezó?','¿Tiene alergias?','¿Qué medicación toma?','/reevaluar'];
   const receipts=[];
   for(const text of actions)receipts.push(await enqueue(actor,text,{uid:target.uid,latency}));
   if(mode==='coop')receipts.push(await enqueue(actor,'Valoración inicial solicitada en '+target.bedId+'.',{channel:'team',latency}));
   return {status:'submitted',patientUid:target.uid,receipts};
  }),
  turn:(actor,op)=>run(()=>{validateActor(actor);if(disconnected.has(actor))throw Error('actor disconnected');return runtime.shiftControl(actor,{op,requestId:nextId(),turnId:view(actor).clinical.shift.turn.id});}),
  checkpoint:()=>run(async()=>({version:1,seq,queue:structuredClone(queue),last:structuredClone(last),disconnected:[...disconnected],runtime:await runtime.checkpoint()})),
  restore:()=>run(async()=>{const cp=await runtime.checkpoint();const before=JSON.stringify(cp);
   const restored=await createRuntime({content,roomId,caseId,members,hostId,mode,nowMs,checkpoint:cp});
   const after=JSON.stringify(await restored.checkpoint());
   if(before!==after){restored.dispose();throw Error('checkpoint round-trip changed native state');}
   runtime.dispose();runtime=restored;return true;
  }),
  dispose:()=>run(()=>{runtime.dispose();closed=true;})
 });
}

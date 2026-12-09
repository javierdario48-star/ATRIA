// Read-only observer. No clinical state or response is ever written by QA.
const sorted=a=>a.sort((x,y)=>JSON.stringify(x).localeCompare(JSON.stringify(y)));
function common(p){
 return {ended:!!p.caseEnded,died:!!p.patientDied,destination:p.closure?.destination??null,
  orders:sorted((p.orders||[]).map(o=>[o.id,o.sourceEventId??null,o.status,!!o.result])),
  administrations:sorted((p.administrationLog||[]).map(a=>[a.id,a.sourceEventId??null,a.actorId??null]))};
}
export function createCompanionAudit({now=()=>new Date().toISOString()}={}){
 const events=[],findings=[],botIssues=[],coverage={},epochs=new Map(),seen=new Set(),actors=new Map();
 const add=(kind,actor,detail={})=>{coverage[kind]=(coverage[kind]||0)+1;events.push({at:now(),kind,actor,...detail});if(events.length>1500)events.shift();};
 function finding(kind,actor,detail){const key=JSON.stringify([kind,actor,detail]);if(seen.has(key))return;seen.add(key);findings.push({at:now(),kind,actor,...detail});}
 return Object.freeze({
  event:add,
  error(actor,message){finding('browser-error',actor,{message:String(message).slice(0,300)});},
  botIssue(actor,stage,message){const detail={stage,message:String(message).slice(0,400)};add('bot-limitation',actor,detail);botIssues.push({at:now(),actor,...detail});if(botIssues.length>100)botIssues.shift();},
  response(actor,status,body,request){
   if(status>=500){finding('server-http-error',actor,{status,action:request?.action??null});return;}
   if(status!==200||!body?.clinical)return;
   const c=body.clinical,p=c.patient,room=c.room?.roomId;
   if(!room||!p?.uid)return;
   const mode=c.shift?.mode??c.competition?.mode;
   if(!actors.has(actor)||actors.get(actor)!==room){actors.set(actor,room);add('guard-connected',actor,{room,mode});}
   for(const ack of body.acknowledgements||[]){
    const key=JSON.stringify(['ack',actor,room,ack.commandId]);if(seen.has(key))continue;seen.add(key);
    add('clinical-or-team-receipt',actor,{status:ack.status,commandId:ack.commandId,reason:ack.reason??null});
   }
   // Compare exact authoritative epochs only: different selections and in-flight
   // responses are normal. Never compare private competitive clinical charts.
   if(mode==='coop'&&Number.isSafeInteger(body.epoch)&&c.canEdit!==false&&p.liveVitals){
    const key=JSON.stringify([room,p.uid,body.epoch]),view=common(p),prev=epochs.get(key);
    if(prev&&prev.actor!==actor){
     add('same-epoch-comparison',actor,{peer:prev.actor,epoch:body.epoch});
     if(JSON.stringify(view)!==JSON.stringify(prev.view))finding('shared-state-mismatch',actor,{peer:prev.actor,room,patient:p.uid,epoch:body.epoch,expected:prev.view,actual:view});
    }else if(!prev)epochs.set(key,{actor,view});
    if(epochs.size>2000)epochs.delete(epochs.keys().next().value);
   }
   if(mode==='competitive'&&c.canEdit===false&&p.administrationLog?.length)
    finding('competitive-private-record-visible',actor,{room,patient:p.uid,epoch:body.epoch});
  },
  report(){return {kind:'ATRIA local companion QA',network:'real local HTTP, no injected delay',scope:'observed browser and API events only; not production certification',coverage:{...coverage},findings:structuredClone(findings),botIssues:structuredClone(botIssues),recentEvents:structuredClone(events)};}
 });
}

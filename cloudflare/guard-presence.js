// Public availability projection only. Clinical admission/controller fences
// stay in the room; a slow social object never delays care, movement or chat.
export function createGuardPresence({ctx,env,roomId,controller,profile,now=Date.now}){
 const sent=new Map();
 return Object.freeze({publish(actor,phase){
  const control=controller(actor.actorId);if(!control)return;
  if(phase==='guard'&&(control.locked||actor.sessionId&&control.sessionId!==actor.sessionId))return;
  const at=now(),key=actor.actorId+':'+phase;
  if(phase==='guard'&&at-(sent.get(key)??-Infinity)<15000)return;
  const name=actor.profile?.name??profile(actor.actorId)?.name??'';if(phase==='guard'&&!name)return;
  sent.set(key,at);
  const body={actorId:actor.actorId,roomId,generation:control.generation,phase,sentAt:at,name,handle:name};
  const target=env.ATRIA_SOCIAL.get(env.ATRIA_SOCIAL.idFromName('beta-social-v1'));
  ctx.waitUntil(target.fetch(new Request('https://social.internal/__guard-presence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}))
   .then(r=>r.body?.cancel()).catch(()=>{}));
 }});
}

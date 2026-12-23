const safe=(value,n)=>String(value??'').replace(/[<>]/g,'').trim().slice(0,n);
const finite=(value,min,max,fallback=0)=>Number.isFinite(Number(value))?Math.min(max,Math.max(min,Number(value))):fallback;
// Public spatial projection only. Identity/appearance come from the verified
// account; bounds and animation fields match the original social validator.
export function lobbyPresence(actor,input,now=Date.now()){
 const peerId=safe(input.peerId,100);if(peerId.length<6)throw Object.assign(Error('invalid lobby device'),{code:'invalid'});
 return {userId:actor.actorId,name:actor.user.name,handle:actor.user.handle,peerId,
  x:finite(input.x,0,10000),y:finite(input.y,0,10000),dir:/^(?:N[EW]?|S[EW]?|[EW])$/.test(input.dir)?input.dir:'S',
  moving:!!input.moving,walkPhase:finite(input.walkPhase,0,1),color:actor.appearance.color,coat:!!input.coat,level:actor.appearance.level,
  seq:finite(input.seq,0,1e9),motionSession:safe(input.motionSession||peerId,100),motionEpoch:finite(input.motionEpoch,0,1e15),
  ...(Number.isFinite(input.motionAt)?{motionAt:finite(input.motionAt,0,1e12)}:{}),
  motionCadence:finite(input.motionCadence,40,1000,100),sentAt:finite(input.sentAt,0,1e15),lastSeen:now,status:'disponible'};
}

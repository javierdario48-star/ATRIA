// One acoustic rule shared by authoritative publication and presentation.
// It grants no bedside access and never changes clinical or spatial state.
export const WARD_SPEECH_RADIUS=96;
export function canHearWardDoctor(scene,actorId,selfId,navigation){
 if(!actorId||!scene?.player)return false;
 if(actorId===selfId||actorId==='local-player'||actorId===scene.player.id)return true;
 const other=scene.others?.find(a=>a.id===actorId),a=scene.player;
 return [a.x,a.y,other?.x,other?.y].every(Number.isFinite)&&
  Math.hypot(a.x-other.x,a.y-other.y)<=WARD_SPEECH_RADIUS&&
  navigation?.soundClear?.(a.x,a.y,other.x,other.y)===true;
}

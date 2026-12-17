// Presentation of an already validated server path. Never advances care,
// grants clinical proximity, changes destinations or feeds poses to simulation.
export function validatedTrajectoryActor(source){
 const pending=source.target&&source.path?.length>(source.pathIndex||0)&&Math.hypot(source.x-source.target[0],source.y-source.target[1])>.001;
 return pending&&!source.moving?{...source,moving:true}:source;
}
export function createTrajectoryTrack(actor,navigation,at,previous=null){
 actor=validatedTrajectoryActor(actor);
 const points=[{x:actor.x,y:actor.y}];
 for(const tile of (actor.path||[]).slice(actor.pathIndex||0))points.push(navigation.center(...tile));
 return {actor:{...actor},points,at,from:previous?{x:previous.x,y:previous.y}:null,pose:{...actor}};
}
export function sampleTrajectory(track,now){
 const {actor,points}=track,elapsed=Math.max(0,now-track.at)/1000;
 let remaining=actor.moving?elapsed*(actor.speed||140):0,traveled=0,x=points[0].x,y=points[0].y,moving=false,dir=actor.dir;
 for(let i=1;i<points.length;i++){
  const end=points[i],dx=end.x-x,dy=end.y-y,length=Math.hypot(dx,dy);
  if(length<.001)continue;
  dir=['E','SE','S','SW','W','NW','N','NE'][(Math.round(Math.atan2(dy,dx)/(Math.PI/4))+8)%8];
  if(remaining<length){x+=dx*remaining/length;y+=dy*remaining/length;traveled+=remaining;moving=!!actor.moving;remaining=0;break;}
  remaining-=length;traveled+=length;x=end.x;y=end.y;
 }
 // Correction is visual and bounded; the local doctor's input never enters
 // this timeline. The server's path always wins without a second traversal.
 const correction=Math.max(0,1-(now-track.at)/120);
 if(track.from&&correction){x+=(track.from.x-points[0].x)*correction;y+=(track.from.y-points[0].y)*correction;}
 track.pose={...actor,x,y,dir,moving,walkPhase:(actor.walkPhase||0)+traveled/18};return track.pose;
}

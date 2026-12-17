import {immutableReadModel} from '../core/immutable-read-model.js';
import {validatedTrajectoryActor} from '../engine/trajectory.js';
// Scheduling policy only, called by the existing authority event/alarm lane.
// Clinical events publish immediately. Routine clock/vital read models use the
// 3s passive cadence; routes publish on destination/phase changes.
export function createGuardPublication({now=()=>Date.now(),clinicalMs=3000}={}){
 const tracks=new Map();let lastClinical=-Infinity,lastEvents=null;
 const signature=a=>JSON.stringify([a.path,a.target,a.moving,a.journeyId,a.speed,a.level,a.name,a.color,a.sex]);
 function spatial(scene,epoch,at=now()){
  let changed=false;const ids=new Set();
  function actor(source){if(!source)return null;
   // Navigation assigns a validated path immediately; `moving` is set by
   // the NEXT simulation step. Presentation starts that path now, without
   // changing native time, position, collision or clinical proximity.
   const a=validatedTrajectoryActor(source);
   ids.add(a.id);const key=signature(a),old=tracks.get(a.id);
   if(old?.key===key)return old.value;
   // Patrol scheduling is server-only AI state, not part of an avatar's
   // presentation or clinical journey. Keep the validated path and pose.
   const {home,patrolAt,atHome,...presentation}=a;
   const value=immutableReadModel({...presentation,trajectoryRevision:epoch,trajectoryStartedAt:at});tracks.set(a.id,{key,value});changed=true;return value;
  }
  const value={trajectoryVersion:1,serverTimeMs:at,nurses:scene.nurses.map(actor),doctors:scene.doctors.map(actor),expert:actor(scene.expert)};
  for(const id of tracks.keys())if(!ids.has(id)){tracks.delete(id);changed=true;}
  return {value,changed};
 }
 return Object.freeze({spatial,
  clinicalSent(events=null){lastClinical=now();if(events!==null)lastEvents=events;},
  plan(metadata){const at=now(),route=spatial(metadata.spatial,metadata.epoch,at),clinical=metadata.events!==lastEvents||at-lastClinical>=clinicalMs;
   if(clinical){lastClinical=at;lastEvents=metadata.events;}
   return {clinical,spatial:route.changed,value:route.value};
  }
 });
}

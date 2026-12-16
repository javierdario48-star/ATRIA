import {clinicalWorkflow} from './clinical-workflow.js';
import {setStyle,setHidden} from './presentation-properties.js';

/** Presentation hints from visible, authenticated clinical progress only.
 * No answer key, diagnosis inference, treatment recommendation or new clock. */
export function suggestedBedsideAction(state){
 const p=state?.patient;
 if(!p||p.caseEnded||p.patientDied||p.closure?.closed||state.canEdit===false)return null;
 const flow=clinicalWorkflow(state);
 if(!flow)return null;
 const ready=Array.isArray(state.eligibleDestinations)&&state.eligibleDestinations.length>0;
 const pending=(p.pendingTreatments||[]).length+(p.pendingConsults||[]).length>0;
 if(ready&&!pending)return 'patient';
 if(!p.diagnosis&&flow.cue?.id==='diagnosis')return 'diagnosis';
 // One greeting is not a meaningful history. Keep the discoverability cue
 // until at least two independently recorded interview facts are obtained.
 if((p.intentHistory||[]).length<2)return 'talk';
 return null;
}

/** Map highlight is a visual hint, never a click target or owner claim.
 * The original map interaction remains responsible for patient selection. */
export function unassignedPatientMarkers(phase,mode,patients=[],records=[],focusedPatientUid=null){
 if(phase!=='guard'||!['competitive','coop','solo','apprentice'].includes(mode)||
  !Array.isArray(patients))return [];
 const byUid=new Map((records||[]).map(p=>[p.uid,p]));
 return patients.filter(p=>{
  const r=byUid.get(p.uid);
  if(!r||r.closed||r.departed||r.patientDied||p.departed||
   !Number.isFinite(p.x)||!Number.isFinite(p.y))return false;
  // Competitive ownership is exclusive. Other modes guide the player toward
  // beds other than their focused patient without inventing ownership.
  return mode==='competitive'?!r.ownerId:p.uid!==focusedPatientUid;
 }).map(p=>({uid:p.uid,x:p.x,y:p.y}));
}

export function createUnassignedPatientGlow({document}){
 const elements=new Map();
 function update(phase,mode,patients,records,focusedPatientUid=null){
  const shown=unassignedPatientMarkers(phase,mode,patients,records,focusedPatientUid);
  const active=new Set(shown.map(p=>p.uid));
  for(const [uid,item] of elements)if(!active.has(uid)){item.element.remove();elements.delete(uid);}
  for(const p of shown){
   if(elements.has(p.uid)){elements.get(p.uid).point=p;continue;}
   const el=document.createElement('span');
   el.className='unassigned-patient-marker';
   el.setAttribute('aria-hidden','true');
   el.dataset.patientUid=p.uid;
   document.body.append(el);elements.set(p.uid,{element:el,point:p});
  }
 }
 function position(renderer,top,bottom){
  for(const {element,point} of elements.values()){
   const [x,y]=renderer.screen(point.x,point.y);
   const visible=Number.isFinite(x)&&Number.isFinite(y)&&x>=34&&
    x<=document.documentElement.clientWidth-34&&y>=top+34&&y<=bottom-34;
   setHidden(element,!visible);
   if(visible){setStyle(element,'left',x+'px');setStyle(element,'top',y+'px');}
  }
 }
 function destroy(){for(const {element} of elements.values())element.remove();elements.clear();}
 return Object.freeze({update,position,destroy,count:()=>elements.size});
}

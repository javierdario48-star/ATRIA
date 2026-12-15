// Applies one ordered input batch to the existing clinical runtime. The caller
// owns fencing, persistence and publication; no receipt may escape its commit.
export const guardEventRevisions=checkpoint=>JSON.stringify([
 checkpoint.session?.authority?.revision??0,
 ...(checkpoint.sessions||[]).map(([uid,session])=>[uid,session.authority?.revision??0]),
 checkpoint.communication?.revision??0,
 // A terminal clock boundary is a semantic event. The final alarm may stop
 // before the next passive publication, so readers must receive it now.
 // Ordinary clock increments stay outside the signature.
 checkpoint.shift?[checkpoint.shift.durationSeconds,
  checkpoint.shift.elapsedSeconds>=checkpoint.shift.durationSeconds]:null,
 checkpoint.turn?[checkpoint.turn.number,checkpoint.turn.participantIds,
  checkpoint.turn.continuedIds]:null
]);
export async function applyGuardTransaction(runtime,{actorId,commands=[],motion=null,motionSequence=null,claim=null,typing=null,confirmation=null,actorProfile=null,hintRequest=null,shiftRequest=null},{at,maxSteps,clockOptions={}}){
   const recovery=await runtime.advanceTo(at,{maxSteps,...clockOptions});
   const acknowledgements=[];let confirmationAccepted=null,hintAcknowledgement=null,shiftAcknowledgement=null;
   if(!recovery.recovering){
    if(actorProfile&&Number.isSafeInteger(actorProfile.level)&&actorProfile.level>0)
     runtime.updateDoctorLevel(actorId,actorProfile.level);
    // A display acknowledgement refers to an instruction already painted
    // for the old focus. Settle it before commands that can end that encounter.
    if(hintRequest?.op==='displayed')hintAcknowledgement=await runtime.hint(actorId,hintRequest);
    if(shiftRequest&&shiftRequest.op!=='leave')shiftAcknowledgement=runtime.shiftControl(actorId,shiftRequest);
    if(motion)runtime.motion(actorId,motion,motionSequence);
    if(claim)runtime.claim(actorId,claim);
    if(typeof typing==='boolean')runtime.typing(actorId,typing,at);
    if(confirmation)confirmationAccepted=runtime.confirm(actorId,confirmation.revision,confirmation.outcomeId);
    for(const command of commands)acknowledgements.push(await runtime.post(actorId,command));
    // A save decision follows the doctor's already queued orders. Their
    // prescriptions and same-event receipts remain in this committed guard.
    if(shiftRequest?.op==='leave')shiftAcknowledgement=runtime.shiftControl(actorId,shiftRequest);
    if(hintRequest&&hintRequest.op!=='displayed')hintAcknowledgement=await runtime.hint(actorId,hintRequest);
   }
 return {recovery,acknowledgements,confirmationAccepted,hintAcknowledgement,shiftAcknowledgement};
}

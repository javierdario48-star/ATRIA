// Read-only conversation projection and presentation effects. No clinical,
// reward, room, or persistence authority. Mutable presentation memory is
// explicitly owned by the composition root and reused across renders.
import {canHearWardPatient} from './spatial-ward-speech.js';
import {guardActivityRows} from './guard-communication-view.js';
import {visibleWardChatRows} from './guard-chat-view.js';
import {clinicalWorkflow} from './clinical-workflow.js';
import {activeNurseGuidance,selectNurseGuidance,finalNurseMessage,visibleClinicalRows} from './guard-message-policy.js';
export function presentGuardConversation({clinicalState,world,social,coopRoomId,guardChannels,ui,window,
 guardSpeech,seenGuardMessages,seenNpcMessages,seenNurseCues,nurseCueRows,speechTiming,hospitalAudio,
 wardChatHistory,durableClient,transcript,freeWardSpeech=null}){
  const scene=world.snapshot(),self=social.state().user?.id,
   nearBed=canHearWardPatient(scene,clinicalState.patient.uid,world.navigation);
  const channel=guardChannels.update({roomId:coopRoomId,actorId:self,communication:clinicalState.communication});
  ui('guardChatTabs').hidden=!channel.available;
  for(const button of ui('guardChatTabs').querySelectorAll('[data-guard-channel]'))
   button.setAttribute('aria-pressed',String(button.dataset.guardChannel===channel.active));
  for(const badge of ui('guardChatTabs').querySelectorAll('[data-channel-unread]')){
   const count=channel.unread[badge.dataset.channelUnread];badge.hidden=!count;badge.textContent=count>99?'99+':String(count);
  }
  const chatContext={clinicalState,scene,self,roomId:coopRoomId,navigation:world.navigation};
  const rows=visibleWardChatRows(chatContext);
  // One contextual nurse, always modest: asks about the next decision based
  // only on confirmed state or the doctor's OWN diagnostic impression.
  const workflow=clinicalWorkflow(clinicalState),cue=workflow?.cue,patientId=clinicalState.patient.uid;
   // Old guidance is not a medical message: invalidate it as soon as the
   // authoritative case state changes (especially after a consult refusal).
   const currentGuidance=activeNurseGuidance(nurseCueRows,cue,patientId);
   nurseCueRows.splice(0,nurseCueRows.length,...currentGuidance);
   const concluded=!!clinicalState.patient.caseEnded||!!clinicalState.patient.patientDied||
    !!clinicalState.patient.closure?.closed;
   if(concluded||coopRoomId&&!nearBed)nurseCueRows.length=0;
   rows.splice(0,rows.length,...visibleClinicalRows(rows,{concluded}));
  const cueTime=window.performance.now();
  const freshPatient=rows.some(row=>row.role==='patient'&&!guardSpeech.has(patientId,row.id));
  const message=(!coopRoomId||nearBed)?selectNurseGuidance({cue,patientId,concluded,freshPatient,
   now:cueTime,lastCueAt:speechTiming.lastNurseCueAt,lastPatientAt:speechTiming.lastPatientSpeechAt,
   seen:seenNurseCues}):null;
  if(message){
   seenNurseCues.add(patientId+':'+cue.id);speechTiming.lastNurseCueAt=cueTime;
   nurseCueRows.push(message);
   if(nurseCueRows.length>5)nurseCueRows.shift();
   world.showNpcMessage('nurse',message.text,window.performance.now());
    hospitalAudio.speech('nurse');
  }
  for(const row of rows){
   if(!['patient','nurse','mentor'].includes(row.role)||!guardSpeech.mark(patientId,row.id))continue;
   seenNpcMessages.add(row.id);
   if(row.role==='patient')speechTiming.lastPatientSpeechAt=window.performance.now();
   world.showNpcMessage(row.speakerKind==='companion'?'companion':row.role,row.text,window.performance.now(),patientId);
   hospitalAudio.speech(row.role);
   if(row.role==='nurse'&&row.text.includes('solicitado; pendiente de resultado'))hospitalAudio.cue('studyOrder');
   if(row.role==='nurse'&&row.text.includes('resultado disponible'))hospitalAudio.cue('studyReady');
  }
  const actors=[...world.snapshot().others,world.snapshot().player];
  for(const row of rows){
   if(row.role!=='player'||!guardSpeech.mark(patientId,row.id))continue;
   seenGuardMessages.add(row.id);
   const actorId=social.state().user?.id;
   const author=actors.find(a=>row.id.startsWith('player:'+a.id+':'));
   if(actorId&&row.id.startsWith('player:'+actorId+':'))
    world.showGuardMessage('local-player',row.text,window.performance.now());
   else if(author)world.showGuardMessage(author.id,row.text,window.performance.now());
   else if(!coopRoomId)world.showGuardMessage('local-player',row.text,window.performance.now());
  }
  if(seenGuardMessages.size>800)for(const id of [...seenGuardMessages].slice(0,seenGuardMessages.size-500))
   seenGuardMessages.delete(id);
  // The final sentence is derived from one authenticated clinical receipt.
  const farewell=finalNurseMessage(clinicalState);
  if(farewell&&(!coopRoomId||nearBed)&&guardSpeech.mark(patientId,farewell.id)){
   seenNpcMessages.add(farewell.id);
   world.showNpcMessage('nurse',farewell.text,window.performance.now());
   hospitalAudio.speech('nurse');
  }
  const confirmed=visibleClinicalRows(wardChatHistory.read(chatContext,rows),{concluded});
  // Clinical speech is already echoed by the shared freeWardSpeech presenter.
  // Transport queues must never create extra clinical transcript rows.
  // Team posts have no ward-speech echo; show their own text while in flight.
  const team=clinicalState.communication?.team||[];
  const pending=channel.active==='team'?(durableClient?.pendingCommands()||[])
   .filter(order=>order.channel==='team'&&!team.some(row=>row.actorId===self&&
    (row.commandId===order.id||row.id===order.id||row.id==='team:'+order.id||
     row.id==='team:'+self+':'+order.id)))
   .map(order=>({id:'pending:'+order.id,name:scene.player.name,role:'player',text:order.text})):[];
  const showFarewell=farewell&&(!coopRoomId||nearBed||clinicalState.patient.closure?.actorId===self);
  const display=channel.active==='team'?team:
   channel.active==='activity'?guardActivityRows(clinicalState.communication.activity):
   [...(freeWardSpeech?freeWardSpeech.merge(confirmed):confirmed),...nurseCueRows,...(showFarewell?[farewell]:[])];
  transcript.replace(display,pending);
 return patientId;
}

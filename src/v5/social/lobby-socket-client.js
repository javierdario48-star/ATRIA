import {createRoomSocketTransport} from './room-socket-transport.js';
import {createRoomSpeechOutbox} from './room-speech-outbox.js';
// Reuses the room protocol/transport. A native lobby never falls back into
// parallel HTTP polling after a disconnect; only an older server can select
// the legacy lane during the first capability request.
export function createLobbySocketClient({window,storage,actorId,pageEpoch,api,onView=()=>{},onState=()=>{}}){
 let mode='pending',disposed=false,latest=null,sent=null,lastSent=-Infinity,flight=null,selectedRoomId=null,selectedSent=undefined,firstTicket=null;
 const now=()=>window.performance.now();
 const receive=view=>{if(!disposed)onView(view);};
 const transport=createRoomSocketTransport({window,roomId:'lobby',
  ticket:()=>{
   const task=api('lobby/socket',{pageEpoch,expectedActorId:actorId}).then(value=>{
    if(value.transport!=='room-websocket')throw Error('lobby socket unavailable');
    mode='native';onState(true);return value;
   }).catch(error=>{
    if(mode==='pending'&&error.status===404){mode='legacy';return {transport:'legacy-http'};}
    onState(false);throw error;
   });firstTicket??=task;return task;
  },onFrame:receive,onOpen:()=>{sent=null;selectedSent=undefined;lastSent=-Infinity;flushPose();outbox.maintain();select();},
  onMaintain:()=>{flushPose();outbox.maintain();}});
 const outbox=createRoomSpeechOutbox({storage,key:'atria.v5.lobby.outbox:'+actorId,now,textLimit:()=>180,
  send:payload=>transport.request('chat',{text:payload.text,messageId:payload.id})?.then(value=>value.receipt),
  receipt:value=>value,onError:()=>onState(false)});
 function flushPose(){
  if(disposed||flight||!latest||!transport.isOpen())return;
  const signature=JSON.stringify([latest.x,latest.y,latest.dir,latest.moving,latest.walkPhase]);
  const immediate=sent&&sent.moving!==latest.moving;
  if(!immediate&&now()-lastSent<(signature===sent?.signature?15000:100))return;
  const pose=latest,promise=transport.request('presence',pose);if(!promise)return;
  lastSent=now();sent={signature,moving:pose.moving};
  flight=promise.then(()=>onState(true),()=>{sent=null;onState(false);}).finally(()=>{flight=null;flushPose();});
 }
 function select(){
  if(!transport.isOpen()||selectedRoomId===null&&selectedSent===undefined)return;selectedSent=selectedRoomId;
  const promise=transport.request('observe',{selectedRoomId});
  promise?.catch(()=>{});
 }
 return Object.freeze({
  maintain(at,pose){latest=pose;if(mode==='legacy'||disposed)return false;transport.enable();transport.maintain(at);flushPose();return true;},
  selectRoom(id){if(selectedRoomId===id)return;selectedRoomId=id;select();},
  post(text,id){return outbox.post({id,text});},
  flush:()=>Promise.allSettled([firstTicket,flight].filter(Boolean)),
  diagnostics:()=>({mode,...transport.diagnostics(),conversation:outbox.diagnostics()}),
  dispose(){disposed=true;transport.dispose();outbox.dispose();}
 });
}

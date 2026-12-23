import {treatmentProgress} from '../clinical/treatment-progress.js';
import {awaitAbortable} from '../core/abortable-operation.js';
import {immutableReadModel} from '../core/immutable-read-model.js';
import {runtimeMetrics} from '../core/runtime-metrics.js';
import {withRoomConversation} from '../core/room-conversation.js';
import {createRoomSocketTransport} from './room-socket-transport.js';
import {createRoomSpeechOutbox} from './room-speech-outbox.js';

export const CLINICAL_REQUEST_TIMEOUT_MS=12000;
// Recovery-only CAS retries preserve the exact serialized command and IDs.
// AbortSignal bounds a persistently busy authority; ordinary play is unchanged.
const RECOVERY_CAS_BACKOFF_MS=[100,250,500,1000];
const RECOVERY_REQUEST_TIMEOUT_MS=24000;

async function waitForRetry(ms,signal){
 const pause=AbortSignal.any([signal,AbortSignal.timeout(ms)]);
 if(!pause.aborted)await new Promise(resolve=>pause.addEventListener('abort',resolve,{once:true}));
 signal.throwIfAborted();
}

function retainConfirmedRewards(next,previous){
 next={...next,
  ...(next.shift?{shift:{...next.shift,outcomes:(next.shift.outcomes||[]).map(row=>({...row}))}}:{}),
  ...(next.competition?{competition:{...next.competition,outcomes:(next.competition.outcomes||[]).map(row=>({...row}))}}:{})};
 const sameReward=(a,b)=>['actorId','patientUid','eventId'].every(key=>a[key]===b[key]);
 for(const field of ['caseReward','deathReward']){
  const reward=next[field],prior=previous?.[field];
  if(reward?.creditStatus==='pending'&&prior?.creditStatus==='credited'&&sameReward(reward,prior))next[field]=prior;
 }
 if(next.dischargeRewards)next.dischargeRewards=next.dischargeRewards.map(reward=>
  reward.creditStatus==='pending'?(previous?.dischargeRewards||[]).find(prior=>
   prior.creditStatus==='credited'&&sameReward(reward,prior))??reward:reward);
 if(next.dangerousRewards)next.dangerousRewards=next.dangerousRewards.map(reward=>
  reward.creditStatus==='pending'?(previous?.dangerousRewards||[]).find(prior=>
   prior.creditStatus==='credited'&&sameReward(reward,prior))??reward:reward);
 const known=new Map((previous?.shift?.outcomes||[]).filter(row=>row.creditStatus==='credited')
  .map(row=>[row.patientUid,row]));
 for(const row of [...(next.shift?.outcomes||[]),...(next.competition?.outcomes||[])]){
  const verified=known.get(row.patientUid);
  if(verified&&row.creditStatus==='pending'){
   row.xp=verified.xp;row.creditStatus='credited';
  }
 }
 return next;
}
/**
 * C5.b.3 client transport. It does not create a GuardSession, progress clock,
 * dispense a drug, or make a second clinical authority in the browser.
 * The server is the only writer. A caller drives maintain() from the existing
 * animation frame. Socket lease/recovery maintenance belongs to the transport.
 */
export function createDurableCooperativeReplica({
 window,roomId,clientKey,storage,actorId=null,authorization=()=>null,onSnapshot=()=>{},onError=()=>{},onCommitted=()=>{},
 wardCursor=()=>null,onWardPage=()=>{},onWardSpeech=()=>{},onSpatial=()=>{},onConversation=()=>{},requestTimeoutMs=CLINICAL_REQUEST_TIMEOUT_MS
}){
 if(!/^[A-Za-z0-9_-]{1,100}$/.test(roomId)||!/^[-a-zA-Z0-9]{32,120}$/.test(clientKey))
  throw Error('invalid durable cooperative credentials');
 const key='atria.v5.durable.pending:'+roomId;
 let disposed=false,current=null,epoch=-1,lastPoll=-Infinity,inflight=null,queuedMotion=null,queuedClaim=null,queuedMotionSequence=null,latestMotionSequence=0,typing=null,lastTyping=null,confirmation=null,confirmationKey=null;
 let observing=null,observationVersion=0,pendingAdvisoryEpoch=-1,desiredFocus=null;
 let lastSuccessfulSync=-Infinity;
 let residentTransport=false,motionFlight=null,spatialEpoch=-1;
 // Durable epochs can be equal across independent motion/chat publications.
 // Preserve wire order even when Promise receipt handlers run after a push.
 const frameOrder=new WeakMap();let wireOrder=0,clinicalOrder=0,spatialOrder=0;
 const patientViews=new Map(),controllers=new Set(),pending=new Map(),pendingHints=new Map(),pendingShifts=new Map();
 const shiftStorageKey=key+':shift-controls';
 const saveShifts=()=>{try{storage?.setItem(shiftStorageKey,JSON.stringify([...pendingShifts.values()].map(x=>x.request)));}catch{}};
 try{for(const request of JSON.parse(storage?.getItem(shiftStorageKey)||'[]'))if(typeof request?.requestId==='string')pendingShifts.set(request.requestId,{request,resolve:null});}catch{}
 const hintStorageKey=key+':displayed-hints';
 function saveHints(){try{storage?.setItem(hintStorageKey,JSON.stringify([...pendingHints.values()].map(x=>x.request).filter(r=>r.op==='displayed')));}catch{}}
 try{for(const request of JSON.parse(storage?.getItem(hintStorageKey)||'[]'))if(request?.op==='displayed'&&typeof request.requestId==='string')pendingHints.set(request.requestId,{request,resolve:null});}catch{}
 const clone=x=>structuredClone(x);
 function save(){try{storage?.setItem(key,JSON.stringify([...pending.values()].map(x=>x.envelope)));}catch{}}
 try{
  const retained=JSON.parse(storage?.getItem(key)||'[]');
  if(Array.isArray(retained))for(const envelope of retained)
   if(typeof envelope?.id==='string'&&typeof envelope?.text==='string'&&!pending.has(envelope.id))
    pending.set(envelope.id,{envelope:clone({...envelope,targetPatientUid:envelope.targetPatientUid??null}),resolve:null});
 }catch{}
 let selectedSource=null,selectedCurrent=null,selectedView=null;
 function selectedClinical(){
  if(!current)return null;
  const stored=desiredFocus&&patientViews.get(desiredFocus),source=stored?.clinical||current.clinical;
  if(selectedSource===source&&selectedCurrent===current)return selectedView;
  let state=source;
  if(stored&&current.clinical.shift){
   state={...source,shift:{...current.clinical.shift,focusPatientUid:source.patient.uid},communication:current.clinical.communication,
    ...(source.hintBinding?{hintBinding:{...source.hintBinding,selectionRevision:current.clinical.hintBinding?.selectionRevision??source.hintBinding.selectionRevision}}:{})};
  }
  selectedSource=source;selectedCurrent=current;selectedView=immutableReadModel(state,selectedView);return selectedView;
 }
 const presented=()=>runtimeMetrics.sync('replica.presented',()=>clone(selectedClinical()));
 const selectedCatalog=()=>(desiredFocus&&patientViews.get(desiredFocus)?.catalog)||current?.catalog||[];
 const presentedCatalog=()=>clone(selectedCatalog());
 const emit=()=>{if(current&&!disposed)onSnapshot(Object.freeze({...current,clinical:selectedClinical(),catalog:selectedCatalog()}));};
 function accept(response){
  if(!response?.clinical||response.clinical.room?.roomId!==roomId||!Number.isSafeInteger(response.epoch))
   throw Error('invalid clinical response');
  // Even a delayed older view can carry the final receipt for our exact
  // pending command. Settle receipts independently from view replacement.
  let pendingChanged=false;
  for(const ack of response.acknowledgements||[]){
   if(!ack||typeof ack.commandId!=='string')continue;
   const waiting=pending.get(ack.commandId);
   if(waiting){pending.delete(ack.commandId);pendingChanged=true;waiting.resolve?.(clone(ack));}
  }
  const requested=response.hintRequestId,ack=response.hintAcknowledgement,waitingHint=pendingHints.get(requested);
  if(ack&&waitingHint){pendingHints.delete(requested);waitingHint.resolve?.(clone(ack));saveHints();}
  const shiftId=response.shiftRequestId??response.shiftAcknowledgement?.requestId,waitingShift=pendingShifts.get(shiftId);
  if(response.shiftAcknowledgement&&waitingShift){pendingShifts.delete(shiftId);waitingShift.resolve?.(clone(response.shiftAcknowledgement));saveShifts();}
  if(pendingChanged)save();
  if(response.readOnly!==true&&response.commitNotice===true)try{onCommitted(response.epoch);}catch{/* a notification cannot undo a confirmed receipt */}
  const order=frameOrder.get(response);
  if(response.epoch<epoch||order!==undefined&&order<clinicalOrder)return false;
  if(order!==undefined)clinicalOrder=order;
  epoch=response.epoch;
  const previous=current?.clinical;
  if(response.wardPage)try{onWardPage(response.wardPage);}catch{/* social presentation cannot invalidate clinical ACKs */}
  const next={...response,clinical:retainConfirmedRewards(response.clinical,previous)};delete next.wardPage;
  const communication=withRoomConversation(next.clinical.communication,current?.clinical.communication);
  if(communication!==next.clinical.communication)next.clinical={...next.clinical,communication};
  if(current&&(response.epoch<spatialEpoch||order!==undefined&&order<spatialOrder)){next.spatial=current.spatial;next.motionReceipts=current.motionReceipts;}
  else {spatialEpoch=response.epoch;if(order!==undefined)spatialOrder=order;}
  current=immutableReadModel(next,current);
  if(current.clinical.patient?.uid)patientViews.set(current.clinical.patient.uid,{clinical:current.clinical,catalog:current.catalog||[]});
  if(patientViews.size>24)patientViews.delete(patientViews.keys().next().value);
  emit();
  presentSpeech(response);
  return true;
 }
 function presentSpeech(response){for(const speech of response.wardSpeech||[])try{onWardSpeech(speech);}catch{}}
 function acceptConversation(response){
  if(disposed||!current||response?.clinical?.room?.roomId!==roomId)return;
  const communication=withRoomConversation(current.clinical.communication,response.clinical.communication);
  if(communication===current.clinical.communication)return;
  current=immutableReadModel({...current,clinical:{...current.clinical,communication}},current);
  onConversation();
 }
 function acceptSpatial(response){
  const order=frameOrder.get(response);
  if(disposed||!current||response.epoch<spatialEpoch||order!==undefined&&order<spatialOrder)return;
  if(order!==undefined)spatialOrder=order;
  spatialEpoch=response.epoch;
  current=immutableReadModel({...current,spatial:response.spatial,motionReceipts:response.motionReceipts??current.motionReceipts},current);
  onSpatial(response.spatial);
 }
 function flushMotion(){
  if(disposed||motionFlight||!queuedMotion||!stream?.isOpen()||!stream.supports('motion'))return;
  const motion=queuedMotion,sequence=queuedMotionSequence;
  motionFlight=request('motion',{motion,motionSequence:sequence}).then(response=>{
   if(!response.recovering&&queuedMotion===motion){queuedMotion=null;queuedMotionSequence=null;}
  }).catch(error=>{if(!disposed)onError(error);}).finally(()=>{motionFlight=null;if(queuedMotion&&queuedMotion!==motion)flushMotion();});
 }
 async function request(action,extra={}, {controller=new AbortController(),signal:caller,retryBusy=false}={}){
  controllers.add(controller);
  const signals=[controller.signal,AbortSignal.timeout(retryBusy?Math.max(requestTimeoutMs,RECOVERY_REQUEST_TIMEOUT_MS):requestTimeoutMs)];
  if(caller)signals.push(caller);
  const signal=AbortSignal.any(signals);
  try{
   if(residentTransport&&['sync','observe','motion'].includes(action))await stream.ready({signal});
   if(['sync','observe','motion'].includes(action)){
    const streamed=stream?.request(action,extra,{signal});if(streamed)return await streamed;
    if(residentTransport)throw Object.assign(Error('room connection unavailable'),{code:'unavailable',status:503});
   }
   const known=typeof current?.catalogVersion==='string'&&Array.isArray(current.catalog)?
    {version:current.catalogVersion,catalog:current.catalog}:null;
   // Capture the exact request-local base (not whichever concurrent response
   // arrives first). A focus change must not reuse another patient's data.
   const fieldBase=current?.fieldVersions?{versions:clone(current.fieldVersions),view:current}:null;
   const cursor=wardCursor();
   const token=authorization(),options={method:'POST',cache:'no-store',signal,
    headers:{'Content-Type':'application/json',...(token?{Authorization:token}:{})},
    body:JSON.stringify({action,clientKey,roomId,...extra,...(known?{knownCatalog:known.version}:{}),knownFields:fieldBase?.versions??{},...(Number.isSafeInteger(cursor)&&cursor>=0?{wardCursor:cursor}:{}),...(actorId?{expectedActorId:actorId}:{})})};
   for(let attempt=0;;attempt++){
    signal.throwIfAborted();
    const response=await awaitAbortable(window.fetch('/api/clinical',options),signal);
    let value;
    try{value=await awaitAbortable(response.json(),signal);}
    catch(error){signal.throwIfAborted();if(response.ok)throw error;value={};}
    if(response.ok){
     if(value.roomTransport==='room-websocket'&&stream){residentTransport=true;stream.enable();}
     if(value.catalogUnchanged===true){
      if(!known||value.catalogVersion!==known.version)throw Error('invalid clinical catalogue response');
      value.catalog=known.catalog;delete value.catalogUnchanged;
     }
     if(value.unchangedFields!==undefined){
      const allowed=new Set(['claims','deaths','dischargePenalties','dangerousPenalties','deliveries','motionReceipts','clinical.room','clinical.progress','clinical.communication','clinical.messages','clinical.exposure']);
      if(!Array.isArray(value.unchangedFields)||!value.fieldVersions)throw Error('invalid differential response');
      for(const path of value.unchangedFields){
       if(!allowed.has(path)||!fieldBase||fieldBase.versions[path]!==value.fieldVersions[path])
        throw Error('invalid differential base');
       const clinical=path.startsWith('clinical.'),key=clinical?path.slice(9):path;
       const prior=clinical?fieldBase.view.clinical:fieldBase.view,target=clinical?value.clinical:value;
       if(!prior||!target||!Object.hasOwn(prior,key))throw Error('missing differential base');
       target[key]=prior[key];
      }
      delete value.unchangedFields;
     }
     return value;
    }
    const error=Object.assign(Error(value?.error||'clinical-'+response.status),
     {status:response.status,code:value?.code||'unavailable'});
    const delay=RECOVERY_CAS_BACKOFF_MS[Math.min(attempt,RECOVERY_CAS_BACKOFF_MS.length-1)];
    if(!retryBusy||error.status!==409||error.code!=='busy')throw error;
    await waitForRetry(delay,signal);
   }
  }finally{controllers.delete(controller);}
 }
 const stream=typeof window.WebSocket==='function'?createRoomSocketTransport({window,roomId,
  onFrame:response=>frameOrder.set(response,++wireOrder),
  onOpen:()=>{flushMotion();speechOutbox.maintain();if(pending.size||pendingHints.size||pendingShifts.size)synchronize().catch(()=>{});},
  onMaintain:()=>{flushMotion();speechOutbox.maintain();},
  ticket:()=>request('socket'),onPush:response=>{if(!disposed)accept(response);},onSpatial:acceptSpatial,
  onSpeech:response=>{acceptSpatial(response);if(!disposed)presentSpeech(response);},onConversation:acceptConversation}):null;
 const speechOutbox=createRoomSpeechOutbox({storage,key:key+':speech:'+actorId,
  textLimit:payload=>payload.channel==='team'?500:280,
  receipt:value=>value?.teamReceipt??true,
  send:payload=>{
   if(payload.channel!=='team')return stream?.request('speech',payload);
   return stream?.request('team',{message:payload})?.then(response=>({teamReceipt:
    response.acknowledgements?.find(ack=>ack.commandId===payload.id&&ack.channel==='team')??
    {roomId,commandId:payload.id,channel:'team',status:'rejected',reason:'invalid-team-message'}}));
  },onError});
 function observe(patientUid=desiredFocus){
  if(disposed)return Promise.reject(Error('replica-disposed'));
  const target=current?.clinical.shift?.mode==='competitive'?null:patientUid;
  if(observing&&observing.target===target)return observing.promise;
  if(observing)observing.controller.abort(new DOMException('Selection changed','AbortError'));
  const slot={target,controller:new AbortController(),version:++observationVersion,promise:null};
  observing=slot;
  slot.promise=request('observe',target?{targetPatientUid:target}:{},{controller:slot.controller}).then(response=>{
   if(disposed||slot.version!==observationVersion)return null;
   accept(response);return response;
  }).catch(error=>{
   if(error?.name==='AbortError'||disposed)return null;
   onError(error);throw error;
  }).finally(()=>{
   if(observing!==slot)return;
   observing=null;
   const pendingEpoch=pendingAdvisoryEpoch;pendingAdvisoryEpoch=-1;
   // A committed view that already includes the advisory revision does not
   // need a second read. Never retain an untrusted advisory as a watermark.
   if(!disposed&&pendingEpoch>epoch)observe().catch(()=>{});
  });
  return slot.promise;
 }
 function invalidate(advisoryEpoch){
  if(!Number.isSafeInteger(advisoryEpoch)||advisoryEpoch<0||advisoryEpoch<=epoch||disposed)return Promise.resolve(null);
  if(observing){pendingAdvisoryEpoch=Math.max(pendingAdvisoryEpoch,advisoryEpoch);return observing.promise;}
  return observe();
 }
 function flushPending(hasPending){
  const busy=inflight;
  if(busy)busy.then(()=>{if(!disposed&&hasPending())synchronize().catch(()=>{});},()=>{});
  else synchronize().catch(()=>{});
 }
 // At most one in-flight mutation per browser. Server-side CAS serializes
 // actors across browsers; retained event IDs make retransmission idempotent.
 function synchronize({signal,retryBusy=false,recoveryShift=null}={}){
  if(disposed)return Promise.reject(Error('replica-disposed'));
  if(signal?.aborted)return Promise.reject(signal.reason);
  if(inflight)return inflight;
  const batch=[...pending.values()].slice(0,16).map(x=>clone(x.envelope));
  const independentMotion=residentTransport&&stream.supports('motion');
  const motion=independentMotion?null:queuedMotion,motionSequence=independentMotion?null:queuedMotionSequence,claim=queuedClaim,typingState=typing,receipt=confirmation,
   hint=[...pendingHints.values()][0]?.request,nextShift=[...pendingShifts.values()][0]?.request??recoveryShift;
  // A leave settles after this batch at the authority. Keep it queued while
  // any earlier command or displayed hint cannot fit in the current batch.
  const shift=nextShift?.op==='leave'&&(pending.size>batch.length||pendingHints.size>(hint?1:0))?null:nextShift;
  inflight=request('sync',{commands:batch,...(hint?{hintRequest:clone(hint)}:{}),...(motion?{motion,...(motionSequence!==null?{motionSequence}:{})}:{}),
   ...(claim?{claim}:{}),...(shift?{shiftRequest:clone(shift)}:{}),...(typingState!==null?{typing:typingState}:{}),...(receipt?{confirmation:receipt}:{})},{signal,retryBusy})
   .then(response=>{
    if(disposed)return null;
    signal?.throwIfAborted();
    accept(response);
    const receivedAt=window.performance?.now?.();
    if(Number.isFinite(receivedAt))lastSuccessfulSync=receivedAt;
    // Do not discard motion on a recovering response: the server did not
    // admit new commands, movement or confirmations during catch-up.
    if(!response.recovering){
     if(queuedMotion===motion){queuedMotion=null;queuedMotionSequence=null;}
      if(queuedClaim===claim&&response.clinical?.shift?.confirmedFocusPatientUid===claim)queuedClaim=null;
     if(confirmation===receipt)confirmation=null;
     if(typing===typingState)typing=null;
    }
    return response;
   }).catch(error=>{if(!disposed)onError(error);throw error;})
   .finally(()=>{inflight=null;});
  return inflight;
 }
 async function recoverTurn(op,{signal=AbortSignal.timeout(requestTimeoutMs)}={}){
  if(op!=='resume'&&op!=='leave')throw Error('invalid recovery decision');
  const participating=op==='resume';let decision=null;
  // Only the open recovery attempt owns its decision. Existing queued orders
  // and receipts keep their normal persistence and settle before leaving.
  while(true){
   const result=await synchronize({signal,retryBusy:true,recoveryShift:decision});
   signal.throwIfAborted();
   if(!result)throw Error('replica-disposed');
   if(result.recovering||pending.size||pendingHints.size||pendingShifts.size){
    await waitForRetry(100,signal);continue;
   }
   const turn=result.clinical.shift?.turn;
   if(!turn?.id||typeof turn.actor?.participating!=='boolean')
    throw Error('No se pudo comprobar el estado del turno. Tu progreso se conserva.');
   const receipt=result.shiftAcknowledgement;
   if(decision&&(receipt?.requestId!==decision.requestId||receipt.op!==op||receipt.turnId!==decision.turnId||
      receipt.status!=='accepted'&&receipt.reason!=='shift-turn-changed'))
    throw Error('No se confirmó tu decisión de guardia. Volvé a intentarlo.');
   if(turn.actor.participating===participating)return result;
   if(decision?.turnId===turn.id)throw Error('No se confirmó el cambio de participación. Volvé a intentarlo.');
   decision={op,turnId:turn.id,requestId:window.crypto.randomUUID()};
  }
 }
 return Object.freeze({
  async start(caseId,mode=null,guardSelection=null){
   if(disposed)throw Error('replica-disposed');
   try{const response=await request('start',{caseId,...(mode?{mode}:{}),...(guardSelection?{guardSelection}:{})});accept(response);return response;}
   catch(error){
    // A successful start with a lost HTTP response can return 'exists';
    // only the authenticated durable roster can recover this room.
    if(error.status===409&&error.code==='exists')return synchronize();
    throw error;
   }
  },
  sync:synchronize,
  recoverTurn,
  observe,invalidate,
  pendingCommands:()=>[...[...pending.values()].map(x=>clone(x.envelope)),...speechOutbox.pending().filter(row=>row.channel==='team')],
  maintain(now,{moving=false}={}){
   stream?.maintain(now);
   speechOutbox.maintain();
   if(residentTransport)flushMotion();
   if(stream?.isOpen()){
    const work=!stream.supports('motion')&&queuedMotion||queuedClaim||pending.size||pendingHints.size||pendingShifts.size||confirmation||typing!==null;
    if(!disposed&&!inflight){
     if(work){lastPoll=now;synchronize().catch(()=>{});}
     else if(now-lastPoll>=10000){lastPoll=now;stream.request('ping',{})?.catch(()=>{});}
    }return;
   }
   if(residentTransport)return; // Reconnect the one socket; retain commands.
   // Physiological advancement and CAS writes are NOT a sprite transport.
   // Movement is visible through the existing room-scoped social presence,
   // so preserve the proven 900ms clinical cadence and avoid write contention.
   const active=moving||!current||current.recovering||queuedMotion||queuedClaim||pending.size||pendingHints.size||pendingShifts.size||confirmation||typing!==null;
   const patient=current?.clinical?.patient;
   const clinicalWork=patient?.orders?.some(x=>x.status==='pending')||patient?.pendingTreatments?.length||
    patient?.administrationLog?.some(x=>x.status==='administering')||current?.spatial?.nurses?.some(x=>x.journeyId);
   // The native spatial view always puts the host first. Only a known
   // cooperative colleague with no local work uses the longer fallback.
   // Notices still trigger immediate authorized observations. If the host
   // disconnects, every colleague continues to advance the same server clock.
   // Competitive, personal, unknown-role and recovering clients keep the
   // existing cadence; no additional client-side physiological clock.
   const doctors=current?.spatial?.doctors;
   const passiveColleague=current?.clinical?.room?.mode==='coop'&&typeof actorId==='string'&&
    doctors?.length>1&&typeof doctors[0]?.id==='string'&&doctors[0].id!==actorId&&doctors.some(d=>d.id===actorId);
   const patients=current?.clinical?.shift?.patients;
   // Only a fully quiet ward gets a longer passive heartbeat. A live case,
   // pending nursing work, commands, motion and recovery keep their previous
   // cadence. Admissions still trigger immediate commit observations.
   const quietWard=Array.isArray(patients)&&patients.length>0&&patients.every(p=>p.closed||p.departed);
   const cadence=active?900:clinicalWork?1800:passiveColleague?(quietWard?6000:3600):2400;
   // An immediate command sync already fetched the full authorized view;
   // do not follow it with another purely passive poll. This does not
   // change the active motion/command/recovery lane or its retry cadence.
   const last=active||clinicalWork?lastPoll:Math.max(lastPoll,lastSuccessfulSync);
   if(disposed||inflight||now-last<cadence)return;
   lastPoll=now;synchronize().catch(()=>{/* retain pending events for next frame */});
  },
  post(envelope){
   if(disposed)return Promise.reject(Error('replica-disposed'));
   if(typeof envelope?.id!=='string'||!envelope.id||typeof envelope.text!=='string')
    return Promise.reject(Error('invalid clinical command'));
   if(envelope.channel==='team'&&residentTransport&&stream.supports('team'))
    return speechOutbox.post({id:envelope.id,text:envelope.text,channel:'team'}).then(ack=>ack===false?
     {roomId,commandId:envelope.id,channel:'team',status:'rejected',reason:'invalid-team-message'}:ack);
   if(envelope.targetPatientUid===undefined&&envelope.channel!=='team'&&desiredFocus)
    envelope={...envelope,targetPatientUid:desiredFocus};
   const old=pending.get(envelope.id);
   if(old)return new Promise(resolve=>{
    if(!old.resolve)old.resolve=resolve;
    else {const prior=old.resolve;old.resolve=ack=>{prior(ack);resolve(ack);};}
   });
   if(pending.size>=256)return Promise.reject(Error('La cola de órdenes está llena. Esperá la conexión y volvé a intentarlo.'));
   return new Promise(resolve=>{
    pending.set(envelope.id,{envelope:clone(envelope),resolve});save();
    const busy=inflight;
    if(busy){
     // The current HTTP request took its command snapshot before this input.
     // Flush this new utterance immediately after its response, rather than
     // making the player wait for the next 900 ms idle refresh.
     busy.then(()=>{
      if(!disposed&&pending.has(envelope.id))
       synchronize().catch(()=>{/* bounded retry on existing RAF */});
     },()=>{/* failed request: existing RAF backs off and retains the command */});
    }else synchronize().catch(()=>{/* on next RAF retry same id */});
   });
  },
  shift(request){
   if(disposed)return Promise.reject(Error('replica-disposed'));
   if(typeof request?.requestId!=='string')return Promise.reject(Error('invalid shift control'));
   return new Promise(resolve=>{
    const old=pendingShifts.get(request.requestId);
    if(old&&JSON.stringify(old.request)!==JSON.stringify(request)){resolve({status:'rejected',reason:'shift-request-conflict'});return;}
    if(old){const prior=old.resolve;old.resolve=ack=>{prior?.(ack);resolve(ack);};}
    else pendingShifts.set(request.requestId,{request:clone(request),resolve});
    saveShifts();flushPending(()=>pendingShifts.has(request.requestId));
   });
  },
  hintBinding(){return current?clone(current.clinical.hintBinding):null;},
  hint(request){
   if(disposed)return Promise.reject(Error('replica-disposed'));
   if(typeof request?.requestId!=='string')return Promise.reject(Error('invalid hint request'));
   return new Promise(resolve=>{
    const old=pendingHints.get(request.requestId);
    if(old){const prior=old.resolve;old.resolve=ack=>{prior?.(ack);resolve(ack);};}
    else pendingHints.set(request.requestId,{request:clone(request),resolve});
    saveHints();const busy=inflight;
    if(busy)busy.then(()=>{if(!disposed&&pendingHints.has(request.requestId))synchronize().catch(()=>{});},()=>{});
    else synchronize().catch(()=>{});
   });
  },
  claim(patientUid){
   if(typeof patientUid!=='string'||!patientUid||disposed)return false;
   queuedClaim=patientUid;
   if(current?.clinical.shift?.mode!=='competitive'){desiredFocus=patientUid;emit();}
   const busy=inflight;
   if(busy)busy.then(()=>{if(!disposed&&queuedClaim===patientUid)synchronize().catch(()=>{});},()=>{});
   else synchronize().catch(()=>{});
   observe().catch(()=>{});
   return true;
  },
  cancelClaim(uid){
   if(queuedClaim===uid)queuedClaim=null;
  },
  motion(target,sequence=null){
   if(!Array.isArray(target)||target.length!==2||!target.every(Number.isFinite))return false;
   if(sequence!==null&&(!Number.isSafeInteger(sequence)||sequence<1||sequence>1e9))return false;
   if(sequence!==null&&sequence<latestMotionSequence)return false;
   if(sequence!==null)latestMotionSequence=Math.max(latestMotionSequence,sequence);
   queuedMotion=clone(target);queuedMotionSequence=sequence;flushMotion();return true;
  },
  setTyping(value){if(lastTyping!==!!value){typing=!!value;lastTyping=!!value;}},
  confirm(revision,outcomeId){const key=JSON.stringify([revision,outcomeId]);if(key!==confirmationKey){confirmationKey=key;confirmation={revision,outcomeId};}},
  read:presented,
  presentationRead:selectedClinical,
  isStreaming:()=>stream?.isOpen()??false,
  usesResidentTransport:()=>residentTransport,
  transportDiagnostics:()=>({mode:residentTransport?'room-websocket':'legacy-http',...(stream?.diagnostics()??{open:false}),speech:speechOutbox.diagnostics()}),
  postWardSpeech({id,text}){flushMotion();return speechOutbox.post({id,text,...(queuedMotion?{motion:queuedMotion,motionSequence:queuedMotionSequence}:{})});},
  snapshotSpatial:()=>current?clone(current.spatial):null,
  lastAcknowledgedMotion(actorId){
   const receipts=current?.motionReceipts;
   if(!Array.isArray(receipts))return null; // old checkpoints remain compatible
   const ack=receipts.find(pair=>Array.isArray(pair)&&pair[0]===actorId)?.[1];
   return Number.isSafeInteger(ack)&&ack>0?ack:null;
  },
  catalog:presentedCatalog,
  treatmentProgressRead(uid){return runtimeMetrics.sync('replica.treatmentProgress',()=>{const s=selectedClinical();return s?.patient?.uid===uid?treatmentProgress(s.patient,s.clock):[];});},
  monitorRead(uid){const p=selectedClinical()?.patient;
   return p?.uid===uid?{uid,caseEnded:p.caseEnded,ecg:clone(p.ecg),
    procedures:clone(p.procedures),lastVitalsKnown:clone(p.lastVitalsKnown)}:null;},
  advance(){},finishNurseArrivals(){return [];},async flush(){
   while(inflight||observing){const tasks=[inflight,observing?.promise].filter(Boolean);await Promise.all(tasks);}
  },
  hasSnapshot:()=>!!current,
  isRecovering:()=>!!current?.recovering,
  dispose(){
   disposed=true;
   speechOutbox.dispose();
   stream?.dispose();
   for(const controller of controllers)controller.abort(new DOMException('Replica disposed','AbortError'));
   for(const item of pending.values())item.resolve?.({status:'rejected',reason:'replica-disposed'});
   pending.clear();
   for(const h of pendingHints.values())h.resolve?.({status:'rejected',reason:'replica-disposed'});
   pendingHints.clear();
   for(const item of pendingShifts.values())item.resolve?.({status:'rejected',reason:'replica-disposed'});
   pendingShifts.clear();patientViews.clear();
  },
 });
}

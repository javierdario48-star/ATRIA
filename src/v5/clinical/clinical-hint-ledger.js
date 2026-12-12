// Persistent reveal accounting only. This ledger cannot touch physiology,
// case quality, clinical commands or another encounter. Cooperative financial
// beneficiaries are captured by the authoritative runtime, never by the client.
const XP_PERCENT_PER_HINT=5;
export const hintPenaltyPercent=count=>Math.min(100,count*XP_PERCENT_PER_HINT);
export function hintAdjustedXP(xp,count,diagnosisRevealed=false){
 if(!Number.isSafeInteger(xp)||xp<0||!Number.isSafeInteger(count)||count<0)throw Error('invalid hint reward inputs');
 return Math.floor(xp*(100-hintPenaltyPercent(count))/(diagnosisRevealed?200:100));
}
const copy=x=>structuredClone(x);
const validText=s=>typeof s==='string'&&s.length>0&&s.length<=240;
export function createClinicalHintLedger(binding,saved={}){
 const {roomId,encounterId,patientUid}=binding;
 if(![roomId,encounterId,patientUid].every(validText))throw Error('invalid hint encounter binding');
 if(saved.roomId&&[roomId,encounterId,patientUid].some((value,i)=>value!==saved[['roomId','encounterId','patientUid'][i]]))throw Error('wrong hint checkpoint encounter');
 const offers=new Map(copy(saved.offers||[])),requests=new Map(copy(saved.requests||[])),history=copy(saved.history||[]);
 if(history.some(row=>row.beneficiaryIds!==undefined&&(!Array.isArray(row.beneficiaryIds)||
  !row.beneficiaryIds.length||row.beneficiaryIds.length>4||new Set(row.beneficiaryIds).size!==row.beneficiaryIds.length||
  !row.beneficiaryIds.every(validText))))throw Error('invalid saved hint beneficiaries');
 const shared=typeof binding.activeParticipants==='function';
 const beneficiaries=()=>shared?{beneficiaryIds:[...new Set(binding.activeParticipants())]}:{};
 const applies=(row,actorId)=>Array.isArray(row.beneficiaryIds)?row.beneficiaryIds.includes(actorId):row.actorId===actorId;
 const diagnosisReveal=actorId=>history.find(r=>r.actorId===actorId&&r.kind==='diagnosis-reveal')??null;
 const count=actorId=>new Set(history.filter(r=>applies(r,actorId)&&r.kind!=='diagnosis-reveal'&&
  typeof r.key==='string'&&r.key).map(r=>r.key)).size;
 const penalty=actorId=>{
  const tiers=new Map();
  for(const row of history)if(applies(row,actorId)&&row.kind!=='diagnosis-reveal'&&typeof row.key==='string'&&row.key)
   tiers.set(row.key,Math.max(tiers.get(row.key)||0,row.level===2?20:5));
  return Math.min(100,[...tiers.values()].reduce((a,b)=>a+b,0));
 };
 const reject=(reason='invalid-hint-request')=>({status:'rejected',reason});
 const verified=offer=>({status:'verified',offerId:offer.offerId,roomId,encounterId,patientUid,
  actorId:offer.actorId,selectionRevision:offer.selectionRevision,...copy(offer.hint)});
 return Object.freeze({
  count,penalty,
  diagnosisReveal:actorId=>copy(diagnosisReveal(actorId)),
  diagnosisDiscount:actorId=>history.some(r=>r.kind==='diagnosis-reveal'&&applies(r,actorId)),
  history:actorId=>copy(history.filter(r=>r.actorId===actorId)),
  checkpoint:()=>copy({version:1,roomId,encounterId,patientUid,offers:[...offers],requests:[...requests],history}),
  request(r,hint){
   if(!r||r.roomId!==roomId||r.encounterId!==encounterId||r.patientUid!==patientUid||
    !validText(r.actorId)||!validText(r.requestId)||!['prepare','revalidate','displayed','cancel','reveal-diagnosis'].includes(r.op))return reject();
   const requestKey=r.actorId+':'+r.requestId,signature=JSON.stringify(r),previous=requests.get(requestKey);
   if(previous){
    if(previous.signature!==signature)return reject('hint-request-id-conflict');
    if(['prepare','revalidate'].includes(r.op)&&(previous.result.key!==hint?.key||
     previous.result.text!==undefined&&previous.result.text!==hint?.text))return {status:'stale',reason:'clinical-state-changed'};
    return copy(previous.result);
   }
   const remember=result=>{requests.set(requestKey,{signature,result:copy(result)});return copy(result);};
   if(r.op==='reveal-diagnosis'){
    const prior=diagnosisReveal(r.actorId);
    if(!prior&&!validText(hint?.diagnosis))return remember({status:'unavailable',reason:'diagnosis-unavailable'});
    const receipt=prior??{kind:'diagnosis-reveal',actorId:r.actorId,requestId:r.requestId,diagnosis:hint.diagnosis,
     ...beneficiaries()};
    if(!prior)history.push(receipt);
    return remember({status:'revealed',roomId,encounterId,patientUid,actorId:r.actorId,
     selectionRevision:r.selectionRevision??0,diagnosis:receipt.diagnosis,newReveal:!prior});
   }
   if(r.op==='prepare'){
    if(!hint?.key||!hint.action||!hint.text)return remember({status:'unavailable',reason:hint?.error||'no-executable-hint'});
    if(hint.level===2&&(r.expectedKey!==hint.key||!history.some(row=>applies(row,r.actorId)&&row.key===hint.key)))return remember(reject('hint-upgrade-unavailable'));
    for(const offer of offers.values())if(offer.actorId===r.actorId&&offer.stage!=='displayed')offer.stage='cancelled';
    const offerId=r.actorId+':'+r.requestId;
    // The caller already checked the authenticated selection and evaluated the
    // current native state in this transaction. A new client can use that offer
    // immediately. Charging still requires its separate display acknowledgement.
    const offer={offerId,actorId:r.actorId,selectionRevision:r.selectionRevision??0,
     stage:r.verify===true?'verified':'prepared',hint:copy(hint)};
    offers.set(offerId,offer);
    if(r.verify===true)return remember(verified(offer));
    return remember({status:'prepared',offerId,key:hint.key,chargeable:hint.chargeable,roomId,encounterId,patientUid,actorId:r.actorId});
   }
   const offer=offers.get(r.offerId);
   if(!offer||offer.actorId!==r.actorId||offer.stage==='cancelled')return remember(reject('hint-offer-unavailable'));
   if(r.op==='cancel'){offer.stage='cancelled';return remember({status:'cancelled'});}
   if(!hint||hint.key!==offer.hint.key||hint.text!==offer.hint.text||
    (r.selectionRevision??0)!==offer.selectionRevision){offer.stage='cancelled';return remember({status:'stale',reason:'clinical-state-changed'});}
   if(r.op==='revalidate'){
    offer.stage=offer.stage==='displayed'?'displayed':'verified';
    return remember(verified(offer));
   }
   if(!['verified','displayed'].includes(offer.stage))return remember(reject('hint-not-verified'));
   const level=offer.hint.level===2?2:1;
   const isNew=offer.hint.chargeable&&!history.some(row=>(shared||row.actorId===r.actorId)&&row.key===offer.hint.key&&(row.level===2?2:1)>=level);
   if(isNew)history.push({actorId:r.actorId,key:offer.hint.key,level,offerId:offer.offerId,requestId:r.requestId,
    ...beneficiaries()});
   offer.stage='displayed';
   return remember({status:'displayed',offerId:offer.offerId,newHint:!!isNew,hintCount:count(r.actorId),hintPenaltyPercent:penalty(r.actorId)});
  }
 });
}

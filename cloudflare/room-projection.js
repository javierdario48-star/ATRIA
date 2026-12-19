import {publicAccount} from '../src/v5/server/account-gateway.js';
import {settleClinicalAccount} from '../src/v5/server/clinical-reward.js';

const sameReceipt=(a,b)=>a&&b&&['actorId','patientUid','eventId'].every(k=>a[k]===b[k]);
/** Attach only receipts actually credited by the existing SQL ledger. */
export function applyAccountProjection(view,projection){
 if(!projection)return view;
 const c=view.clinical,p=projection.clinical;
 for(const field of ['caseReward','deathReward'])if(sameReceipt(c[field],p[field]))c[field]=p[field];
 for(const field of ['dischargeRewards','dangerousRewards'])if(p[field])c[field]=p[field];
 for(const field of ['shift','competition'])if(c[field]?.outcomes)c[field].outcomes=c[field].outcomes.map(row=>{
  const confirmed=p[field]?.find(prior=>prior.patientUid===row.patientUid&&prior.ownerId===row.ownerId&&prior.creditStatus==='credited');
  return confirmed?{...row,xp:confirmed.xp,creditStatus:'credited'}:row;
 });
 return view;
}
/** Remote projection is an outbox consumer, never a simulation writer. */
export function createRoomProjection({store,remote,backend,roomId,ownerToken,authority,now=()=>Date.now()}){
 let inflight=null,completedEpoch=-1;
 async function flush({force=false,through=Infinity}={}){
  if(inflight){await inflight;if(!force||completedEpoch>=through)return completedEpoch;}
  if(force&&completedEpoch>=through)return completedEpoch;
  const job=(async()=>{
   const pending=store.pendingProjection();if(!pending||!force&&pending.due>now())return completedEpoch;
   try{
    const {value}=await store.read(roomId);let projected=false;
    for(let i=0;i<4&&!projected;i++){
     const prior=await remote.readResident(roomId,ownerToken);
     if(!prior||prior.value.authority?.kind!=='room-do'||prior.value.authority.id!==roomId)throw Error('remote room authority changed');
     projected=prior.value.epoch>=value.epoch||!!await remote.projectResident(roomId,prior.etag,value,ownerToken);
    }
    if(!projected)throw Error('remote projection conflict');
    for(const member of value.runtime.members){
     const account=await backend.byActor(member.id);if(!account)throw Error('account unavailable');
     const result=await authority().observe({roomId,actorId:member.id});result.readOnly=false;
     const settled=await settleClinicalAccount(result,backend,{actorId:member.id,account},roomId),c=result.clinical;
     store.setMeta('account-projection:'+member.id,{account:publicAccount(settled),clinical:{caseReward:c.caseReward,deathReward:c.deathReward,
      dischargeRewards:c.dischargeRewards,dangerousRewards:c.dangerousRewards,shift:c.shift?.outcomes,competition:c.competition?.outcomes}});
     const receipts=[c.caseReward,c.deathReward,...(c.dischargeRewards||[]),...(c.dangerousRewards||[]),...(c.shift?.outcomes||[])];
     if(receipts.some(r=>r?.creditStatus==='pending'))throw Error('account receipts remain pending');
    }
    store.projected(value.epoch,value);
    completedEpoch=Math.max(completedEpoch,value.epoch);return completedEpoch;
   }catch{store.retryProjection();}
  })();inflight=job;try{return await job;}finally{inflight=null;}
 }
 return Object.freeze({flush});
}

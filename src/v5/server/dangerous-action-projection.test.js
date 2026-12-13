import test from 'node:test';
import assert from 'node:assert/strict';
import {settleClinicalAccount} from './clinical-reward.js';
test('dangerous action debits only its author once and remains pending until verified',async()=>{
 const penalty={kind:'clinical.dangerous-action',actorId:'a',patientUid:'p',eventId:'danger:source',label:'Procedimiento',message:'Riesgo injustificado',loss:15};
 const result={dangerousPenalties:[penalty],clinical:{patient:{uid:'p'},shift:{outcomes:[]}}};
 const identity={actorId:'a',account:{auth_user_id:'auth-a',xp:40}};
 const rows=[];let awards=0;
 const backend={creditedGuardReceipts:async()=>rows,award:async()=>{awards++;rows.push({kind:penalty.kind,patient_uid:'p',event_id:penalty.eventId,xp_delta:-15});},byAuth:async()=>({...identity.account,xp:25})};
 const account=await settleClinicalAccount(result,backend,identity,'room');
 assert.equal(account.xp,25);assert.equal(result.clinical.dangerousRewards[0].creditStatus,'credited');
 assert.equal(result.clinical.dangerousRewards[0].loss,15);
 await settleClinicalAccount(result,backend,{...identity,account},'room');assert.equal(awards,1);
 const colleague={dangerousPenalties:[penalty],clinical:{patient:{uid:'p'},shift:{outcomes:[]}}};
 await settleClinicalAccount(colleague,backend,{actorId:'b',account:{auth_user_id:'auth-b',xp:40}},'room');
 assert.equal(colleague.clinical.dangerousRewards,undefined);assert.equal(awards,1);
});

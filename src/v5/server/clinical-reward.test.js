import test from 'node:test';
import assert from 'node:assert/strict';
import {attachCreditedCaseReward,settleClinicalAccount} from './clinical-reward.js';

test('credits and displays the exact persisted amount after applying the guard selection factor',async()=>{
 const claim={closed:true,actorId:'a',patientUid:'p',eventId:'end',xp:93,baseXP:133,hintCount:6,hintPenaltyPercent:30,
  quality:{score:100}};
 const clinical={caseReward:claim,shift:{outcomes:[{patientUid:'p',closed:true,xp:93}]}};
 await attachCreditedCaseReward(clinical,{creditedGuardRewards:async(...binding)=>{
  assert.deepEqual(binding,['a','room']);
  return [{patient_uid:'p',event_id:'end',xp_delta:140,base_xp:133,reward_scope:'random',reward_multiplier:1.5}];
 }},'a','room');
 assert.deepEqual(clinical.caseReward,{...claim,xp:140,creditStatus:'credited',rewardScope:'random',rewardMultiplier:1.5});
 assert.equal(clinical.shift.outcomes[0].xp,140);
 assert.equal(claim.xp,93,'the claim used by the database is preserved');
});

test('a missing receipt is pending, and a rival cannot read the owner’s receipt',async()=>{
 const reward={closed:true,actorId:'a',patientUid:'p',eventId:'end',xp:0};
 const clinical={caseReward:reward};
 const store={creditedGuardRewards:async()=>[{patient_uid:'p',event_id:'other-event',xp_delta:99}]};
 await attachCreditedCaseReward(clinical,store,'a','room');
 assert.equal(clinical.caseReward.creditStatus,'pending');
 await attachCreditedCaseReward(clinical,{},'b','room');
 assert.equal(clinical.caseReward.creditStatus,'pending');
 await attachCreditedCaseReward(clinical,{creditedGuardRewards:async()=>{throw Error('temporary');}},'a','room');
 assert.equal(clinical.caseReward.creditStatus,'pending');
 await attachCreditedCaseReward(clinical,{creditedGuardRewards:async()=>[{patient_uid:'p',event_id:'end',xp_delta:0}]},'a','room');
 assert.equal(clinical.caseReward.creditStatus,'credited');
 assert.equal(clinical.caseReward.xp,0);
});

test('previously settled patients retain the same amount after selecting another patient',async()=>{
 const clinical={shift:{outcomes:[{patientUid:'p',closed:true,xp:93},{patientUid:'q',closed:true,xp:40}]}};
 await attachCreditedCaseReward(clinical,{creditedGuardRewards:async()=>[
  {patient_uid:'p',event_id:'end',xp_delta:140},{patient_uid:'q',event_id:'end2',xp_delta:60}
 ]},'a','room');
 assert.deepEqual(clinical.shift.outcomes.map(x=>x.xp),[140,60]);
});

test('a cooperative closure during absence stays ineligible when no account receipt exists',async()=>{
 const reward={closed:true,actorId:'b',patientUid:'p',eventId:'end',xp:0,creditStatus:'ineligible'};
 const outcome={patientUid:'p',closed:true,xp:0,creditStatus:'ineligible'};
 const clinical={caseReward:reward,shift:{outcomes:[outcome]}};
 await attachCreditedCaseReward(clinical,{creditedGuardRewards:async()=>[]},'b','room');
 assert.deepEqual(clinical.caseReward,reward);
 assert.deepEqual(clinical.shift.outcomes,[{...outcome,creditStatus:'ineligible'}]);
});

test('competitive scores show the credited amount for each owner without exposing private hint details',async()=>{
 const outcomes=[{closed:true,ownerId:'a',patientUid:'p',xp:128},{closed:true,ownerId:'b',patientUid:'q',xp:90}];
 const clinical={competition:{outcomes},shift:{outcomes}};
 const backend={creditedGuardRewards:async()=>[],creditedRoomScores:async room=>{
  assert.equal(room,'room');return [{actor_id:'a',patient_uid:'p',xp_delta:192}];
 }};
 await attachCreditedCaseReward(clinical,backend,'b','room');
 assert.deepEqual(outcomes.map(({xp,creditStatus})=>[xp,creditStatus]),[[192,'credited'],[0,'pending']]);
});

test('confirmed receipt memo avoids repeated reads without masking missing/new claims or changed accounts',async()=>{
 let reads=0,awards=0,rows=[{patient_uid:'p',event_id:'end',kind:'clinical.closure',xp_delta:73}];
 const backend={creditedGuardReceipts:async()=>{reads++;return structuredClone(rows);},award:async()=>{awards++;},byAuth:async()=>({xp:73})};
 const identity={actorId:'a',account:{auth_user_id:'auth-a',xp:73}};
 const claim=(uid,eventId)=>({kind:'clinical.closure',actorId:'a',patientUid:uid,eventId,closed:true,xp:73});
 const first=claim('p','end'),next=claim('q','end2');
 const result=(claims,readOnly=false)=>({readOnly,claims:claims.map((c,i)=>[i,c]),clinical:{caseReward:{...claims.at(-1)},shift:{outcomes:claims.map(c=>({patientUid:c.patientUid,closed:true}))}}});
 for(let i=0;i<8;i++){const r=result([first]);await settleClinicalAccount(r,backend,identity,'room');assert.equal(r.clinical.caseReward.creditStatus,'credited');assert.equal(r.clinical.caseReward.xp,73);}
 assert.equal(reads,1);assert.equal(awards,0);
 const pending=result([first,next]);await settleClinicalAccount(pending,backend,identity,'room');assert.equal(pending.clinical.caseReward.creditStatus,'pending');assert.equal(awards,1);
 rows.push({patient_uid:'q',event_id:'end2',kind:'clinical.closure',xp_delta:40});
 const confirmed=result([first,next],true);await settleClinicalAccount(confirmed,backend,identity,'room');assert.equal(confirmed.clinical.caseReward.xp,40);
 assert.equal(confirmed.clinical.caseReward.creditStatus,'credited');assert.equal(awards,1);
 const count=reads;await settleClinicalAccount(result([first,next],true),backend,{...identity,account:{...identity.account,xp:999}},'room');assert.equal(reads,count);
 const other=result([first],true);await settleClinicalAccount(other,backend,identity,'other-room');assert.equal(reads,count+1);
});


test('receipt memo expires from the last database read, not the last cache hit',async t=>{
 let now=100000,reads=0;
 t.mock.method(Date,'now',()=>now);
 const backend={creditedGuardReceipts:async()=>{reads++;return [{patient_uid:'p',event_id:'e',kind:'clinical.closure',xp_delta:73}];}};
 const identity={actorId:'a',account:{auth_user_id:'a',xp:73}};
 const claim={closed:true,actorId:'a',patientUid:'p',eventId:'e',kind:'clinical.closure'};
 const sync=()=>settleClinicalAccount({readOnly:true,claims:[[0,claim]],clinical:{caseReward:{...claim}}},backend,identity,'r');
 await sync();now+=20000;await sync();assert.equal(reads,1);now+=11000;await sync();assert.equal(reads,2);
});


test('unsettled awards retry at bounded intervals, while new claims remain immediately eligible',async t=>{
 let now=100000,awards=0,rows=[];
 t.mock.method(Date,'now',()=>now);
 const backend={creditedGuardReceipts:async()=>structuredClone(rows),
  award:async()=>{awards++;throw Error('temporary RPC outage');},byAuth:async()=>({xp:0})};
 const identity={actorId:'a',account:{auth_user_id:'auth-a',xp:0}};
 const claim=(uid,eventId)=>({kind:'clinical.closure',actorId:'a',patientUid:uid,eventId,closed:true});
 const p=claim('p','end'),q=claim('q','end2');
 const sync=async(claims=[p],room='room',readOnly=false)=>{
  const result={readOnly,claims:claims.map((c,i)=>[i,c]),clinical:{caseReward:{...claims.at(-1)}}};
  await settleClinicalAccount(result,backend,identity,room);return result.clinical.caseReward;
 };
 assert.equal((await sync()).creditStatus,'pending');
 for(let i=0;i<20;i++){now+=100;assert.equal((await sync()).creditStatus,'pending');}
 assert.equal(awards,1);
 assert.equal((await sync([p,q])).creditStatus,'pending');assert.equal(awards,2);
 await sync([p,q],'other-room');assert.equal(awards,3);
 now+=3001;await sync([p,q],'room',true);assert.equal(awards,3);
 await sync([p,q]);assert.equal(awards,4);
 rows=[{patient_uid:'p',event_id:'end',kind:'clinical.closure',xp_delta:73},
  {patient_uid:'q',event_id:'end2',kind:'clinical.closure',xp_delta:41}];
 const settled=await sync([p,q]);assert.equal(settled.creditStatus,'credited');
 assert.equal(settled.xp,41);assert.equal(awards,4);
});

test('parallel unsettled syncs do not fan out award RPCs',async()=>{
 let release,awards=0;
 const blocked=new Promise(resolve=>{release=resolve;});
 const backend={creditedGuardReceipts:async()=>[],award:async()=>{awards++;await blocked;},byAuth:async()=>({xp:0})};
 const identity={actorId:'a',account:{auth_user_id:'auth-a',xp:0}};
 const claim={kind:'clinical.closure',actorId:'a',patientUid:'p',eventId:'end',closed:true};
 const sync=()=>settleClinicalAccount({claims:[[0,claim]],clinical:{caseReward:{...claim}}},backend,identity,'room');
 const first=sync();await Promise.resolve();await Promise.resolve();
 try{await Promise.all(Array.from({length:20},sync));assert.equal(awards,1);}
 finally{release();await first;}
});

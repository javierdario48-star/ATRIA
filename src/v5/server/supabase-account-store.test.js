import test from 'node:test';
import assert from 'node:assert/strict';
import {createSupabaseAccountStore,createPersistentSocialStorage} from './supabase-account-store.js';
const config={url:'https://testproject.supabase.co',secretKey:'sb_secret_test'};
const token='header.'+Buffer.from(JSON.stringify({exp:Date.now()/1000+3600,sub:'auth-a',session_id:'session-a'})).toString('base64url')+'.signature';
test('guard reconciliation calls the private atomic RPC with the verified doctor, session and expected room',async()=>{
 const store=createSupabaseAccountStore({...config,fetchImpl:async(url,options)=>{
  assert.equal(url.pathname,'/rest/v1/rpc/atria_v5_guard_recovery');assert.equal(options.method,'POST');
  assert.deepEqual(JSON.parse(options.body),{p_actor_id:'doctor-a',p_session_id:'session-a',p_operation:'take-control',p_room_id:'guard-a'});
  return {ok:true,text:async()=>JSON.stringify({status:'available',roomId:'guard-a',mode:'coop'})};
 }});
 assert.deepEqual(await store.guardRecovery('doctor-a','session-a','take-control','guard-a'),{status:'available',roomId:'guard-a',mode:'coop'});
});
test('a revoked Auth user response is unauthorized so the gateway can clear the expired cookie',async()=>{
 const store=createSupabaseAccountStore({...config,fetchImpl:async()=>({ok:false,status:403,text:async()=>JSON.stringify({code:'session_not_found'})})});
 await assert.rejects(()=>store.validateSession({access_token:token,refresh_token:'refresh-a'}),{status:401});
});
test('Auth outages remain retryable and name collisions remain conflicts',async()=>{
 let status=503,body={};const store=createSupabaseAccountStore({...config,fetchImpl:async()=>({ok:false,status,text:async()=>JSON.stringify(body)})});
 await assert.rejects(()=>store.validateSession({access_token:token,refresh_token:'refresh-a'}),{status:503});
 status=409;body={code:'23505'};await assert.rejects(()=>store.insertAccount({name:'Darío'}),{status:409});
});

test('reads only the authenticated doctor’s credited closures for this guard, including a zero award',async()=>{
 const result={patient_uid:'patient-a',event_id:'closure-a',xp_delta:0,base_xp:133,reward_multiplier:1.2,reward_scope:'specialty'};
 const store=createSupabaseAccountStore({...config,fetchImpl:async(url)=>{
  assert.equal(url.pathname,'/rest/v1/atria_v5_progress_receipts');
  for(const [k,v] of Object.entries({actor_id:'eq.actor-a',room_id:'eq.guard-a',kind:'eq.clinical.closure'}))assert.equal(url.searchParams.get(k),v,k);
  return {ok:true,text:async()=>JSON.stringify([result])};
 }});
 assert.deepEqual(await store.creditedGuardRewards('actor-a','guard-a'),[result]);
});

test('competitive score projection reads only public match score fields in the verified room',async()=>{
 const store=createSupabaseAccountStore({...config,fetchImpl:async url=>{
  assert.equal(url.searchParams.get('room_id'),'eq.room');
  assert.equal(url.searchParams.get('kind'),'eq.clinical.closure');
  assert.equal(url.searchParams.get('select'),'actor_id,patient_uid,xp_delta');
  return {ok:true,text:async()=>'[]'};
 }});
 assert.deepEqual(await store.creditedRoomScores('room'),[]);
});


test('durable membership slots use one PostgREST batch, preserve order, and read fresh after a leave',async()=>{
 const id='00000000-0000-4000-8000-000000000001';
 const keys=['a','b','c'].map(x=>'atria-v5:room-member:'+id+':qa_'+x.repeat(30));
 const rows=new Map(keys.map((key,i)=>[key,{state:'accepted',member:{userId:'doctor-'+i}}]));
 const calls=[];
 const backend=createSupabaseAccountStore({...config,fetchImpl:async(url,opts)=>{
  assert.equal(url.pathname,'/rest/v1/atria_v5_social');calls.push(url.searchParams.get('key'));
  assert.equal(opts.method,'GET');assert.equal(url.searchParams.get('select'),'key,value');
  const requested=url.searchParams.get('key').slice(4,-1).split(',');
  return {ok:true,status:200,text:async()=>JSON.stringify(requested.filter(k=>rows.has(k)).reverse().map(key=>({key,value:rows.get(key)})))};
 }});
 const storage=createPersistentSocialStorage({backend,cache:{get:async()=>undefined}});
 assert.deepEqual(await storage.getMany([keys[2],keys[0],keys[1],keys[2]]),[rows.get(keys[2]),rows.get(keys[0]),rows.get(keys[1]),rows.get(keys[2])]);
 assert.equal(calls.length,1);
 rows.set(keys[1],{state:'left'});
 assert.deepEqual(await storage.getMany(keys),keys.map(k=>rows.get(k)));assert.equal(calls.length,2);
 rows.delete(keys[0]);assert.deepEqual(await storage.getMany(keys),[undefined,rows.get(keys[1]),rows.get(keys[2])]);
 assert.equal(calls.length,3);
});

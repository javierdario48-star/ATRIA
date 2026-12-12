import test from 'node:test';
import assert from 'node:assert/strict';
import {createPostgresGuardStore} from './postgres-guard-store.js';
function fakeDb(){const records=new Map(),requests=[];let sequence=0;
 const response=(status,data)=>({ok:status>=200&&status<300,status,text:async()=>JSON.stringify(data)});
 async function fetchImpl(url,opts){requests.push({path:url.pathname,query:url.searchParams.toString(),method:opts.method,
  key:opts.headers.apikey,cache:opts.cache,authorization:opts.headers.Authorization});
  if(url.pathname==='/rest/v1/atria_clinical_guards'){
   const id=url.searchParams.get('room_id')?.replace(/^eq\./,'');const row=records.get(id);
   return response(200,row?[{revision:row.revision,state:structuredClone(row.state)}]:[]);
  }
  if(url.pathname==='/rest/v1/rpc/atria_guard_cas'){
   const {p_room_id,p_expected_revision,p_state}=JSON.parse(opts.body),old=records.get(p_room_id);
   if(old?(old.revision!==p_expected_revision):p_expected_revision!==null)return response(200,null);
   const revision=(old?.revision??0)+1;records.set(p_room_id,{revision,state:structuredClone(p_state)});sequence++;
   return response(200,revision);
  }
  return response(404,{code:'not-found'});
 }
 return {records,requests,get sequence(){return sequence},fetchImpl};
}
const create=db=>createPostgresGuardStore({url:'https://atria-example.supabase.co/',secretKey:'sb_secret_qa_only',fetchImpl:db.fetchImpl});
test('Postgres store follows read/atomic CAS interface with stale-writer fencing',async()=>{
 const db=fakeDb(),a=create(db),b=create(db);
 assert.equal(await a.read('guard_A'),null);
 assert.equal(await a.compareAndSwap('guard_A',null,{epoch:0,medications:[]}), '1');
 assert.equal(await b.compareAndSwap('guard_A',null,{epoch:9}),null);
 const initial=await b.read('guard_A');
 assert.deepEqual(initial,{etag:'1',value:{epoch:0,medications:[]}});
 assert.equal(await a.compareAndSwap('guard_A','1',{epoch:1,medications:[{id:'dose-1'}]}),'2');
 assert.equal(await b.compareAndSwap('guard_A',initial.etag,{epoch:99}),null);
 assert.deepEqual((await b.read('guard_A')).value,{epoch:1,medications:[{id:'dose-1'}]});
 assert.equal(db.sequence,2);
 assert(db.requests.every(x=>x.key==='sb_secret_qa_only'&&x.cache==='no-store'&&!x.authorization));
});
test('reject invalid rooms, origins, revisions or missing server-side secret',async()=>{
 const db=fakeDb(),store=create(db);
 await assert.rejects(store.read('../outside'),/invalid durable room ID/);
 await assert.rejects(store.compareAndSwap('room','0',{}),/invalid expected clinical revision/);
 await assert.rejects(store.compareAndSwap('room',null,[]),/invalid clinical checkpoint/);
 assert.throws(()=>createPostgresGuardStore({url:'http://atria-example.supabase.co/',secretKey:'sb_secret_qa_only',fetchImpl:db.fetchImpl}),/HTTPS/);
 assert.throws(()=>createPostgresGuardStore({url:'https://atria-example.supabase.co/',secretKey:'sb_publishable_leaked',fetchImpl:db.fetchImpl}),/private backend/);
});
test('remote failures fail closed, without fallback to memory or Blob',async()=>{
 const store=createPostgresGuardStore({url:'https://atria-example.supabase.co/',secretKey:'sb_secret_qa_only',
  fetchImpl:async()=>({ok:false,status:503,text:async()=>JSON.stringify({code:'database-unavailable'})})});
 await assert.rejects(store.read('room'),e=>e.status===503&&e.code==='database-unavailable');
 await assert.rejects(store.compareAndSwap('room',null,{x:1}),e=>e.status===503&&e.code==='database-unavailable');
});

test('read-only observation verifies the current account controller without acquiring a CAS lease',async()=>{
 const paths=[];let authorized=true;
 const store=createPostgresGuardStore({url:'https://atria-example.supabase.co/',secretKey:'sb_secret_qa_only',
  accountSession:{actorId:'a',sessionId:'session-a'},fetchImpl:async(url,options)=>{
   paths.push(url.pathname);
   const value=url.pathname.endsWith('atria_v5_can_control_guard')?authorized:[{revision:4,state:{roomId:'room',epoch:2}}];
   if(url.pathname.endsWith('atria_v5_can_control_guard'))assert.deepEqual(JSON.parse(options.body),
    {p_actor_id:'a',p_room_id:'room',p_session_id:'session-a'});
   return {ok:true,status:200,text:async()=>JSON.stringify(value)};
  }});
 assert.equal(typeof store.observe,'function');
 assert.deepEqual(await store.observe('room'),{etag:'4',value:{roomId:'room',epoch:2}});
 assert.deepEqual(paths,['/rest/v1/rpc/atria_v5_can_control_guard','/rest/v1/atria_clinical_guards']);
 authorized=false;paths.length=0;
 await assert.rejects(store.observe('room'),error=>error.code==='forbidden');
 assert.deepEqual(paths,['/rest/v1/rpc/atria_v5_can_control_guard']);
});


test('delta reads transmit the state only on a changed database stamp and never bypass a current controller check',async()=>{
 const {createCheckpointReadMemo}=await import('./checkpoint-read-memo.js');
 const deltaMemo=createCheckpointReadMemo();let revision=4,updated_at='2026-12-12 00:00:00+00',state={roomId:'room',payload:'x'.repeat(200000)},allowed=true,exists=true,bytes=0,calls=0,reads=0;
 const fetchImpl=async(url,options)=>{
  const args=JSON.parse(options.body);let value;
  assert(url.pathname.endsWith('atria_v5_guard_observe_delta'));
  assert.equal(args.p_actor_id,'a');assert.equal(args.p_session_id,'session-a');calls++;
  if(!allowed)return {ok:false,status:403,text:async()=>JSON.stringify({code:'42501'})};
  {
   reads++;
   assert.equal(args.p_room_id,'room');
   value=!exists?null:args.p_known_revision===revision&&args.p_known_updated_at===updated_at?
    {revision,updated_at,unchanged:true}:{revision,updated_at,unchanged:false,state};
  }
  const raw=JSON.stringify(value);bytes+=Buffer.byteLength(raw);return {ok:true,status:200,text:async()=>raw};
 };
 const newStore=()=>createPostgresGuardStore({url:'https://atria-example.supabase.co',secretKey:'sb_secret_qa_only',fetchImpl,deltaMemo,
  accountSession:{actorId:'a',sessionId:'session-a'}});
 const first=await newStore().observe('room'),initialBytes=bytes;
 first.value.payload='changed locally';
 for(let i=0;i<20;i++)assert.equal((await newStore().observe('room')).value.payload.length,200000);
 assert.equal(calls,21,'one combined authorization+read per observation');assert.equal(reads,21);assert(bytes-initialBytes<3000,'unchanged checkpoints must not cross the wire');
 // A recreated row with the same numeric revision must not reuse an old state.
 updated_at='2026-12-12 00:01:00+00';state={roomId:'room',payload:'new'};
 assert.equal((await newStore().observe('room')).value.payload,'new');
 revision++;state={roomId:'room',payload:'next'};
 assert.equal((await newStore().observe('room')).value.payload,'next');
 allowed=false;const before=reads;
 await assert.rejects(newStore().observe('room'),e=>e.code==='forbidden');assert.equal(reads,before);
 allowed=true;exists=false;assert.equal(await newStore().observe('room'),null);
 console.log('ATRIA_CHECKPOINT_DELTA_WIRE '+JSON.stringify({initialBytes,unchangedReads:20,unchangedResponseBytes:bytes-initialBytes}));
});

test('invalid delta cannot reuse an unverified state; oversized states are not retained',async()=>{
 const {createCheckpointReadMemo}=await import('./checkpoint-read-memo.js');
 const deltaMemo=createCheckpointReadMemo({maxEntries:1,maxBytes:32});
 deltaMemo.put('oversized',{revision:1,updated_at:'2026-12-12 00:00:00+00',state:{payload:'x'.repeat(100)}});
 assert.equal(deltaMemo.get('oversized'),null);
 const store=createPostgresGuardStore({url:'https://atria-example.supabase.co',secretKey:'sb_secret_qa_only',deltaMemo,
  fetchImpl:async()=>({ok:true,status:200,text:async()=>JSON.stringify({revision:1,updated_at:'2026-12-12 00:00:00+00',unchanged:true})})});
 await assert.rejects(store.read('room'),/invalid clinical delta base/);
});


test('successful CAS seeds the exact confirmed checkpoint; conflicts and rejected writes cannot seed it',async()=>{
 const {createCheckpointReadMemo}=await import('./checkpoint-read-memo.js');
 let revision=0,state=null,unchanged=0,allowed=true;
 const stamp=()=>new Date(1700000000000+revision).toISOString();
 const deltaMemo=createCheckpointReadMemo(),fetchImpl=async(url,opts)=>{
  const args=JSON.parse(opts.body);let result,status=200;
  if(url.pathname.endsWith('/atria_guard_cas_memo')){
   assert.equal(args.p_actor_id,'doctor');assert.equal(args.p_session_id,'session');
   if(!allowed){status=403;result={code:'42501'};}
   else if(args.p_expected_revision!==(revision||null))result=null;
   else{state=structuredClone(args.p_state);revision++;result={revision,updated_at:stamp()};}
  }else if(url.pathname.endsWith('/atria_guard_read_delta')){
   assert.equal(args.p_known_revision,revision);assert.equal(args.p_known_updated_at,stamp());
   unchanged++;result={revision,updated_at:stamp(),unchanged:true};
  }else throw Error('unexpected route');
  return {ok:status===200,status,text:async()=>JSON.stringify(result)};
 };
 const make=()=>createPostgresGuardStore({url:'https://atria-example.supabase.co',secretKey:'sb_secret_qa_only',fetchImpl,deltaMemo,
  accountSession:{actorId:'doctor',sessionId:'session'}});
 const initial={roomId:'room',patient:{uid:'p',orders:[]}};
 assert.equal(await make().compareAndSwap('room',null,initial),'1');
 initial.patient.orders.push('mutated after commit');
 assert.deepEqual((await make().read('room')).value,state);assert.equal(unchanged,1);
 assert.equal(await make().compareAndSwap('room',null,{bad:true}),null);
 assert.deepEqual((await make().read('room')).value,state);
 allowed=false;
 await assert.rejects(make().compareAndSwap('room','1',{bad:true}),e=>e.code==='42501');
 assert.deepEqual((await make().read('room')).value,state);
 allowed=true;
 assert.equal(await make().compareAndSwap('room','1',{next:true}),'2');
 assert.deepEqual(await make().read('room'),{etag:'2',value:{next:true}});
 assert.equal(unchanged,4);
});


test('combined read does not fall back to cached state on permission or database errors',async()=>{
 const {createCheckpointReadMemo}=await import('./checkpoint-read-memo.js');
 const deltaMemo=createCheckpointReadMemo();let status=503,calls=0;
 const store=createPostgresGuardStore({url:'https://atria-example.supabase.co',secretKey:'sb_secret_qa_only',deltaMemo,
  accountSession:{actorId:'doctor',sessionId:'session'},fetchImpl:async url=>{
   calls++;assert(url.pathname.endsWith('/atria_v5_guard_observe_delta'));
   return {ok:false,status,text:async()=>JSON.stringify({code:status===403?'42501':'database-unavailable'})};
  }});
 await assert.rejects(store.observe('room'),e=>e.status===503&&e.code==='database-unavailable');
 status=403;await assert.rejects(store.observe('room'),e=>e.status===403&&e.code==='forbidden');assert.equal(calls,2);
});

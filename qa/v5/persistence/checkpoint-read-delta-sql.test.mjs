import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createPostgresGuardStore} from '../../../src/v5/server/postgres-guard-store.js';
import {createCheckpointReadMemo} from '../../../src/v5/server/checkpoint-read-memo.js';
if(!process.env.ATRIA_PGLITE_MODULE)throw Error('ATRIA_PGLITE_MODULE required');
const {PGlite}=await import(pathToFileURL(process.env.ATRIA_PGLITE_MODULE).href);
test('actual PostgreSQL delta function is service-only and preserves the exact revision, state and deletion semantics',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
    create table public.atria_clinical_guards(room_id text primary key,revision bigint not null,state jsonb not null,updated_at timestamptz not null);
    alter table public.atria_clinical_guards enable row level security;
    grant select on public.atria_clinical_guards to service_role;`);
  // Local legacy CAS contract: row lock/revision check and authenticated
  // lane. Full deployed account/reward SQL is tested in the adjacent suite.
  await db.exec(`grant insert,update on public.atria_clinical_guards to service_role;
    create function public.atria_guard_cas(p_room_id text,p_expected_revision bigint,p_state jsonb)
    returns bigint language plpgsql security invoker set search_path='' as $fn$
    declare r bigint;
    begin
     if p_expected_revision is null then
      insert into public.atria_clinical_guards values(p_room_id,1,p_state,clock_timestamp())
      on conflict(room_id) do nothing returning revision into r;
     else
      update public.atria_clinical_guards set state=p_state,revision=revision+1,updated_at=clock_timestamp()
      where room_id=p_room_id and revision=p_expected_revision returning revision into r;
     end if;
     return r;
    end;$fn$;
    create function public.atria_v5_guard_cas(p_room_id text,p_expected_revision bigint,p_state jsonb,p_actor_id text,p_session_id uuid)
    returns bigint language plpgsql security invoker set search_path='' as $fn$
    begin
     if p_actor_id<>'doctor' or p_session_id<>'00000000-0000-4000-8000-000000000001'::uuid then
      raise exception 'invalid controller' using errcode='42501';
     end if;
     return public.atria_guard_cas(p_room_id,p_expected_revision,p_state);
    end;$fn$;
    create schema atria_private;
    grant usage on schema atria_private to service_role;
    create table public.atria_v5_accounts(actor_id text primary key,auth_user_id uuid not null,active_guard_id text,controller_session_id uuid,updated_at timestamptz default now());
    create table public.atria_v5_released_guards(actor_id text,room_id text,primary key(actor_id,room_id));
    create table public.test_auth_sessions(auth_user_id uuid,session_id uuid,primary key(auth_user_id,session_id));
    create table public.test_account_writes(actor_id text);
    insert into public.atria_v5_accounts(actor_id,auth_user_id) values('doctor','00000000-0000-4000-8000-000000000010');
    insert into public.test_auth_sessions values('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000001');
    grant select,update on public.atria_v5_accounts to service_role;
    grant select on public.atria_v5_released_guards,public.test_auth_sessions to service_role;
    grant select,insert on public.test_account_writes to service_role;
    create function public.count_test_account_write() returns trigger language plpgsql set search_path='' as $fn$
    begin insert into public.test_account_writes values(new.actor_id);return new;end;
    $fn$;
    create trigger test_account_write after update on public.atria_v5_accounts for each row execute function public.count_test_account_write();
    create function atria_private.account_session_active(p_auth_user_id uuid,p_session_id uuid)
    returns boolean language sql stable security invoker set search_path='' as $fn$
     select exists(select 1 from public.test_auth_sessions where auth_user_id=p_auth_user_id and session_id=p_session_id);
    $fn$;
    create function atria_private.guard_cas_atomic(p_room_id text,p_expected_revision bigint,p_state jsonb)
    returns bigint language sql security invoker set search_path='' as $fn$
     select public.atria_guard_cas(p_room_id,p_expected_revision,p_state);
    $fn$;
    revoke all on function atria_private.account_session_active(uuid,uuid),atria_private.guard_cas_atomic(text,bigint,jsonb) from public,anon,authenticated;
    grant execute on function atria_private.account_session_active(uuid,uuid),atria_private.guard_cas_atomic(text,bigint,jsonb) to service_role;
    create table public.test_controllers(actor text primary key,room text,session uuid);
    insert into public.test_controllers values('doctor','cas-room','00000000-0000-4000-8000-000000000001');
    grant select on public.test_controllers to service_role;
    create function public.atria_v5_can_control_guard(p_actor_id text,p_room_id text,p_session_id uuid)
    returns boolean language sql stable security invoker set search_path='' as $fn$
     select exists(select 1 from public.test_controllers where actor=p_actor_id and room=p_room_id and session=p_session_id);
    $fn$;
    revoke all on function public.atria_v5_can_control_guard(text,text,uuid) from public,anon,authenticated;
    grant execute on function public.atria_v5_can_control_guard(text,text,uuid) to service_role;
    revoke all on function public.atria_guard_cas(text,bigint,jsonb),public.atria_v5_guard_cas(text,bigint,jsonb,text,uuid) from public,anon,authenticated;
    grant execute on function public.atria_guard_cas(text,bigint,jsonb),public.atria_v5_guard_cas(text,bigint,jsonb,text,uuid) to service_role;`);
  await db.exec(readFileSync(new URL('../../../docs/migration/R10U_checkpoint_read_delta_candidate.sql',import.meta.url),'utf8'));
  const perms=(await db.query(`select has_function_privilege('anon','public.atria_guard_read_delta(text,bigint,timestamptz)','execute') as anon,
   has_function_privilege('authenticated','public.atria_guard_read_delta(text,bigint,timestamptz)','execute') as authenticated,
   has_function_privilege('service_role','public.atria_guard_read_delta(text,bigint,timestamptz)','execute') as service_role`)).rows[0];
  assert.deepEqual(perms,{anon:false,authenticated:false,service_role:true});
  const casPerms=(await db.query(`select has_function_privilege('anon','public.atria_guard_cas_memo(text,bigint,jsonb,text,uuid)','execute') as anon,
   has_function_privilege('authenticated','public.atria_guard_cas_memo(text,bigint,jsonb,text,uuid)','execute') as authenticated,
   has_function_privilege('service_role','public.atria_guard_cas_memo(text,bigint,jsonb,text,uuid)','execute') as service_role`)).rows[0];
  assert.deepEqual(casPerms,{anon:false,authenticated:false,service_role:true});
  const boundPerms=(await db.query(`select has_function_privilege('anon','public.atria_v5_guard_cas_bound(text,bigint,jsonb,text,uuid)','execute') as anon,
   has_function_privilege('authenticated','public.atria_v5_guard_cas_bound(text,bigint,jsonb,text,uuid)','execute') as authenticated,
   has_function_privilege('service_role','public.atria_v5_guard_cas_bound(text,bigint,jsonb,text,uuid)','execute') as service_role`)).rows[0];
  assert.deepEqual(boundPerms,{anon:false,authenticated:false,service_role:true});
  const observePerms=(await db.query(`select has_function_privilege('anon','public.atria_v5_guard_observe_delta(text,bigint,timestamptz,text,uuid)','execute') as anon,
   has_function_privilege('authenticated','public.atria_v5_guard_observe_delta(text,bigint,timestamptz,text,uuid)','execute') as authenticated,
   has_function_privilege('service_role','public.atria_v5_guard_observe_delta(text,bigint,timestamptz,text,uuid)','execute') as service_role`)).rows[0];
  assert.deepEqual(observePerms,{anon:false,authenticated:false,service_role:true});
  await db.exec('set role service_role');
  try{
   const stateFor=x=>({...x,runtime:{members:[{id:'doctor'}]}});
   const invoke=(revision,state,actor='doctor')=>db.query('select public.atria_guard_cas_memo($1,$2,$3,$4,$5) as value',['cas-room',revision,JSON.stringify(stateFor(state)),actor,'00000000-0000-4000-8000-000000000001']);
   const writes=async()=>Number((await db.query('select count(*) as n from public.test_account_writes')).rows[0].n);
   const initial=(await invoke(null,{x:1})).rows[0].value;assert.equal(initial.revision,1);assert.equal(await writes(),1,'initial admission binds account');
   assert.equal((await invoke(null,{bad:true})).rows[0].value,null);
   const next=(await invoke(1,{x:2})).rows[0].value;assert.equal(next.revision,2);assert.equal(await writes(),1,'same controller does not rewrite account');
   const match=(await db.query('select public.atria_guard_read_delta($1,$2,$3) as value',['cas-room',2,next.updated_at])).rows[0].value;
   assert.equal(match.unchanged,true);
   const observe=async(actor='doctor',room='cas-room')=>(await db.query('select public.atria_v5_guard_observe_delta($1,$2,$3,$4,$5) as value',[room,2,next.updated_at,actor,'00000000-0000-4000-8000-000000000001'])).rows[0].value;
   assert.equal((await observe()).unchanged,true);
   await assert.rejects(observe('outsider'),e=>e.code==='42501');
   await assert.rejects(observe('doctor','other-room'),e=>e.code==='42501');
   await assert.rejects(invoke(2,{bad:true},'outsider'),e=>e.code==='42501');
   assert.deepEqual((await db.query("select state from public.atria_clinical_guards where room_id='cas-room'")).rows[0].state,stateFor({x:2}));assert.equal(await writes(),1);
  }finally{await db.exec('reset role');}
  await db.exec("insert into public.atria_v5_released_guards values('doctor','cas-room')");
  const deniedWrite=()=>db.query('select public.atria_guard_cas_memo($1,$2,$3,$4,$5)',['cas-room',2,JSON.stringify({runtime:{members:[{id:'doctor'}]}}),'doctor','00000000-0000-4000-8000-000000000001']);
  await db.exec('set role service_role');
  try{await assert.rejects(deniedWrite(),e=>e.code==='42501');}finally{await db.exec('reset role');}
  await db.exec("delete from public.atria_v5_released_guards;delete from public.test_auth_sessions");
  await db.exec('set role service_role');
  try{await assert.rejects(deniedWrite(),e=>e.code==='42501');}finally{await db.exec('reset role');}
  assert.equal(Number((await db.query('select count(*) as n from public.test_account_writes')).rows[0].n),1);
  await db.exec("delete from public.test_controllers where actor='doctor'");
  await db.exec('set role service_role');
  try{await assert.rejects(db.query("select public.atria_v5_guard_observe_delta('cas-room',null,null,'doctor','00000000-0000-4000-8000-000000000001')"),e=>e.code==='42501');}
  finally{await db.exec('reset role');}
  await db.query('insert into public.atria_clinical_guards values($1,$2,$3,$4)',['room',1,JSON.stringify({payload:'x'.repeat(300000)}),'2026-12-12T00:00:00Z']);
  let responseBytes=0,requestBytes=0,reads=0;
  const fetchImpl=async(url,opts)=>{
   assert(url.pathname.endsWith('atria_guard_read_delta'));const body=JSON.parse(opts.body);requestBytes+=Buffer.byteLength(opts.body);reads++;
   await db.exec('set role service_role');
   let rows;try{({rows}=await db.query('select public.atria_guard_read_delta($1,$2,$3) as value',[body.p_room_id,body.p_known_revision,body.p_known_updated_at]));}
   finally{await db.exec('reset role');}
   const raw=JSON.stringify(rows[0].value);responseBytes+=Buffer.byteLength(raw);return {ok:true,status:200,text:async()=>raw};
  };
  const deltaMemo=createCheckpointReadMemo(),make=()=>createPostgresGuardStore({url:'https://test.supabase.co',secretKey:'sb_secret_isolated',fetchImpl,deltaMemo});
  assert.equal((await make().read('room')).value.payload.length,300000);
  const first=responseBytes;
  for(let i=0;i<30;i++)assert.equal((await make().read('room')).etag,'1');
  const unchangedBytes=responseBytes-first;assert(unchangedBytes<5000);
  await db.query('update public.atria_clinical_guards set state=$1,revision=2,updated_at=$2 where room_id=$3',[JSON.stringify({payload:'new'}),'2026-12-12T00:01:00Z','room']);
  assert.deepEqual(await make().read('room'),{etag:'2',value:{payload:'new'}});
  await db.query('delete from public.atria_clinical_guards where room_id=$1',['room']);
  assert.equal(await make().read('room'),null);
  console.log('ATRIA_POSTGRES_DELTA '+JSON.stringify({fullResponseBytes:first,unchangedReads:30,unchangedResponseBytes:unchangedBytes,requestBytes,responseBytes,reads}));
 }finally{await db.close();}
});

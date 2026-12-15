// Real checked-in SQL in PostgreSQL WASM. No remote database or account data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
if(!process.env.ATRIA_PGLITE_MODULE)throw Error('ATRIA_PGLITE_MODULE must point to @electric-sql/pglite@0.5.17/dist/index.js');
const {PGlite}=await import(pathToFileURL(process.env.ATRIA_PGLITE_MODULE).href);
const sql=p=>readFileSync(new URL('../../../'+p,import.meta.url),'utf8');
const actor=n=>'qa_'+String(n).padStart(30,'0');
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const token='a'.repeat(64),room='resident-sql-guard';
async function database(){
 const db=new PGlite();
 await db.exec('create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create table auth.sessions(id uuid primary key,user_id uuid);');
 for(const path of [
  'docs/migration/ATRIA_SUPABASE_DB_SETUP.sql',
  'docs/migration/20261027043549_atria_v5_persistent_accounts.sql',
  'docs/migration/20261027045128_atria_v5_claimed_guard_fencing.sql',
  'docs/migration/20261027_atria_v5_release_fencing.sql',
  'supabase/migrations/20261215051448_resident_guard_projection.sql'])await db.exec(sql(path));
 for(let i=1;i<=2;i++){
  await db.query('insert into auth.users values($1)',[uuid(i)]);
  await db.query('insert into auth.sessions values($1,$2)',[uuid(i+10),uuid(i)]);
  await db.query("insert into public.atria_v5_accounts(auth_user_id,actor_id,username,name,sex,scrub_color,avatar,legacy_key,social_token) values($1,$2,$3,$4,'male','navy','player-green',$5,$6)",
   [uuid(i),actor(i),'doctor'+i,'Doctor '+i,'local-qa-key-000000000000'+i,String(i).repeat(40)]);
 }
 await db.query('insert into auth.sessions values($1,$2)',[uuid(99),uuid(1)]);
 return db;
}
async function rpc(db,name,args){
 const placeholders=args.map((_,i)=>'$'+(i+1)).join(',');
 return (await db.query('select '+name+'('+placeholders+') result',args.map(v=>v&&typeof v==='object'?JSON.stringify(v):v))).rows[0].result;
}
const state=()=>({schemaVersion:1,roomId:room,epoch:0,authority:{kind:'room-do',version:1,id:room},
 runtime:{hostId:actor(1),mode:'coop',contentHash:'test-checkpoint',members:[{id:actor(1)},{id:actor(2)}],claims:[]}});
test('resident SQL owns reservation, fences every legacy writer, and projects idempotently without a browser session',async()=>{
 const db=await database();try{
  await db.exec('set role service_role');const initial=state();
  assert.equal(await rpc(db,'public.atria_guard_resident_reserve',[room,initial,actor(1),uuid(11),token]),1);
  assert.equal(await rpc(db,'public.atria_guard_resident_reserve',[room,initial,actor(1),uuid(11),token]),null);
  assert.equal(await rpc(db,'public.atria_guard_resident_admit',[room,actor(2),uuid(12)]),true);
  const denied=fn=>assert.rejects(fn,e=>e.code==='42501');
  await denied(()=>rpc(db,'public.atria_guard_cas',[room,1,initial]));
  await denied(()=>rpc(db,'atria_private.guard_cas_atomic',[room,1,initial]));
  await denied(()=>rpc(db,'public.atria_v5_guard_cas',[room,1,initial,actor(1),uuid(11)]));
  await denied(()=>rpc(db,'public.atria_guard_resident_read',[room,'b'.repeat(64)]));
  await denied(()=>rpc(db,'public.atria_v5_take_control',[actor(1),uuid(99)]));
  const permit='controller-transition-0001';
  assert.equal(await rpc(db,'public.atria_guard_resident_control',[room,token,actor(1),uuid(99),'take-control',permit,false]),true);
  assert.equal(await rpc(db,'public.atria_v5_take_control',[actor(1),uuid(99)]),true);
  const consumed=(await db.query("select controls from atria_private.guard_resident_owners where room_id=$1",[room])).rows[0].controls;
  assert.deepEqual(consumed,{});
  const next={...initial,epoch:10};
  assert.equal(await rpc(db,'public.atria_guard_resident_project',[room,1,next,token]),2);
  assert.equal(await rpc(db,'public.atria_guard_resident_project',[room,1,next,token]),2);
  assert.equal(await rpc(db,'public.atria_guard_resident_project',[room,2,initial,token]),null);
  await denied(()=>rpc(db,'public.atria_guard_resident_project',[room,2,{...next,epoch:11,runtime:{...next.runtime,hostId:actor(2)}},token]));
  // Auth expiry cannot discard already committed native results.
  await db.exec('reset role');await db.query('delete from auth.sessions');await db.exec('set role service_role');
  const afterLogout={...next,epoch:11};
  assert.equal(await rpc(db,'public.atria_guard_resident_project',[room,2,afterLogout,token]),3);
  const read=await rpc(db,'public.atria_guard_resident_read',[room,token]);assert.equal(read.revision,3);assert.deepEqual(read.state,afterLogout);
 }finally{await db.close();}
});
test('resident SQL preserves legacy CAS and denies public RPC/table access',async()=>{
 const db=await database();try{
  await db.exec('set role service_role');
  const legacy={schemaVersion:1,roomId:'legacy',runtime:{members:[]}};
  assert.equal(await rpc(db,'public.atria_guard_cas',['legacy',null,legacy]),1);
  assert.equal(await rpc(db,'public.atria_guard_cas',['legacy',1,legacy]),2);
  await db.exec('reset role');
  const rows=(await db.query("select p.proname,p.prosecdef,has_function_privilege('anon',p.oid,'execute') anon,has_function_privilege('authenticated',p.oid,'execute') authenticated from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'atria_guard_resident_%'")).rows;
  assert.equal(rows.length,5);assert(rows.every(r=>!r.prosecdef&&!r.anon&&!r.authenticated));
  await db.exec('set role anon');await assert.rejects(db.query('select * from atria_private.guard_resident_owners'),/permission denied/);
 }finally{await db.close();}
});

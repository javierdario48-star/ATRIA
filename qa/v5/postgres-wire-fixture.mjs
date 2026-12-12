// Isolated measurement bridge: real REST adapter request/response bodies,
// SQLite-backed test authority. No network or production credentials.
// The SQL delta contract is tested independently against actual PGlite.
import {createPostgresGuardStore} from '../../src/v5/server/postgres-guard-store.js';
import {createCheckpointReadMemo} from '../../src/v5/server/checkpoint-read-memo.js';
export function createPostgresWireFixture({mode,store,accounts,coldEvery=0}){
 if(!['plain','delta'].includes(mode)||!store||!accounts)throw Error('isolated account CAS wire fixture required');
 let memo=mode==='delta'?createCheckpointReadMemo():null;
 let scopeCount=0;
 const stats={mode,coldEvery,coldRestarts:0,calls:0,requestBytes:0,responseBytes:0,unchanged:0,byPath:{}};
 const stamp=record=>new Date(1700000000000+Number(record.etag)).toISOString();
 const count=(path,body,raw)=>{
  const row=stats.byPath[path]??={calls:0,requestBytes:0,responseBytes:0};
  const sent=Buffer.byteLength(body||''),received=Buffer.byteLength(raw);
  row.calls++;row.requestBytes+=sent;row.responseBytes+=received;
  stats.calls++;stats.requestBytes+=sent;stats.responseBytes+=received;
 };
 function storeFor(identity){
  if(memo&&coldEvery>0&&++scopeCount%coldEvery===0){memo=createCheckpointReadMemo();stats.coldRestarts++;}
  const scoped=identity?accounts.scopedGuardStore(identity):store;
  const fetchImpl=async(url,options)=>{
   let status=200,value;const path=url.pathname,body=options.body?JSON.parse(options.body):{};
   try{
    if(path==='/rest/v1/atria_clinical_guards'&&options.method==='GET'){
     const record=await store.read(url.searchParams.get('room_id').slice(3));
     value=record?[{revision:Number(record.etag),state:record.value}]:[];
    }else if((path.endsWith('/atria_guard_read_delta')||path.endsWith('/atria_v5_guard_observe_delta'))&&options.method==='POST'){
     if(path.endsWith('/atria_v5_guard_observe_delta')){
      if(!identity||body.p_actor_id!==identity.actorId||body.p_session_id!==identity.sessionId||
       !await (accounts.model||accounts.backend).rpc('atria_v5_can_control_guard',body))throw Object.assign(Error('controller required'),{status:403,code:'42501'});
     }
     const record=await store.read(body.p_room_id);
     if(!record)value=null;
     else{
      const revision=Number(record.etag),updated_at=stamp(record);
      const unchanged=body.p_known_revision===revision&&body.p_known_updated_at===updated_at;
      if(unchanged)stats.unchanged++;
      value={revision,updated_at,unchanged,...(unchanged?{}:{state:record.value})};
     }
    }else if(path.endsWith('/atria_v5_can_control_guard')){
     if(!identity||body.p_actor_id!==identity.actorId||body.p_session_id!==identity.sessionId)throw Object.assign(Error('identity mismatch'),{status:403,code:'42501'});
     value=await (accounts.model||accounts.backend).rpc('atria_v5_can_control_guard',body);
    }else if(path.endsWith('/atria_guard_cas')||path.endsWith('/atria_v5_guard_cas')||path.endsWith('/atria_guard_cas_memo')){
     if(identity&&(body.p_actor_id!==identity.actorId||body.p_session_id!==identity.sessionId))throw Object.assign(Error('identity mismatch'),{status:403,code:'42501'});
     const revision=await scoped.compareAndSwap(body.p_room_id,body.p_expected_revision===null?null:String(body.p_expected_revision),body.p_state);
     value=revision===null?null:path.endsWith('/atria_guard_cas_memo')?{revision:Number(revision),updated_at:stamp({etag:revision})}:Number(revision);
    }else throw Error('unsupported private REST route');
   }catch(e){status=e.status||503;value={code:e.code||'database-unavailable'};}
   const raw=JSON.stringify(value);count(path,options.body,raw);
   return {ok:status>=200&&status<300,status,text:async()=>raw};
  };
  return createPostgresGuardStore({url:'https://isolated.supabase.co',secretKey:'sb_secret_synthetic_only',fetchImpl,accountSession:identity,deltaMemo:memo});
 }
 return Object.freeze({storeFor,stats:()=>structuredClone(stats)});
}

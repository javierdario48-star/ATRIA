/**
 * Server-only Supabase/PostgREST implementation of the existing durable CAS
 * contract. SQL function atria_guard_cas performs the revision check and
 * replacement in a single PostgreSQL transaction. This module never runs in
 * the browser and does not enable C5.b until its database has been verified.
 */
const ROOM_ID=/^[A-Za-z0-9_-]{1,100}$/;
function validRoom(id){if(typeof id!=='string'||!ROOM_ID.test(id))throw Error('invalid durable room ID');}
const failure=(response,body)=>Object.assign(Error('clinical Postgres store request failed ('+response.status+')'),
 {status:response.status,code:body?.code||'database-unavailable'});
export function createPostgresGuardStore({url,secretKey,fetchImpl=globalThis.fetch,accountSession=null,deltaMemo=null}){
 if(typeof url!=='string'||typeof secretKey!=='string'||!secretKey.startsWith('sb_secret_')||typeof fetchImpl!=='function')
  throw Error('Supabase private backend URL and secret API key required');
 let origin;
 try{origin=new URL(url);}catch{throw Error('invalid Supabase origin');}
 if(origin.protocol!=='https:'||!origin.hostname.endsWith('.supabase.co')||origin.pathname!=='/'||origin.search||origin.hash)
  throw Error('Supabase backend HTTPS origin required');
 const headers={apikey:secretKey,Accept:'application/json'};
 async function request(method,path,body){
  const response=await fetchImpl(new URL(path,origin),{method,cache:'no-store',headers:{...headers,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const raw=await response.text();let parsed;
  try{parsed=raw?JSON.parse(raw):null;}catch{throw failure(response,{code:'invalid-postgres-response'});}
  if(!response.ok)throw failure(response,parsed);
  return parsed;
 }
 async function readDelta(roomId,authorized=false){
  const key=origin.origin+'\u0000'+roomId,prior=deltaMemo.get(key);
  const row=await request('POST','/rest/v1/rpc/'+(authorized?'atria_v5_guard_observe_delta':'atria_guard_read_delta'),{
   p_room_id:roomId,p_known_revision:prior?.revision??null,p_known_updated_at:prior?.updated_at??null,
   ...(authorized?{p_actor_id:accountSession.actorId,p_session_id:accountSession.sessionId}:{})});
  if(row===null){deltaMemo.delete(key);return null;}
  if(!row||!Number.isSafeInteger(row.revision)||row.revision<1||typeof row.updated_at!=='string'||
     !Number.isFinite(Date.parse(row.updated_at))||typeof row.unchanged!=='boolean')
   throw Error('invalid clinical delta response');
  if(row.unchanged){
   if(!prior||row.revision!==prior.revision||row.updated_at!==prior.updated_at||Object.hasOwn(row,'state'))
    throw Error('invalid clinical delta base');
   return {etag:String(prior.revision),value:structuredClone(prior.state)};
  }
  if(!row.state||typeof row.state!=='object'||Array.isArray(row.state))throw Error('invalid clinical guard database record');
  deltaMemo.put(key,row);
  return {etag:String(row.revision),value:structuredClone(row.state)};
 }
 async function read(roomId){validRoom(roomId);
   if(deltaMemo)return readDelta(roomId);
   const params=new URLSearchParams({room_id:'eq.'+roomId,select:'revision,state',limit:'1'});
   const rows=await request('GET','/rest/v1/atria_clinical_guards?'+params.toString());
   if(!Array.isArray(rows)||rows.length>1)throw Error('invalid clinical guard query result');
   if(rows.length===0)return null;
   const {revision,state}=rows[0];if(!Number.isSafeInteger(revision)||revision<1||!state||typeof state!=='object')
    throw Error('invalid clinical guard database record');
   return {etag:String(revision),value:structuredClone(state)};
 }
 return Object.freeze({read,
  get requiresAdmission(){return !!accountSession&&(!accountSession.account?.active_guard_id||
   accountSession.account.controller_session_id!==accountSession.sessionId);},
  async observe(roomId){validRoom(roomId);
   if(accountSession&&deltaMemo){
    try{return await readDelta(roomId,true);}
    catch(error){if(error.code==='42501')throw Object.assign(Error('No se pudo verificar el acceso a esta guardia.'),{status:403,code:'forbidden'});throw error;}
   }
   if(accountSession){
    const allowed=await request('POST','/rest/v1/rpc/atria_v5_can_control_guard',{
     p_actor_id:accountSession.actorId,p_room_id:roomId,p_session_id:accountSession.sessionId});
    if(allowed!==true)throw Object.assign(Error('No se pudo verificar el acceso a esta guardia.'),{status:403,code:'forbidden'});
   }
   return read(roomId);
  },
  async compareAndSwap(roomId,etag,value){validRoom(roomId);
   if(etag!==null&&(!/^[1-9][0-9]*$/.test(String(etag))||!Number.isSafeInteger(Number(etag))))
    throw Error('invalid expected clinical revision');
   if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid clinical checkpoint');
   // Snapshot the exact JSON that will cross the wire before awaiting.
   // Only a database-confirmed successful CAS may seed the memo. Failed
   // writes, stale revisions and malformed results never create a new base.
   const sentState=deltaMemo?JSON.parse(JSON.stringify(value)):value;
   const result=await request('POST','/rest/v1/rpc/'+(deltaMemo?'atria_guard_cas_memo':accountSession?'atria_v5_guard_cas':'atria_guard_cas'),{
    p_room_id:roomId,p_expected_revision:etag===null?null:Number(etag),p_state:sentState,
    ...(accountSession?{p_actor_id:accountSession.actorId,p_session_id:accountSession.sessionId}:{})});
   if(result===null)return null;
   const revision=deltaMemo?result?.revision:result;
   if(!Number.isSafeInteger(revision)||revision<1)throw Error('invalid clinical CAS result');
   if(deltaMemo){
    if(typeof result.updated_at!=='string'||!Number.isFinite(Date.parse(result.updated_at)))
     throw Error('invalid clinical CAS stamp');
    // PostgreSQL can return a response for an older commit after a newer
    // response; the memo never authorizes reuse without a fresh DB check.
    deltaMemo.put(origin.origin+'\u0000'+roomId,{revision,updated_at:result.updated_at,state:sentState});
   }
   return String(revision);
  }
 });
}

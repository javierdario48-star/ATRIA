const error=(status,message)=>Object.assign(Error(message),{status});
const SELECT='auth_user_id,actor_id,username,name,character_name_key,sex,scrub_color,avatar,legacy_key,social_token,xp,cases_resolved,legacy_progress,active_guard_id,controller_session_id,created_at';
/** Private REST adapter. Passwords go directly to Supabase Auth, never to
 * application tables, logs, browser storage, or returned profiles. */
export function createSupabaseAccountStore({url,secretKey,fetchImpl=globalThis.fetch}){
 const origin=new URL(url);
 if(origin.protocol!=='https:'||!origin.hostname.endsWith('.supabase.co')||origin.pathname!=='/'||!secretKey?.startsWith('sb_secret_'))throw Error('private Supabase configuration required');
 async function request(path,{method='GET',body,accessToken,prefer}={}){
  const response=await fetchImpl(new URL(path,origin),{method,cache:'no-store',headers:{apikey:secretKey,
   ...(body?{'Content-Type':'application/json'}:{}),...(accessToken?{Authorization:'Bearer '+accessToken}:{}),...(prefer?{Prefer:prefer}:{})},
   ...(body?{body:JSON.stringify(body)}:{})});
  const text=await response.text();let data;try{data=text?JSON.parse(text):null;}catch{throw error(503,'Respuesta de cuenta inválida.');}
  const sessionEndpoint=path.startsWith('/auth/v1/user')||path.startsWith('/auth/v1/logout')||path.includes('/token');
  if(!response.ok)throw error(response.status===401||sessionEndpoint&&[400,403,404,422].includes(response.status)?401:data?.code==='23505'?409:response.status>=500?503:response.status===429?429:400,
   path.startsWith('/auth/')?'Nombre o contraseña incorrectos.':data?.code==='23505'?'Ese nombre de médico ya está ocupado. Elegí otro.':'No se pudo guardar la cuenta.');
  return data;
 }
 const one=async(field,value)=>(await request('/rest/v1/atria_v5_accounts?'+new URLSearchParams({[field]:'eq.'+value,select:SELECT,limit:'1'})))[0]||null;
 const rpc=(name,body)=>request('/rest/v1/rpc/'+name,{method:'POST',body});
 return Object.freeze({request,rpc,
  byActor:id=>one('actor_id',id),byAuth:id=>one('auth_user_id',id),byUsername:username=>one('username',username),
  nameStatus:name=>rpc('atria_v5_name_status',{p_name:name}),
  resolveLogin:name=>rpc('atria_v5_resolve_login',{p_name:name}),
  guardRecovery:(actorId,sessionId,operation='inspect',roomId=null)=>rpc('atria_v5_guard_recovery',{
   p_actor_id:actorId,p_session_id:sessionId,p_operation:operation,p_room_id:roomId}),
  createIdentity:async(username,password)=>request('/auth/v1/admin/users',{method:'POST',body:{email:username+'@accounts.atria.invalid',password,email_confirm:true}}),
  removeIdentity:id=>request('/auth/v1/admin/users/'+encodeURIComponent(id),{method:'DELETE'}),
  passwordSession:(username,password)=>request('/auth/v1/token?grant_type=password',{method:'POST',body:{email:username+'@accounts.atria.invalid',password}}),
  async validateSession(tokens){
   let refreshedTokens=null;
   try{
   let claims;try{claims=JSON.parse(Buffer.from(tokens.access_token.split('.')[1],'base64url').toString());}catch{throw error(401,'Sesión inválida.');}
   // Decode only to schedule refresh; Auth verifies the resulting JWT.
   if(!Number.isFinite(claims.exp)||claims.exp*1000<Date.now()+30000){
    tokens=await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:tokens.refresh_token}});
    refreshedTokens=tokens;
    try{claims=JSON.parse(Buffer.from(tokens.access_token.split('.')[1],'base64url').toString());}catch{throw error(401,'Sesión inválida.');}
   }
   const user=await request('/auth/v1/user',{accessToken:tokens.access_token});
   if(!user?.id||claims.sub!==user.id||!claims.session_id||!await rpc('atria_v5_session_active',{p_auth_user_id:user.id,p_session_id:claims.session_id}))
    throw error(401,'La sesión venció. Iniciá sesión nuevamente.');
   return {userId:user.id,sessionId:claims.session_id,tokens};
   }catch(error){if(refreshedTokens)error.refreshedTokens=refreshedTokens;throw error;}
  },
  logout:tokens=>request('/auth/v1/logout?scope=local',{method:'POST',accessToken:tokens.access_token}),
  async insertAccount(row){return (await request('/rest/v1/atria_v5_accounts',{method:'POST',body:row,prefer:'return=representation'}))[0];},
  async updateAccount(id,body){return (await request('/rest/v1/atria_v5_accounts?auth_user_id=eq.'+encodeURIComponent(id),{method:'PATCH',body,prefer:'return=representation'}))[0];},
  award:(actorId,roomId=null)=>rpc('atria_v5_award_verified',{p_actor_id:actorId,p_room_id:roomId}),
  creditedRoomScores(roomId){
   const query=new URLSearchParams({room_id:'eq.'+roomId,kind:'eq.clinical.closure',
    select:'actor_id,patient_uid,xp_delta'});
   return request('/rest/v1/atria_v5_progress_receipts?'+query);
  },
  creditedGuardRewards(actorId,roomId){
   const query=new URLSearchParams({actor_id:'eq.'+actorId,room_id:'eq.'+roomId,
    kind:'eq.clinical.closure',select:'patient_uid,event_id,xp_delta,base_xp,reward_scope,reward_multiplier'});
   return request('/rest/v1/atria_v5_progress_receipts?'+query);
  },
  creditedGuardReceipts(actorId,roomId){
   const query=new URLSearchParams({actor_id:'eq.'+actorId,room_id:'eq.'+roomId,
    select:'patient_uid,event_id,kind,xp_delta,base_xp,reward_scope,reward_multiplier'});
   return request('/rest/v1/atria_v5_progress_receipts?'+query);
  }
 });
}
// Room metadata and guest acceptance slots must share the same durable
// backing store across serverless instances. Authorization remains in the
// existing social server: this private adapter never exposes raw room keys.
const roomIdPattern='[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const durableKey=new RegExp('^(?:qa-v1:(?:user|friends|requests|outgoing|invites):qa_[0-9a-f]{30}|qa-v1:room:'+roomIdPattern+
 '|atria-v5:room-member:'+roomIdPattern+':qa_[0-9a-f]{30})$');
export function createPersistentSocialStorage({backend,cache}){
 const table='/rest/v1/atria_v5_social';
 const read=async key=>(await backend.request(table+'?'+new URLSearchParams({key:'eq.'+key,select:'value',limit:'1'})))[0];
 const put=(key,value,prefer)=>backend.request(table,{method:'POST',body:{key,value,updated_at:new Date().toISOString()},prefer});
 async function setIfAbsent(key,value){
  if(!durableKey.test(key))throw TypeError('invalid durable social key');
  const inserted=await put(key,value,'resolution=ignore-duplicates,return=representation');
  return inserted.length>0;
 }
 // Batch only canonical private keys. No cross-request caching of durable
 // membership or authorization records. Missing rows follow the same
 // insert-if-absent recovery path as individual reads.
 async function recoverMissing(key){
  const old=await cache.get(key);
  if(old==null||await setIfAbsent(key,old))return old;
  return (await read(key))?.value;
 }
 async function getMany(keys){
  if(!Array.isArray(keys)||keys.length>32||keys.some(k=>typeof k!=='string'))throw TypeError('invalid social batch');
  const unique=[...new Set(keys)],durable=unique.filter(k=>durableKey.test(k)),values=new Map();
  if(durable.length){
   const rows=await backend.request(table+'?'+new URLSearchParams({key:'in.('+durable.join(',')+')',select:'key,value'}));
   if(!Array.isArray(rows)||rows.some(row=>!durable.includes(row?.key)||!Object.hasOwn(row,'value')))
    throw Error('invalid durable social batch response');
   for(const row of rows)values.set(row.key,row.value);
  }
  await Promise.all(unique.filter(key=>!values.has(key)).map(async key=>{
   values.set(key,durableKey.test(key)?await recoverMissing(key):await cache.get(key));
  }));
  return keys.map(key=>values.get(key));
 }
 return Object.freeze({getMany,
  async get(key){if(!durableKey.test(key))return cache.get(key);
   const row=await read(key);
   if(row)return row.value;
   return recoverMissing(key);
  },
  async set(key,value,options){if(!durableKey.test(key))return cache.set(key,value,options);
   await put(key,value,'resolution=merge-duplicates');
  },
  setIfAbsent,
  async delete(key){if(!durableKey.test(key))return cache.delete(key);
   await backend.request(table+'?key=eq.'+encodeURIComponent(key),{method:'DELETE'});
   await cache.delete(key);
  }
 });
}

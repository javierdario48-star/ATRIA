// Isolated synthetic PostgREST/Auth boundary for the actual production
// account and social adapters. Records only byte counts, never secrets or
// individual requests. No internet and no claims of real provider billing.
import {createSupabaseAccountStore,createPersistentSocialStorage} from '../../src/v5/server/supabase-account-store.js';
export function createAccountWireFixture({model,rows,sessions,cache}){
 const durable=new Map(),stats={calls:0,requestBytes:0,responseBytes:0,byPath:{}};
 const count=(path,body,raw)=>{
  const s=stats.byPath[path]??={calls:0,requestBytes:0,responseBytes:0};
  const a=Buffer.byteLength(body||''),b=Buffer.byteLength(raw);
  s.calls++;s.requestBytes+=a;s.responseBytes+=b;stats.calls++;stats.requestBytes+=a;stats.responseBytes+=b;
 };
 const eq=(u,k)=>{const v=u.searchParams.get(k);return v?.startsWith('eq.')?v.slice(3):null;};
 const project=(row,fields)=>Object.fromEntries((fields||Object.keys(row).join(',')).split(',').filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]));
 const username=email=>String(email).replace(/@accounts\.atria\.invalid$/,'');
 const deny=()=>Object.assign(Error('synthetic unauthorized'),{status:401});
 async function fetchImpl(url,opts){
  const path=url.pathname,method=opts.method||'GET',body=opts.body?JSON.parse(opts.body):{};
  let result,status=200;
  try{
   if(path==='/auth/v1/admin/users'&&method==='POST')result=await model.createIdentity(username(body.email),body.password);
   else if(path==='/auth/v1/token'&&url.searchParams.get('grant_type')==='password')result=await model.passwordSession(username(body.email),body.password);
   else if(path==='/auth/v1/user'&&method==='GET'){
    const s=sessions.get(String(opts.headers.Authorization||'').replace(/^Bearer /,''));if(!s)throw deny();
    const a=rows.get(s.userId);if(!a)throw deny();
    result={id:s.userId,aud:'authenticated',role:'authenticated',email:a.username+'@accounts.atria.invalid',app_metadata:{provider:'email',providers:['email']},user_metadata:{},created_at:a.created_at};
   }else if(path==='/auth/v1/logout'&&method==='POST'){
    await model.logout({access_token:String(opts.headers.Authorization||'').replace(/^Bearer /,'')});result=null;
   }else if(path==='/rest/v1/atria_v5_accounts'){
    if(method==='GET'){
     const row=[...rows.values()].find(r=>['actor_id','auth_user_id','username'].some(k=>eq(url,k)!==null&&r[k]===eq(url,k)));
     result=row?[project(row,url.searchParams.get('select'))]:[];
    }else if(method==='POST')result=[await model.insertAccount(body)];
    else if(method==='PATCH')result=[await model.updateAccount(eq(url,'auth_user_id'),body)];
    else throw Error('unsupported account method');
   }else if(path==='/rest/v1/atria_v5_progress_receipts'&&method==='GET')result=[];
   else if(path==='/rest/v1/atria_v5_social'){
    const key=eq(url,'key'),filter=url.searchParams.get('key');
    if(method==='GET'){
     const keys=key!==null?[key]:filter?.startsWith('in.(')&&filter.endsWith(')')?filter.slice(4,-1).split(','):null;
     if(!keys)throw Error('unbounded social query');
     result=keys.filter(k=>durable.has(k)).map(k=>project({key:k,value:durable.get(k)},url.searchParams.get('select')));
    }else if(method==='POST'){
     const prefer=String(opts.headers.Prefer||'');
     if(prefer.includes('ignore-duplicates')&&durable.has(body.key))result=[];
     else{durable.set(body.key,structuredClone(body.value));result=prefer.includes('return=representation')?[body]:null;}
    }else if(method==='DELETE'&&key!==null){durable.delete(key);result=null;}
    else throw Error('unsupported social operation');
   }else if(path.startsWith('/rest/v1/rpc/')){
    switch(path.slice('/rest/v1/rpc/'.length)){
     case 'atria_v5_name_status':result=await model.nameStatus(body.p_name);break;
     case 'atria_v5_resolve_login':result=await model.resolveLogin(body.p_name);break;
     case 'atria_v5_session_active':result=[...sessions.values()].some(s=>s.userId===body.p_auth_user_id&&s.sessionId===body.p_session_id);break;
     case 'atria_v5_award_verified':result=await model.award(body.p_actor_id,body.p_room_id);break;
     case 'atria_v5_guard_recovery':result=await model.guardRecovery(body.p_actor_id,body.p_session_id,body.p_operation,body.p_room_id);break;
     default:result=await model.rpc(path.slice('/rest/v1/rpc/'.length),body);
    }
   }else throw Error('unsupported synthetic private endpoint');
  }catch(e){status=e.status||503;result={code:e.status===409?'23505':'synthetic-error'};}
  const raw=result===null?'':JSON.stringify(result);
  count(path,opts.body,raw);return {ok:status>=200&&status<300,status,text:async()=>raw};
 }
 const backend=createSupabaseAccountStore({url:'https://isolated.supabase.co',secretKey:'sb_secret_synthetic_only',fetchImpl});
 return {backend:{...backend},storage:{...createPersistentSocialStorage({backend,cache})},fetch:fetchImpl,stats:()=>structuredClone(stats)};
}

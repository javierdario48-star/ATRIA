import {guardBridgeConfigured,signGuardBridge} from './guard-bridge.js';
const methods=new Set(['GET','POST','PUT','PATCH','DELETE']);
export function socialBridgeRequest({method,path,query={},headers={},body={}}){
 const clean=String(path||'').replace(/^\/?(?:api\/)?/,'');
 if(!methods.has(method)||!/^[-a-zA-Z0-9_/]{1,200}$/.test(clean)||
  ['clinical','guard-bridge','health'].includes(clean)||clean.startsWith('guard-socket'))throw Error('invalid social bridge route');
 const cookie=String(headers.cookie||headers.Cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-atria_v5='))||'';
 const authorization=String(headers.authorization||headers.Authorization||'');
 return {method,path:'/api/'+clean,query:Object.fromEntries(Object.entries(query).filter(([k])=>k!=='route')),
  headers:{...(cookie?{cookie}:{}),...(authorization?{authorization}:{}),
   'x-forwarded-for':String(headers['x-vercel-forwarded-for']||headers['x-forwarded-for']||'').slice(0,160)},body};
}
export function createSocialBridge({url,secret,origin,fetchImpl=fetch}){
 try{if(!guardBridgeConfigured({url,secret})||new URL(origin).origin!==origin)return null;}catch{return null;}
 return async input=>{
  const response=await fetchImpl(signGuardBridge({url:new URL('/api/guard-bridge',url).href,secret,origin,
   body:{operation:'social',request:socialBridgeRequest(input)}}));
  return {status:response.status,body:await response.json(),cookies:response.headers.getSetCookie()};
 };
}

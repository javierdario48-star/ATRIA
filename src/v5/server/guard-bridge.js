import {createHmac,createHash,randomUUID,timingSafeEqual} from 'node:crypto';
const validSecret=secret=>typeof secret==='string'&&secret.length>=32;
const signature=(secret,parts)=>createHmac('sha256',secret).update(parts.join('\n')).digest('hex');
const digest=raw=>createHash('sha256').update(raw).digest('hex');
export function guardBridgeConfigured({url,secret}){
 try{const u=new URL(url);return validSecret(secret)&&u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname==='/';}catch{return false;}
}
export function signGuardBridge({url,secret,origin,body,now=Date.now(),nonce=randomUUID()}){
 if(!guardBridgeConfigured({url:new URL(url).origin,secret})||new URL(url).pathname!=='/api/guard-bridge')throw Error('secure guard bridge required');
 const target=new URL(url),raw=JSON.stringify(body),time=String(now);
 const signed=signature(secret,['POST',target.origin,target.pathname,origin,time,nonce,digest(raw)]);
 return new Request(target,{method:'POST',headers:{'Content-Type':'application/json','x-atria-bridge-origin':origin,
  'x-atria-bridge-time':time,'x-atria-bridge-nonce':nonce,'x-atria-bridge-signature':signed},body:raw});
}
export async function verifyGuardBridge(request,{secret,origins,now=Date.now()}){
 if(!validSecret(secret)||request.method!=='POST')throw Error('invalid guard bridge');
 const url=new URL(request.url),origin=request.headers.get('x-atria-bridge-origin'),time=request.headers.get('x-atria-bridge-time'),nonce=request.headers.get('x-atria-bridge-nonce'),signed=request.headers.get('x-atria-bridge-signature');
 if(url.pathname!=='/api/guard-bridge'||!origins.includes(origin)||!/^\d{13}$/.test(time||'')||Math.abs(now-Number(time))>15000||
  !/^[a-zA-Z0-9_-]{16,100}$/.test(nonce||'')||!/^[a-f0-9]{64}$/.test(signed||''))throw Error('invalid guard bridge');
 const raw=await request.text();if(Buffer.byteLength(raw)>20000)throw Error('guard bridge request too large');
 const expected=signature(secret,['POST',url.origin,url.pathname,origin,time,nonce,digest(raw)]);
 if(!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(signed,'hex')))throw Error('invalid guard bridge signature');
 const body=JSON.parse(raw);if(!body||typeof body!=='object'||Array.isArray(body))throw Error('invalid guard bridge body');
 return {body,origin,nonce,expires:now+30000};
}
export async function forwardGuardBridge({url,secret,origin,identity,body,fetchImpl=fetch}){
 const response=await fetchImpl(signGuardBridge({url:new URL('/api/guard-bridge',url).href,secret,origin,
  body:{identity:{actorId:identity.actorId,sessionId:identity.sessionId},body}}));
 return {status:response.status,body:await response.json()};
}

import {signGuardBridge,guardBridgeConfigured} from './guard-bridge.js';
export function createGuardControlBridge({url,secret,origin,fetchImpl=fetch}){
 try{if(!guardBridgeConfigured({url,secret})||new URL(origin).origin!==origin||!origin.startsWith('https://'))return null;}catch{return null;}
 return async ({phase,identity,operation,roomId,token=null})=>{
  const response=await fetchImpl(signGuardBridge({url:new URL('/api/guard-bridge',url).href,secret,origin,
   body:{operation:'control',roomId,phase,control:operation,token,identity:{actorId:identity.actorId,sessionId:identity.sessionId}}}));
  const value=await response.json();if(!response.ok)throw Object.assign(Error('No se pudo verificar el control de la guardia.'),{status:503});return value.token??null;
 };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {createSocialBridge,socialBridgeRequest} from './social-bridge.js';
import {verifyGuardBridge} from './guard-bridge.js';
test('the shared social bridge forwards only the medical session and uses the existing signed origin boundary',async()=>{
 const secret='synthetic-social-bridge-secret-0123456789';let forwarded;
 const bridge=createSocialBridge({url:'https://authority.test',secret,origin:'https://game.test',fetchImpl:async request=>{
  forwarded=await verifyGuardBridge(request,{secret,origins:['https://game.test']});
  return new Response(JSON.stringify({ok:true}),{headers:{'Set-Cookie':'__Host-atria_v5=renewed; Secure; HttpOnly; Path=/'}});
 }});
 const result=await bridge({method:'POST',path:'lobby/socket',headers:{cookie:'_vercel_jwt=private-preview; __Host-atria_v5=medical; atria_beta=private-gate',authorization:'Bearer synthetic'},body:{pageEpoch:123},query:{route:'lobby/socket'}});
 assert.equal(result.status,200);assert.equal(forwarded.body.operation,'social');
 assert.equal(forwarded.body.request.headers.cookie,'__Host-atria_v5=medical');
 assert.deepEqual(forwarded.body.request.query,{});assert.equal(result.cookies.length,1);
 for(const path of ['clinical','guard-bridge','../account/login','guard-socket/R'])assert.throws(()=>socialBridgeRequest({method:'POST',path}));
 assert.equal(createSocialBridge({url:'http://authority.test',secret,origin:'https://game.test'}),null);
});

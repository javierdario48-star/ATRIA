import test from 'node:test';
import assert from 'node:assert/strict';
import {signGuardBridge,verifyGuardBridge,guardBridgeConfigured} from './guard-bridge.js';
const secret='synthetic_bridge_secret_for_test_0123456789',origin='https://preview.example',url='https://guard.example/api/guard-bridge',now=1797290000000;
test('bridge binds body, origin, room request, audience and expiry to a server-only signature',async()=>{
 const request=signGuardBridge({url,secret,origin,now,body:{identity:{actorId:'a',sessionId:'s'},body:{action:'sync',roomId:'R'}}});
 const verify=r=>verifyGuardBridge(r,{secret,origins:[origin],now});
 assert.equal((await verify(request.clone())).body.body.roomId,'R');
 await assert.rejects(verify(new Request(request,{body:'{"identity":{"actorId":"intruder"}}'})));
 await assert.rejects(verify(new Request('https://other.example/api/guard-bridge',{method:'POST',headers:request.headers,body:await request.clone().text()})));
 await assert.rejects(verifyGuardBridge(request.clone(),{secret,origins:['https://evil.example'],now}));
 await assert.rejects(verifyGuardBridge(request.clone(),{secret,origins:[origin],now:now+16000}));
 assert.equal(guardBridgeConfigured({url:'http://guard.example',secret}),false);assert.equal(guardBridgeConfigured({url:'https://guard.example',secret:'short'}),false);
});

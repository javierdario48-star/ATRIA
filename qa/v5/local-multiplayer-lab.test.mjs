import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {labOptions,validateLabHost} from './local-multiplayer-lab.mjs';
import {browserHarness} from './browser-harness.mjs';
const interfaces={wifi:[{family:'IPv4',internal:false,address:'192.168.1.20'}]};
test('LAN requires explicit private assigned address and consent',()=>{
 assert.equal(labOptions([],interfaces).listenHost,'127.0.0.1');
 assert.throws(()=>labOptions(['--host','192.168.1.20'],interfaces),/allow-lan/);
 assert.equal(labOptions(['--host','192.168.1.20','--allow-lan','--latency','150'],interfaces).apiLatency,150);
 for(const host of ['0.0.0.0','::','8.8.8.8','192.168.1.21','localhost'])assert.throws(()=>validateLabHost(host,interfaces));
 assert.throws(()=>labOptions(['--port','80'],interfaces));
 assert.throws(()=>labOptions(['--latency','2001'],interfaces));
});
test('manual harness serves the built game and native durable API without launching Chromium',async()=>{
 const lab=await browserHarness({launchBrowser:false,durable:true});
 try{
  assert.equal(lab.browser,null);assert.equal(lab.newBrowser,undefined);
  const page=await fetch(lab.url+'/');assert.equal(page.status,200);
  assert.match(await page.text(),/ATRIA/i);
  const request=body=>fetch(lab.url+'/api/clinical',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const denied=await request({action:'capability'});assert.equal(denied.status,401);
  const capability=await request({action:'capability',clientKey:randomUUID()});
  assert.equal(capability.status,200);
  const value=await capability.json();
  assert.equal(value.durable,true);assert.equal(value.clinicalEnabled,true);assert.equal(value.kind,'qa-sqlite-cas');
 }finally{await lab.close();}
});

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


test('manual V2 lab is isolated from the normal server catalog and disallows real accounts',async()=>{
 assert.equal(labOptions([],interfaces).localV2,true);assert.equal(labOptions(['--legacy-v1'],interfaces).localV2,false);
 await assert.rejects(browserHarness({launchBrowser:false,localV2:true}),/temporary durable store/);
 const lab=await browserHarness({launchBrowser:false,durable:true,localV2:true});
 try{
  const result=await fetch(lab.url+'/__qa/v2-cases.json');assert.equal(result.status,200);
  const cases=await result.json();assert.deepEqual(cases.map(c=>c.id).sort(),['CARD-08','NEUR-01','RESP-01','VARIX-001']);
  assert(cases.every(c=>c.clinicalRevision==='v2-candidate'&&c.clinicalGraph));
  assert.match(await(await fetch(lab.url+'/src/v5/app/main.js')).text(),/v2-lan-qa/);
  assert.deepEqual(await(await fetch(lab.url+'/api/account/session')).json(),{account:null,enabled:false});
 }finally{await lab.close();}
 const normal=await browserHarness({launchBrowser:false,durable:true});
 try{assert.equal((await fetch(normal.url+'/__qa/v2-cases.json')).status,404);}finally{await normal.close();}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadContent} from '../content/load.js';
import {createServerClinicalContent} from './content.js';
import {R10U_PILOT_RELEASE,R10U_STAGING_RELEASE,R10U_ROLLBACK_RELEASE} from '../content/clinical-release.js';
import {previousClinicalContents} from '../content/clinical-content.js';
import {createGuardRuntime,clinicalContentHash} from '../clinical/guard-runtime.js';

const clinicalContent=createServerClinicalContent({release:'certified'});
const options={release:R10U_PILOT_RELEASE};
const members=[{id:'a',name:'A'},{id:'b',name:'B'}];
test('R10U: real browser loader and server composition agree on the isolated pilot and all 55 identities',async()=>{
 const oldFetch=globalThis.fetch;
 try{
  // Node-only fixture for browser static JSON transport, not a runtime interception.
  globalThis.fetch=async url=>new Response(await readFile(url),{headers:{'Content-Type':'application/json'}});
  const browser=await loadContent(new URL('../content/',import.meta.url),undefined,options);
  const server=createServerClinicalContent(options);
  for(const key of ['map','beds','cases','therapies','defaultDoses'])assert.deepEqual(browser[key],server[key],key);
  assert.equal(server.cases.length,55);
  assert.equal(new Set(server.cases.map(c=>c.id)).size,55);
  assert.deepEqual(server.cases.filter(c=>c.clinicalRevision==='v2-candidate').map(c=>c.id),['RESP-01']);
  assert.equal(clinicalContent.cases.some(c=>c.clinicalRevision==='v2-candidate'),false);
  assert.deepEqual(server.cases.filter(c=>c.id!=='RESP-01'),clinicalContent.cases.filter(c=>c.id!=='RESP-01'));
  assert.throws(()=>createServerClinicalContent({release:'unknown'}),/Unknown clinical release/);
 }finally{globalThis.fetch=oldFetch;}
});
test('R10U: new shared pilot recovers an exact old guard without changing V1 or new guard identity',async()=>{
 const pilot=createServerClinicalContent(options);
 const baseHash=await clinicalContentHash(clinicalContent);
 assert.equal(await clinicalContentHash(previousClinicalContents(pilot)[0]),baseHash);
 const setup={roomId:'r10u-recovery',caseId:'RESP-01',members,hostId:'a',mode:'coop',nowMs:100000};
 const old=await createGuardRuntime({...setup,content:clinicalContent});
 let saved;
 try{saved=await old.checkpoint();}finally{old.dispose();}
 const recovered=await createGuardRuntime({...setup,content:pilot,checkpoint:saved});
 try{assert.equal((await recovered.checkpoint()).contentHash,baseHash);assert.equal(recovered.view('a').clinical.patient.uid,setup.roomId+':patient');}finally{recovered.dispose();}
 const fresh=await createGuardRuntime({...setup,roomId:'r10u-new',content:pilot});
 try{const checkpoint=await fresh.checkpoint();assert.notEqual(checkpoint.contentHash,baseHash);assert.equal(checkpoint.contentHash,await clinicalContentHash(pilot));assert.equal(fresh.view('a').clinical.patient.caseId,'RESP-01');}finally{fresh.dispose();}
});

test('R10U rollback admits certified cases and recovers an exact staged guard',async()=>{
 const staging=createServerClinicalContent({release:R10U_STAGING_RELEASE}),rollback=createServerClinicalContent({release:R10U_ROLLBACK_RELEASE});
 assert.equal(await clinicalContentHash(rollback),await clinicalContentHash(clinicalContent));
 assert.equal(rollback.cases.filter(c=>c.clinicalRevision==='v2-candidate').length,0);
 const setup={roomId:'r10u-rollback-check',caseId:'RESP-01',members,hostId:'a',mode:'coop',nowMs:100000};
 const original=await createGuardRuntime({...setup,content:staging});
 let checkpoint;try{checkpoint=await original.checkpoint();}finally{original.dispose();}
 const recovered=await createGuardRuntime({...setup,content:rollback,checkpoint});
 try{assert.equal((await recovered.checkpoint()).contentHash,checkpoint.contentHash);assert.equal(recovered.view('a').clinical.patient.uid,setup.roomId+':patient');}finally{recovered.dispose();}
});

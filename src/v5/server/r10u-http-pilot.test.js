import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createSqliteGuardStore} from '../../../qa/v5/sqlite-guard-store.mjs';
import {createDurableGuardAuthority} from './durable-guard-authority.js';
import {createClinicalHttp,clinicalActorId} from './clinical-http.js';
import {createServerClinicalContent} from './content.js';
import {R10U_PILOT_RELEASE} from '../content/clinical-release.js';
import {createWorld} from '../app/world.js';

const content=createServerClinicalContent({release:R10U_PILOT_RELEASE});
for(const n of [2,3,4])test('R10U local HTTP / CAS with '+n+' independent cooperative credentials',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atria-r10u-http-')),file=path.join(dir,'guard.sqlite');
 let store=createSqliteGuardStore(file),now=1700000000000,route;
 const keys=Array.from({length:n},(_,i)=>String(i+1).repeat(64)),ids=keys.map(clinicalActorId),roomId='r10u-team-'+n;
 const rooms=new Map([[roomId,{id:roomId,mode:'coop',allAccepted:true,hostUserId:ids[0],members:ids.map((id,i)=>({userId:id,name:'Doctor '+i}))}]]);
 const restart=()=>route=createClinicalHttp({enabled:true,authority:createDurableGuardAuthority({store,content,now:()=>now}),
  verifiedRoom:async(_,id)=>rooms.get(id)||null,probe:async()=>({durable:true,kind:'isolated-sqlite-cas'})});
 restart();
 const server=createServer(async(req,res)=>{
  try{let data='';for await(const chunk of req)data+=chunk;
   const result=await route({method:req.method,headers:req.headers,body:JSON.parse(data)});
   res.writeHead(result.status,{'Content-Type':'application/json'});res.end(JSON.stringify(result.body));
  }catch(error){res.writeHead(500);res.end(JSON.stringify({error:String(error)}));}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const call=async(key,action,extra={})=>{
  const r=await fetch(base+'/api/clinical',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({clientKey:key,action,roomId,...extra})});
  return {status:r.status,body:await r.json()};
 };
 try{
  assert.equal((await call(keys[1],'start',{caseId:'RESP-01'})).status,403);
  const created=await call(keys[0],'start',{caseId:'RESP-01'});assert.equal(created.status,200);
  const uid=created.body.clinical.patient.uid;
  const record=(await store.read(roomId)).value.runtime.world.state.patients[0];
  const world=createWorld(content,{id:ids[0],name:'Host'});
  const target=world.navigation.center(...record.approach);
  for(const key of keys)assert.equal((await call(key,'sync',{motion:[target.x,target.y],motionSequence:1})).status,200);
  now+=20000;assert.equal((await call(keys[0],'sync')).status,200);
  for(const key of keys)assert.equal((await call(key,'sync',{claim:uid})).status,200);
  const commands=keys.map((key,i)=>({id:'study-'+i,text:'/estudio hemograma',targetPatientUid:uid}));
  const concurrent=await Promise.all(keys.map((key,i)=>call(key,'sync',{commands:[commands[i]]})));
  assert(concurrent.some(x=>x.status===200));
  assert(concurrent.every(x=>[200,409].includes(x.status)));
  for(let i=0;i<n;i++){
   const ack=await call(keys[i],'sync',{commands:[commands[i]]});
   assert.equal(ack.status,200);
   assert.equal(ack.body.acknowledgements[0].clinical[0].status,'pending');
  }
  const pending=(await call(keys[0],'observe')).body.clinical.patient;
  assert.equal(pending.orders.length,1,'concurrent doctors share one pending native acquisition');
  assert.equal(pending.orders[0].id,'g_resp01_cbc');
  store.close();store=createSqliteGuardStore(file);restart();
  now+=15000;assert.equal((await call(keys[0],'sync')).status,200);
  for(let i=0;i<n;i++){
   const same=await call(keys[i],'sync',{commands:[commands[i]],xp:999999});
   assert.equal(same.status,200);
   const p=same.body.clinical.patient;
   assert.equal(p.uid,uid);assert.equal(p.orders.length,1);
   assert.equal(p.orders[0].status,'done');assert.match(p.orders[0].result,/12.800/);
   assert.equal(same.body.clinical.progress.xp,0);
  }
  assert.equal((await call('x'.repeat(64),'observe')).status,403);
  assert.equal((await call(keys[0],'sync',{expectedActorId:ids[1]})).status,409);
  const foreignKeys=['y'.repeat(64),'z'.repeat(64)],foreignIds=foreignKeys.map(clinicalActorId),foreignRoom=roomId+'-foreign';
  rooms.set(foreignRoom,{id:foreignRoom,mode:'coop',allAccepted:true,hostUserId:foreignIds[0],members:foreignIds.map(id=>({userId:id,name:id}))});
  assert.equal((await call(foreignKeys[0],'start',{roomId:foreignRoom,caseId:'RESP-01'})).status,200);
  assert.equal((await call(keys[0],'observe',{roomId:foreignRoom})).status,403);
  assert.equal((await call(foreignKeys[0],'observe')).status,403);
  console.log('R10U_HTTP_CAS '+JSON.stringify({players:n,concurrentStatus:concurrent.map(x=>x.status),nativeOrders:1,recovered:true,isolated:true}));
 }finally{
  await new Promise(resolve=>server.close(resolve));store.close();fs.rmSync(dir,{recursive:true,force:true});
 }
});

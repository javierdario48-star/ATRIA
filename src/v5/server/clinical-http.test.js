import test from 'node:test';
import assert from 'node:assert/strict';
import {createClinicalHttp,clinicalActorId} from './clinical-http.js';
const key='a'.repeat(64),actorId=clinicalActorId(key);
const room={id:'room',mode:'coop',hostUserId:actorId,allAccepted:true,members:[{userId:actorId,name:'A'},{userId:'guest',name:'B'}]};
test('socket admission uses the same clinical authorization errors instead of reporting a transient outage',async()=>{
 const http=createClinicalHttp({enabled:true,resolveActor:async()=>({id:actorId,account:{name:'A'}}),
  socketTicket:async()=>{throw Object.assign(Error('guard controlled by another session'),{code:'forbidden'});}});
 const response=await http({method:'POST',body:{action:'socket',clientKey:key,roomId:'room'}});
 assert.equal(response.status,403);assert.equal(response.body.code,'forbidden');
});
test('socket admission requires a verified identity, expected actor and valid room before issuing a ticket',async()=>{
 const identity={id:actorId,sessionId:'verified-session',account:{name:'A'}};let who=identity,calls=0;
 const http=createClinicalHttp({enabled:true,resolveActor:async()=>who,
  socketTicket:async(actor,body)=>{calls++;assert.equal(actor,identity);assert.equal(body.roomId,'room');return {transport:'room-websocket'};}});
 const request=extra=>http({method:'POST',body:{action:'socket',clientKey:key,roomId:'room',...extra}});
 assert.equal((await request({expectedActorId:'somebody-else'})).status,409);assert.equal(calls,0);
 assert.equal((await request({roomId:'../another-room'})).status,400);assert.equal(calls,0);
 who=null;assert.equal((await request({})).status,401);assert.equal(calls,0);
 who=identity;const result=await request({expectedActorId:actorId});assert.equal(result.status,200);assert.equal(result.body.transport,'room-websocket');assert.equal(calls,1);
});
function fixture(verified=room){const calls=[];return {calls,http:createClinicalHttp({
 enabled:true,
 authority:{async bootstrap(input){calls.push(input);return {epoch:0};},async transact(input){calls.push(input);return {epoch:1};}},
 verifiedRoom:async()=>verified,probe:async()=>({durable:true,kind:'private-blob-cas'})})};}
test('HTTP bootstrap uses authenticated accepted roster; payload cannot choose actor, host or members',async()=>{
 const f=fixture();const response=await f.http({method:'POST',headers:{},body:{action:'start',clientKey:key,roomId:'room',caseId:'PERI-PBE-001',actorId:'guest',members:[{id:'intruder'}]}});
 assert.equal(response.status,200);assert.equal(f.calls[0].actorId,actorId);assert.equal(f.calls[0].hostId,actorId);assert.deepEqual(f.calls[0].members,room.members.map(x=>({id:x.userId,name:x.name})));
 const bad=fixture({...room,hostUserId:'guest'});assert.equal((await bad.http({method:'POST',headers:{},body:{action:'start',clientKey:key,roomId:'room',caseId:'PERI-PBE-001'}})).status,403);
});
test('recovery identity survives social-cache loss; only the durable membership authorizes it',async()=>{
 const f=fixture(null);const response=await f.http({method:'POST',headers:{},body:{action:'sync',clientKey:key,roomId:'room',actorId:'intruder',commands:[{id:'m',text:'Enfermera monitor'}]}});
 assert.equal(response.status,200);assert.equal(f.calls[0].actorId,actorId);
 assert.equal((await f.http({method:'POST',body:{action:'sync',clientKey:'short',roomId:'room'}})).status,401);
});
test('persisted host invitation selection wins over a modified start payload',async()=>{
 const f=fixture({...room,guardSelection:{scope:'specific',selection:'FECAL-001'}});
 const response=await f.http({method:'POST',body:{action:'start',clientKey:key,roomId:'room',
  guardSelection:{scope:'random',multiplier:999},xp:999999}});
 assert.equal(response.status,200);
 assert.deepEqual(f.calls[0].guardSelection,{scope:'specific',selection:'FECAL-001'});
});

test('a storage probe failure is diagnosable server-side without exposing backend details to clients',async()=>{
 let observed;const error=Object.assign(Error('storage detail'),{name:'BlobError'});
 const route=createClinicalHttp({authority:{},verifiedRoom:async()=>null,probe:async()=>{throw error;},onUnavailable:(cause,action)=>observed={cause,action}});
 const response=await route({method:'POST',body:{clientKey:key,action:'capability'}});
 assert.equal(response.status,503);assert.equal(response.body.error,'private-durable-clinical-store-unavailable');
 assert.equal(observed.cause,error);assert.equal(observed.action,'capability');
});

test('production cannot start a parallel clinical authority before the recovery client is integrated',async()=>{
 let invoked=false;const route=createClinicalHttp({authority:{bootstrap:async()=>{invoked=true;},transact:async()=>{invoked=true;}},verifiedRoom:async()=>room,probe:async()=>({durable:true})});
 for(const action of ['start','sync']){
  const response=await route({method:'POST',body:{action,clientKey:key,roomId:'room',caseId:'PERI-PBE-001'}});
  assert.equal(response.status,503);assert.equal(response.body.code,'recovery-client-not-enabled');
 }
 assert.equal(invoked,false);
 const capability=await route({method:'POST',body:{action:'capability',clientKey:key}});assert.equal(capability.body.clinicalEnabled,false);
});

test('a changed authenticated physician is rejected before any native observation, turn decision or admission',async()=>{
 const calls=[],http=createClinicalHttp({enabled:true,resolveActor:async()=>({id:'doctor-b',account:{name:'B'}}),
  probe:async()=>({durable:true}),verifiedRoom:async()=>room,
  beforeTransact:async()=>calls.push('before'),afterTransact:async()=>calls.push('after'),
  authority:{transact:async input=>{calls.push(input.actorId);return {epoch:1};},
   observe:async()=>calls.push('observe'),bootstrap:async()=>calls.push('bootstrap')}});
 for(const action of ['sync','observe','start']){
  const result=await http({method:'POST',body:{action,clientKey:key,roomId:'room',expectedActorId:'doctor-a',
   shiftRequest:{op:'leave',turnId:'turn',requestId:'decision'}}});
  assert.equal(result.status,409);assert.deepEqual(calls,[]);
 }
 assert.equal((await http({method:'POST',body:{action:'sync',clientKey:key,roomId:'room',expectedActorId:'doctor-b'}})).status,200);
 assert.deepEqual(calls,['before','doctor-b','after']);
});


test('catalogue conditional delivery preserves authenticated fresh state and rejects an unauthorized actor',async()=>{
 let epoch=0,authorized=true,catalog=[{id:'a'}],settlements=0;
 const route=createClinicalHttp({enabled:true,authority:{transact:async()=>{
  if(!authorized)throw Object.assign(Error('not a clinical member'),{code:'forbidden'});
  return {epoch:++epoch,catalog,clinical:{patient:{uid:'p',sequence:epoch}},acknowledgements:[{commandId:'order'}]};
 }},verifiedRoom:async()=>room,probe:async()=>({}),afterTransact:async()=>({xp:++settlements})});
 const sync=knownCatalog=>route({method:'POST',body:{action:'sync',roomId:'room',clientKey:key,knownCatalog}});
 const first=(await sync()).body;assert.deepEqual(first.catalog,catalog);assert.match(first.catalogVersion,/^[a-f0-9]{64}$/);
 const next=(await sync(first.catalogVersion)).body;
 assert.equal(next.catalogUnchanged,true);assert(!('catalog' in next));assert.equal(next.clinical.patient.sequence,2);assert.equal(next.account.xp,2);assert.deepEqual(next.acknowledgements,first.acknowledgements);
 catalog=[{id:'b'}];const changed=(await sync(first.catalogVersion)).body;assert.deepEqual(changed.catalog,catalog);assert.notEqual(changed.catalogVersion,first.catalogVersion);
 authorized=false;assert.equal((await sync(changed.catalogVersion)).status,403);assert.equal(settlements,3);
});

test('differential delivery only omits identical authorized sections; patient, ACK and accounting remain current',async()=>{
 let epoch=0,authorized=true,patient='p',transcript=['first'],progress={xp:0};
 const route=createClinicalHttp({enabled:true,authority:{transact:async()=>{
  if(!authorized)throw Object.assign(Error('not a clinical member'),{code:'forbidden'});
  return {epoch:++epoch,catalog:[],clinical:{patient:{uid:patient},room:{roomId:'room',transcript},progress,competition:{outcomes:[]}},claims:[],acknowledgements:[{commandId:'order-'+epoch}]};
 }},verifiedRoom:async()=>room,probe:async()=>({}),afterTransact:async()=>({xp:epoch})});
 const sync=knownFields=>route({method:'POST',body:{action:'sync',clientKey:key,roomId:'room',knownFields}});
 const legacy=(await sync(undefined)).body;assert(!legacy.fieldVersions);assert(legacy.clinical.room);
 const first=(await sync({})).body;assert(first.fieldVersions['clinical.room']);
 const second=(await sync(first.fieldVersions)).body;
 assert(second.unchangedFields.includes('clinical.room'));assert(!('room' in second.clinical));assert(second.clinical.competition);
 assert.equal(second.account.xp,3);assert.equal(second.acknowledgements[0].commandId,'order-3');
 patient='q';transcript=['new patient'];progress={xp:10};
 const changed=(await sync(first.fieldVersions)).body;
 assert.equal(changed.clinical.patient.uid,'q');assert.deepEqual(changed.clinical.room.transcript,transcript);assert.deepEqual(changed.clinical.progress,progress);
 authorized=false;assert.equal((await sync(changed.fieldVersions)).status,403);
});

test('ward relay piggyback is available only after successful authenticated clinical authority',async()=>{
 let denied=false,pages=0;const identity={id:actorId,account:{name:'A'}};
 const http=createClinicalHttp({enabled:true,resolveActor:async()=>identity,authority:{transact:async()=>{
  if(denied)throw Object.assign(Error('forbidden'),{code:'forbidden'});
  return {epoch:1,clinical:{room:{roomId:'room',mode:'coop'}},acknowledgements:[{commandId:'once'}]};
 }},readWardPage:async(who,id,after)=>{assert.equal(who,identity);assert.equal(id,'room');assert.equal(after,7);pages++;return {room:{id},messages:[]};}});
 const request={method:'POST',body:{action:'sync',roomId:'room',clientKey:key,wardCursor:7}};
 const good=await http(request);assert.equal(good.status,200);assert.deepEqual(good.body.wardPage,{room:{id:'room'},messages:[]});assert.equal(good.body.acknowledgements[0].commandId,'once');
 denied=true;assert.equal((await http(request)).status,403);assert.equal(pages,1);
});

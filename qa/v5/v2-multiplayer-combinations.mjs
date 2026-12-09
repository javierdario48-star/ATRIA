// Four staged V2 cases only. Real native runtime, no fake clinical outcomes,
// no artificial network latency. These are interaction sequences, not full
// browser games or a claim of all possible clinical trajectories.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createGuardRuntime} from '../../src/v5/clinical/guard-runtime.js';
import {createNavigation} from '../../src/v5/engine/navigation.js';
import {localV2Content} from './local-v2-content.mjs';
import {deriveClinicalCertificationPlan} from './certify-clinical-cases.mjs';
const content=localV2Content(),mode=process.env.V5_MATRIX_MODE,caseId=process.env.V5_MATRIX_CASE,
 pilot=process.env.V5_MATRIX_PILOT==='1';
assert(['coop','competitive'].includes(mode));
const c=content.cases.find(x=>x.id===caseId);assert(c,'isolated V2 case required');
const firstStudy=deriveClinicalCertificationPlan(c,content).studyIds[0];assert(firstStudy,'authored study required');
const commands=['/signos','/monitor conectar','Enfermera una vía','/estudio '+firstStudy];
const out='qa/v5-multiplayer-combinations/'+mode+'-'+caseId+(pilot?'-pilot':'');
await mkdir(out,{recursive:true});
const rows=[],report={sha:process.env.GITHUB_SHA||null,caseId,mode,pilot,expected:pilot?6:288,
 scope:'native interaction sequences; independent browsers tested separately',rows};
const now0=1700000000000;
const nav=createNavigation(content.map);
const allSpecs=[];
for(const count of [2,3,4])for(let kind=0;kind<4;kind++)for(const reversed of [false,true])
 for(const repeats of [1,2,3])for(const restoreBefore of [false,true])for(const concurrent of [false,true])
  allSpecs.push({count,kind,reversed,repeats,restoreBefore,concurrent});
assert.equal(allSpecs.length,288);
assert.equal(new Set(allSpecs.map(s=>JSON.stringify(s))).size,288);
const specs=pilot?allSpecs.filter(s=>s.kind===0&&s.repeats===1&&!s.restoreBefore&&!s.concurrent):allSpecs;
assert.equal(specs.length,report.expected);
async function save(){await writeFile(out+'/summary.json',JSON.stringify(report,null,2)+'\n');}
for(const count of [2,3,4]){
 const members=Array.from({length:count},(_,i)=>({id:'qa-'+i,name:'Médico QA '+i})),ids=members.map(x=>x.id);
 const hostId=ids[0],roomId='matrix-'+caseId+'-'+mode+'-'+count;
 let root,checkpoint,uid,now=now0;
 try{
  root=await createGuardRuntime({content,roomId,caseId,members,hostId,mode,nowMs:now});
  const initial=root.view(hostId).clinical;
  uid=initial.shift.patients[0].uid;
  const bed=content.beds.find(b=>b.id===initial.shift.patients[0].bedId);
  assert(bed,'native bed');
  const at=nav.center(...bed.approach);
  // Two actors physically navigate; additional doctors are real room
  // members and take part in team/private-access and XP checks.
  for(const id of ids.slice(0,2))assert(root.motion(id,[at.x,at.y],1),'native movement accepted');
  let arrived=false;
  for(let n=0;n<30;n++){
   now+=1000;let advance=await root.advanceTo(now);
   while(advance.recovering)advance=await root.advanceTo(now);
   const doctors=root.view(hostId).spatial.doctors;
   if(ids.slice(0,2).every(id=>{const d=doctors.find(x=>x.id===id);return d&&Math.hypot(d.x-at.x,d.y-at.y)<32&&!d.moving;})){arrived=true;break;}
  }
  assert(arrived,'two doctors reached the real bedside');
  if(mode==='coop')for(const id of ids.slice(0,2))assert(root.claim(id,uid),'cooperative bedside claim');
  checkpoint=await root.checkpoint();
 }catch(e){
  for(const spec of specs.filter(s=>s.count===count))rows.push({...spec,passed:false,stage:'real bedside setup',error:String(e.message)});
  await save();
 }finally{root?.dispose();}
 if(!checkpoint)continue;
 for(const spec of specs.filter(s=>s.count===count)){
  let runtime;const row={...spec,passed:false,checks:[],caseId,mode};
  const check=(label,fn)=>{row.stage=label;fn();row.checks.push(label);};
  try{
   const factory=cp=>createGuardRuntime({content,roomId,caseId,members,hostId,mode,nowMs:now,checkpoint:cp});
   runtime=await factory(checkpoint);
   const pair=spec.reversed?[ids[1],ids[0]]:[ids[0],ids[1]],owner=pair[0],peer=pair[1];
   check('claim / ownership',()=>{
    assert(runtime.claim(owner,uid));
    assert.equal(runtime.claim(peer,uid),mode==='coop');
    if(mode==='competitive')assert.equal(runtime.view(owner,{patientUid:uid}).clinical.competition.ownerId,owner);
   });
   const send=(actor,envelope)=>runtime.post(actor,envelope);
   // Same message identifier belongs to independent actor namespaces.
   const team={id:'team',channel:'team',text:'Enfermera una vía'};
   const teamAcks=await Promise.all(ids.map(id=>send(id,team)));
   check('team channel isolation',()=>{
    for(const ack of teamAcks)assert.equal(ack.status,mode==='coop'?'received':'rejected');
    const state=runtime.view(owner,{patientUid:uid}).clinical;
    assert.equal(state.room.transcript.length,0,'team text must not become clinical care');
    if(mode==='coop')for(const id of ids){
     const stream=runtime.view(id).clinical.communication.team;
     assert.equal(stream.length,count);
     assert.equal(new Set(stream.map(x=>x.actorId)).size,count);
    }
   });
   const before=await runtime.checkpoint();
   if(spec.restoreBefore){
    runtime.dispose();runtime=await factory(before);
    check('restore before care',()=>assert.equal(runtime.view(owner,{patientUid:uid}).clinical.patient.uid,uid));
   }
   const envelope={id:'shared-care',text:commands[spec.kind],targetPatientUid:uid};
   const tasks=pair.flatMap(id=>Array.from({length:spec.repeats},()=>()=>send(id,envelope)));
   row.stage='dispatch clinical actions';
   const acks=[];
   if(spec.concurrent)acks.push(...await Promise.all(tasks.map(fn=>fn())));
   else for(const fn of tasks)acks.push(await fn());
   check('clinical action / replay receipt',()=>{
    for(let k=0;k<pair.length;k++){
     const group=acks.slice(k*spec.repeats,(k+1)*spec.repeats);
     assert(group.every(ack=>ack.commandId===envelope.id));
     if(mode==='competitive'&&k===1)assert(group.every(ack=>ack.status==='rejected'),'rival cannot administer care');
     else for(const ack of group.slice(1))assert.deepEqual(ack,group[0],'repeat returns same receipt');
    }
    const events=runtime.view(owner,{patientUid:uid}).clinical.room.events.filter(e=>e.type==='chat.posted'&&e.message?.id===envelope.id);
    assert.equal(events.length,mode==='coop'?2:1,'one native message per authorized physician');
    assert.equal(new Set(events.map(e=>e.message.actorId)).size,events.length);
   });
   const conflict=await send(owner,{...envelope,text:'¿Tiene alergias?'});
   check('conflicting command rejected',()=>assert.equal(conflict.reason,'command-id-reused-with-different-payload'));
   const foreign=await send(owner,{id:'unbound',text:'/signos',targetPatientUid:null});
   check('unbound fresh command rejected',()=>assert.equal(foreign.reason,'patient-selection-changed'));
   check('peer projections / no unearned XP',()=>{
    const own=runtime.view(owner,{patientUid:uid}).clinical;
    assert.equal(own.progress.receipts.length,0);
    assert(!own.patient.caseEnded);
    const events=own.room.events.filter(e=>e.type==='chat.posted').map(e=>e.message.id);
    for(const id of ids){
     const v=runtime.view(id).clinical;
     assert.equal(v.progress.receipts.length,0);
     if(mode==='coop'){
      assert.deepEqual(v.patient,own.patient);assert.deepEqual(v.room.events.filter(e=>e.type==='chat.posted').map(e=>e.message.id),events);
     }else if(id!==owner){
      assert.throws(()=>runtime.view(id,{patientUid:uid}),e=>e.code==='forbidden');
      assert(!v.room.transcript.some(e=>e.id===envelope.id));
     }
    }
   });
   const beforeRestore=runtime.view(owner,{patientUid:uid}),saved=await runtime.checkpoint();
   runtime.dispose();runtime=await factory(saved);
   check('checkpoint recovery',()=>{
    const restored=runtime.view(owner,{patientUid:uid});
    assert.deepEqual(restored.clinical.patient,beforeRestore.clinical.patient);
    assert.deepEqual(restored.clinical.progress,beforeRestore.clinical.progress);
    assert.deepEqual(restored.claims,beforeRestore.claims);
    assert.deepEqual(restored.clinical.communication,beforeRestore.clinical.communication);
   });
   const replay=await send(owner,envelope);
   check('replay after recovery',()=>{
    assert.deepEqual(replay,acks[0]);
    assert.deepEqual(runtime.view(owner,{patientUid:uid}).clinical.patient,beforeRestore.clinical.patient);
   });
   row.passed=true;
  }catch(e){row.error=String(e.stack||e).slice(0,1100);}
  finally{runtime?.dispose();}
  rows.push(row);
  if(!row.passed||rows.length%24===0)console.log('ATRIA_V2_MULTI_ROW '+JSON.stringify({caseId,mode,done:rows.length,spec,passed:row.passed,stage:row.stage,error:row.error}));
  await save();
 }
}
report.executed=rows.length;report.passed=rows.filter(x=>x.passed).length;report.failed=rows.length-report.passed;
await save();console.log('ATRIA_V2_MULTI_SUMMARY '+JSON.stringify({caseId,mode,pilot,expected:report.expected,executed:report.executed,passed:report.passed,failed:report.failed}));
assert.equal(report.executed,report.expected);assert.equal(report.failed,0,'inspect actual failed assertions');

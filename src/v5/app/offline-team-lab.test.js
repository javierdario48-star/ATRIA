import test from 'node:test';
import assert from 'node:assert/strict';
import {clinicalContent} from '../server/content.js';
import {createOfflineTeamLab} from './offline-team-lab.js';
const host='local-doctor',bot='local-bot';
test('coop native team lab queues, delivers, deduplicates and restores messages',async()=>{
 const lab=await createOfflineTeamLab({content:clinicalContent,caseId:'RESP-01',roomId:'team-lab-test-coop',mode:'coop'});
 try{
  assert.equal(lab.view(host).clinical.shift.mode,'coop');
  const p=lab.view(host).clinical.shift.patients[0];
  assert.equal(await lab.approach(host,p.uid),true);
  assert.equal(await lab.send(host,'/signos',{uid:p.uid}).then(x=>x.queued),false);
  await lab.connect(bot,false);
  const packet=await lab.send(bot,'Coordinar atención',{channel:'team',latency:1000});
  assert.equal(packet.queued,true);
  await lab.advance(2);assert.equal(lab.transport().pending.length,1);
  await lab.connect(bot,true);assert.equal(lab.transport().pending.length,0);
  const first=lab.view(host).clinical.communication.team;
  assert.equal(first.filter(x=>x.text==='Coordinar atención').length,1);
  const replay=await lab.replay();assert.equal(replay.status,'received');
  assert.deepEqual(lab.view(host).clinical.communication.team,first);
  const checkpoint=await lab.checkpoint(),restored=await createOfflineTeamLab({content:clinicalContent,caseId:'RESP-01',roomId:'team-lab-test-coop',mode:'coop',checkpoint});
  try{assert.deepEqual(restored.view(host).clinical.communication.team,first);assert.deepEqual(restored.view(host).clinical.progress,lab.view(host).clinical.progress);}finally{await restored.dispose();}
 }finally{await lab.dispose();}
});
test('competitive native team lab does not claim rival patients or expose rival chart',async()=>{
 const lab=await createOfflineTeamLab({content:clinicalContent,caseId:'RESP-01',roomId:'team-lab-test-competitive',mode:'competitive'});
 try{
  const uid=lab.view(host).clinical.shift.patients[0].uid;
  assert.equal(await lab.approach(host,uid),true);
  assert.equal(lab.view(host).clinical.shift.patients.find(p=>p.uid===uid).ownerId,host);
  assert.equal(await lab.approach(bot,uid),false);
  const rejected=await lab.send(bot,'/signos',{uid});
  assert.equal(rejected.ack.status,'rejected');
  assert.equal(lab.view(bot).clinical.readOnly,true);
  assert.equal(lab.view(bot).clinical.patient.liveVitals,undefined);
  const before=lab.view(host).clinical.progress;
  await lab.send(bot,'private test',{channel:'team'});
  assert.equal(lab.transport().last.ack.status,'rejected');
  assert.deepEqual(lab.view(host).clinical.progress,before);
 }finally{await lab.dispose();}
});

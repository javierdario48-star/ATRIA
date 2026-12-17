import test from 'node:test';
import assert from 'node:assert/strict';
import {createGuardPublication} from './guard-publication.js';
import {createTrajectoryTrack,sampleTrajectory} from '../engine/trajectory.js';
import {guardEventRevisions} from './guard-transaction.js';
test('a validated destination starts remote walking before the first simulation quantum',()=>{
 const p=createGuardPublication({now:()=>0}),actor={id:'a',x:0,y:0,path:[[0,0],[1,0]],pathIndex:1,target:[10,0],moving:false,speed:10};
 const first=p.spatial({nurses:[],doctors:[actor],expert:null},1).value.doctors[0];
 assert.equal(first.moving,true,'navigation.target has a valid path before navigation.move sets moving');
 const track=createTrajectoryTrack(first,{center:(x,y)=>({x:x*10,y:y*10})},0);
 assert.equal(sampleTrajectory(track,100).x,1,'the next remote frame must advance immediately');
 assert.equal(actor.moving,false,'publication must not mutate native simulation');
});
test('the native end of a guard publishes before its final alarm stops, without publishing every clock tick',()=>{
 let at=0;const publication=createGuardPublication({now:()=>at});
 const checkpoint={session:{authority:{revision:7}},sessions:[],communication:{revision:0},
  turn:{number:1,participantIds:['a','b'],continuedIds:[]},shift:{elapsedSeconds:1438,durationSeconds:1440}};
 const metadata=state=>({epoch:1,events:guardEventRevisions(state),spatial:{nurses:[],doctors:[],expert:null}});
 assert(publication.plan(metadata(checkpoint)).clinical);
 at=1000;
 assert.equal(publication.plan(metadata({...checkpoint,shift:{...checkpoint.shift,elapsedSeconds:1439}})).clinical,false);
 at=2000;
 const ended={...checkpoint,shift:{...checkpoint.shift,elapsedSeconds:1440}};
 assert(publication.plan(metadata(ended)).clinical,'the decision screen must arrive even inside the passive publication interval');
 at=2100;assert.equal(publication.plan(metadata(ended)).clinical,false,'a repeated terminal read is not a new event');
 at=2200;assert(publication.plan(metadata({...ended,turn:{...ended.turn,continuedIds:['a']}})).clinical);
 at=2300;assert(publication.plan(metadata({...ended,turn:{...ended.turn,participantIds:['a']}})).clinical);
});
test('presentation publishes a validated route once while native steps change its intermediate pose',()=>{
 let at=0;const p=createGuardPublication({now:()=>at}),actor={id:'n',x:0,y:0,path:[[0,0],[1,0],[1,1]],pathIndex:1,moving:true,speed:10,journeyId:'dose'};
 const m={epoch:1,events:'same',spatial:{nurses:[actor],doctors:[],expert:null}};
 const first=p.plan(m);assert(first.clinical&&first.spatial);
 at=1000;const next=p.plan({...m,epoch:2,spatial:{...m.spatial,nurses:[{...actor,x:10,pathIndex:2,walkPhase:1}]}});
 assert.equal(next.spatial,false);assert.equal(next.clinical,false);assert.equal(next.value.nurses[0],first.value.nurses[0]);
 at=1100;assert(p.plan({...m,epoch:3,events:'native-dose-receipt'}).clinical,'clinical receipt bypasses passive cadence');
 at=1200;assert(p.plan({...m,epoch:4,events:'native-dose-receipt',spatial:{...m.spatial,nurses:[{...actor,journeyId:'next-order'}]}}).spatial);
});
test('visual nurse trajectory follows the server path around a corner without transport or clinical execution',()=>{
 const actor={id:'n',x:0,y:0,path:[[1,0],[1,1]],pathIndex:0,moving:true,speed:10,walkPhase:0};
 const track=createTrajectoryTrack(actor,{center:(x,y)=>({x:x*10,y:y*10})},1000);
 assert.deepEqual([sampleTrajectory(track,2500).x,sampleTrajectory(track,2500).y],[10,5]);
 const end=sampleTrajectory(track,4000);assert.equal(end.x,10);assert.equal(end.y,10);assert.equal(end.moving,false);assert.equal(end.walkPhase,20/18);
 assert.equal(actor.x,0,'the authoritative source pose remains unchanged');
});

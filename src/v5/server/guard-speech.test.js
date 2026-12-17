import test from 'node:test';
import assert from 'node:assert/strict';
import {createGuardSpeech} from './guard-speech.js';
function fixture(options={}){
 const data=new Map(),store={getMeta:k=>structuredClone(data.get(k)),setMeta:(k,v)=>data.set(k,structuredClone(v))};
 const speech=createGuardSpeech({store,roomId:'R',navigation:{soundClear:()=>true},...options});
 return {speech,store};
}
test('audibility belongs to the message native pose and remains stable through retries and later movement',()=>{
 const f=fixture(),spatial={doctors:[{id:'a',x:10,y:10},{id:'b',x:30,y:10},{id:'far',x:400,y:10}]};
 const input={actorId:'a',id:'one',text:'Hola',spatial,epoch:2};
 assert(f.speech.append(input));assert.deepEqual(f.speech.read('b')[0].audience,['a','b']);assert.equal(f.speech.read('far').length,0);
 spatial.doctors[1].x=400;spatial.doctors[2].x=30;
 assert.equal(f.speech.append(input),false,'retry does not recalculate the audience at a different time');
 assert.equal(f.speech.read('b').length,1);assert.equal(f.speech.read('far').length,0);
 const restored=createGuardSpeech({store:f.store,roomId:'R',navigation:{soundClear:()=>true}});
 assert.equal(restored.read('b').length,1);assert.throws(()=>restored.append({...input,text:'Different'}),e=>e.code==='invalid');
});
test('speech preserves per-speaker order without holding another speaker or exceeding the admission bound',async()=>{
 const f=fixture({maxQueued:3}),order=[];let release;
 const first=f.speech.enqueue('a',async()=>{await new Promise(r=>release=r);order.push(1);});
 const second=f.speech.enqueue('a',()=>order.push(2));
 const other=f.speech.enqueue('b',()=>order.push('b'));
 await assert.rejects(f.speech.enqueue('c',()=>{}),e=>e.code==='busy');
 await other;assert.deepEqual(order,['b']);release();await Promise.all([first,second]);assert.deepEqual(order,['b',1,2]);
});
test('solid walls and closed doors remain fail-closed at authoritative speech admission',()=>{
 const {speech}=fixture({navigation:{soundClear:()=>false}});
 speech.append({actorId:'a',id:'one',text:'Hola',epoch:1,spatial:{doctors:[{id:'a',x:10,y:10},{id:'b',x:15,y:10}]}});
 assert.equal(speech.read('b').length,0);assert.equal(speech.read('a').length,1);
});
test('acoustics uses the current validated route rather than a stale native pose, without advancing clinical time',()=>{
 const {speech}=fixture({navigation:{soundClear:()=>true,center:(x,y)=>({x:x*10,y:y*10})}});
 const a={id:'a',x:10,y:10,target:[110,10],path:[[11,1]],pathIndex:0,moving:false,speed:100};
 speech.append({actorId:'a',id:'one',text:'Hola',epoch:1,spatialElapsedMs:1000,spatial:{doctors:[a,{id:'b',x:200,y:10}]}});
 assert.equal(speech.read('b').length,1);assert.equal(a.x,10);assert.equal(a.moving,false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoomSpeechOutbox} from './room-speech-outbox.js';
const turn=()=>new Promise(r=>setImmediate(r));
test('a disconnect retains the same speech identity, never falls into HTTP and resolves exactly once after replay',async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};let online=false,reply;const sent=[];
 const make=()=>createRoomSpeechOutbox({storage,key:'speech:R:a',send:payload=>{if(!online)return null;sent.push(payload);return new Promise(r=>reply=r);}});
 const a=make(),result=a.post({id:'one',text:'Hola'});a.maintain();assert.equal(sent.length,0);
 a.dispose();assert.equal(await result,false);online=true;const b=make();b.maintain();assert.deepEqual(sent,[{id:'one',text:'Hola'}]);
 const repeated=b.post({id:'one',text:'Hola'});reply({});assert.equal(await repeated,true);await turn();
 b.maintain();assert.equal(sent.length,1);assert.deepEqual(JSON.parse(data.get('speech:R:a')),[]);b.dispose();
});
test('busy retains a message for the next maintained attempt; invalid input and conflicting identities are rejected',async()=>{
 let attempts=0,clock=0;const q=createRoomSpeechOutbox({now:()=>clock,send:()=>++attempts===1?Promise.reject(Object.assign(Error('busy'),{code:'busy'})):Promise.resolve()});
 const result=q.post({id:'one',text:'Hola'});await turn();assert.equal(q.diagnostics().pending,1);assert.equal(attempts,1);
 assert.equal(await q.post({id:'one',text:'Changed'}),false);assert.equal(await q.post({id:'bad',text:''}),false);
 for(let i=0;i<60;i++)q.maintain();assert.equal(attempts,1,'RAF must not hammer a rejected room');
 clock=1000;q.maintain();assert.equal(await result,true);q.dispose();
});

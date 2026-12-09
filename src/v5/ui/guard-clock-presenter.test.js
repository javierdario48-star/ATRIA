import test from 'node:test';
import assert from 'node:assert/strict';
import {presentGuardClock} from './guard-clock-presenter.js';
const fixture=()=>{const nodes=new Map();const ui=id=>{if(!nodes.has(id))nodes.set(id,{dataset:{},attributes:{},append(node){node.parentElement=this;},setAttribute(k,v){this.attributes[k]=v;}});return nodes.get(id);};return ui;};
test('clock projection uses authority turn and preserves lobby visibility',()=>{
 const ui=fixture(),base={ui,guard:true,scene:{mode:'coop'},clinical:{patient:{},shift:{turn:{elapsedSeconds:120}}},elapsed:1560,socialUser:()=>true};
 presentGuardClock(base);
 assert.equal(ui('guardTimeProgress').textContent,'02:00 / 24:00');assert.equal(ui('guardTime').parentElement,ui('hudClockSlot'));
 assert.equal(ui('status').textContent,'Cooperativo · 10:15 · 5.0');assert.equal(ui('guardTime').hidden,false);
 presentGuardClock({...base,guard:false,clinical:null});assert.equal(ui('guardTime').hidden,true);assert.equal(ui('status').textContent,'Lobby social · 5.0 experimental');
});
test('local continuation resets displayed turn without changing elapsed authority',()=>{
 const ui=fixture();presentGuardClock({ui,guard:true,scene:{mode:'solo'},clinical:{patient:{}},elapsed:1500,localDuration:2880,socialUser:()=>null});
 assert.equal(ui('guardTimeProgress').textContent,'01:00 / 24:00');
});

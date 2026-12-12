import test from 'node:test';
import assert from 'node:assert/strict';
import {createClinicalHintLedger,hintAdjustedXP} from './clinical-hint-ledger.js';

const binding={roomId:'guard',encounterId:'guard:care:patient',patientUid:'patient',actorId:'a'};
const hint={key:'treatment:x',text:'Una instrucción.',chargeable:true,action:{kind:'treatment',id:'x'}};
const request=(op,extra={})=>({...binding,requestId:crypto.randomUUID(),op,...extra});
function reveal(ledger,b=binding,h=hint){
 const prepared=ledger.request(request('prepare',b),h);
 const verified=ledger.request(request('revalidate',{...b,offerId:prepared.offerId}),h);
 assert.equal(verified.status,'verified');
 return ledger.request(request('displayed',{...b,offerId:prepared.offerId}),h);
}
test('preparing and revalidating do not charge; only a display acknowledgement costs five points',()=>{
 const ledger=createClinicalHintLedger(binding),p=ledger.request(request('prepare'),hint);
 assert.equal(ledger.count('a'),0);assert(!p.text);
 const verified=ledger.request(request('revalidate',{offerId:p.offerId}),hint);assert.equal(verified.text,hint.text);assert.equal(ledger.count('a'),0);
 const r=ledger.request(request('displayed',{offerId:p.offerId}),hint);assert.equal(r.hintCount,1);assert.equal(hintAdjustedXP(133,r.hintCount),126);
});
test('duplicate delivery, repeated reveals and restored checkpoints are idempotent',()=>{
 let l=createClinicalHintLedger(binding);const p=l.request(request('prepare'),hint),display=request('displayed',{offerId:p.offerId});
 l.request(request('revalidate',{offerId:p.offerId}),hint);l.request(display,hint);l.request(display,hint);reveal(l);
 assert.equal(l.count('a'),1);l=createClinicalHintLedger(binding,l.checkpoint());reveal(l);assert.equal(l.count('a'),1);
});
test('fees reach zero after 20 hints, never go negative and preserve clinical score',()=>{
 const l=createClinicalHintLedger(binding);
 for(let n=0;n<25;n++)reveal(l,binding,{...hint,key:'action:'+n});
 assert.equal(l.count('a'),25);
 for(const [n,expected] of [[0,100],[1,95],[5,75],[10,50],[15,25],[19,5],[20,0],[25,0]])assert.equal(hintAdjustedXP(100,n),expected);
 assert.equal(hintAdjustedXP(133,19),6);
});
test('each doctor has an independent persistent history',()=>{
 const l=createClinicalHintLedger(binding);reveal(l);assert.equal(l.count('b'),0);reveal(l,{...binding,actorId:'b'});
 assert.equal(l.count('a'),1);assert.equal(l.count('b'),1);
});
test('stale clinical state, wrong encounter and discarded offers are free',()=>{
 const l=createClinicalHintLedger(binding),p=l.request(request('prepare'),hint);
 assert.equal(l.request(request('revalidate',{offerId:p.offerId}),{...hint,key:'changed'}).status,'stale');
 assert.equal(l.request(request('displayed',{offerId:p.offerId}),hint).status,'rejected');
 assert.equal(l.request(request('prepare',{encounterId:'another'}),hint).status,'rejected');assert.equal(l.count('a'),0);
});
test('pending, invalid and technical replies can never become a fee',()=>{
 const l=createClinicalHintLedger(binding);reveal(l,binding,{...hint,chargeable:false});assert.equal(l.count('a'),0);
 const p=l.request(request('prepare'),{...hint,action:null});assert.equal(p.status,'unavailable');assert.equal(l.count('a'),0);
});
test('a combined verified offer remains free until display and preserves idempotency',()=>{
 let l=createClinicalHintLedger(binding);
 const prepare=request('prepare',{verify:true,selectionRevision:3}),offered=l.request(prepare,hint);
 assert.equal(offered.status,'verified');assert.equal(offered.text,hint.text);assert.equal(offered.selectionRevision,3);
 assert.equal(l.count('a'),0);assert.deepEqual(l.request(prepare,hint),offered);
 const display=request('displayed',{offerId:offered.offerId,selectionRevision:3});
 l=createClinicalHintLedger(binding,l.checkpoint());
 assert.equal(l.request(display,hint).hintCount,1);
 assert.equal(l.request(display,hint).hintCount,1);
 const repeat=l.request(request('prepare',{verify:true}),hint);
 assert.equal(l.request(request('displayed',{offerId:repeat.offerId}),hint).newHint,false);
 const stale=l.request(request('prepare',{verify:true}),hint);
 assert.equal(l.request(request('displayed',{offerId:stale.offerId}),{...hint,key:'different'}).status,'stale');
 assert.equal(l.count('a'),1);assert.equal(l.count('b'),0);
});

test('shared financial beneficiaries are authoritative, frozen at display and never inferred for historical actor-only rows',()=>{
 let active=['a','b'];
 const shared={...binding,activeParticipants:()=>active};
 let l=createClinicalHintLedger(shared);
 reveal(l);assert.equal(l.count('a'),1);assert.equal(l.count('b'),1);assert.equal(l.count('c'),0);
 active=['a','c'];reveal(l,{...binding,actorId:'c'});
 assert.equal(l.count('c'),0,'a repeated action does not charge late arrivals');
 reveal(l,{...binding,actorId:'c'},{...hint,key:'next-action'});
 assert.equal(l.count('a'),2);assert.equal(l.count('b'),1);assert.equal(l.count('c'),1);
 const cp=l.checkpoint();l=createClinicalHintLedger(shared,cp);
 assert.equal(l.count('c'),1);
 cp.history[0].beneficiaryIds=['a','a'];
 assert.throws(()=>createClinicalHintLedger(shared,cp),/beneficiaries/);
 const legacy=createClinicalHintLedger(binding);reveal(legacy);
 const recovered=createClinicalHintLedger(shared,legacy.checkpoint());
 assert.equal(recovered.count('a'),1);assert.equal(recovered.count('b'),0,
  'old checkpoints contain no evidence of another doctor participation at display');
});

test('R10U general and specific hint charge only the highest tier per key, survive recovery and cannot bypass the first level',()=>{
 let l=createClinicalHintLedger(binding);
 const detail={...hint,level:2,text:'Instrucción específica.'};
 const general={...hint,level:1,text:'Orientación general.'};
 const upgrade={level:2,expectedKey:hint.key,verify:true};
 assert.equal(l.request(request('prepare',upgrade),detail).status,'rejected');
 assert.equal(reveal(l,binding,general).hintPenaltyPercent,5);
 const p=l.request(request('prepare',upgrade),detail);
 assert.equal(p.status,'verified');assert.equal(l.penalty('a'),5);
 const display=request('displayed',{...upgrade,offerId:p.offerId});
 const receipt=l.request(display,detail);
 assert.equal(receipt.hintCount,1);assert.equal(receipt.hintPenaltyPercent,20);
 assert.deepEqual(l.request(display,detail),receipt);
 assert.equal(reveal(l,binding,general).hintPenaltyPercent,20);
 l=createClinicalHintLedger(binding,l.checkpoint());
 assert.equal(l.penalty('a'),20);assert.equal(l.penalty('b'),0);
 assert.equal(reveal(l,binding,{...general,key:'next'}).hintPenaltyPercent,25);
});
test('R10U upgrade in cooperative guard uses actual beneficiary history',()=>{
 let active=['a','b'];const l=createClinicalHintLedger({...binding,activeParticipants:()=>active});
 reveal(l,binding,{...hint,level:1});active=['a','c'];
 const detail={...hint,level:2};
 const p=l.request(request('prepare',{verify:true,level:2,expectedKey:hint.key}),detail);
 assert.equal(p.status,'verified');
 l.request(request('displayed',{offerId:p.offerId,level:2,expectedKey:hint.key}),detail);
 assert.equal(l.penalty('a'),20);assert.equal(l.penalty('b'),5);assert.equal(l.penalty('c'),20);
});

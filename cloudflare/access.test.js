import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {gateConfigured,codeMatches,issueSession,sessionId,readInvite,gatePage} from './access.js';
import {createBudget,limitedResponse} from './budget.js';
const env={ATRIA_BETA_INVITE_CODE:'synthetic_test_code_only_0123456789abcdef'};
const base='https://atria.example.test';
const req=(cookie)=>new Request(base,{headers:cookie?{Cookie:cookie}:{}});
test('gate requires a long URL-safe code and compares without returning it',()=>{
  assert.equal(gateConfigured({}),false);assert.equal(gateConfigured({ATRIA_BETA_INVITE_CODE:'short'}),false);
  assert.equal(gateConfigured(env),true);assert.equal(codeMatches(env,env.ATRIA_BETA_INVITE_CODE),true);
  assert.equal(codeMatches(env,'wrong'),false);assert.equal(codeMatches(env,null),false);
});
test('signed session expires, rejects tampering, duplicates and key rotation',()=>{
  const now=1700000000000,header=issueSession(env,now),cookie=header.split(';')[0];
  assert.match(header,/HttpOnly; Secure; SameSite=Strict/);
  assert.match(sessionId(req(cookie),env,now),/^[a-f0-9]{32}$/);
  assert.equal(sessionId(req(cookie),env,now+8*3600000),null);
  assert.equal(sessionId(req(cookie),env,now-10000),null);
  assert.equal(sessionId(req(cookie.slice(0,-1)+(cookie.endsWith('0')?'1':'0')),env,now),null);
  assert.equal(sessionId(req(cookie+'; '+cookie),env,now),null);
  assert.equal(sessionId(req(cookie),{ATRIA_BETA_INVITE_CODE:'different_synthetic_test_code_0123456789'},now),null);
});
test('invite body is limited and rejects duplicate fields',async()=>{
  const post=body=>new Request(base+'/beta/access',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body});
  assert.equal(await readInvite(post('code=abc')), 'abc');
  assert.equal(await readInvite(post('code=a&code=b')),null);
  assert.equal(await readInvite(post('code='+'a'.repeat(1100))),null);
  assert.equal(await readInvite(new Request(base,{method:'POST',body:'code=abc'})),null);
});
test('gate page is private, CSP-restricted and contains no secret',async()=>{
  const r=gatePage();assert.equal(r.headers.get('cache-control'),'private, no-store');
  assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  // no-referrer makes Chromium serialize Origin as null for HTML form POSTs.
  assert.equal(r.headers.get('referrer-policy'),'same-origin');
  const page=await r.text();assert.match(page,/action="\/beta\/access"/);assert.ok(!page.includes(env.ATRIA_BETA_INVITE_CODE));
});
function makeStorage(){
 const db=new DatabaseSync(':memory:');
 return {db,sql:{exec(q,...args){const s=db.prepare(q);return /^SELECT/i.test(q)?s.all(...args):s.run(...args);}},transactionSync(fn){db.exec('BEGIN');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}};
}
test('budget enforces per-session, global minute and durable daily limits',()=>{
 const storage=makeStorage(),limits={daily:4,perMinute:3,sessionMinute:2,loginDaily:3,loginMinute:2};let now=60000;
 let b=createBudget(storage,limits,()=>now);
 assert.equal(b.take('api','a').allowed,true);assert.equal(b.take('api','a').allowed,true);
 assert.equal(b.take('api','a').allowed,false);assert.equal(b.take('api','b').allowed,true);
 assert.equal(b.take('api','c').allowed,false);
 now+=60000;b=createBudget(storage,limits,()=>now);
 assert.equal(b.take('api','c').allowed,true);assert.equal(b.take('api','b').allowed,false);
 now=86400000;assert.equal(b.take('api','a').allowed,true);storage.db.close();
});
test('login budget limits attempts independently and persists across recreation',()=>{
 const storage=makeStorage(),limits={daily:4,perMinute:3,sessionMinute:2,loginDaily:3,loginMinute:2};let now=60000;
 let b=createBudget(storage,limits,()=>now);
 assert.equal(b.take('login').allowed,true);assert.equal(b.take('login').allowed,true);
 assert.equal(b.take('login').allowed,false);assert.equal(b.take('api','a').allowed,true);
 now+=60000;b=createBudget(storage,limits,()=>now);
 assert.equal(b.take('login').allowed,true);assert.equal(b.take('login').allowed,false);storage.db.close();
});
test('limit response supplies retry interval and is not cacheable',async()=>{
 const r=limitedResponse(60);assert.equal(r.status,429);assert.equal(r.headers.get('retry-after'),'60');assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal((await r.json()).code,'beta-rate-limit');
});

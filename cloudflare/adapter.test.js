import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createSqlCache} from './cache.js';
import {json,readBody,isSameOrigin,betaConfigured} from './http.js';
const base='https://atria.example.com/api/clinical';
const request=(body,headers={})=>new Request(base,{method:'POST',body,headers});
test('cache persists across adapter restarts, expiry is in seconds',async()=>{
  const db=new DatabaseSync(':memory:');
  const sql={exec:(q,...args)=>{const statement=db.prepare(q);return /^SELECT/i.test(q)?statement.all(...args):statement.run(...args);}};
  let clock=1000;
  const cache=createSqlCache(sql,()=>clock);
  await cache.set('profile',{xp:1},{ttl:2});
  await cache.set('persistent',{xp:2});
  clock=2999;
  assert.deepEqual(await createSqlCache(sql,()=>clock).get('profile'),{xp:1});
  clock=3000;
  assert.equal(await cache.get('profile'),undefined);
  assert.deepEqual(await cache.get('persistent'),{xp:2});
  await cache.set('persistent',{xp:3},{ttl:5});
  assert.deepEqual(await cache.get('persistent'),{xp:3});
  await cache.delete('persistent');
  assert.equal(await cache.get('persistent'),undefined);
  await assert.rejects(cache.set('bad',{}, {ttl:0}));
  db.close();
});
test('JSON request preserves valid object, rejects malformed or oversized input',async()=>{
  assert.deepEqual(await readBody(request('{"action":"observe"}')),{action:'observe'});
  assert.deepEqual(await readBody(new Request(base)),{});
  await assert.rejects(readBody(request('{')),SyntaxError);
  await assert.rejects(readBody(request('[]')),{status:400});
  await assert.rejects(readBody(request('{"x":"'+ 'á'.repeat(9000)+'"}')),{status:413});
  await assert.rejects(readBody(request('{}',{'content-length':'16001'})),{status:413});
});
test('same-origin checks compare scheme and host',()=>{
  assert.equal(isSameOrigin(request('{}')),true);
  assert.equal(isSameOrigin(request('{}',{origin:'https://atria.example.com'})),true);
  assert.equal(isSameOrigin(request('{}',{origin:'http://atria.example.com'})),false);
  assert.equal(isSameOrigin(request('{}',{origin:'https://evil.example'})),false);
  assert.equal(isSameOrigin(request('{}',{origin:'null'})),false);
});
test('beta is fail-closed without an explicit flag and private Supabase configuration',()=>{
  const valid={ATRIA_CLOUDFLARE_BETA_ENABLED:'1',SUPABASE_URL:'https://staging.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_test_only'};
  assert.equal(betaConfigured({}),false);
  assert.equal(betaConfigured({...valid,ATRIA_CLOUDFLARE_BETA_ENABLED:'0'}),false);
  assert.equal(betaConfigured({...valid,SUPABASE_SECRET_KEY:'sb_publishable_test'}),false);
  assert.equal(betaConfigured({...valid,SUPABASE_URL:'http://staging.supabase.co'}),false);
  assert.equal(betaConfigured({...valid,SUPABASE_URL:'https://evil.example'}),false);
  assert.equal(betaConfigured(valid),true);
});
test('JSON responses are not cacheable and preserve multiple cookies',async()=>{
  const response=json(200,{ok:true},['a=1; HttpOnly; Secure','b=2; HttpOnly; Secure']);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.equal(response.headers.get('x-content-type-options'),'nosniff');
  assert.deepEqual(response.headers.getSetCookie(),['a=1; HttpOnly; Secure','b=2; HttpOnly; Secure']);
  assert.deepEqual(await response.json(),{ok:true});
});

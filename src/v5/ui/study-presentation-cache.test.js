import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStudyOrderingCache,renderCachedStudyOrders} from './study-presentation-cache.js';
test('structural LRU shares identical snapshots and distinguishes changed study definitions',()=>{
 let builds=0;const cache=createStudyOrderingCache({limit:2,build:()=>({build:++builds})});
 const catalog=[{id:'x',label:'X',result:'one'}];
 const first=cache.get(catalog);assert.equal(cache.get(structuredClone(catalog)),first);
 const modified=[{...catalog[0],result:'two'}];
 assert.notEqual(cache.get(catalog,modified),first);
 assert.equal(cache.get(catalog),first);
 cache.get([{id:'y'}]);assert.equal(cache.get(catalog),first);
 cache.get(catalog,modified);assert.equal(builds,4);
});
test('study rendering is lazy and invalidates countdown, result and host independently',()=>{
 let renders=0;const host={innerHTML:''},next={innerHTML:''};
 const orders=[{id:'cbc',status:'pending',readyAtMinute:8}];
 const render=()=>String(++renders);
 renderCachedStudyOrders(null,orders,0,render);assert.equal(renders,0);
 renderCachedStudyOrders(host,orders,1,render);assert.equal(renders,1);
 renderCachedStudyOrders(host,structuredClone(orders),1.5,render);assert.equal(renders,1);
 renderCachedStudyOrders(host,orders,2,render);assert.equal(renders,2);
 orders[0].status='done';orders[0].result='result';
 renderCachedStudyOrders(host,orders,2,render);assert.equal(renders,3);
 renderCachedStudyOrders(host,orders,3,render);assert.equal(renders,3);
 renderCachedStudyOrders(next,orders,3,render);assert.equal(renders,4);
});

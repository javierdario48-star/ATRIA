// R10U: cache pure study presentation only. Clinical authority and commands
// remain in the existing service. Structural keys support fresh snapshots.
import {studyOrderVocabulary} from '../clinical/study-order-vocabulary.js';
import {setHTML} from './render-content.js';
export function createStudyOrderingCache({limit=6,build=studyOrderVocabulary}={}){
 if(!Number.isInteger(limit)||limit<1)throw Error('Invalid study cache limit');
 const indexes=new Map();
 return Object.freeze({get(catalog=[],native=catalog){
  const key=JSON.stringify([catalog,native]);
  if(indexes.has(key)){const value=indexes.get(key);indexes.delete(key);indexes.set(key,value);return value;}
  const value=build(catalog,native);indexes.set(key,value);
  if(indexes.size>limit)indexes.delete(indexes.keys().next().value);
  return value;
 }});
}
const index=createStudyOrderingCache();
export const cachedStudyOrdering=(catalog,native)=>index.get(catalog,native);
const rows=new WeakMap();
export function renderCachedStudyOrders(host,orders,clock,render){
 if(!host)return;
 const key=JSON.stringify([orders,orders.map(o=>o.status==='pending'&&!o.samples?Math.max(0,Math.ceil(o.readyAtMinute-clock)):null)]);
 if(rows.get(host)===key)return;
 setHTML(host,render());rows.set(host,key);
}

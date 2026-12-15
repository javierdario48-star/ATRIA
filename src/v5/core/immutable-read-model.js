// JSON read models only. Reuse unchanged branches and freeze new branches once.
const ownedModels=new WeakSet();
export function freezeReadModelNode(value){ownedModels.add(value);return Object.freeze(value);}
export function immutableReadModel(value,previous){
 if(value===null||typeof value!=='object')return value;
 if(ownedModels.has(value))return value;
 if(value===previous&&Object.isFrozen(value))return value;
 const array=Array.isArray(value),keys=Object.keys(value);
 const compatible=previous&&typeof previous==='object'&&Array.isArray(previous)===array;
 let same=!!compatible&&keys.length===Object.keys(previous).length;
 const next=array?[]:{};
 for(const key of keys){
  if(['__proto__','constructor','prototype'].includes(key))throw Error('invalid read model key');
  next[key]=immutableReadModel(value[key],compatible?previous[key]:undefined);
  if(!compatible||next[key]!==previous[key])same=false;
 }
 return same?previous:freezeReadModelNode(next);
}

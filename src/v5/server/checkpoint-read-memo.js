// A bounded server-only cache of exact database revisions. No TTL-based
// authorization or stale fallback: every read still consults PostgreSQL.
export function createCheckpointReadMemo({maxEntries=8,maxBytes=16*1024*1024}={}){
 if(!Number.isSafeInteger(maxEntries)||maxEntries<1||!Number.isSafeInteger(maxBytes)||maxBytes<1)throw TypeError('invalid checkpoint memo limits');
 const entries=new Map();let bytes=0;
 function remove(key){const old=entries.get(key);if(old){entries.delete(key);bytes-=old.bytes;}}
 return Object.freeze({
  get(key){const entry=entries.get(key);if(!entry)return null;entries.delete(key);entries.set(key,entry);return entry.record;},
  put(key,record){
   const size=Buffer.byteLength(JSON.stringify(record.state),'utf8');
   remove(key);if(size>maxBytes)return;
   const entry={bytes:size,record:{revision:record.revision,updated_at:record.updated_at,state:structuredClone(record.state)}};
   entries.set(key,entry);bytes+=size;
   while(entries.size>maxEntries||bytes>maxBytes)remove(entries.keys().next().value);
  },
  delete:remove
 });
}

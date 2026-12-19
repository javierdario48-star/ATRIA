// Reliable, bounded room conversation. Clinical commands keep their own
// receipt ledger; a reconnect never redirects a resident message into HTTP.
export function createRoomSpeechOutbox({storage,key,send,onError=()=>{},now=()=>performance.now(),textLimit=()=>280,receipt=()=>true}){
 const pending=new Map();let flight=null,disposed=false,retryAt=0;
 const valid=r=>typeof r?.id==='string'&&!!r.id&&r.id.length<=160&&typeof r.text==='string'&&!!r.text.trim()&&r.text.length<=textLimit(r);
 const save=()=>{try{storage?.setItem(key,JSON.stringify([...pending.values()].map(r=>r.payload)));}catch{}};
 try{for(const payload of JSON.parse(storage?.getItem(key)||'[]').slice(0,256))if(valid(payload))pending.set(payload.id,{payload});}catch{}
 function maintain(){
  if(disposed||flight||!pending.size||now()<retryAt)return;
  const row=pending.values().next().value,operation=send(row.payload);if(!operation)return;
  flight=Promise.resolve(operation).then(value=>{pending.delete(row.payload.id);save();row.resolve?.(receipt(value));},error=>{
   if(error.code==='invalid'){pending.delete(row.payload.id);save();row.resolve?.(false);}
   else {retryAt=now()+1000;onError(error);}
  }).finally(()=>{flight=null;maintain();});
 }
 return Object.freeze({maintain,
  post(payload){
   if(disposed||!valid(payload)||pending.size>=256&&!pending.has(payload.id))return Promise.resolve(false);
   const old=pending.get(payload.id);
   if(old&&old.payload.text!==payload.text)return Promise.resolve(false);
   return new Promise(resolve=>{
    if(old){const prior=old.resolve;old.resolve=value=>{prior?.(value);resolve(value);};}
    else {pending.set(payload.id,{payload:structuredClone(payload),resolve});save();}
    maintain();
   });
  },
  diagnostics:()=>({pending:pending.size,inflight:!!flight}),
  pending:()=>[...pending.values()].map(row=>structuredClone(row.payload)),
  dispose(){disposed=true;for(const row of pending.values())row.resolve?.(false);pending.clear();}
 });
}

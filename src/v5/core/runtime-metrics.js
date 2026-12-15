// Opt-in, bounded instrumentation. No DOM, transport or clinical decisions.
export function createRuntimeMetrics({enabled=false,capacity=2048,now=()=>performance.now()}={}){
 const timings=new Map(),counts=new Map();
 function record(name,ms){if(!enabled)return;let row=timings.get(name);if(!row){row={count:0,total:0,max:0,samples:[]};timings.set(name,row);}
  row.count++;row.total+=ms;row.max=Math.max(row.max,ms);row.samples[(row.count-1)%capacity]=ms;}
 return Object.freeze({
  enable(value=true){enabled=value;},
  count(name,n=1){if(enabled)counts.set(name,(counts.get(name)||0)+n);},
  record,
  sync(name,fn){if(!enabled)return fn();const at=now();try{return fn();}finally{record(name,now()-at);}},
  async measure(name,fn){if(!enabled)return fn();const at=now();try{return await fn();}finally{record(name,now()-at);}},
  read(){return {counts:Object.fromEntries(counts),timings:Object.fromEntries([...timings].map(([name,r])=>{
   const s=r.samples.slice().sort((a,b)=>a-b),q=p=>s[Math.max(0,Math.ceil(s.length*p)-1)]??0;
   return [name,{count:r.count,totalMs:r.total,p50:q(.5),p95:q(.95),p99:q(.99),maxMs:r.max,sampleSize:s.length}];}))};},
  reset(){timings.clear();counts.clear();}
 });
}
export const runtimeMetrics=createRuntimeMetrics();

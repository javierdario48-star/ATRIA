// New storage-only cost comparison. No clinical engine, guard bots, emulated
// network latency, migrations or provider data are involved.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import {roomStorageFixture} from './room-storage-fixture.mjs';
import {createSqliteRoomStore} from '../../cloudflare/room-store.js';
const baselineSHA='bfeb0bc33cdeda064fb893b32236382b59b1a3b7';
let source=execFileSync('git',['show',baselineSHA+':cloudflare/room-store.js'],{encoding:'utf8'});
const base=pathToFileURL(path.resolve('cloudflare/room-store.js'));
source=source.replace(/from '([^']+)'/g,(_,name)=>"from '"+new URL(name,base).href+"'");
const previous=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).createSqliteRoomStore;
async function measure(variant,factory){
 const storage=roomStorageFixture();let now=0,store=factory(storage,{roomId:'R',now:()=>now}),tag=null,activeProjection=null,exports=0;
 const started=performance.now(),cpuAt=process.cpuUsage(),claims=[];
 try{
  for(let i=0;i<=1440;i++){
   now=i*1000;if(i&&i%240===0)claims.push(['actor',{eventId:'closure-'+i}]);
   const value={epoch:i,runtime:{lastWallMs:now,turn:1,claims:[...claims],members:[],session:{progress:{penalties:[]}},sessions:[],staticContent:'x'.repeat(131072)}};
   tag=await store.compareAndSwap('R',tag,value);assert(tag);
   for(let n=0;n<10;n++)assert.equal((await store.read('R')).etag,tag);
   // Interleaving: native progress commits before an earlier export finishes.
   // This reproduces concurrency ordering, without simulating a slow network.
   if(activeProjection){store.projected(activeProjection.epoch,activeProjection);activeProjection=null;}
   const due=store.pendingProjection();
   if(due&&due.due<=now){
    activeProjection=(await store.read('R')).value;exports++;
    for(let actor=0;actor<4;actor++)store.setMeta('account-projection:'+actor,{account:{xp:claims.length*100},receipts:claims.length});
   }
   if(i&&i%120===0){store=factory(storage,{roomId:'R',now:()=>now});assert.equal((await store.read('R')).value.epoch,i);}
  }
  if(activeProjection)store.projected(activeProjection.epoch,activeProjection);
  const final=(await store.read('R')).value;assert.equal(final.epoch,1440);assert.equal(final.runtime.claims.length,6);
  const cpu=process.cpuUsage(cpuAt);
  return {variant,storageCommits:1441,exportAttempts:exports,changedSQLiteRows:storage.changedRows,returnedCheckpointBytes:storage.returnedStateBytes,cpuMs:(cpu.user+cpu.system)/1000,wallMs:performance.now()-started,headUpdates:storage.writes.filter(w=>/^UPDATE atria_room_head/.test(w.query)).length,metadataRows:storage.writes.filter(w=>/INTO atria_room_meta/.test(w.query)).reduce((n,w)=>n+w.rows,0),recoveries:12,finalEpoch:final.epoch};
 }finally{storage.db.close();}
}
const baseline=await measure('baseline',previous),candidate=await measure('candidate',createSqliteRoomStore);
const report={baselineSHA,sourceSHA:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),storageOnly:true,clinicalGuardRepeated:false,providerBillingMeasured:false,networkEmulation:false,baseline,candidate};
assert(candidate.exportAttempts<baseline.exportAttempts);assert(candidate.changedSQLiteRows<baseline.changedSQLiteRows);assert(candidate.returnedCheckpointBytes<baseline.returnedCheckpointBytes);
await mkdir('qa/room-store-cost-results',{recursive:true});await writeFile('qa/room-store-cost-results/comparison.json',JSON.stringify(report,null,2));console.log('ATRIA_ROOM_STORE_COST '+JSON.stringify(report));

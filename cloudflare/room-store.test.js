import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createSqliteRoomStore} from './room-store.js';
export function sqliteStorage(){
 const db=new DatabaseSync(':memory:');let bytes=0;
 return {db,get bytes(){return bytes;},sql:{exec(query,...args){bytes+=args.filter(x=>typeof x==='string').reduce((n,x)=>n+Buffer.byteLength(x),0);const statement=db.prepare(query);return statement.columns().length?statement.all(...args): (statement.run(...args),[]);}},
  transactionSync(fn){db.exec('BEGIN IMMEDIATE');try{const value=fn();db.exec('COMMIT');return value;}catch(error){db.exec('ROLLBACK');throw error;}}};
}
test('SQLite checkpoint journal survives recreation and atomically retains its export watermark',async()=>{
 const storage=sqliteStorage(),make=()=>createSqliteRoomStore(storage,{roomId:'R',compactEvery:4,now:()=>1000});let store=make(),tag=null;
 try{for(let i=0;i<10;i++){tag=await store.compareAndSwap('R',tag,{epoch:i,runtime:{lastWallMs:i,messages:Array.from({length:i},(_,j)=>({id:j}))}});store=make();}
  const saved=await store.read('R');assert.equal(saved.value.epoch,9);assert.equal(saved.value.runtime.messages.length,9);assert.equal(store.pendingProjection().epoch,9);
  assert.equal(await store.compareAndSwap('R','1',{epoch:99}),null);assert.equal((await store.read('R')).value.epoch,9);
  store.projected(8);assert(store.pendingProjection());store.retryProjection();assert.equal(store.pendingProjection().attempts,1);store.projected(9);assert.equal(store.pendingProjection(),null);
 }finally{storage.db.close();}
});

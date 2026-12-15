import {DatabaseSync} from 'node:sqlite';
import {createSqliteRoomStore} from '../../cloudflare/room-store.js';
export function createSqliteRoomRegistry(directory,now){
 const rooms=new Map();let serializedBytes=0;
 function room(id){
  let entry=rooms.get(id);if(entry)return entry;
  const db=new DatabaseSync(directory+'/'+id+'.sqlite');
  const storage={sql:{exec(query,...args){serializedBytes+=args.filter(x=>typeof x==='string').reduce((n,x)=>n+Buffer.byteLength(x),0);const s=db.prepare(query);return s.columns().length?s.all(...args):(s.run(...args),[]);}},
   transactionSync(fn){db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v;}catch(error){db.exec('ROLLBACK');throw error;}}};
  entry={db,store:createSqliteRoomStore(storage,{roomId:id,now})};rooms.set(id,entry);return entry;
 }
 return {read:id=>room(id).store.read(id),compareAndSwap:(id,etag,value)=>room(id).store.compareAndSwap(id,etag,value),
  serializedBytes:()=>serializedBytes,close(){for(const {db} of rooms.values())db.close();}};
}

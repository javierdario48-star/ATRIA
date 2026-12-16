import {immutableReadModel} from '../src/v5/core/immutable-read-model.js';
import {readModelDelta,applyReadModelDelta} from '../src/v5/core/guard-protocol.js';

// The checkpoint journal and outbox watermark share one SQLite transaction.
// A cold object replays committed read-model deltas, never clinical commands.
export function createSqliteRoomStore(storage,{roomId,now=()=>Date.now(),compactEvery=128,projectionMs=30000}={}){
 const sql=storage.sql,rows=(query,...args)=>Array.from(sql.exec(query,...args));
 sql.exec('CREATE TABLE IF NOT EXISTS atria_room_head (room_id TEXT PRIMARY KEY, revision INTEGER NOT NULL, base_revision INTEGER NOT NULL, state TEXT NOT NULL)');
 sql.exec('CREATE TABLE IF NOT EXISTS atria_room_journal (room_id TEXT NOT NULL, revision INTEGER NOT NULL, delta TEXT NOT NULL, PRIMARY KEY(room_id,revision))');
 sql.exec('CREATE TABLE IF NOT EXISTS atria_room_outbox (room_id TEXT PRIMARY KEY, epoch INTEGER NOT NULL, due INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0)');
 sql.exec('CREATE TABLE IF NOT EXISTS atria_room_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
 sql.exec('CREATE TABLE IF NOT EXISTS atria_room_nonces (nonce TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
 sql.exec('CREATE TABLE IF NOT EXISTS atria_room_tickets (token TEXT PRIMARY KEY, expires INTEGER NOT NULL, attachment TEXT NOT NULL)');
 let memo=null;
 const rewardKey=r=>JSON.stringify([r?.runtime?.turn,r?.runtime?.claims,r?.runtime?.session?.progress?.penalties,...(r?.runtime?.sessions||[]).map(([,s])=>s.progress?.penalties)]);
 function read(id){
  if(id!==roomId)throw Error('wrong SQLite room');
  const head=rows('SELECT revision FROM atria_room_head WHERE room_id=?',id)[0];if(!head)return null;
  if(memo?.etag===String(head.revision))return memo;
  const base=rows('SELECT state FROM atria_room_head WHERE room_id=?',id)[0];
  let value=immutableReadModel(JSON.parse(base.state));
  for(const row of rows('SELECT delta FROM atria_room_journal WHERE room_id=? ORDER BY revision',id))value=applyReadModelDelta(value,JSON.parse(row.delta));
  memo={etag:String(head.revision),value};return memo;
 }
 return Object.freeze({
  read:async id=>read(id),
  async compareAndSwap(id,expected,value){
   const previous=read(id),next=immutableReadModel(value,previous?.value);
   const result=storage.transactionSync(()=>{
    const head=rows('SELECT revision,base_revision FROM atria_room_head WHERE room_id=?',id)[0];
    if((head?String(head.revision):null)!==expected)return null;
    const revision=(head?.revision??0)+1;
    if(!head||revision-head.base_revision>=compactEvery){
     sql.exec('INSERT INTO atria_room_head(room_id,revision,base_revision,state) VALUES(?,?,?,?) ON CONFLICT(room_id) DO UPDATE SET revision=excluded.revision,base_revision=excluded.base_revision,state=excluded.state',id,revision,revision,JSON.stringify(next));
     sql.exec('DELETE FROM atria_room_journal WHERE room_id=?',id);
    }else{
     sql.exec('INSERT INTO atria_room_journal(room_id,revision,delta) VALUES(?,?,?)',id,revision,JSON.stringify(readModelDelta(previous.value,next)));
     sql.exec('UPDATE atria_room_head SET revision=? WHERE room_id=?',revision,id);
    }
    const due=now()+(rewardKey(previous?.value)!==rewardKey(next)?0:projectionMs);
    sql.exec('INSERT INTO atria_room_outbox(room_id,epoch,due,attempts) VALUES(?,?,?,0) ON CONFLICT(room_id) DO UPDATE SET epoch=excluded.epoch,due=min(atria_room_outbox.due,excluded.due)',id,next.epoch,due);
    return String(revision);
   });
   if(result)memo={etag:result,value:next};else memo=null;return result;
  },
  pendingProjection(){return rows('SELECT epoch,due,attempts FROM atria_room_outbox WHERE room_id=?',roomId)[0]??null;},
  projected(epoch,captured=null){storage.transactionSync(()=>{
   const pending=this.pendingProjection();if(!pending)return;
   if(pending.epoch<=epoch){sql.exec('DELETE FROM atria_room_outbox WHERE room_id=? AND epoch<=?',roomId,epoch);return;}
   // Native clock commits can arrive while remote projection is in flight.
   // Their durable work remains queued, but the old expired deadline must not
   // create a continuous export loop. New accounting effects stay immediate.
   if(captured&&pending.due<=now()&&rewardKey(captured)===rewardKey(read(roomId)?.value))
    sql.exec('UPDATE atria_room_outbox SET due=?,attempts=0 WHERE room_id=? AND epoch>?',now()+projectionMs,roomId,epoch);
  });},
  retryProjection(){sql.exec('UPDATE atria_room_outbox SET attempts=attempts+1,due=? WHERE room_id=?',now()+Math.min(60000,1000*2**Math.min(6,this.pendingProjection()?.attempts??0)),roomId);},
  getMeta(key){const row=rows('SELECT value FROM atria_room_meta WHERE key=?',key)[0];return row?JSON.parse(row.value):null;},
  putTicket(token,entry){storage.transactionSync(()=>{
   sql.exec('DELETE FROM atria_room_tickets WHERE expires<?',now());
   if(rows('SELECT count(*) AS n FROM atria_room_tickets')[0].n>=32)throw Object.assign(Error('room connection queue full'),{code:'busy'});
   sql.exec('INSERT INTO atria_room_tickets(token,expires,attachment) VALUES(?,?,?)',token,entry.expires,JSON.stringify(entry.attachment));
  });},
  getTicket(token){const row=rows('SELECT expires,attachment FROM atria_room_tickets WHERE token=?',token)[0];return row?{expires:row.expires,attachment:JSON.parse(row.attachment)}:null;},
  deleteTicket(token){sql.exec('DELETE FROM atria_room_tickets WHERE token=?',token);},
  consumeNonce(nonce,expires){return storage.transactionSync(()=>{
   sql.exec('DELETE FROM atria_room_nonces WHERE expires<?',now());
   if(rows('SELECT nonce FROM atria_room_nonces WHERE nonce=?',nonce).length)return false;
   sql.exec('INSERT INTO atria_room_nonces(nonce,expires) VALUES(?,?)',nonce,expires);return true;
  });},
  setMeta(key,value){sql.exec('INSERT INTO atria_room_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE atria_room_meta.value<>excluded.value',key,JSON.stringify(value));},
  deleteMeta(key){sql.exec('DELETE FROM atria_room_meta WHERE key=?',key);}
 });
}

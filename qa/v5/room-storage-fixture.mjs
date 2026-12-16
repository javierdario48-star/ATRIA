// Instrument the actual local SQLite interpreter. These are changed SQL rows
// and returned bytes, not Cloudflare's separately metered/indexed billing rows.
import {DatabaseSync} from 'node:sqlite';
export function roomStorageFixture(){
 const db=new DatabaseSync(':memory:'),writes=[];let returnedStateBytes=0,changedRows=0;
 return {db,writes,get changedRows(){return changedRows;},get returnedStateBytes(){return returnedStateBytes;},resetReadBytes(){returnedStateBytes=0;},sql:{exec(query,...args){
  const statement=db.prepare(query);
  if(statement.columns().length){const rows=statement.all(...args);for(const row of rows)if(typeof row.state==='string')returnedStateBytes+=Buffer.byteLength(row.state);return rows;}
  const result=statement.run(...args);if(result.changes){changedRows+=Number(result.changes);writes.push({query,rows:Number(result.changes)});}return [];
 }},transactionSync(fn){db.exec('BEGIN IMMEDIATE');try{const value=fn();db.exec('COMMIT');return value;}catch(error){db.exec('ROLLBACK');throw error;}}};
}

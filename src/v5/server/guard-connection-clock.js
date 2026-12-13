// Server-owned connectivity clock. No client timestamps or additional writes.
// All contacts share the guard's existing CAS fence and survive worker restart.
export const GUARD_CONNECTION_GRACE_MS=30000;
const participantIds=runtime=>runtime.turn?.participantIds??runtime.members.map(m=>m.id);
export function connectionContacts(record){
 const runtime=record.runtime,participants=new Set(participantIds(runtime));
 if(record.connectionClock?.version!==1||!Array.isArray(record.connectionClock.contacts))return null;
 return new Map(record.connectionClock.contacts.filter(row=>Array.isArray(row)&&row.length===2&&
  participants.has(row[0])&&Number.isSafeInteger(row[1])&&row[1]>=0&&row[1]<=runtime.lastWallMs));
}
export function connectedElapsed(record,at){
 const contacts=connectionContacts(record),anchor=record.runtime.lastWallMs;
 // Old wall-clock checkpoints never recorded presence. We cannot establish
 // that anyone was online; preserve the committed state, not inferred debt.
 if(contacts===null)return {activeElapsedMs:0,discardLegacyDebt:true};
 const lastContact=Math.max(-Infinity,...contacts.values());
 return {activeElapsedMs:Math.max(0,Math.min(at,lastContact+GUARD_CONNECTION_GRACE_MS)-anchor)};
}
export function nextConnectionClock(record,runtime,actorId,at){
 const participants=new Set(participantIds(runtime)),contacts=connectionContacts(record)??new Map();
 for(const [id,time] of contacts)if(!participants.has(id)||at-time>GUARD_CONNECTION_GRACE_MS)contacts.delete(id);
 if(participants.has(actorId))contacts.set(actorId,at);
 return {version:1,contacts:[...contacts]};
}
export function connectionView(record,at){
 const contacts=connectionContacts(record)??new Map(),participants=new Set(participantIds(record.runtime));
 const doctors=record.runtime.members.map(({id})=>({id,status:!participants.has(id)?'left':
  contacts.has(id)&&at-contacts.get(id)<=GUARD_CONNECTION_GRACE_MS?'connected':'disconnected'}));
 return {graceMs:GUARD_CONNECTION_GRACE_MS,doctors,allDisconnected:!doctors.some(d=>d.status==='connected')};
}

import {studyEvidenceId} from './study-evidence.js';

// Expand into ordinary native intents before the existing authority allocates
// event IDs. No synthetic panel order or result is written.
export function expandStudyGroupIntents(c,intents,orders=[],uid){
 if(!c?.studyOrderGroups||!intents?.length)return intents;
 const groups=c.studyOrderGroups,byId=new Map(c.studies.map(s=>[s.id,s])),seen=new Set(),out=[];
 const existing=new Set(orders.filter(o=>o.patientUid===uid&&o.status==='done'&&typeof o.result==='string'&&o.result.trim()&&o.sourceEventId).map(o=>studyEvidenceId(c,o.id)));
 const add=i=>{
  if(i.kind!=='study.request'){out.push(i);return;}
  const key=JSON.stringify([studyEvidenceId(c,i.id),!!i.series,!!i.control,i.quantity??null,!!i.additional]);
  if(!seen.has(key)){seen.add(key);out.push(i);}
 };
 for(const i of intents){
  const parent=studyEvidenceId(c,i.id);
  const members=i.kind==='study.request'&&!i.series&&i.quantity===undefined&&!i.additional?groups[parent]:null;
  if(!members){add(i);continue;}
  const chosen=i.control||members.every(id=>existing.has(id))?members:members.filter(id=>!existing.has(id));
  for(const id of chosen)add({...i,id,clause:byId.get(id).label,count:1});
 }
 return out;
}

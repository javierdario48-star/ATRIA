// R10U reference characterization only; never import this into runtime.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const expected='372f67773c3918f2edec7f89e322189c424989858d92c7426c03cdbf363582a1';
const path=process.argv[2];
if(!path) throw Error('Usage: node qa/v5/r10u-reference-audit.mjs <original R10U HTML>');
const bytes=readFileSync(path);
assert.equal(createHash('sha256').update(bytes).digest('hex'),expected,'Only the pinned reference may execute');
const html=bytes.toString('utf8');
const script=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(x=>x[1]).sort((a,b)=>b.length-a.length)[0];
const marker='let n=await Cf({document,window,content:A,signal:r5.signal';
assert.equal(script.split(marker).length,2,'Unique instrumentation boundary');
globalThis.window=globalThis;
globalThis.location={href:'http://localhost/'};
globalThis.document={body:{dataset:{}},getElementById(){return {}}};
globalThis.fetch=async()=>{throw Error('Network forbidden in reference audit')};
// Stop before browser boot. Same JS realm required by plain JSON validation.
eval(script.replace(marker,'globalThis.referenceAudit={content:A,profiles:atriaR10,batches:atriaStudyBatches};return;'+marker));
assert.ok(globalThis.referenceAudit,'Reference composition did not complete');
const {content,profiles,batches}=globalThis.referenceAudit;
const candidates=content.cases.filter(c=>c.clinicalRevision==='v2-candidate');
const counts={passed:0,failed:0},failures=[];
function check(name,ok){counts[ok?'passed':'failed']++;if(!ok)failures.push(name);}
const cases=candidates.map(c=>{
 const ids=new Set(c.studies.map(s=>s.id)),groups=c.studyOrderGroups||{};
 check(c.id+' unique study IDs',ids.size===c.studies.length);
 for(const [parent,children] of Object.entries(groups)){
  check(c.id+' valid group '+parent,ids.has(parent)&&children.every(x=>ids.has(x))&&!children.includes(parent)&&new Set(children).size===children.length);
  const uid='test-'+c.id;
  const out=batches.expand(c,[{kind:'study.request',id:parent}],[],uid);
  check(c.id+' expansion '+parent,JSON.stringify(out.map(x=>x.id))===JSON.stringify(children));
 }
 const seen=new Set();
 if(c.clinicalProfiles)for(let i=0;i<64;i++){
  const uid='audit-'+i,a=profiles.resolve(c,uid),b=profiles.resolve(c,uid);
  check(c.id+' profile determinism '+i,JSON.stringify(a)===JSON.stringify(b));
  seen.add(a.profile.id);
 }
 return {id:c.id,studies:c.studies.length,groups:Object.keys(groups).length,profiles:c.clinicalProfiles?.profiles.map(p=>p.id)||[],sampledProfiles:[...seen],visuals:Object.keys(c.visualStudies?.studies||{}).length};
});
console.log(JSON.stringify({source:'Instrumented reference content only; not end-to-end',sha256:expected,caseCount:content.cases.length,candidates:cases,counts,failures},null,2));
if(counts.failed)process.exitCode=1;

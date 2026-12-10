import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {clinicalContent} from '../../src/v5/server/content.js';
import {obstructiveV2Candidates} from '../../src/v5/content/packs/obstructive-v2-candidates.js';
import {runAnamnesis} from './personality-anamnesis-bots.mjs';
import {interviewQuality} from './personality-conversation-metrics.mjs';
const report={sha:process.env.GITHUB_SHA||null,expected:80,completed:0,turns:0,findings:[]};
for(const c of obstructiveV2Candidates)for(const revision of ['v1','v2']){
 const content=revision==='v1'?clinicalContent:{...clinicalContent,cases:clinicalContent.cases.map(x=>x.id===c.id?c:x)};
 const data=content.cases.find(x=>x.id===c.id);
 for(let i=0;i<20;i++)try{
  const row=await runAnamnesis(data,content,{index:i,profileIndex:i,mode:'solo',recover:i%5===0});
  const failures=[...row.failures,...interviewQuality(row).failures];report.turns+=row.rows.length;
  if(row.rows.length===15&&row.rows.every(t=>t.status==='executed'&&t.answer))report.completed++;else failures.push('incomplete-anamnesis');
  if(failures.length)report.findings.push({caseId:c.id,revision,profile:i,failures});
 }catch(e){report.findings.push({caseId:c.id,revision,profile:i,error:String(e.message)});}
}
await mkdir('qa/v5-obstructive-personality',{recursive:true});await writeFile('qa/v5-obstructive-personality/summary.json',JSON.stringify(report,null,2)+'\n');
console.log('ATRIA_OBSTRUCTIVE_PERSONALITY '+JSON.stringify({expected:report.expected,completed:report.completed,turns:report.turns,findings:report.findings.length}));
assert.equal(report.completed,report.expected);assert.equal(report.findings.length,0);

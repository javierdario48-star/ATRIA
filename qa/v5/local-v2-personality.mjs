// Focused V2 oracle; independent public anamnesis, not a simulated multiplayer claim.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {localV2Content} from './local-v2-content.mjs';
import {runAnamnesis} from './personality-anamnesis-bots.mjs';
import {interviewQuality} from './personality-conversation-metrics.mjs';
const content=localV2Content(),report={sha:process.env.GITHUB_SHA||null,caseCount:content.cases.length,expected:80,completed:0,turns:0,failures:[]};
for(const [i,c] of content.cases.entries())for(let profile=0;profile<20;profile++){
 try{
  const row=await runAnamnesis(c,content,{index:profile,profileIndex:profile,mode:'solo',recover:profile%5===0});
  const quality=interviewQuality(row),failures=[...row.failures,...quality.failures];
  report.turns+=row.rows.length;if(row.rows.length===15&&row.rows.every(t=>t.status==='executed'&&t.answer))report.completed++;
  else failures.push('incomplete-anamnesis');
  if(failures.length)report.failures.push({caseId:c.id,profile,failures});
 }catch(error){report.failures.push({caseId:c.id,profile,failures:[error.name||'Error']});}
}
await mkdir('qa/v5-local-v2-personality-results',{recursive:true});
await writeFile('qa/v5-local-v2-personality-results/summary.json',JSON.stringify(report,null,2)+'\n');
console.log('ATRIA_V2_PERSONALITY '+JSON.stringify({completed:report.completed,turns:report.turns,failed:report.failures.length,byCase:Object.fromEntries(content.cases.map(c=>[c.id,report.failures.filter(x=>x.caseId===c.id).length]))}));
assert.equal(report.completed,80);assert.equal(report.failures.length,0,'V2 anamnesis still requires clinical review');

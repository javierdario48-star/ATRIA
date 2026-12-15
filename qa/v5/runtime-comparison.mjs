// Four complete equivalent native guards; original source gets instrumentation
// only in an isolated detached worktree. No clinical behavior is replaced.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,cpSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
const root=process.cwd(),players=Number(process.env.ATRIA_PLAYERS||4);
assert([1,2,3,4].includes(players));
const baseline='826ffa2e6740cacbe53f2d414e5eba295e328081';
const candidate=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const directory=mkdtempSync(path.join(tmpdir(),'atria-runtime-comparison-'));
const worktree=path.join(directory,'baseline'),output=path.join(root,'qa/runtime-comparison-results/'+players);
mkdirSync(output,{recursive:true});
const run=(command,args,options={})=>execFileSync(command,args,{stdio:'inherit',...options});
run('git',['fetch','--no-tags','--depth=1','origin',baseline]);
run('git',['worktree','add','--detach',worktree,baseline]);
try{
 cpSync(path.join(root,'qa/v5/r10u-full-guard-benchmark.mjs'),path.join(worktree,'qa/v5/r10u-full-guard-benchmark.mjs'));
 cpSync(path.join(root,'src/v5/core/runtime-metrics.js'),path.join(worktree,'src/v5/core/runtime-metrics.js'));
 const authority=path.join(worktree,'src/v5/server/durable-guard-authority.js');
 let source=readFileSync(authority,'utf8');
 const original="import {createGuardRuntime} from '../clinical/guard-runtime.js';";
 assert.equal(source.split(original).length,2);
 source=source.replace(original,"import {createGuardRuntime as nativeFactory} from '../clinical/guard-runtime.js';\nimport {runtimeMetrics} from '../core/runtime-metrics.js';\nconst createGuardRuntime=options=>runtimeMetrics.measure('authority.reconstruct',()=>{runtimeMetrics.count('runtime.constructions');return nativeFactory(options);});");
 source=source.replaceAll('await runtime.checkpoint()',"await runtimeMetrics.measure('authority.checkpoint',()=>runtime.checkpoint())");
 writeFileSync(authority,source);
 const variants=[
  {name:'baseline',cwd:worktree,sha:baseline,resident:false,streaming:false},
  {name:'client-and-shared-projections',cwd:root,sha:candidate,resident:false,streaming:false},
  {name:'resident-http',cwd:root,sha:candidate,resident:true,streaming:false},
  {name:'integral',cwd:root,sha:candidate,resident:true,streaming:true}
 ],reports=[];
 for(const v of variants){
  const env={...process.env,GITHUB_SHA:v.sha,ATRIA_PLAYERS:String(players),ATRIA_BENCHMARK_SECONDS:'1440',
   ATRIA_BENCHMARK_VARIANT:v.name,ATRIA_BENCHMARK_RESIDENT:v.resident?'1':'0',ATRIA_BENCHMARK_STREAMING:v.streaming?'1':'0'};
  run(process.execPath,['qa/v5/r10u-full-guard-benchmark.mjs'],{cwd:v.cwd,env});
  const base=path.join(v.cwd,'qa/r10u-benchmark-results');
  const report=JSON.parse(readFileSync(path.join(base,v.name+'-'+players+'-'+(players===1?'solo':'coop')+'-1440.json'),'utf8'));
  const metrics=JSON.parse(readFileSync(path.join(base,v.name+'-metrics-'+players+'.json'),'utf8'));
  const stream=v.streaming?JSON.parse(readFileSync(path.join(base,v.name+'-stream-'+players+'.json'),'utf8')):null;
  cpSync(base,path.join(output,v.name),{recursive:true});
  reports.push({variant:v.name,sourceSha:v.sha,report,metrics,stream});
 }
 assert(reports.every(r=>r.report.passed&&r.report.clock===1440&&r.report.admissions===6));
 const wire=r=>r.report.http.requestBytes+r.report.http.responseBytes+(r.stream?.requestBytes??0)+(r.stream?.responseBytes??0);
 const baseBytes=wire(reports[0]);
 const summaries=reports.map(r=>({variant:r.variant,sourceSha:r.sourceSha,wirePayloadBytes:wire(r),responseBytes:r.report.http.responseBytes+(r.stream?.responseBytes??0),
  reduction:1-wire(r)/baseBytes,processCpuMs:r.report.processCpuMs,peakRssKB:r.report.peakRssKB,
  runtimeConstructions:r.metrics.counts['runtime.constructions'],persistedBytes:r.report.persistence.serializedBytes??null,clinical:r.report.clinical,
  clinicalAcknowledgementMs:r.metrics.timings['client.clinicalAcknowledgement']}));
 for(const r of reports)for(const key of ['completedOrders','closed','claims'])assert.equal(r.report.clinical[key],reports[0].report.clinical[key],'clinical parity '+r.variant+' '+key);
 const result={summaries,trafficReduction90Percent:summaries.at(-1).reduction>=.90,candidateSha:candidate,baselineSha:baseline,players,reports,
  caveats:['Virtual 1440s guard; no network throttling or physical device','One runner, sequential child processes; Node CPU includes bots','Stage 2 includes shared read projections as well as client changes','Count HTTP and WebSocket bytes; these are not live Cloudflare bills']};
 writeFileSync(path.join(output,'comparison.json'),JSON.stringify(result,null,2));
 console.log('ATRIA_RUNTIME_COMPARISON '+JSON.stringify(result));
}finally{run('git',['worktree','remove','--force',worktree]);}

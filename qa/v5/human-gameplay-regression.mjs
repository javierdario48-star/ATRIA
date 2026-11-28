// Native regression for human-reported issues, all 55 originals + 4 revisions.
// Each row has its actual authority, evidence, revision, seed and outcome.
// The comparison never swaps a V1 into the live production catalog.
import assert from 'node:assert/strict';
import {mkdir,writeFile,appendFile} from 'node:fs/promises';
import {clinicalContent} from '../../src/v5/server/content.js';
import {stagedV2Candidates} from '../../src/v5/content/packs/v2-staging-candidates.js';
import {runClinicalCaseScenario} from './certify-clinical-cases.mjs';
import {treatmentProgress} from '../../src/v5/clinical/treatment-progress.js';
const modes=['solo','apprentice','coop','competitive'];
const originals=clinicalContent.cases,variants=stagedV2Candidates;
assert.equal(originals.length,55);assert.equal(variants.length,4);
const catalog=[...originals.map(c=>({c,revision:'v1'})),...variants.map(c=>({c,revision:'v2'}))];
const plan=catalog.flatMap(({c,revision},i)=>['competent','no-allergy-question'].map((profile,j)=>({c,revision,profile,mode:modes[(i+j)%4],label:profile})));
for(const mode of modes)plan.push({c:variants.find(c=>c.id==='NEUR-01'),revision:'v2',profile:'competent',mode,label:'deliberate-omit-glucose'});
// Exercise every V2 in every mode; the original 122 rows keep their seeds.
for(const c of variants)for(const mode of modes)if(!plan.some(x=>x.c.id===c.id&&x.revision==='v2'&&x.mode===mode&&x.label==='competent'))plan.push({c,revision:'v2',profile:'competent',mode,label:'competent'});
assert.equal(plan.length,134);
const shard=Number(process.argv[2]||0),shards=Number(process.argv[3]||8);
assert(Number.isInteger(shard)&&shard>=0&&shard<shards);
const out='qa/v5-human-regressions/shard-'+shard;await mkdir(out,{recursive:true});await writeFile(out+'/rows.jsonl','');
const report={sha:process.env.GITHUB_SHA||null,shard,shards,expected:plan.filter((_,i)=>i%shards===shard).length,executed:0,passed:0,review:0,findings:[]};
for(let i=shard;i<plan.length;i+=shards){
 const {c,revision,profile,mode,label}=plan[i],seed='human-regression-2026-11-28:'+c.id+':'+revision+':'+mode+':'+label;
 const staged=revision==='v2'?{...clinicalContent,cases:originals.map(x=>x.id===c.id?c:x)}:clinicalContent;
 const flags=new Set();let activeSamples=0,companionSamples=0,run;
 try{
  run=await runClinicalCaseScenario(c,{content:staged,mode,profile,seed,horizon:1440,recovery:true,traceEvery:60,
   ...(label==='deliberate-omit-glucose'?{preferredDestination:'sala',qaPerturbation:{omitStudyIds:['g_neur01_glucose'],allowUnsafeIndications:['alteplase_stroke']}}:{}),
   source:{kind:'human-regression',revision,label},
   onObservation:s=>{
    const p=s.patient;if(!p?.uid)return;
    if(c.clinicalPolicy?.historySource?.kind==='companion'){
     for(const m of s.messages||[])if(m.speakerKind==='companion'){
      companionSamples++;
      if(/^(?:Familiar(?: acompañante)?|Acompañante)(?: \(anamnesis indirecta\))?:/i.test(m.text))flags.add('duplicated witness prefix');
     }
    }
    if((p.administrationLog||[]).some(x=>x.status==='administering')){
     activeSamples++;
     const rows=treatmentProgress(p,s.clock);
     for(const x of p.administrationLog.filter(x=>x.status==='administering'&&x.patientUid===p.uid)){
      const progress=rows.find(r=>r.eventId===x.sourceEventId);
      if(!p.caseEnded&&!p.patientDied&&(!progress||progress.phase!=='administering'||progress.fraction!==x.deliveryFraction))flags.add('native infusion projection mismatch');
     }
    }
   }});
  if(!run.initial||!run.final||!run.evidenceDigest)flags.add('incomplete native evidence');
  for(const k of ['clock','nursing','persistence','sync','performanceXP'])if(run.integrityChecks?.[k]!==true)flags.add('runtime integrity '+k);
  const close=run.closureReceipt;
  if(close?.closed){
   const d=close.debrief;
   if(!d||d.score!==close.quality?.score||!Array.isArray(d.missing))flags.add('missing native debrief');
   else{
    if(d.earned.reduce((n,x)=>n+x.points,0)+d.deductions.reduce((n,x)=>n+x.points,0)!==d.score)flags.add('score reconciliation');
    if(close.handoff?.continuingAdministrations?.some(x=>d.missing.some(m=>m.includes(x.id))))flags.add('ongoing treatment presented as missing');
    if((close.quality?.extraStudies||0)!==(d.unnecessaryStudies||[]).length)flags.add('penalized study receipt count mismatch');
    for(const item of d.unnecessaryStudies||[])if(!item.label||!run.studies.some(s=>s.sourceEventId===item.sourceEventId&&s.id===item.id))flags.add('extra study not attributable to native order');
    for(const text of d.missing){
     if((c.intents||[]).some(x=>typeof x.reveal==='string'&&x.reveal.length>15&&text.includes(x.reveal)))flags.add('debrief leaks history answer');
     if((c.studies||[]).some(x=>typeof x.result==='string'&&x.result.length>15&&text.includes(x.result)))flags.add('debrief leaks study result');
    }
    if(profile==='no-allergy-question'&&(c.requiredHistory||[]).includes('allergies')&&
     !(run.history||[]).some(x=>x.id==='allergies')&&d.score<100&&close.quality.history<15&&
     !d.missing.some(x=>/Preguntar alergias/i.test(x)))flags.add('missing allergy action in debrief');
   }
   if(run.xpReceipts?.length!==1)flags.add('closure XP not unique');
  }
  if(profile==='competent'&&label!=='deliberate-omit-glucose'&&!run.passed)flags.add('competent care not certified: '+JSON.stringify(run.failures));
  if(label==='deliberate-omit-glucose'){
   if(run.studies.some(x=>x.id==='g_neur01_glucose'&&x.status==='done'))flags.add('omission not exercised');
   if(!run.administrations.some(x=>x.id==='alteplase_stroke'&&x.dose?.amount>0&&x.sourceEventId))flags.add('actual lysis not delivered');
   if(!close?.closed||close.destination!=='sala')flags.add('safe ward transfer after omission not achieved');
   if(!(close?.quality?.studies<15)||!close?.debrief?.missing?.some(x=>/glucemia/i.test(x)))flags.add('glucose omission not reflected in learning report');
  }
 }catch(error){flags.add(String(error.stack||error));}
 const row={index:i,caseId:c.id,revision,profile,mode,label,seed,status:flags.size?'review':'pass',findings:[...flags],
  outcome:run?.outcome||'incomplete',activeSamples,companionSamples,evidenceDigest:run?.evidenceDigest||null};
 await appendFile(out+'/rows.jsonl',JSON.stringify(row)+'\n');
 if(flags.size||label==='deliberate-omit-glucose')await writeFile(out+'/scenario-'+i+'.json',JSON.stringify({row,run},null,2));
 report.executed++;report[flags.size?'review':'passed']++;
 if(flags.size)report.findings.push(row);
 await writeFile(out+'/summary.json',JSON.stringify(report,null,2)+'\n');
 console.log('ATRIA_HUMAN_REGRESSION '+JSON.stringify(row));
}
console.log('ATRIA_HUMAN_SUMMARY '+JSON.stringify(report));
if(report.review||report.executed!==report.expected)process.exitCode=1;

import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServerClinicalContent,clinicalContent} from './content.js';
const certifiedContent=createServerClinicalContent({release:'certified'});
import {R10U_STAGING_RELEASE} from '../content/clinical-release.js';
import {r10uReferenceStudies} from '../content/packs/r10u-reference-studies/index.js';
import {projectStudyEvidence} from '../clinical/study-evidence.js';
import {expandStudyGroupIntents} from '../clinical/study-batches.js';

test('R10U extracted reference matches the original offline data digest',()=>{
 assert.equal(createHash('sha256').update(JSON.stringify(r10uReferenceStudies)).digest('hex'),'82406279f2eb98513b8163f1f924d83154e1ab1355c449143266d01c0e4e01b6');
});
test('R10U staging composes ten candidates through native compiler while retaining the explicit certified catalog',()=>{
 const content=createServerClinicalContent({release:R10U_STAGING_RELEASE});
 const cases=content.cases.filter(c=>c.clinicalRevision==='v2-candidate');
 assert.equal(cases.length,10);
 assert.equal(cases.reduce((n,c)=>n+c.studies.length,0),238);
 assert.equal(content.cases.length,55);
 assert.equal(new Set(content.cases.map(c=>c.id)).size,55);
 assert.equal(certifiedContent.cases.filter(c=>c.clinicalRevision==='v2-candidate').length,0);
 assert.deepEqual(clinicalContent.cases,content.cases,'active release must be the staged catalog');
 for(const ref of r10uReferenceStudies){
  const c=cases.find(x=>x.id===ref.id);
  assert.deepEqual(c.studies.map(x=>x.id),ref.studies.map(x=>x.id),c.id);
  assert.deepEqual(c.studyOrderGroups,ref.studyOrderGroups,c.id);
  for(const row of ref.studies){
   const got=c.studies.find(x=>x.id===row.id);
   for(const field of ['result','label','type','delay','protocolKey','dynamic','repeatable','chestAcquisition','administrativeRequest'])
    assert.deepEqual(got[field],row[field],c.id+' '+row.id+' '+field);
  }
  for(const [parent,children] of Object.entries(c.studyOrderGroups)){
   const expanded=expandStudyGroupIntents(c,[{kind:'study.request',id:parent}],[],'uid');
   assert.deepEqual(expanded.map(x=>x.id),children,c.id+' '+parent);
   assert(!projectStudyEvidence(c,children.slice(0,-1)).has(parent));
   assert(projectStudyEvidence(c,children).has(parent));
  }
 }
});

test('R10U dialogue content preserves authored variation and directed history',()=>{
 const cases=createServerClinicalContent({release:R10U_STAGING_RELEASE}).cases.filter(c=>c.clinicalRevision==='v2-candidate');
 for(const c of cases){
  assert.equal(c.variation.openings.length,3,c.id);
  assert.equal(c.variation.personalities.length,4,c.id);
  assert(Object.keys(c.mentorHistory).length>=2,c.id);
  assert(Object.values(c.mentorHistory).every(h=>typeof h==='string'&&h.startsWith('Pregunta')),c.id);
 }
 const card=cases.find(c=>c.id==='CARD-01');
 assert.match(card.intents.find(i=>i.id==='onset').answers[0],/Hace 70 minutos/);
 const stroke=cases.find(c=>c.id==='NEUR-01');
 assert(stroke.intents.find(i=>i.id==='risk').keys.includes('mrs basal'));
});

test('R10U authored exam and relevant studies survive native compilation',()=>{
 const cases=createServerClinicalContent({release:R10U_STAGING_RELEASE}).cases.filter(c=>c.clinicalRevision==='v2-candidate');
 for(const c of cases){
  assert(c.studyPartialCoverage.peri_rx.note.includes('no está modelada'));
  assert((c.clinicalPolicy.closure.relevantStudies||[]).every(id=>c.studies.some(s=>s.id===id)));
 }
 for(const id of ['RESP-05','CARD-03','CARD-08','NEUR-01'])assert(cases.find(c=>c.id===id).physicalExam.extremities.palpation);
 assert(cases.find(c=>c.id==='CARD-03').clinicalPolicy.closure.relevantStudies.includes('g_card03_echo_component'));
});

test('R10U reperfusion label is prospective across all three cases and the shared catalogue',()=>{
 const candidate=createServerClinicalContent({release:R10U_STAGING_RELEASE});
 for(const id of ['CARD-01','CARD-02','CARD-10'])assert.equal(candidate.cases.find(c=>c.id===id).interventions.find(t=>t.id==='coronary_reperfusion').label,'Angioplastia coronaria urgente');
 assert.equal(candidate.therapies.find(t=>t.id==='coronary_reperfusion').label,'Angioplastia coronaria urgente');
 assert.equal(certifiedContent.therapies.find(t=>t.id==='coronary_reperfusion').label,'Angioplastia coronaria urgente realizada');
});
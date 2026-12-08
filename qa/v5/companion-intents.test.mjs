import test from 'node:test';
import assert from 'node:assert/strict';
import {companions,intent} from './companion-intents.mjs';
import {createCompanionAudit} from './companion-audit.mjs';
const [m,l]=companions;
test('natural addressed instructions are explicit and isolated by role',()=>{
 assert.equal(intent('Martín, toma signos',m).command,'/signos');
 assert.equal(intent('Martín, toma signos',l),null);
 assert.equal(intent('Lucía, pedí hemograma',l).query,'hemograma');
 assert.equal(intent('Lucía, preguntale cuándo comenzaron los síntomas',l).command,'¿cuándo comenzaron los síntomas?');
 assert.equal(intent('Martín, espera',m).kind,'hold');
 assert.equal(intent('Martín, cerrá caso',m).kind,'clarify');
 assert.equal(intent('Martín, cerrá a sala',m).command,'/disposicion sala');
 assert.equal(intent('Martín, no hagas nada',m).kind,'hold');
 assert.equal(intent('Martín, administra algo',m).kind,'clarify');
});
test('audit only compares same shared patient and authoritative epoch, and distinguishes bot issues',()=>{
 const a=createCompanionAudit();
 const view=(epoch,ended=false,mode='coop')=>({epoch,clinical:{room:{roomId:'R'},shift:{mode},patient:{uid:'P',liveVitals:{},caseEnded:ended}}});
 a.response('A',200,view(1),{});a.response('B',200,view(2,true),{});
 assert.equal(a.report().findings.length,0);
 a.response('B',200,view(1,true,'competitive'),{});
 assert.equal(a.report().findings.length,0);
 a.response('B',200,view(1,true),{});
 assert.equal(a.report().findings[0].kind,'shared-state-mismatch');
 a.botIssue('A','selector','Timeout');assert.equal(a.report().findings.length,1);
 a.error('A','TypeError');assert.equal(a.report().findings.length,2);
});

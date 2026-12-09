import test from 'node:test';
import assert from 'node:assert/strict';
import {stagedV2Candidates} from './v2-staging-candidates.js';
import {validateV2GraphStructure} from './v2-graph-schema.js';
import {validateClinicalGraph} from '../../clinical/clinical-graph-observer.js';
test('four staged V2 graphs satisfy complete authoring and native observation contracts',()=>{
 assert.equal(stagedV2Candidates.length,4);
 for(const c of stagedV2Candidates){assert.deepEqual(validateV2GraphStructure(c.clinicalGraph,c),[],c.id);assert.deepEqual(validateClinicalGraph(c.clinicalGraph,c),[],c.id);}
});
test('authoring rejects missing branches, duplicate nodes, duplicate terminal and missing rationale',()=>{
 const c=stagedV2Candidates[0],copy=()=>structuredClone(c.clinicalGraph);
 let g=copy();g.edges=g.edges.filter(e=>e.id!=='rescue');assert(validateV2GraphStructure(g,c).some(e=>e.includes('rescue')));
 g=copy();g.nodes.push(g.nodes[0]);assert(validateV2GraphStructure(g,c).some(e=>e.includes('duplicate')));
 g=copy();const edge=g.edges.find(e=>e.when==='alta');g.edges.push({...edge,id:'duplicate-alta'});assert(validateV2GraphStructure(g,c).some(e=>e.includes('unique native closure')));
 g=copy();delete g.treatmentFamilies.T6.reason;assert(validateV2GraphStructure(g,c).some(e=>e.includes('T6')));
 g=copy();delete g.evolutionFamilies.E4;assert(validateV2GraphStructure(g,c).some(e=>e.includes('E4')));
 g=copy();delete g.destinations.uti;assert(validateV2GraphStructure(g,c).some(e=>e.includes('uti')));
});

test('rejects contradictory destination metadata and receiver bypass in authored graph',()=>{
 for(const c of stagedV2Candidates){
  const graph=structuredClone(c.clinicalGraph),d=c.clinicalPolicy.closure.destinations[0];
  graph.destinations[d]='unsupported';
  assert(validateV2GraphStructure(graph,c).some(e=>e.includes('contradictory destination declaration '+d)));
  const edge=graph.edges.find(e=>e.when===d);edge.from=edge.from==='accepted'?'reassessment':'accepted';
  assert(validateV2GraphStructure(graph,c).some(e=>e.includes('invalid unique native closure edge '+d)));
 }
});
test('authoring rejects duplicate common edges even when the first edge is valid',()=>{
 const c=stagedV2Candidates[0],graph=structuredClone(c.clinicalGraph);graph.edges.push({...graph.edges[0]});
 assert(validateV2GraphStructure(graph,c).some(e=>e.includes('duplicate or missing graph edge identity')));
});

test('historical destination prose is accepted only in its semantic class',()=>{
 for(const c of stagedV2Candidates){
  const g=structuredClone(c.clinicalGraph),d=c.clinicalPolicy.closure.destinations[0];
  g.destinations[d]='reject-unless-public-evidence-supports-another-protocol';
  assert(validateV2GraphStructure(g,c).some(e=>e.includes('contradictory destination declaration '+d)));
  g.destinations[d]='unrecognized arbitrary label';
  assert(validateV2GraphStructure(g,c).some(e=>e.includes('contradictory destination declaration '+d)));
 }
});

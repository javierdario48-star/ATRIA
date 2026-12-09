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

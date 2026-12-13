// Reusable V2 authoring helper. No clinical execution, catalog activation,
// clinical permission, scoring, clock, or physiology.
import {defineClinicalCase} from '../clinical-case-definition.js';
import {withUniversalStudyProtocols} from '../../clinical/r10u-universal-protocols.js';
import {withPatientVariation} from '../legacy-patient-variation.js';
import {validateClinicalGraph} from '../../clinical/clinical-graph-observer.js';
import {assertConcreteV2Care} from './v2-concrete-care.js';
import {makeV2Graph,validateV2GraphStructure} from './v2-graph-schema.js';
export {makeV2Graph} from './v2-graph-schema.js';
export function createV2Revision(original,{source,packId,graph,historyAliases={},escalationDestinations,universalStudyProtocols=false}){
 if(!original||!source||!packId)throw Error('explicit V1 revision identity required');
 const candidate=structuredClone(withPatientVariation(original));
 candidate.clinicalRevision='v2-candidate';candidate.revisionSource=source;
 candidate.variation.independentComplicationDraws=true;
 if(universalStudyProtocols)candidate.studies=withUniversalStudyProtocols(candidate.studies);
 if(escalationDestinations!==undefined){
  if(!Array.isArray(escalationDestinations)||escalationDestinations.some(d=>!candidate.clinicalPolicy.closure.destinations.includes(d)))throw Error('invalid escalation destinations');
  candidate.clinicalPolicy.closure.escalationDestinations=[...new Set(escalationDestinations)];
 }
 for(const [id,aliases] of Object.entries(historyAliases)){
  const intent=candidate.intents.find(x=>x.id===id);
  if(!intent||!Array.isArray(aliases)||aliases.some(x=>typeof x!=='string'||!x.trim()))throw Error('invalid authored history alias '+id);
  intent.keys=[...new Set([...intent.keys,...aliases])];
 }
 candidate.clinicalGraph=typeof graph==='function'?graph(candidate):structuredClone(graph);
 const c=defineClinicalCase(candidate),errors=[...validateClinicalGraph(c.clinicalGraph,c),...validateV2GraphStructure(c.clinicalGraph,c)];
 assertConcreteV2Care(c);
 if(errors.length)throw Error(errors.join('; '));
 return Object.freeze({schemaVersion:1,packId,version:'2.0.0-candidate.1',cases:[Object.freeze(c)]});
}

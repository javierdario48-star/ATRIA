// Shared staging compiler; never changes case identity or certificate data.
import {compileClinicalCasePack} from './compile-clinical-case-pack.js';
import {CLINICAL_POLICY_REGISTRIES} from '../clinical/clinical-policy-registry.js';
export function stageClinicalRevisions(baseCases,additionalCases,packs){
 const original=[...baseCases,...additionalCases], replacements=new Map();
 for(const pack of packs){
  const ids=pack.cases.map(c=>c.id);
  if(ids.some(id=>!original.some(c=>c.id===id)||replacements.has(id)))throw Error('Unknown/duplicate clinical revision');
  const compiled=compileClinicalCasePack(pack,{...CLINICAL_POLICY_REGISTRIES,
   existingCaseIds:original.filter(c=>!ids.includes(c.id)).map(c=>c.id)});
  if(!compiled.ok)throw Error(compiled.errors.join('; '));
  for(const c of compiled.cases){
   if(c.clinicalRevision!=='v2-candidate'||!c.clinicalGraph)throw Error('Missing explicit revision');
   replacements.set(c.id,c);
  }
 }
 const replace=c=>replacements.get(c.id)||c;
 const result={baseCases:baseCases.map(replace),additionalCases:additionalCases.map(replace)};
 const combined=[...result.baseCases,...result.additionalCases];
 if(combined.length!==original.length||new Set(combined.map(c=>c.id)).size!==original.length)throw Error('Clinical revision identity drift');
 return result;
}

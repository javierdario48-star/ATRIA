// Release choice is source-owned, never selected by a clinical HTTP request.
import {readCertifiedCaseCatalog} from './certified-case-catalog.js';
import {createClinicalContent} from './clinical-content.js';
import {CLINICAL_POLICY_REGISTRIES} from '../clinical/clinical-policy-registry.js';
import {tenVisualV2Packs} from './packs/ten-visual-v2-packs.js';
import {applyR10UStudyRevision} from './r10u-study-revision.js';
import {resp01R10UStudies} from './packs/r10u-resp01-studies.js';
import {r10uReferenceStudies} from './packs/r10u-reference-studies/index.js';
import {referenceStudyRevision} from './r10u-reference-revision.js';
import {applyR10UDialogue} from './packs/r10u-dialogue.js';

// Uncertified candidates remain opt-in. Never change this default until the
// clinical, browser and online release gates have passed.
export const ACTIVE_CLINICAL_RELEASE='certified';
export const R10U_PILOT_RELEASE='r10u-resp01-pilot';
export const R10U_STAGING_RELEASE='r10u-ten-staging';
export function createReleaseClinicalContent(base,certifiedCatalog,{release=ACTIVE_CLINICAL_RELEASE}={}){
 const catalog=readCertifiedCaseCatalog(certifiedCatalog,{...CLINICAL_POLICY_REGISTRIES,existingCaseIds:base.cases.map(c=>c.id)});
 if(!catalog.ok)throw Error('Uncertified clinical catalog: '+catalog.errors.join('; '));
 if(release==='certified')return createClinicalContent(base,{additionalCases:catalog.cases});
 if(![R10U_PILOT_RELEASE,R10U_STAGING_RELEASE].includes(release))throw Error('Unknown clinical release '+release);
 const isPilot=release===R10U_PILOT_RELEASE;
 const packs=isPilot?tenVisualV2Packs.filter(p=>p.cases.some(c=>c.id==='RESP-01')):tenVisualV2Packs;
 if(isPilot&&(packs.length!==1||packs[0].cases.length!==1))throw Error('Unexpected pilot pack scope');
 const source=new Map(r10uReferenceStudies.map(x=>[x.id,x]));
 const revisionPacks=packs.map(p=>({...p,cases:p.cases.map(c=>
  applyR10UDialogue(c.id==='RESP-01'?applyR10UStudyRevision(c,resp01R10UStudies):referenceStudyRevision(c,source.get(c.id))))}));
 if(!isPilot&&revisionPacks.flatMap(p=>p.cases).length!==10)throw Error('Expected ten R10U candidates');
 return createClinicalContent(base,{additionalCases:catalog.cases,revisionPacks});
}

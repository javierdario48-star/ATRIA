// Release choice is source-owned, never selected by a clinical HTTP request.
import {readCertifiedCaseCatalog} from './certified-case-catalog.js';
import {createClinicalContent} from './clinical-content.js';
import {CLINICAL_POLICY_REGISTRIES} from '../clinical/clinical-policy-registry.js';
import {tenVisualV2Packs} from './packs/ten-visual-v2-packs.js';
import {applyR10UStudyRevision} from './r10u-study-revision.js';
import {resp01R10UStudies} from './packs/r10u-resp01-studies.js';

// Uncertified candidates must remain opt-in until the integration gates pass.
// Both browser and server use this same default; isolated tests may opt in.
export const ACTIVE_CLINICAL_RELEASE='certified';
export const R10U_PILOT_RELEASE='r10u-resp01-pilot';
export function createReleaseClinicalContent(base,certifiedCatalog,{release=ACTIVE_CLINICAL_RELEASE}={}){
 const catalog=readCertifiedCaseCatalog(certifiedCatalog,{...CLINICAL_POLICY_REGISTRIES,existingCaseIds:base.cases.map(c=>c.id)});
 if(!catalog.ok)throw Error('Uncertified clinical catalog: '+catalog.errors.join('; '));
 if(release==='certified')return createClinicalContent(base,{additionalCases:catalog.cases});
 if(release!==R10U_PILOT_RELEASE)throw Error('Unknown clinical release '+release);
 const packs=tenVisualV2Packs.filter(p=>p.cases.some(c=>c.id==='RESP-01'));
 if(packs.length!==1||packs[0].cases.length!==1)throw Error('Unexpected pilot pack scope');
 const revisionPacks=packs.map(p=>({...p,cases:p.cases.map(c=>applyR10UStudyRevision(c,resp01R10UStudies))}));
 return createClinicalContent(base,{additionalCases:catalog.cases,revisionPacks});
}

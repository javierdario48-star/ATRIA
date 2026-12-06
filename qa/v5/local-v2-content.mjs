// QA only: identical candidate definitions on client and server; never imported by production.
import {clinicalContent} from '../../src/v5/server/content.js';
import {stagedV2Candidates} from '../../src/v5/content/packs/v2-staging-candidates.js';
export function localV2Content(){
 const cases=stagedV2Candidates.map(c=>structuredClone(c));
 if(cases.length!==4||new Set(cases.map(c=>c.id)).size!==4||cases.some(c=>c.clinicalRevision!=='v2-candidate'||!c.clinicalGraph||!clinicalContent.cases.some(x=>x.id===c.id)))throw Error('Invalid isolated V2 catalog');
 return {...clinicalContent,cases};
}

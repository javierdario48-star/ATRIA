// Apply the extracted, authored study records to the existing native V2 case.
// Preserve executable metadata from the modular base (e.g. treatment gates)
// when the offline reference does not encode it. Never import a second engine.
import {R10U_PROFILES} from './packs/r10u-profiles.js';
import {installR10UProfile} from './r10u-profile.js';
import {applyR10UStudyRevision} from './r10u-study-revision.js';
export function referenceStudyRevision(base,reference){
 if(!reference||reference.id!==base.id)throw Error('Missing R10U study reference '+base.id);
 const originalIds=new Set(base.studies.map(s=>s.id)),refIds=new Set(reference.studies.map(s=>s.id));
 if(refIds.size!==reference.studies.length||[...originalIds].some(id=>!refIds.has(id)))throw Error('R10U study identity mismatch '+base.id);
 const overrides=Object.fromEntries(reference.studies.filter(s=>originalIds.has(s.id)).map(s=>[s.id,s]));
 const additions=reference.studies.filter(s=>!originalIds.has(s.id));
 const c=applyR10UStudyRevision(base,{overrides,additions,groups:reference.studyOrderGroups,
  gasPanel:reference.studyGasPanel,legacyEquivalences:reference.eq});
 // Exact authored order makes the candidate reproducible across adapters.
 const byId=new Map(c.studies.map(s=>[s.id,s]));
 c.studies=reference.studies.map(s=>byId.get(s.id));
 // A legacy panel's single-component aliases must not shadow its constituents.
 // Keep the reference aliases on authored independent tests, and preserve the
 // compound panel's actual label and explicit compound aliases.
 const norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 for(const [parent,children] of Object.entries(c.studyOrderGroups)){
  const row=byId.get(parent);
  const componentTerms=new Set(children.flatMap(id=>[byId.get(id).label,...byId.get(id).aliases]).map(norm));
  row.aliases=row.aliases.filter(a=>!componentTerms.has(norm(a))||norm(a)===norm(row.label));
  if(!row.aliases.length)row.aliases=[row.label];
 }
 // These authored mappings reproduce R10U and do not substitute normal
 // imagery for missing pathological assets.
 const normal=c.studies.find(s=>s.chestAcquisition?.kind==='baseline'&&s.id.startsWith('g_v2_cxr_'));
 if(normal)c.visualStudies={...c.visualStudies,studies:{...c.visualStudies.studies,[normal.id]:{kind:'image',asset:'cxr-normal-v1'}}};
 if(c.id==='RESP-03')c.visualStudies.studies.g_resp03_cxr={kind:'image',asset:'cxr-hyperinflation-pending'};
 return installR10UProfile(c,R10U_PROFILES[c.id]);
}

// Release preflight: the current private QA distribution is NOT a public
// client. Check actual files (not only the manifest). Never deploy from here.
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const sensitive=p=>p.startsWith('src/v5/clinical/')||p.startsWith('src/clinical/')||
 p.startsWith('src/v5/server/')||p.startsWith('src/v5/adapters/')||
 p.startsWith('src/v5/content/model-parameters/')||p.startsWith('src/v5/content/packs/')||
 /^src\/v5\/content\/(?:cases|certified-case-packs|algorithms|therapies|default-doses)(?:-original)?\.json$/.test(p);
export async function inspectPublicBoundary(root){
 const found=[];
 async function walk(dir){
  for(const e of await fs.readdir(dir,{withFileTypes:true})){
   const absolute=path.join(dir,e.name),relative=path.relative(root,absolute).split(path.sep).join('/');
   if(e.isSymbolicLink())found.push({path:relative,reason:'unreviewed symlink'});
   else if(e.isDirectory())await walk(absolute);
   else if(sensitive(relative))found.push({path:relative,reason:'clinical proprietary source or data'});
   else if(/\.html?$/.test(relative)){
    const html=await fs.readFile(absolute,'utf8');
    if(/all-v2-offline|solo-offline-v1|stageOfflineV2Packs|ATRIA 5 · 55 casos V1/.test(html))found.push({path:relative,reason:'offline content may embed proprietary engine'});
   }
  }
 }
 await walk(root);
 return {knownExposures:found.sort((a,b)=>a.path.localeCompare(b.path)),publicReleaseApproved:false,
  note:'Known-path preflight only. A clean result is NOT proof of privacy; require source/bundle/API review.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 const root=path.resolve(process.argv[2]||'out-v5');
 const result=await inspectPublicBoundary(root);
 console.log(JSON.stringify(result,null,2));
 if(process.argv.includes('--require-public-safe'))process.exitCode=1;
}

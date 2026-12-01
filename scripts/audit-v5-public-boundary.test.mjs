import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {inspectPublicBoundary} from './audit-v5-public-boundary.mjs';
test('preflight identifies sensitive paths even without a build manifest',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'atria-boundary-'));
 try{
  for(const name of ['src/v5/content/cases.json','src/v5/content/model-parameters/physiology-v1.js','src/clinical/pharmacology-registry-487.js','src/v5/web/game.css']){
   const p=path.join(root,name);await fs.mkdir(path.dirname(p),{recursive:true});await fs.writeFile(p,'test');
  }
  const result=await inspectPublicBoundary(root);
  assert.equal(result.knownExposures.length,3);assert.equal(result.publicReleaseApproved,false);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

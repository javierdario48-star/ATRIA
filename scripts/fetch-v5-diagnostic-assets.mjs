// Build-time only. Original files with upstream SHA-1, exact source and license.
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const assets=[
 ['cxr-normal-v1','https://upload.wikimedia.org/wikipedia/commons/a/a1/Normal_posteroanterior_%28PA%29_chest_radiograph_%28X-ray%29.jpg','3124c4cf4c55eb3d2defa9b909f08f94e941ec43',906335],
 ['cxr-copd-lateral-v1','https://upload.wikimedia.org/wikipedia/commons/9/9a/Barrowchest.JPG','aa5c0e67976d8a16a86971148dbc017ac482a551',545377],
 ['cxr-edema-v1','https://upload.wikimedia.org/wikipedia/commons/7/75/Pulmonary_oedema.jpg','8486e883fea3bfa4829d2cfecb0fb2609d477ba2',58489]
];
const dir='out-diagnostic-assets';await mkdir(dir,{recursive:true});
for(const [id,url,hash,length] of assets){
 const response=await fetch(url,{headers:{'User-Agent':'ATRIA-educational-build/1.0 (Wikimedia licensed image verification)'},signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error('asset download '+id+' '+response.status);
 const bytes=Buffer.from(await response.arrayBuffer());
 if(bytes.length!==length||createHash('sha1').update(bytes).digest('hex')!==hash)throw Error('asset integrity '+id);
 if(bytes[0]!==255||bytes[1]!==216)throw Error('asset is not JPEG '+id);
 await writeFile(dir+'/'+id+'.jpg',bytes);console.log('VERIFIED_DIAGNOSTIC_ASSET '+id+' '+hash);
}

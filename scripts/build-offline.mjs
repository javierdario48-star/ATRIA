// Canonical single-file packaging. The only platform-specific substitutions
// are bootstrap, asset resolution and local transport. Never edit clinical code.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {buildV5} from './build-v5.mjs';
const sha=process.env.ATRIA_SOURCE_SHA;
if(!/^[0-9a-f]{40}$/.test(sha||''))throw Error('ATRIA_SOURCE_SHA required');
const out='out-v5';
const manifest=await buildV5(out);
const modules={},assets={};
const type={'.json':'application/json','.webp':'image/webp','.png':'image/png','.avif':'image/avif','.jpg':'image/jpeg','.jpeg':'image/jpeg','.m4a':'audio/mp4','.wav':'audio/wav','.svg':'image/svg+xml','.mp3':'audio/mpeg','.ogg':'audio/ogg'};
const b64=x=>Buffer.from(x).toString('base64');
const replace=(s,a,b)=>{if(!s.includes(a))throw Error('offline bootstrap anchor '+a);return s.replace(a,()=>b);};
for(const [name,hash] of Object.entries(manifest.files)){
 const bytes=await fs.readFile(path.join(out,name));
 if(createHash('sha256').update(bytes).digest('hex')!==hash)throw Error('manifest mismatch '+name);
 if(name.endsWith('.js')){
  let code=bytes.toString();
  code=code.replace(/((?:\bimport\s+(?:[^;]*?\s+from\s+)?|\bexport\s+[^;]*?\s+from\s+|\bimport\(\s*)["'])(\.[^"']+)(["'])/g,(_,a,b,c)=>a+'atria/'+path.posix.normalize(path.posix.join(path.posix.dirname(name),b))+c);
  if(name==='src/v5/content/load.js'){
   code=replace(code,"new URL('./',import.meta.url)","new URL('https://atria-offline.invalid/src/v5/content/')");
   code=replace(code,'new URL(asset.path,base).href','globalThis.__atriaOfflineAsset(new URL(asset.path,base).pathname.slice(1))');
   code=replace(code,"new URL('assets/player-wardrobe.avif',base).href","globalThis.__atriaOfflineAsset('src/v5/content/assets/player-wardrobe.avif')");
  }
  if(name==='src/v5/ui/audio-assets.js')code=code.replace(/new URL\('([^']+)',import\.meta\.url\)\.href/g,(_,p)=>"globalThis.__atriaOfflineAsset('"+path.posix.normalize(path.posix.join(path.posix.dirname(name),p))+"')");
  if(name==='src/v5/app/main.js')code=replace(code,'createApplication({document,window,content,signal:abort.signal})','createApplication({document,window,content,signal:abort.signal,offline:{label:'+JSON.stringify('ATRIA 5.0 · '+sha.slice(0,7)+' · Offline')+",buildId:'production-44561d5',storageScope:'production-44561d5'}})");
  modules['atria/'+name]=b64(code);
 }else if(name!=='index.html'&&name!=='src/v5/web/game.css'){
  const mime=type[path.extname(name)]||'application/octet-stream';assets[name]=[mime,b64(bytes)];
 }
}
for(const [name,encoded] of Object.entries(modules)){
 const code=Buffer.from(encoded,'base64').toString();
 for(const m of code.matchAll(/(?:\bimport\s+(?:[^;]*?\s+from\s+)?|\bexport\s+[^;]*?\s+from\s+|\bimport\(\s*)["']([^"']+)["']/g)){
  if(!modules[m[1]]&&!assets[m[1].replace(/^atria\//,'')])throw Error('missing embedded dependency '+name+' '+m[1]);
 }
}
const css=await fs.readFile(path.join(out,'src/v5/web/game.css'),'utf8');
let html=await fs.readFile(path.join(out,'index.html'),'utf8');
if(!/<link[^>]+game\.css[^>]*>/.test(html))throw Error('css anchor');
html=html.replace(/<link[^>]+game\.css[^>]*>/,()=>'<style>'+css+'</style>');
html=html.replace(/<link[^>]+rel=["'](?:icon|apple-touch-icon)["'][^>]*>/g,'');
html=replace(html,'</head>','<meta name="atria-source-commit" content="'+sha+'"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' blob:; style-src \'unsafe-inline\'; img-src data: blob:; media-src data: blob:; connect-src data: blob:; font-src data:; object-src \'none\'; base-uri \'none\'; form-action \'none\'"><link rel="icon" href="data:,"></head>');
const bootstrap=await fs.readFile('scripts/offline-bootstrap.js','utf8');
const script='<script>\n(()=>{\nconst modules='+JSON.stringify(modules)+';\nconst assets='+JSON.stringify(assets)+';\n'+bootstrap+'\n})();\n</script>';
if(!/<script type="module" src="\.\/src\/v5\/app\/main\.js"[^>]*><\/script>/.test(html))throw Error('module entry anchor');
html=html.replace(/<script type="module" src="\.\/src\/v5\/app\/main\.js"[^>]*><\/script>/,()=>script);
await fs.mkdir('dist-offline',{recursive:true});
await fs.writeFile('dist-offline/ATRIA-5-OFFLINE.html',html);
console.log('ATRIA_SINGLE_HTML '+JSON.stringify({sha,modules:Object.keys(modules).length,assets:Object.keys(assets).length,bytes:Buffer.byteLength(html),sha256:createHash('sha256').update(html).digest('hex')}));

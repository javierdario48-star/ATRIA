// Private QA launcher, no network shaping and no external AI.
import {buildV5} from '../../scripts/build-v5.mjs';
import {browserHarness} from './browser-harness.mjs';
import {labOptions} from './local-multiplayer-lab.mjs';
import {companions} from './companion-intents.mjs';
import {startCompanion} from './companion-player.mjs';
import {createCompanionAudit} from './companion-audit.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline/promises';
import {networkInterfaces} from 'node:os';
import {validateLabHost} from './local-multiplayer-lab.mjs';
const cloud=process.argv.includes('--codespace');
if(cloud&&(process.env.CODESPACES!=='true'||!process.env.CODESPACE_NAME||!process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN))throw Error('Use --codespace only inside GitHub Codespaces.');
let args=[],count=2;
if(!cloud){
const rl=createInterface({input:process.stdin,output:process.stdout});
try{
 console.log('ATRIA V2 | Guardias con compañeros virtuales');
 count=Number((await rl.question('¿Cuántos compañeros? 1 o 2 [2]: ')).trim()||'2');
 if(![1,2].includes(count))throw Error('Elige 1 o 2.');
 const lan=(await rl.question('¿Jugar desde tu teléfono en la misma red Wi-Fi? s/N: ')).trim().toLowerCase();
 if(lan==='s'){
  const hosts=[...new Set(Object.values(networkInterfaces()).flat().filter(n=>n&&!n.internal&&(n.family==='IPv4'||n.family===4)).map(n=>n.address).filter(h=>{try{validateLabHost(h);return true;}catch{return false;}}))];
  if(!hosts.length)throw Error('No hay dirección privada disponible.');
  hosts.forEach((h,i)=>console.log((i+1)+'. '+h));
  const host=hosts[Number((await rl.question('Red privada [1]: ')).trim()||'1')-1];
  if(!host)throw Error('Dirección inválida.');
  args=['--host',host,'--allow-lan'];
 }
}finally{rl.close();}
}
// Codespaces uses the private forwarded port; both bots connect via loopback.
const options=labOptions(args);await buildV5();
const audit=createCompanionAudit(),out=resolve('qa/v5-companion-results');
await mkdir(out,{recursive:true});let h;const bots=[],browsers=[],contexts=[];
let timer,stopping=false,writing=Promise.resolve();
const report=()=>{writing=writing.catch(()=>{}).then(()=>writeFile(out+'/summary.json',JSON.stringify(audit.report(),null,2)+'\n'));return writing;};
async function stop(){
 if(stopping)return;stopping=true;clearInterval(timer);
 // Closing tabs releases pending browser waits; then allow loops to settle.
 for(const ctx of contexts)await ctx.close().catch(()=>{});
 await Promise.allSettled(bots.map(bot=>bot.stop()));
 for(const browser of browsers.slice(1))await browser.close().catch(()=>{});
 await h?.close().catch(()=>{});await report();console.log('Informe: '+out+'/summary.json');
}
process.once('SIGINT',()=>void stop());process.once('SIGTERM',()=>void stop());
try{
 h=await browserHarness({...options,launchBrowser:true,localV2:true,apiLatency:0});browsers.push(h.browser);
 for(let i=0;i<count;i++){
  if(i)browsers.push(await h.newBrowser());
  const ctx=await browsers[i].newContext({viewport:{width:1280,height:960}});contexts.push(ctx);
  bots.push(await startCompanion({page:await ctx.newPage(),bot:companions[i],audit,url:h.url}));
 }
 timer=setInterval(()=>void report().catch(e=>console.error('Informe:',e.message)),3000);
 console.log('\nABRE '+h.url+'\nMartín y '+(count===2?'Lucía están':'su cliente está')+' en el lobby. Agregalos como amigos e invitalos. En Equipo: «Martín, toma signos» o «Lucía, pedí hemograma».\nSin latencia artificial. Ctrl+C para terminar y guardar informe. Solo red privada de confianza.');
 if(cloud){
  console.log('\nABRE EN TU TELÉFONO (puerto 8080 PRIVADO, misma cuenta GitHub):\nhttps://'+process.env.CODESPACE_NAME+'-8080.'+process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN+'\nNo cambies la visibilidad a Public. Al terminar, Ctrl+C y detén el Codespace desde github.com/codespaces.');
 }else{
 const opener=process.platform==='win32'?['explorer.exe',[h.url]]:process.platform==='darwin'?['open',[h.url]]:['xdg-open',[h.url]];
 try{const child=spawn(opener[0],opener[1],{detached:true,stdio:'ignore'});child.on('error',()=>{});child.unref();}catch{}
 }
 await report();
}catch(e){console.error('ATRIA compañeros:',e.message);process.exitCode=1;await stop();}

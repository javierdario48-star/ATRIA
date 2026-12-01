// Human-operated QA entry point; no hosted service or production credentials.
import {networkInterfaces} from 'node:os';
import {createInterface} from 'node:readline/promises';
import {spawn} from 'node:child_process';
import {startLab,validateLabHost} from './local-multiplayer-lab.mjs';

const rl=createInterface({input:process.stdin,output:process.stdout});
let args=[];
try{
 console.log('\nATRIA 5 | LABORATORIO MULTIJUGADOR\n');
 console.log('1. Probar en esta computadora\n2. Jugar con otros dispositivos en mi Wi-Fi privado');
 const mode=(await rl.question('Elige 1 o 2 [1]: ')).trim()||'1';
 if(!['1','2'].includes(mode))throw Error('Selecciona 1 o 2.');
 if(mode==='2'){
  const hosts=[...new Set(Object.values(networkInterfaces()).flat().filter(n=>n&&!n.internal&&(n.family==='IPv4'||n.family===4)).map(n=>n.address).filter(h=>{try{validateLabHost(h);return true;}catch{return false;}}))];
  if(!hosts.length)throw Error('No hay una dirección Wi-Fi/red privada disponible.');
  console.log('Usa solo tu red de confianza. No abras puertos del router. Datos ficticios.');
  hosts.forEach((h,i)=>console.log((i+1)+'. '+h));
  const raw=(await rl.question('Elige la dirección de tu red [1]: ')).trim()||'1';
  const host=hosts[Number(raw)-1];if(!host)throw Error('Dirección inválida.');
  args.push('--host',host,'--allow-lan');
 }
 console.log('Demora por petición de prueba: 0, 150 o 300 ms.');
 const latency=(await rl.question('Demora [0]: ')).trim()||'0';
 if(!['0','150','300'].includes(latency))throw Error('Selecciona 0, 150 o 300.');
 args.push('--latency',latency);
}finally{rl.close();}
const lab=await startLab(args);
console.log('\nJUEGA: '+lab.url+'\nAbre esa dirección en otro perfil o teléfono. Ctrl+C para salir.');
const opener=process.platform==='win32'?['explorer.exe',[lab.url]]:process.platform==='darwin'?['open',[lab.url]]:['xdg-open',[lab.url]];
try{const child=spawn(opener[0],opener[1],{detached:true,stdio:'ignore'});child.on('error',()=>{});child.unref();}catch{/* URL remains available */}

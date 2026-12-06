// Manual QA only. No production account, secrets, deployment or internet exposure.
import {networkInterfaces} from 'node:os';
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {buildV5} from '../../scripts/build-v5.mjs';
import {browserHarness} from './browser-harness.mjs';

export function validateLabHost(host,interfaces=networkInterfaces()){
 if(host==='127.0.0.1')return host;
 const parts=host.split('.');
 if(parts.length!==4||parts.some(p=>!/^\d{1,3}$/.test(p)||Number(p)>255||String(Number(p))!==p))throw Error('Use an exact private IPv4 address, not a hostname or wildcard.');
 const [a,b]=parts.map(Number);
 if(!(a===10||a===172&&b>=16&&b<=31||a===192&&b===168))throw Error('Only loopback or private LAN addresses are permitted.');
 if(!Object.values(interfaces).flat().some(n=>n&&!n.internal&&(n.family==='IPv4'||n.family===4)&&n.address===host))throw Error('LAN address must belong to this computer.');
 return host;
}
export function labOptions(args,interfaces=networkInterfaces()){
 const {values}=parseArgs({args,options:{host:{type:'string',default:'127.0.0.1'},port:{type:'string',default:'8080'},latency:{type:'string',default:'0'},'allow-lan':{type:'boolean',default:false},'legacy-v1':{type:'boolean',default:false}}});
 const host=validateLabHost(values.host,interfaces);
 if(host!=='127.0.0.1'&&!values['allow-lan'])throw Error('LAN access requires --allow-lan; trusted Wi-Fi only.');
 const integer=(v,min,max,label)=>{if(!/^\d+$/.test(v)||Number(v)<min||Number(v)>max)throw Error('Invalid '+label);return Number(v);};
 return {listenHost:host,listenPort:integer(values.port,1024,65535,'port'),apiLatency:integer(values.latency,0,2000,'latency'),launchBrowser:false,durable:true,localV2:!values['legacy-v1']};
}
export async function startLab(args){
 const options=labOptions(args);
 await buildV5();
 const lab=await browserHarness(options);
 console.log('ATRIA MULTIPLAYER LAB | local QA only | '+(options.localV2?'4 isolated V2 cases':'legacy V1 catalog'));
 console.log('Open '+lab.url+' in separate browser profiles/devices. Use fictional names.');
 console.log('Temporary SQLite guard store; test accounts disabled; no Supabase or Vercel.');
 console.log('Added API delay: '+options.apiLatency+' ms per request. Ctrl+C stops the lab.');
 let closing=false;
 const stop=async()=>{if(closing)return;closing=true;try{await lab.close();}catch(error){console.error(error);process.exitCode=1;}};
 process.once('SIGINT',stop);process.once('SIGTERM',stop);
 return lab;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{await startLab(process.argv.slice(2));}catch(error){console.error('ATRIA LAB:',error.message);process.exitCode=1;}
}

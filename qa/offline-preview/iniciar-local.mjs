// Local test adapter only. The game, engine and client assets are unmodified.
import {chdir} from 'node:process';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
chdir(fileURLToPath(new URL('.',import.meta.url)));
const nativeFetch=globalThis.fetch;
globalThis.fetch=(input,options)=>{
 const url=new URL(typeof input==='string'||input instanceof URL?input:input.url);
 if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname))throw Error('Offline test: external network disabled');
 return nativeFetch(input,options);
};
const {browserHarness}=await import('./qa/v5/browser-harness.mjs');
const {accountGatewayFixture}=await import('./qa/v5/account-fixture.mjs');
const metadata=JSON.parse(readFileSync('OFFLINE-SOURCE.json','utf8'));
const port=Number(process.env.ATRIA_LOCAL_PORT||8787);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid port');
const accounts=accountGatewayFixture();
const h=await browserHarness({durable:true,accounts,launchBrowser:false,pauseWhenDisconnected:true,listenHost:'127.0.0.1',listenPort:port});
console.log('ATRIA LOCAL: '+h.url+' | '+metadata.sha);
console.log('Cuentas de prueba: contraseña safe-test-password-123. No uses cuentas ni contraseñas reales.');
console.log('Datos temporales. Al cerrar el servidor se pierden las partidas y las cuentas de prueba.');
if(process.argv.includes('--smoke')){
 const assert=(await import('node:assert/strict')).default;
 try{
  const manifest=await (await fetch(h.url+'/manifest.json')).json();
  assert.equal(manifest.sourceMode,'canonical-esm-game');
  const index=await fetch(h.url+'/');assert.equal(index.status,200);
  const reg=await fetch(h.url+'/api/account/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'Local smoke doctor',username:'local_smoke',password:'safe-test-password-123',clientKey:'local-smoke-device-'+'x'.repeat(40),sex:'male',scrubColor:'navy',newCharacter:true})});
  const result=await reg.json();assert.equal(reg.status,200,JSON.stringify(result));assert.ok(result.account.actorId);
  const cookie=reg.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
  const start=await fetch(h.url+'/api/clinical',{method:'POST',headers:{'content-type':'application/json',cookie},body:JSON.stringify({action:'start',roomId:'offline-smoke',caseId:'RESP-01',mode:'solo',expectedActorId:result.account.actorId})});
  const body=await start.json();assert.equal(start.status,200,JSON.stringify(body));assert.equal(body.clinical.shift.connection.doctors[0].status,'connected');
  const guard=await h.readGuard('offline-smoke');assert.ok(guard.connectionClock);
  console.log('ATRIA_OFFLINE_SMOKE '+JSON.stringify({sha:metadata.sha,buildFiles:Object.keys(manifest.files).length,caseId:body.clinical.patient.caseId,localAccount:true,localGuard:true}));
 }finally{await h.close();}
}else{
 let closing=false;const close=async()=>{if(closing)return;closing=true;await h.close();process.exit(0);};
 process.on('SIGINT',close);process.on('SIGTERM',close);
}

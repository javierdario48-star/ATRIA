// Complete simulated 24-minute guard using real local HTTP, authenticated bots,
// production polling clients and SQLite CAS. No external network or state injection.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {browserHarness} from './browser-harness.mjs';
import {accountGatewayFixture} from './account-fixture.mjs';
import {createCooperativeLink} from '../../src/v5/social/cooperative-link.js';
import {createDurableCooperativeReplica} from '../../src/v5/social/durable-cooperative-replica.js';
import {createServerClinicalContent} from '../../src/v5/server/content.js';
import {R10U_STAGING_RELEASE} from '../../src/v5/content/clinical-release.js';
import {createWorld} from '../../src/v5/app/world.js';
import {runtimeMetrics} from '../../src/v5/core/runtime-metrics.js';
import {createRequire} from 'node:module';
runtimeMetrics.enable();
const players=Number(process.env.ATRIA_PLAYERS||1),variant=process.env.ATRIA_BENCHMARK_VARIANT||'baseline';
const streaming=process.env.ATRIA_BENCHMARK_STREAMING==='1';
assert([1,2,3,4].includes(players));
const mode=players===1?'solo':process.env.ATRIA_BENCHMARK_MODE||'coop';
const realtime=process.env.ATRIA_BENCHMARK_REALTIME==='1';
const postgresWire=process.env.ATRIA_BENCHMARK_POSTGRES_WIRE||null;
const accountWire=process.env.ATRIA_BENCHMARK_ACCOUNT_WIRE==='1',postgresColdEvery=Number(process.env.ATRIA_BENCHMARK_POSTGRES_COLD_EVERY||0);
const duration=Number(process.env.ATRIA_BENCHMARK_SECONDS||1440);assert(duration>0&&duration<=1440);
const content=createServerClinicalContent({release:R10U_STAGING_RELEASE});
const navigation=createWorld(content,{id:'navigation',name:'Navigation'}).navigation;
const base=1700000000000;let elapsed=0,uuidSerial=0;
const fixture=accountGatewayFixture({accountWire,socialOptions:{uuid:()=>'00000000-0000-4000-8000-'+String(++uuidSerial).padStart(12,'0')}});
const socialStorageCalls={reads:0,writes:0,deletes:0,byKey:{}};
for(const [method,counter] of [['get','reads'],['set','writes'],['delete','deletes']]){const fn=fixture.storage[method];fixture.storage[method]=function(key,...args){socialStorageCalls[counter]++;const category=String(key).split(':').slice(0,2).join(':');const k=method+':'+category;socialStorageCalls.byKey[k]=(socialStorageCalls.byKey[k]||0)+1;return fn.call(this,key,...args);};}
const backendCalls={};for(const [k,fn] of Object.entries(fixture.backend))if(typeof fn==='function')fixture.backend[k]=function(...args){backendCalls[k]=(backendCalls[k]||0)+1;return fn.apply(this,args);};
const h=await browserHarness({durable:true,r10u:true,accounts:fixture,launchBrowser:false,postgresWire,postgresColdEvery,now:()=>base+elapsed,pauseWhenDisconnected:true,resident:process.env.ATRIA_BENCHMARK_RESIDENT==='1'||streaming,streaming});
const storage=()=>{const data=new Map();return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};};
// An unopened channel exercises real signaling and the HTTP fallback without STUN.
class NoRtc{constructor(){this.connectionState='new';}createDataChannel(){return {readyState:'connecting',close(){}};}async createOffer(){return {type:'offer',sdp:'a=ice-ufrag:bench'};}async createAnswer(){return {type:'answer',sdp:'a=ice-ufrag:bench'};}async setLocalDescription(x){this.localDescription=x;}async setRemoteDescription(x){this.remoteDescription=x;}async addIceCandidate(){}close(){this.connectionState='closed';}}
const bots=[],errors=[],jobs=new Set(),http={total:0,byPath:{},status:{},requestBytes:0,responseBytes:0};let roomId,phase='register';
function queue(p){const promise=Promise.resolve(p).catch(e=>{if(e?.status!==409)errors.push(String(e?.message||e));}).finally(()=>jobs.delete(promise));jobs.add(promise);return promise;}
async function makeBot(index){
 const local=storage(),session=storage(),key='bench-device-'+String(index).padStart(32,'0'),name='Benchmark doctor '+(index+1);local.setItem('atria.v5.social.client',key);const cookies=new Map();
 const win={localStorage:local,sessionStorage:session,crypto,RTCPeerConnection:NoRtc,performance:{now:()=>elapsed},async fetch(uri,options={}){
  const url=new URL(uri,h.url),headers=new Headers(options.headers);if(cookies.size)headers.set('Cookie',[...cookies].map(([k,v])=>k+'='+v).join('; '));
  const route=url.pathname==='/api/clinical'?url.pathname+':'+(JSON.parse(options.body||'{}').action||''):url.pathname.replace(/\/rooms\/[^/]+/,'/rooms/:id');
  http.total++;http.byPath[route]=(http.byPath[route]||0)+1;http.requestBytes+=Buffer.byteLength(options.body||'');
  const response=await fetch(url,{...options,headers});http.status[response.status]=(http.status[response.status]||0)+1;
  for(const cookie of response.headers.getSetCookie()){const [pair]=cookie.split(';'),i=pair.indexOf('=');cookies.set(pair.slice(0,i),pair.slice(i+1));}
  const raw=await response.text();http.responseBytes+=Buffer.byteLength(raw);return new Response(raw,{status:response.status,headers:response.headers});
 }};
 const res=await win.fetch('/api/account/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,username:'bench_'+index,password:'safe-test-password-123',clientKey:key,sex:'male',scrubColor:'navy',newCharacter:true})});const data=await res.json();assert.equal(res.status,200,JSON.stringify(data));
 if(streaming){const {WebSocket}=createRequire(import.meta.url)(process.env.ATRIA_WS_MODULE||'ws');win.WebSocket=class extends WebSocket{constructor(url){super(url,{origin:h.url});}};win.location={href:h.url};}
 const b={index,key,name,account:data.account,win,session,packet:null,replica:null,focus:null,claimed:false,cursor:0,nextAction:0,nextReview:0,motionSeq:0,orders:0,acks:0};
 b.social=createCooperativeLink({window:win,profile:{name,scrubColor:'navy',sex:'male'},streamingRoom:()=>b.replica,onPacket:(sender,p)=>{if(p.kind==='clinical.committed'&&b.replica)queue(b.replica.invalidate(p.epoch));}});b.social.useAccount(b.account);await b.social.connect();return b;
}
const guardSelection={scope:'specific',selection:'RESP-01'};
const post=(b,text,uid,id,channel)=>{const at=performance.now();return queue(b.replica.post({id,text,targetPatientUid:uid,...(channel?{channel}:{})}).then(a=>{runtimeMetrics.record('client.clinicalAcknowledgement',performance.now()-at);if(a?.status==='received')b.acks++;}));};
const flush=async()=>{const all=await Promise.allSettled(bots.flatMap(b=>[b.social.flush(),b.replica?.flush()].filter(Boolean)));for(const r of all)if(r.status==='rejected'&&r.reason?.status!==409)throw r.reason;if(jobs.size||streaming)await new Promise(resolve=>setImmediate(resolve));};
const cpuStart=process.cpuUsage(),wallStart=performance.now();
try{
 for(let i=0;i<players;i++)bots.push(await makeBot(i));
 for(const b of bots)b.social.maintain(0,{x:450,y:700,dir:'S',moving:false,phase:'lobby',level:1});await flush();phase='room';
 if(players>1){const room=await bots[0].social.invite(bots.slice(1).map(b=>b.account.actorId),mode,guardSelection);roomId=room.id;for(const b of bots.slice(1))await b.social.join(roomId);}else roomId='benchmark-personal-guard';
 for(const b of bots)b.replica=createDurableCooperativeReplica({window:b.win,roomId,clientKey:b.key,actorId:b.account.actorId,storage:b.session,wardCursor:()=>b.social.wardCursor(),onWardPage:value=>b.social.acceptWardPage(value),onSnapshot:p=>{b.packet=p;},onCommitted:epoch=>{if(players>1)queue(b.social.publishClinicalCommit(epoch));},onError:e=>{if(e.status!==409)errors.push(String(e.message));}});
 await bots[0].replica.start('RESP-01',mode,guardSelection);for(const b of bots.slice(1))await b.replica.sync();phase='guard';
 const scripted=['¿Tiene alergias?','¿Desde cuándo comenzó?','¿Qué antecedentes tiene?','¿Puede volver a control?','/signos','/monitor conectar','/examen general','/examen thorax inspection','/examen thorax auscultation','/diagnostico neumonia adquirida en la comunidad','Enfermera, hemograma','/estudio g_resp01_cxr','Enfermera amoxicilina 1000 mg oral','/reevaluar'];
 const setup={httpRequests:http.total,persistence:h.persistence()};
 const guardWallStart=performance.now();
 for(elapsed=0;elapsed<=duration*1000;elapsed+=250){
  if(realtime){const delay=guardWallStart+elapsed-performance.now();if(delay>0)await new Promise(resolve=>setTimeout(resolve,delay));}
  if(streaming&&elapsed%1000===0)await h.advanceResidentTime();
  for(const b of bots){const p=b.packet,shift=p?.clinical?.shift;if(!shift)continue;const d=p.spatial?.doctors?.find(d=>d.id===b.account.actorId);
   if(elapsed%1000===0&&!shift.ended){
    // Give every competitive bot actual bedside work. This is a strategy over
    // the public reception list, not authority assignment or state injection.
    // Ownership races are covered by dedicated concurrent authority tests.
    const open=shift.patients.filter(x=>!x.closed&&!x.departed&&(mode!=='competitive'||!x.ownerId||x.ownerId===b.account.actorId));
    if(mode==='competitive'&&b.focus&&!open.some(x=>x.uid===b.focus)){
     b.replica.cancelClaim(b.focus);b.focus=null;b.claimed=false;
    }
    const available=open.filter(x=>!x.ownerId&&x.index%players===b.index);
    const patient=mode==='competitive'?
     open.find(x=>x.uid===b.focus)||open.find(x=>x.ownerId===b.account.actorId)||available[0]:open.at(-1);
    if(patient&&patient.uid!==b.focus){if(b.focus)b.replica.cancelClaim(b.focus);b.focus=patient.uid;b.claimed=false;b.cursor=0;b.nextAction=elapsed;b.nextReview=elapsed+60000;b.actions=b.index===0||mode==='competitive'?scripted:['Enfermera, hemograma'];const bed=content.beds.find(x=>x.id===patient.bedId),pt=navigation.center(...(navigation.nearest(...bed.approach,8)||bed.approach));b.target=pt;b.replica.motion([pt.x,pt.y],++b.motionSeq);}
    if(b.focus&&d&&b.target&&!b.claimed&&!d.moving&&Math.hypot(d.x-b.target.x,d.y-b.target.y)<5){b.replica.claim(b.focus);b.claimed=true;}
    const selected=shift.confirmedFocusPatientUid===b.focus&&p.clinical.patient.uid===b.focus&&!p.clinical.patient.caseEnded;
    if(selected&&b.cursor<b.actions.length&&elapsed>=b.nextAction){const text=b.actions[b.cursor],id=b.focus+':'+b.index+':'+b.cursor;post(b,text,b.focus,id);b.cursor++;b.nextAction=elapsed+2000;if(text==='Enfermera, hemograma')b.orders++;if(players>1&&b.cursor===1)post(b,'Paciente en evaluación por médico '+b.index,b.focus,b.focus+':team:'+b.index,'team');}
    if(selected&&(b.index===0||mode==='competitive')&&b.cursor===b.actions.length&&elapsed>=b.nextReview){const pt=p.clinical.patient;if(pt.liveVitals?.spo2<92&&!pt.procedures?.oxygen?.active)post(b,'Enfermera oxigeno 4 L/min',b.focus,b.focus+':oxygen:'+elapsed);else if(p.clinical.eligibleDestinations?.length)post(b,'/disposicion '+p.clinical.eligibleDestinations[0],b.focus,b.focus+':close:'+elapsed);else post(b,'/reevaluar',b.focus,b.focus+':review:'+elapsed);b.nextReview=elapsed+15000;}
   }
   if(elapsed>=b.index*250)b.replica.maintain(elapsed,{moving:!!d?.moving});b.social.maintain(elapsed,{x:d?.x??450,y:d?.y??700,dir:d?.dir??'S',moving:!!d?.moving,walkPhase:0,level:1,phase:'guard',roomId,durable:true});
  }
  await flush();if(elapsed%60000===0)console.log('ATRIA_BENCH_PROGRESS '+JSON.stringify({players,mode,seconds:elapsed/1000,requests:http.total,writes:h.persistence().writes,...(process.env.ATRIA_BENCHMARK_TRACE==='1'?{bots:bots.map(b=>({doctor:b.index,focus:b.focus,cursor:b.cursor,orders:b.orders,uid:b.packet?.clinical?.patient?.uid,confirmed:b.packet?.clinical?.shift?.confirmedFocusPatientUid,pose:b.packet?.spatial?.doctors?.find(d=>d.id===b.account.actorId)}))}:{})}));
 }
 elapsed=duration*1000;await Promise.allSettled([...jobs]);for(const b of bots)await b.replica.sync();
 const final=await h.readGuard(roomId);if(process.env.ATRIA_BENCHMARK_TRACE==='1'){await mkdir('qa/r10u-benchmark-results',{recursive:true});await writeFile('qa/r10u-benchmark-results/trace-checkpoint-'+players+'-'+mode+'.json',JSON.stringify(final));}const shift=final.runtime.shift,sessions=[final.runtime.session,...(final.runtime.sessions||[]).map(([,s])=>s)].filter(Boolean),uniqueSessions=[...new Map(sessions.map(s=>[s.patient.uid,s])).values()];
 if(duration===1440){assert.equal(shift.elapsedSeconds,1440);assert.equal(shift.records.length,6);assert.equal(new Set(shift.records.map(p=>p.uid)).size,6);assert(bots.every(b=>b.packet.clinical.shift.ended));assert(bots.every(b=>b.orders>0),'each doctor must request a study');}
 const orders=uniqueSessions.flatMap(s=>s.patient.orders||[]);if(duration===1440)assert(orders.some(o=>o.id==='g_resp01_cbc'&&o.status==='done'),'native hemogram must mature');
 for(const s of uniqueSessions){const rows=s.patient.orders||[];assert(rows.every(o=>o.patientUid===s.patient.uid));assert.equal(new Set(rows.map(o=>o.sourceEventId)).size,rows.length);}
 assert.deepEqual(errors,[]);
 const cpu=process.cpuUsage(cpuStart),persistence=h.persistence(),requests=h.requests.filter(x=>x.path.startsWith('/api/')),latency=requests.filter(x=>Number.isFinite(x.startedAt)).map(x=>x.finishedAt-x.startedAt).sort((a,b)=>a-b),percentile=(a,q)=>a[Math.max(0,Math.ceil(q*a.length)-1)]||0;
 await mkdir('qa/r10u-benchmark-results',{recursive:true});await writeFile('qa/r10u-benchmark-results/'+variant+'-metrics-'+players+'.json',JSON.stringify(runtimeMetrics.read(),null,2));
 if(streaming)await writeFile('qa/r10u-benchmark-results/'+variant+'-stream-'+players+'.json',JSON.stringify({...h.streamStats(),clients:bots.map(b=>b.replica.transportDiagnostics())},null,2));
 const report={passed:true,variant,realtime,sourceSha:process.env.GITHUB_SHA||null,players,mode,virtualGuardSeconds:duration,clock:shift.elapsedSeconds,admissions:shift.records.length,elapsedMs:performance.now()-wallStart,setup,http,recordedRequests:requests.length,latencyMs:{p50:percentile(latency,.5),p95:percentile(latency,.95),p99:percentile(latency,.99),max:latency.at(-1)},processCpuMs:(cpu.user+cpu.system)/1000,peakRssKB:process.resourceUsage().maxRSS,persistence,postgresWire:h.postgresWire(),accountWire:fixture.accountWire(),accountBackendCalls:backendCalls,socialStorageCalls,finalCheckpointBytes:Buffer.byteLength(JSON.stringify(final)),clinical:{orders:orders.length,completedOrders:orders.filter(x=>x.status==='done').length,closed:shift.records.filter(x=>x.closed).length,claims:final.runtime.claims.length,botOrders:bots.map(b=>b.orders),botAcks:bots.map(b=>b.acks)},httpRequestsObserved:http.total,providerBillingMeasured:false,caveats:['Virtual time; no live provider usage','Node process CPU includes bot and server work','SQLite and account fixture, not live Supabase or workerd billing','HTTP fallback without RTC','Fixture deliberately does not credit account XP']};
 await mkdir('qa/r10u-benchmark-results',{recursive:true});await writeFile('qa/r10u-benchmark-results/'+variant+'-'+players+'-'+mode+'-'+duration+(postgresWire?'-'+postgresWire:'')+'.json',JSON.stringify(report,null,2));console.log('ATRIA_BENCHMARK '+JSON.stringify(report));
}catch(e){console.error('ATRIA_BENCHMARK_FAIL '+JSON.stringify({players,mode,phase,elapsed,errors,bots:bots.map(b=>({doctor:b.index,focus:b.focus,cursor:b.cursor,orders:b.orders,uid:b.packet?.clinical?.patient?.uid,confirmed:b.packet?.clinical?.shift?.confirmedFocusPatientUid})),error:String(e.stack||e),http,persistence:h.persistence()}));throw e;}
finally{for(const b of bots){b.replica?.dispose();b.social.dispose();}await h.close();}

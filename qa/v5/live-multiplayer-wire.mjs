// Diagnostic network stages only. This is deliberately NOT a browser or a
// physical-playability certificate: it isolates real provider propagation.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {Agent} from 'node:https';
import {randomUUID} from 'node:crypto';
import {createCooperativeLink} from '../../src/v5/social/cooperative-link.js';
import {createDurableCooperativeReplica} from '../../src/v5/social/durable-cooperative-replica.js';
import {openLiveQaSession} from './live-provider-session.mjs';
import {q} from './propagation-observer.mjs';
assert.equal(process.env.ATRIA_LIVE_MULTIPLAYER,'1');
const session=await openLiveQaSession(process.env.ATRIA_LIVE_QA_DIRECTORY,process.env.ATRIA_VERCEL_ACCESS_FILE);
await session.authenticate();
const {WebSocket}=createRequire(import.meta.url)(process.env.ATRIA_WS_MODULE||'ws'),agent=new Agent({proxyEnv:process.env});
const count=Number(process.env.ATRIA_PLAYERS||4),samples=3,label=process.env.ATRIA_PROPAGATION_LABEL||'real-wire-baseline';
assert([2,4].includes(count));
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};};
const clients=[],errors=[],report={label,realProviders:true,networkThrottle:false,metric:'action to receiving production client callback; excludes rendering',lobby:[],messages:[],motion:[],cleanup:[]};let roomId=null,timer=null,watch=null;
function capture(c){if(watch&&c.replica.lastAcknowledgedMotion(watch.actor)>=watch.seq&&!watch.seen.has(c.bot.index))watch.seen.set(c.bot.index,performance.now());}
const wait=async(predicate,message,ms=30000)=>{const end=Date.now()+ms;while(!predicate()){assert(Date.now()<end,message);await new Promise(r=>setTimeout(r,20));}};
try{
 for(const bot of session.state.bots.slice(0,count)){
  const c={bot,replica:null,view:null,heard:new Map(),spatial:null,socketCount:0};clients.push(c);
  const local=storage();local.setItem('atria.v5.social.client',bot.key);
  c.win={crypto,performance,localStorage:local,sessionStorage:storage(),location:{href:session.state.origin},fetch:(p,o)=>session.http(bot,p,o),WebSocket:class extends WebSocket{constructor(url){super(url,{origin:session.state.origin,agent});c.socketCount++;}}};
  c.link=createCooperativeLink({window:c.win,profile:{name:bot.account.name,scrubColor:'navy'},streamingRoom:()=>c.replica,peerTransportAllowed:()=>false});c.link.useAccount(bot.account);await c.link.connect();
 }
 timer=setInterval(()=>{const at=performance.now();for(const c of clients){c.link.maintain(at,{phase:c.replica?'guard':'lobby',roomId,durable:!!c.replica,x:450,y:700,moving:false});c.replica?.maintain(at);}},16);
 const entered=performance.now();
 await wait(()=>clients.every(c=>clients.every(other=>other===c||c.link.state().roster.some(p=>p.userId===other.bot.account.actorId))),'live lobby presence missing',45000);
 report.lobby.push({allVisibleMs:performance.now()-entered});console.log('ATRIA_REAL_WIRE_LOBBY '+JSON.stringify(report.lobby));
 const room=await clients[0].link.invite(clients.slice(1).map(c=>c.bot.account.actorId),'coop',{scope:'specific',selection:'RESP-01'});roomId=room.id;
 for(const c of clients.slice(1))await c.link.join(roomId);
 for(const c of clients)c.replica=createDurableCooperativeReplica({window:c.win,roomId,clientKey:c.bot.key,actorId:c.bot.account.actorId,storage:c.win.sessionStorage,onSnapshot:v=>{c.view=v;if(c.replica)capture(c);},onSpatial:s=>{c.spatial=s;capture(c);},onWardSpeech:s=>{if(!c.heard.has(s.id))c.heard.set(s.id,performance.now());},onError:e=>errors.push({player:c.bot.index,code:e.code,status:e.status,message:e.message})});
 await clients[0].replica.start('RESP-01','coop',{scope:'specific',selection:'RESP-01'});for(const c of clients.slice(1))await c.replica.sync();
 await wait(()=>clients.every(c=>c.replica.isStreaming()),'each real client needs a resident WebSocket');
 await writeFile(process.env.ATRIA_LIVE_QA_DIRECTORY+'/wire-active-room.json',JSON.stringify({roomId,players:count}),{mode:0o600});
 console.log('ATRIA_REAL_WIRE_GUARD '+JSON.stringify({roomId,players:count}));
 for(let n=0;n<samples;n++)for(let i=0;i<count;i++){
  const id='wire-'+i+'-'+n,at=performance.now(),pending=clients[i].replica.postWardSpeech({id,text:'prop-wire-'+i+'-'+n});
  await wait(()=>clients.every((c,j)=>j===i||c.heard.has(id)),'real nearby speech missing',15000);
  for(let j=0;j<count;j++)if(j!==i)report.messages.push({from:i,to:j,ms:clients[j].heard.get(id)-at});await pending;
 }
 for(let n=0;n<samples;n++)for(let i=0;i<count;i++){
  const c=clients[i],spatial=c.replica.snapshotSpatial(),d=spatial.doctors.find(d=>d.id===c.bot.account.actorId),seq=(c.replica.lastAcknowledgedMotion(c.bot.account.actorId)||0)+1,at=performance.now();
  watch={actor:c.bot.account.actorId,seq,at,seen:new Map()};
  c.replica.motion([d.x+(n%2?32:-32),d.y],seq);
  await wait(()=>watch.seen.size===count,'real motion receipt propagation missing',15000);
  // Packet arrival evidence is collected separately from visual movement.
  for(let j=0;j<count;j++)if(j!==i)report.motion.push({from:i,to:j,receiptObservationMs:watch.seen.get(clients[j].bot.index)-at});watch=null;
 }
 report.transport=clients.map(c=>c.replica.transportDiagnostics());report.summary={messages:q(report.messages.map(r=>r.ms))};console.log('ATRIA_REAL_WIRE '+JSON.stringify(report.summary));
}finally{
 for(const c of clients)try{if(c.replica?.read()?.shift?.turn){const turn=c.replica.read().shift.turn;const ack=await c.replica.shift({op:'leave',turnId:turn.id,requestId:randomUUID()});assert.equal(ack.status,'accepted');const r=await session.api(c.bot,'/api/account/release-guard',{roomId,expectedActorId:c.bot.account.actorId});assert.equal(r.status,200);assert.equal(r.body.account.activeGuardId,null);c.bot.account=r.body.account;report.cleanup.push({player:c.bot.index,released:true});}}catch(e){report.cleanup.push({player:c.bot.index,released:false,error:e.message});}
 if(timer)clearInterval(timer);for(const c of clients){c.replica?.dispose();c.link.dispose();}
 if(roomId){for(const c of clients.slice(1))await session.api(c.bot,'/api/rooms/'+roomId+'/leave',{}).catch(()=>{});await session.api(clients[0].bot,'/api/rooms/'+roomId+'/cancel',{}).catch(()=>{});}
 report.errors=errors;report.http=session.metrics;await session.save();await mkdir('qa/propagation-results',{recursive:true});await writeFile('qa/propagation-results/'+label+'-'+count+'.json',JSON.stringify(report,null,2));
}

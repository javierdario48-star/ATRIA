import assert from 'node:assert/strict';
import {roomWorkerdHarness} from './room-workerd-harness.mjs';
import {createCooperativeLink} from '../../src/v5/social/cooperative-link.js';
import {signGuardBridge} from '../../src/v5/server/guard-bridge.js';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const h=await roomWorkerdHarness(),links=[];
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};};
async function clinical(participant,body){
 if(process.env.ATRIA_TEST_BRIDGE!=='1')return participant.call('/api/clinical',body);
 const account=await h.fixture.model.byActor(participant.account.actorId);
 const session=[...h.fixture.sessions.values()].find(s=>s.userId===account.auth_user_id);
 const request=signGuardBridge({url:'https://guard.example/api/guard-bridge',origin:'https://vercel.example.test',secret:h.env.ATRIA_GUARD_BRIDGE_SECRET,
  body:{identity:{actorId:account.actor_id,sessionId:session.sessionId},body}});
 const response=await h.mf.dispatchFetch(request.url,{method:'POST',headers:request.headers,body:await request.text()});
 return {status:response.status,body:await response.json()};
}
class NoRtc{constructor(){this.connectionState='new';}createDataChannel(){return {readyState:'connecting',close(){}};}async createOffer(){return {type:'offer',sdp:'a=ice-ufrag:qa'};}async createAnswer(){return {type:'answer',sdp:'a=ice-ufrag:qa'};}async setLocalDescription(x){this.localDescription=x;}async setRemoteDescription(x){this.remoteDescription=x;}async addIceCandidate(){}close(){this.connectionState='closed';}}
async function participant(i){
 const beta=h.newCookie(),cookies=new Map([beta.split('=')]),clientKey='workerd-coop-'+String(i).repeat(40),localStorage=storage();
 localStorage.setItem('atria.v5.social.client',clientKey);
 const win={localStorage,sessionStorage:storage(),crypto,RTCPeerConnection:NoRtc,performance,async fetch(uri,options={}){
  const headers=new Headers(options.headers);headers.set('Cookie',[...cookies].map(([k,v])=>k+'='+v).join('; '));headers.set('Origin',h.url);
  const r=await fetch(new URL(uri,h.url),{...options,headers});
  for(const cookie of r.headers.getSetCookie()){const pair=cookie.split(';')[0],at=pair.indexOf('=');cookies.set(pair.slice(0,at),pair.slice(at+1));}
  return r;
 }};
 const call=async(path,body)=>{const r=await win.fetch(path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()};};
 const account=await call('/api/account/register',{name:'Doctor Workerd '+i,username:'workerd_coop_'+i,password:'safe-test-password-123',clientKey,sex:'male',scrubColor:'navy',newCharacter:true});
 assert.equal(account.status,200,JSON.stringify(account));
 const link=createCooperativeLink({window:win,profile:{name:account.body.account.name,sex:'male',scrubColor:'navy'}});links.push(link);link.useAccount(account.body.account);await link.connect();
 return {link,call,account:account.body.account,clientKey};
}
try{
 const a=await participant(1),b=await participant(2);
 for(const x of [a,b])x.link.maintain(0,{x:450,y:700,dir:'S',moving:false,phase:'lobby',level:1});
 await Promise.all([a.link.flush(),b.link.flush()]);
 const room=await a.link.invite([b.account.actorId],'coop',{scope:'specific',selection:'RESP-01'});
 await b.link.join(room.id);
 // A guest can poll before the host's authenticated bootstrap arrives.
 // That observation must never bind the subsequent reservation to the guest.
 const early=await clinical(b,{action:'sync',roomId:room.id,clientKey:b.clientKey});
 assert([403,404].includes(early.status),JSON.stringify(early));
 const accepted=await a.call('/api/rooms/'+room.id+'/messages?after=0');
 assert.equal(accepted.status,200,JSON.stringify(accepted));assert.equal(accepted.body.room.allAccepted,true,JSON.stringify(accepted.body.room));
 const start=await clinical(a,{action:'start',roomId:room.id,clientKey:a.clientKey,mode:'coop',caseId:'RESP-01'});
 console.log('ATRIA_WORKERD_COOP_START '+JSON.stringify({status:start.status,code:start.body.code,error:start.body.error,transport:start.body.roomTransport,backend:h.stats}));
 assert.equal(start.status,200,JSON.stringify(start));
 const join=await clinical(b,{action:'sync',roomId:room.id,clientKey:b.clientKey});
 assert.equal(join.status,200,JSON.stringify(join));
 assert.equal(join.body.roomTransport,'room-websocket');assert.equal(join.body.clinical.room.mode,'coop');
 console.log('ATRIA_WORKERD_COOP_PASS '+JSON.stringify({roomId:room.id,members:2,transport:join.body.roomTransport,bridge:process.env.ATRIA_TEST_BRIDGE==='1',syntheticAuthAndPostgres:true}));
}finally{for(const l of links)l.dispose();await h.close();}
if(process.env.ATRIA_TEST_BRIDGE!=='1')execFileSync(process.execPath,[fileURLToPath(import.meta.url)],{
 env:{...process.env,ATRIA_TEST_BRIDGE:'1'},stdio:'inherit'});

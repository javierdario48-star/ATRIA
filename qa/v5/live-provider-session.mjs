import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const origin='https://night-shift-clinical-git-atria-50-r-62e8c4-javierdario4878-7324.vercel.app';
export async function openLiveQaSession(directory,accessFile=directory+'/vercel-access.json'){
 assert(directory?.startsWith('/')&&!directory.includes('/ATRIA/'));
 const state=JSON.parse(await readFile(directory+'/participants.json','utf8'));
 assert.equal(state.origin,origin);assert.equal(state.bots.length,4);
 assert(state.bots.every(b=>b.username.startsWith('qa_rt_')));
 const access=JSON.parse(await readFile(accessFile,'utf8'));
 const save=()=>writeFile(directory+'/participants.json',JSON.stringify(state),{mode:0o600});
 const cookies=(r,jar)=>{for(const h of r.headers.getSetCookie()){const pair=h.split(';')[0],at=pair.indexOf('=');if(at>0)jar[pair.slice(0,at)]=pair.slice(at+1);}};
 let target=new URL(access.url);
 for(let n=0;n<5;n++){
  assert.equal(target.origin,origin);
  const r=await fetch(target,{redirect:'manual',signal:AbortSignal.timeout(30000),headers:{Cookie:Object.entries(access.cookies).map(([k,v])=>k+'='+v).join('; ')}});
  cookies(r,access.cookies);await r.text();const next=r.headers.get('location');
  if(!next){assert.equal(r.status,200,'protected preview access unavailable');break;}
  target=new URL(next,target);assert(n<4,'protected preview redirect limit');
 }
 await writeFile(accessFile,JSON.stringify(access),{mode:0o600});state.protection=access.cookies;
 const metrics=[];
 async function http(bot,pathname,options={}){
  const url=new URL(pathname,origin);assert.equal(url.origin,origin);const at=performance.now();
  const headers=new Headers(options.headers);headers.set('Origin',origin);headers.set('Content-Type','application/json');headers.set('Cookie',Object.entries({...state.protection,...bot.cookies}).map(([k,v])=>k+'='+v).join('; '));
  const r=await fetch(url,{...options,redirect:'manual',signal:options.signal??AbortSignal.timeout(30000),headers});
  cookies(r,bot.cookies);assert((r.headers.get('content-type')||'').includes('application/json'),'protected API unavailable '+r.status);
  let action;try{action=JSON.parse(options.body||'{}').action;}catch{}
  metrics.push({actor:bot.index,path:url.pathname.replace(/\/rooms\/[^/]+/,'/rooms/:id'),action,status:r.status,ms:performance.now()-at});return r;
 }
 async function api(bot,pathname,body){
  const r=await http(bot,pathname,{method:body?'POST':'GET',...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()};
 }
 async function authenticate(){for(const b of state.bots){
  let r=await api(b,'/api/account/session');
  if(!r.body.account)r=await api(b,'/api/account/login',{username:b.username,password:b.password,remember:false});
  assert.equal(r.status,200);assert.equal(r.body.account.actorId,b.account.actorId);assert.equal(r.body.account.activeGuardId,null,'QA account already participates in a guard');
  b.account=r.body.account;await save();console.log('ATRIA_QA_SESSION '+JSON.stringify({player:b.index,verified:true,activeGuard:null}));
 }}
 return {state,http,api,save,metrics,authenticate};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const session=await openLiveQaSession(process.env.ATRIA_LIVE_QA_DIRECTORY,process.env.ATRIA_VERCEL_ACCESS_FILE);await session.authenticate();
}

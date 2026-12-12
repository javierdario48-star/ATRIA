import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
const COOKIE='__Host-atria_beta_access';
const SESSION_SECONDS=8*60*60;
const digest=value=>createHash('sha256').update(value).digest();
export const gateConfigured=env=>typeof env.ATRIA_BETA_INVITE_CODE==='string'&&/^[A-Za-z0-9_-]{32,128}$/.test(env.ATRIA_BETA_INVITE_CODE);
const signature=(key,payload)=>createHmac('sha256',key).update('atria-private-beta:v1:'+payload).digest('hex');
export function codeMatches(env,value){
  return gateConfigured(env)&&typeof value==='string'&&value.length<=128&&timingSafeEqual(digest(value),digest(env.ATRIA_BETA_INVITE_CODE));
}
export function issueSession(env,now=Date.now()){
  if(!gateConfigured(env))throw Error('beta gate not configured');
  const payload=randomBytes(16).toString('hex')+'.'+(Math.floor(now/1000)+SESSION_SECONDS);
  const token=payload+'.'+signature(env.ATRIA_BETA_INVITE_CODE,payload);
  return COOKIE+'='+token+'; Path=/; Max-Age='+SESSION_SECONDS+'; HttpOnly; Secure; SameSite=Strict';
}
export function sessionId(request,env,now=Date.now()){
  if(!gateConfigured(env))return null;
  const cookies=(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='));
  if(cookies.length!==1)return null;
  const token=cookies[0].slice(COOKIE.length+1);
  const match=/^([a-f0-9]{32})\.([0-9]{1,12})\.([a-f0-9]{64})$/.exec(token);
  if(!match)return null;
  const expiry=Number(match[2]),seconds=Math.floor(now/1000);
  if(expiry<=seconds||expiry>seconds+SESSION_SECONDS)return null;
  const expected=signature(env.ATRIA_BETA_INVITE_CODE,match[1]+'.'+match[2]);
  return timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(match[3],'hex'))?match[1]:null;
}
export async function readInvite(request){
  if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get('content-type')||''))return null;
  if(Number(request.headers.get('content-length'))>1024||!request.body)return null;
  const reader=request.body.getReader();
  let bytes=0,body='',decoder=new TextDecoder();
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>1024){await reader.cancel();return null;}
      body+=decoder.decode(value,{stream:true});
    }
    body+=decoder.decode();
  }finally{reader.releaseLock();}
  const fields=new URLSearchParams(body),codes=fields.getAll('code');
  return codes.length===1?codes[0]:null;
}
export function gatePage(status=200,message=''){
  const html='<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ATRIA · Beta privada</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#071a20;color:#e7f1f1;font:16px system-ui}main{width:min(84vw,360px);background:#112e36;padding:28px;border-radius:18px;border:1px solid #3e6468}h1{letter-spacing:.08em}p{line-height:1.5;color:#c0d1d3}input,button{font:inherit;box-sizing:border-box;width:100%;padding:12px;margin:8px 0;border-radius:9px;border:1px solid #658c8b}input{background:#091e25;color:#fff}button{background:#9ae2d6;color:#08252c;font-weight:bold}</style></head><body><main><h1>ATRIA 5.0</h1><p>Beta privada. Introduce el código de invitación para continuar. Después podrás acceder a tu cuenta personal de ATRIA.</p><form method="post" action="/beta/access"><label for="code">Código de invitación</label><input id="code" name="code" type="password" required maxlength="128" autocomplete="current-password"><button>Entrar</button></form>'+ (message?'<p role="alert">'+message+'</p>':'')+'</main></body></html>';
  return new Response(html,{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}});
}

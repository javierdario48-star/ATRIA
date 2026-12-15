import {createV5QaSocialServer} from '../src/v5/social/room-membership-store.js';
import {createSupabaseAccountStore,createPersistentSocialStorage} from '../src/v5/server/supabase-account-store.js';
import {createAccountGateway,publicAccount} from '../src/v5/server/account-gateway.js';
import {createPostgresGuardStore} from '../src/v5/server/postgres-guard-store.js';
import {createCheckpointReadMemo} from '../src/v5/server/checkpoint-read-memo.js';
import {createDurableGuardAuthority} from '../src/v5/server/durable-guard-authority.js';
import {createClinicalHttp,clinicalActorId} from '../src/v5/server/clinical-http.js';
import {settleClinicalAccount} from '../src/v5/server/clinical-reward.js';
import {createClinicalStoreProbe} from '../src/v5/server/clinical-store-probe.js';
import {clinicalContent} from '../src/v5/server/content.js';
import {isSignalingEndpoint} from '../src/v5/social/social-route-policy.js';
import {betaConfigured,isSameOrigin,json,readBody} from './http.js';

// Keep the existing clinical CAS, identity, membership and XP contracts.
// No Vercel modules, implicit guest cache or Blob fallback.
export function createBetaServer(env, cache, options={}) {
  if (!betaConfigured(env)) return async () => json(503,{error:'ATRIA beta not configured'});
  const deltaMemo=env.ATRIA_CHECKPOINT_DELTA_ENABLED==='1'?createCheckpointReadMemo():null;
  const config = {url:env.SUPABASE_URL,secretKey:env.SUPABASE_SECRET_KEY,deltaMemo};
  const backend = createSupabaseAccountStore(config);
  const storage = createPersistentSocialStorage({backend,cache});
  const social = createAccountGateway({backend,legacy:createV5QaSocialServer(storage),storage,guardControl:options.guardControl});
  const store = createPostgresGuardStore(config);
  const probe = createClinicalStoreProbe({store,kind:'postgres-atomic-cas'});
  function clinicalRoute(identity) {
    const scopedStore = identity ? createPostgresGuardStore({...config,accountSession:identity}) : store;
    return createClinicalHttp({
      authority:options.authorityFor?.(identity,scopedStore)??createDurableGuardAuthority({store:scopedStore,content:clinicalContent,pauseWhenDisconnected:true}),
      resolveActor:async({body})=>{
        if(identity)return {...identity,id:identity.actorId};
        if(await backend.byActor(clinicalActorId(body.clientKey)))throw Object.assign(Error('account login required'),{status:401});
        return null;
      },
      async memberProfile(member){
        const a=member.id===identity?.actorId?identity.account:await backend.byActor(member.id);
        if(identity&&!a)throw Object.assign(Error('Todos los médicos deben vincular su cuenta antes de esta guardia.'),{code:'invalid'});
        return a?{...member,name:a.name,sex:a.sex,scrubColor:a.scrub_color,level:publicAccount(a).level}:member;
      },
      async beforeTransact({roomId}){
        if(identity?.account.active_guard_id&&identity.account.active_guard_id!==roomId)
          throw Object.assign(Error('Tu cuenta ya tiene una guardia activa.'),{code:'busy'});
      },
      async afterTransact({roomId,result}){
        if(!identity)return null;
        if(options.settle)return options.settle({roomId,result,identity,backend});
        return publicAccount(await settleClinicalAccount(result,backend,identity,roomId));
      },
      enabled:true,readWardPage:social.readWardPage,
      async verifiedRoom(headers,roomId,actorId){
        if(identity)return identity.actorId===actorId?social.verifiedInvitation(identity,roomId):null;
        const me=await social.route({method:'GET',path:'/api/me',headers});
        if(me.status!==200||me.body.user.id!==actorId)return null;
        const result=await social.route({method:'GET',path:'/api/rooms/'+roomId+'/messages',headers,query:{after:0}});
        return result.status===200?result.body.room:null;
      },
      probe
    });
  }
  const handle=async function handle(request, trusted={}) {
    if(!isSameOrigin(request))return json(403,{error:'Origen no permitido'});
    const url=new URL(request.url),method=request.method;
    if(!['GET','POST','PUT','PATCH','DELETE'].includes(method))return json(405,{error:'Método no permitido'});
    const headers=Object.fromEntries(request.headers);
    let identity=null;
    try{
      const body=await readBody(request),query=Object.fromEntries(url.searchParams);
      if(url.pathname==='/api/clinical'){
        identity=trusted.identity??await social.authenticate(headers);
        if(body.action==='socket'&&options.socketTicket){
          if(!identity)return json(401,{error:'Iniciá sesión para recuperar la guardia.',code:'unauthenticated'});
          return json(200,await options.socketTicket(identity,body,trusted.origin??url.origin),identity.cookies||[]);
        }
        const result=await clinicalRoute(identity)({method,headers,body});
        if(result.status===200&&options.roomTransport)result.body.roomTransport=options.roomTransport();
        if(result.body.roomTransport==='room-websocket'&&result.body.spatial)result.body.spatial={...result.body.spatial,trajectoryVersion:1};
        return json(result.status,result.body,identity?.cookies||[]);
      }
      // Direct routes are canonical; retain the old explicit /api/social rewrite only.
      const route=url.pathname==='/api/social'?query.route:undefined;
      const signal=isSignalingEndpoint({path:url.pathname,route});
      const result=await (signal?social.signalRoute({method,headers,query,body}):
        social.route({method,path:route||url.pathname,headers,query,body}));
      return json(result.status,result.body,result.cookies||[]);
    }catch(error){
      const status=error.status|| (error instanceof SyntaxError?400:503);
      return json(status,{error:status===413?'Solicitud demasiado extensa':status===401?'Sesión vencida. Iniciá sesión.':status===400?'Solicitud inválida':'Servicio no disponible'},error.cookies||identity?.cookies||[]);
    }
  };
  return Object.assign(handle,{backend,social,clinicalRoute});
}

import {DurableObject} from 'cloudflare:workers';
import {createSqlCache} from './cache.js';
import {createBetaServer} from './server.js';
import {betaConfigured,isSameOrigin,json} from './http.js';

// Beta uses one shared social cache namespace to preserve current lobby semantics.
// Clinical state remains atomic in PostgreSQL. Per-room WebSockets are a later phase.
export class AtriaSocial extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);
    this.handle=createBetaServer(env,createSqlCache(ctx.storage.sql));
  }
  fetch(request){return this.handle(request);}
}
export default {
  async fetch(request,env){
    const path=new URL(request.url).pathname;
    if(path==='/api/health')return json(200,{service:'atria-cloudflare-beta',configured:betaConfigured(env),storage:'postgres-cas',transport:'http'});
    if(path==='/api'||path.startsWith('/api/')){
      if(!isSameOrigin(request))return json(403,{error:'Origen no permitido'});
      if(!betaConfigured(env))return json(503,{error:'ATRIA beta not configured'});
      try{
        const stub=env.ATRIA_SOCIAL.get(env.ATRIA_SOCIAL.idFromName('beta-social-v1'));
        return await stub.fetch(request);
      }catch{return json(503,{error:'Servicio no disponible'});}
    }
    return env.ASSETS.fetch(request);
  }
};

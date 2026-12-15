import {createHash} from 'node:crypto';
export function clinicalActorId(clientKey){
 if(typeof clientKey!=='string'||!/^[-a-zA-Z0-9]{32,120}$/.test(clientKey))throw Error('invalid recovery credential');
 return 'qa_'+createHash('sha256').update('atria-preview:'+clientKey).digest('hex').slice(0,30);
}
// The authorized view is evaluated first. Only the exact, already supplied
// static study catalogue may be omitted on the wire; never omit patient state,
// account, reward, acknowledgement or access validation.
const differentialFields=['claims','deaths','dischargePenalties','dangerousPenalties','deliveries','motionReceipts'];
const differentialClinicalFields=['room','progress','communication','messages','exposure'];
function fingerprint(value){return createHash('sha256').update(JSON.stringify(value)).digest('hex');}
function projectDifferential(response,known){
 if(!known||typeof known!=='object'||Array.isArray(known))return response;
 const versions={},unchanged=[];
 // Clone only the envelope that is changed; the source clinical result
 // remains intact for accounting and for the existing authority.
 const projected={...response,clinical:{...response.clinical}};
 function field(obj,key,path){
  if(!Object.hasOwn(obj,key)||obj[key]===undefined)return;
  const version=fingerprint(obj[key]);versions[path]=version;
  if(known[path]===version){delete obj[key];unchanged.push(path);}
 }
 for(const key of differentialFields)field(projected,key,key);
 for(const key of differentialClinicalFields)field(projected.clinical,key,'clinical.'+key);
 return {...projected,fieldVersions:versions,unchangedFields:unchanged};
}
function wireView(result,account,knownCatalog,knownFields){
 const response={...result,...(account?{account}:{})};
 if(!Array.isArray(result.catalog))return projectDifferential(response,knownFields);
 const catalogVersion=createHash('sha256').update(JSON.stringify(result.catalog)).digest('hex');
 response.catalogVersion=catalogVersion;
 if(knownCatalog===catalogVersion){delete response.catalog;response.catalogUnchanged=true;}
 return projectDifferential(response,knownFields);
}
const statusFor={forbidden:403,'42501':403,missing:404,exists:409,busy:409,fenced:409,incompatible:409,invalid:400};
/** The transport verifies initial social invitation once. Thereafter the
 * durable roster and possession of the existing device secret suffice, even
 * if the ephemeral social cache or original host has disappeared. */
export function createClinicalHttp({authority,verifiedRoom,probe,onUnavailable=()=>{},enabled=false,
 resolveActor=null,beforeTransact=async()=>{},afterTransact=async()=>{},memberProfile=async m=>m,readWardPage=null,socketTicket=null}){
 return async function route({method,headers={},body={}}){
  if(method!=='POST')return {status:405,body:{error:'POST required'}};
  let actorId,identity;try{identity=resolveActor?await resolveActor({headers,body}):null;actorId=identity?.id||clinicalActorId(body.clientKey);}
  catch(error){return {status:error.status||401,body:{error:'invalid or expired clinical credentials',code:'unauthenticated'}};}
  async function responseFor(result,account){
   const value=wireView(result,account,body.knownCatalog,body.knownFields);
   if(readWardPage&&identity&&Number.isSafeInteger(body.wardCursor)&&body.wardCursor>=0&&['coop','competitive'].includes(result.clinical?.room?.mode)){
    try{const page=await readWardPage(identity,body.roomId,body.wardCursor);if(page)value.wardPage=page;}catch{/* a relay failure cannot lose a committed clinical receipt */}
   }
   return {status:200,body:value};
  }
  try{
   // This is a fence, never an identity supplied by the browser. A changed
   // HttpOnly cookie cannot execute an old device's pending turn decision.
   if(body.expectedActorId!==undefined&&body.expectedActorId!==actorId)
    return {status:409,body:{error:'La cuenta cambió. Volvé a ingresar con el médico que estaba atendiendo.',code:'fenced'}};
   if(body.action==='capability')return {status:200,body:{...await probe(),clinicalEnabled:enabled}};
   if(!enabled)return {status:503,body:{error:'clinical recovery client not enabled',code:'recovery-client-not-enabled'}};
   if(typeof body.roomId!=='string'||!/^[-a-zA-Z0-9_]{1,100}$/.test(body.roomId))return {status:400,body:{error:'invalid room'}};
   if(body.action==='socket'&&socketTicket){
    if(!identity)return {status:401,body:{error:'Iniciá sesión para recuperar la guardia.',code:'unauthenticated'}};
    return {status:200,body:await socketTicket(identity,body)};
   }
   if(body.action==='start'){
    const personal=identity?.account&&['solo','apprentice'].includes(body.mode);
    const room=personal?{id:body.roomId,mode:body.mode,allAccepted:true,hostUserId:actorId,
     members:[{userId:actorId,name:identity.account.name}]}:await verifiedRoom(headers,body.roomId,actorId);
    if(!room||room.id!==body.roomId||!['solo','apprentice','coop','competitive'].includes(room.mode)||!room.allAccepted||room.hostUserId!==actorId||room.members.length<(personal?1:2)||room.members.length>4)
     return {status:403,body:{error:'verified accepted cooperative invitation required'}};
    await beforeTransact({identity,roomId:room.id,action:'start'});
    const result=await authority.bootstrap({roomId:room.id,caseId:body.caseId,guardSelection:room.guardSelection??body.guardSelection??null,actorId,hostId:room.hostUserId,
     mode:room.mode,members:await Promise.all(room.members.map(x=>memberProfile({id:x.userId,name:x.name})))});
    const account=await afterTransact({identity,roomId:room.id,result,action:'start'});
    return responseFor(result,account);
   }
   if(body.action==='observe'){
    await beforeTransact({identity,roomId:body.roomId,action:'observe'});
    const result=await authority.observe({roomId:body.roomId,actorId,targetPatientUid:body.targetPatientUid??null});
    const account=await afterTransact({identity,roomId:body.roomId,result,action:'observe'});
    return responseFor(result,account);
   }
   if(body.action!=='sync')return {status:400,body:{error:'invalid clinical operation'}};
   await beforeTransact({identity,roomId:body.roomId,action:'sync'});
   const result=await authority.transact({roomId:body.roomId,actorId,actorProfile:identity?.account?await memberProfile({id:actorId,name:identity.account.name}):null,
    commands:body.commands??[],motion:body.motion??null,motionSequence:body.motionSequence??null,claim:body.claim??null,
    typing:body.typing??null,confirmation:body.confirmation??null,hintRequest:body.hintRequest??null,
    shiftRequest:body.shiftRequest??null});
   const account=await afterTransact({identity,roomId:body.roomId,result,action:'sync'});
   return responseFor(result,account);
  }catch(error){
   if(!statusFor[error.code])try{onUnavailable(error,body.action);}catch{/* diagnostics cannot publish or retry a clinical effect */}
   return {status:statusFor[error.code]??503,body:{error:statusFor[error.code]?error.message:'private-durable-clinical-store-unavailable',code:error.code??'unavailable'}};
  }
 };
}

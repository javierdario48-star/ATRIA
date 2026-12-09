// Browser-profile persistence only. Keep the original key and legacy fallback.
import {SCRUB_COLORS,AVATAR_SEXES} from './avatar-appearance.js';
export const PROFILE_KEY='atria.v5.profile.v1';
const supportedColors=new Set(SCRUB_COLORS);
export function readProfile(storage){
 try{
  const saved=JSON.parse(storage.getItem(PROFILE_KEY)||storage.getItem('clinicalShift.profile.v1')||'null');
  return {name:String(saved?.name||'Médico').slice(0,32),scrubColor:supportedColors.has(saved?.scrubColor)?saved.scrubColor:'navy',sex:AVATAR_SEXES.includes(saved?.sex)?saved.sex:'male'};
 }catch{return {name:'Médico',scrubColor:'navy',sex:'male'};}
}

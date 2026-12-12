// Present the existing score model without changing any reward or penalty.
import {guardScoreModelV5,guardScoreboardHTML} from './guard-scoreboard.js';
export function createGuardScoreboardPresenter(host){
 let scoreMarkup='';
 return function present({s,guard,clinical,localRecords,localOutcomes,roomMembers}){
  const activeUids=new Set((clinical?.shift?.patients||localRecords||[]).map(p=>p.uid));
  if(clinical?.patient?.uid)activeUids.add(clinical.patient.uid);
  const scorePenalties=(clinical?.progress?.penalties||[]).filter(p=>activeUids.has(p.patientUid));
  const scoreHost=host;
  if(scoreHost){
   scoreHost.hidden=!guard;
   if(guard){
    const score=guardScoreboardHTML(guardScoreModelV5({
     mode:s.mode,patient:clinical?.caseReward?{...clinical.patient,closure:clinical.caseReward}:clinical?.patient,
     players:s.mode==='competitive'?(roomMembers||[]).map(p=>({id:p.userId,name:p.name})):[],
     ownerId:clinical?.competition?.ownerId||null,
     outcomes:clinical?.shift?.outcomes||localOutcomes(),penalties:scorePenalties,
      hintPenalty:clinical?.hintPenaltyPercent,hintCount:clinical?.readOnly||clinical?.canEdit===false?0:clinical?.hintCount}));
    if(score!==scoreMarkup){scoreHost.innerHTML=score;scoreMarkup=score;}
   }else{scoreMarkup='';scoreHost.replaceChildren();}
  }
 };
}

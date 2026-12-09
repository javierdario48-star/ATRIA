// Presentation only. The app supplies the elapsed time from the existing
// authority. No timer, clock mutation, new listeners or XP calculation.
import {formatGuardTime} from './guard-time.js';
export function presentGuardClock({ui,guard,scene:s,clinical,elapsed,localDuration,socialUser}){
 const localTurnElapsed=localDuration!==undefined?elapsed-(localDuration-1440):elapsed;
 const clock=formatGuardTime(clinical?.shift?.turn?.elapsedSeconds??localTurnElapsed),minute=Math.floor(elapsed),total=8*60+15+minute;
 const clockSlot=ui('hudClockSlot');
 const timeBadge=ui('guardTime');
 if(clockSlot&&timeBadge&&timeBadge.parentElement!==clockSlot)clockSlot.append(timeBadge);
 if(timeBadge){
  timeBadge.hidden=!guard;
  if(guard){
   ui('guardTimeNow').textContent=clock.displayTime;
   ui('guardTimeProgress').textContent=clock.progress;
   timeBadge.setAttribute('aria-label',clock.accessible);
   timeBadge.dataset.ended=String(clock.ended);
  }
 }
 ui('status').textContent=guard&&clinical?.patient.patientDied?'Caso finalizado · Paciente fallecido':guard?(s.mode==='competitive'?'Competitivo':s.mode==='coop'?'Cooperativo':s.mode==='apprentice'?'Aprendiz':'Solitario')+' · '+String(Math.floor(total/60)%24).padStart(2,'0')+':'+String(total%60).padStart(2,'0')+' · 5.0':socialUser()?'Lobby social · 5.0 experimental':'Lobby local · 5.0 experimental';
}

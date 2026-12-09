// Pure markup. The application owns guard selection, persistence and admission.
import {renderGuardBanners} from './guard-banners.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function guardSetupHTML({offline,localLab,savedLocal,localSaveError,draftMode,content,playableIds}){
 return `<h2>Hacer guardia</h2>${offline?'<p class="note">'+esc(offline.label)+' · Sin conexión. Aprendiz y Solitario disponibles; los modos de equipo requieren servidor.</p>':localLab?'<p class="note">'+esc(localLab.label)+' · Cuatro casos V2; sin cuentas reales ni servicios externos.</p>':''}${savedLocal?'<p>Guardia local guardada: '+esc(savedLocal.savedAt)+' · '+esc(savedLocal.mode)+'</p><button class="primary" data-action="resume-local-guard">Retomar guardia guardada</button>':''}${localSaveError?'<p>Hay un guardado incompatible o dañado. Se conserva: '+esc(localSaveError)+'</p>':''}<p>Elegí la modalidad y el caso de práctica. ${savedLocal?'Una guardia nueva reemplazará este guardado cuando elijas Guardar y salir.':''}</p><div class="modes">
   <button class="mode ${draftMode==='apprentice'?'active':''}" data-mode="apprentice"><b>Aprendiz</b><small>Con Dr. Vega. Navegación disponible; tutor clínico en migración.</small></button>
   <button class="mode ${draftMode==='solo'?'active':''}" data-mode="solo"><b>Solitario</b><small>Explorá el hospital con los recursos originales.</small></button>
   <button class="mode ${draftMode==='coop'?'active':''}" data-mode="coop"><b>Cooperativo</b><small>2–4 médicos comparten la misma atención.</small></button>
   <button class="mode ${draftMode==='competitive'?'active':''}" data-mode="competitive"><b>Competitivo</b><small>2–4 médicos · el primero que atiende al paciente lo controla; los demás observan.</small></button></div>
   ${renderGuardBanners(content.cases,playableIds,{offline:!!offline})}
   ${['coop','competitive'].includes(draftMode)?'<p>Invitar colegas conectados</p><div id="coopDoctors"></div>':''}
   <p class="note">${playableIds.size} casos clínicos con evaluación, estudios, tratamientos y decisión de destino (alta, observación, sala, UTI, procedimiento o quirófano). El cierre requiere las condiciones clínicas de cada caso; una derivación no equivale a una operación realizada.</p>
   <div class="actions"><button data-action="close">Cancelar</button><button class="primary" data-action="start-guard">Entrar a la guardia</button></div>`;
}

// Explicit developer console beside the ordinary offline game. No game UI
// permission bypass: the native runtime still decides each command.
import {createOfflineTeamLab} from '../app/offline-team-lab.js';
import {playableClinicalCaseIds} from '../content/clinical-cases.js';
export function mountOfflineTeamLab({document,window,content,buildId}){
 const key='atria.v5.team-lab:'+buildId,root=document.createElement('dialog');
 root.style.cssText='width:min(480px,calc(100vw - 32px));max-width:calc(100vw - 32px);max-height:85dvh;margin:auto;overflow:auto;background:#17212c;color:#eef3fa;padding:8px;border:1px solid #687d95;border-radius:9px;font:14px system-ui';
 root.innerHTML='<h2 id="offlineTeamLabTitle">Laboratorio multijugador local</h2><button type="button" id="offlineTeamLabClose">Cerrar laboratorio</button><div style="padding:8px;display:grid;gap:8px"><small>Prueba técnica separada de la guardia gráfica. Tiempo manual, 2 médicos locales. Sin cuentas ni XP de carrera.</small><label>Modo <select data-lab="mode"><option value="coop">Cooperativo</option><option value="competitive">Competitivo</option></select></label><label>Caso <select data-lab="case"></select></label><div><button data-action="new">Nueva sesión</button> <button data-action="load">Cargar</button> <button data-action="save">Guardar</button></div><label>Actor <select data-lab="actor"><option value="local-doctor">Médico local</option><option value="local-bot">Bot de prueba (control manual)</option></select></label><label>Paciente <select data-lab="patient"></select></label><div><button data-action="approach">Ir al box / reclamar</button> <button data-action="bot">Bot: valoración inicial</button></div><label>Canal <select data-lab="channel"><option value="clinical">Clínico</option><option value="team">Equipo</option></select></label><label>Latencia ms <input data-lab="latency" type="number" min="0" max="10000" value="0" style="width:85px"></label><input data-lab="message" placeholder="Ej. /signos o Enfermera una vía" maxlength="500"><div><button data-action="send">Enviar</button> <button data-action="replay">Repetir ID</button></div><div><button data-action="advance1">+1 s</button> <button data-action="advance10">+10 s</button> <button data-action="advance60">+60 s</button></div><div><button data-action="disconnect">Desconectar actor</button> <button data-action="connect">Reconectar actor</button> <button data-action="restore">Reconstruir checkpoint</button></div><div><button data-action="leave">Salir del turno</button> <button data-action="resume">Reincorporar</button> <button data-action="continue">Continuar turno</button></div><output data-lab="status" aria-live="polite"></output><pre data-lab="state" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:260px;overflow:auto;font-size:12px"></pre></div>';
 root.id='offlineTeamLab';root.setAttribute('aria-labelledby','offlineTeamLabTitle');
 const menu=document.getElementById('hudMenu'),items=menu?.querySelector('.hud-menu-items');
 if(!items)throw Error('Missing offline laboratory menu');
 const launcher=document.createElement('button');launcher.type='button';launcher.id='offlineTeamLabButton';launcher.textContent='Laboratorio local';
 items.append(launcher);document.body.append(root);
 launcher.addEventListener('click',()=>{menu.open=false;root.showModal();});
 root.querySelector('#offlineTeamLabClose').addEventListener('click',()=>root.close());
 root.addEventListener('close',()=>{menu.open=true;launcher.focus({preventScroll:true});});
 const get=id=>root.querySelector('[data-lab="'+id+'"]');
 const allowed=new Set(playableClinicalCaseIds(content.cases));
 for(const c of content.cases.filter(c=>allowed.has(c.id)))get('case').add(new window.Option(c.id+' · '+c.title,c.id));
 let lab=null,busy=false;
 const status=t=>get('status').textContent=t;
 function render(){
  if(!lab)return;const actor=get('actor').value,v=lab.view(actor),s=v.clinical,t=lab.transport();
  const selection=get('patient').value;get('patient').replaceChildren();
  for(const p of s.shift.patients)get('patient').add(new window.Option(p.bedId+' · '+(p.ownerId||'libre')+(p.closed?' · cerrado':''),p.uid));
  if([...get('patient').options].some(o=>o.value===selection))get('patient').value=selection;
  get('state').textContent=JSON.stringify({
   actor,mode:lab.mode,time:s.clock,patients:s.shift.patients.map(p=>({uid:p.uid,bed:p.bedId,owner:p.ownerId,closed:p.closed})),
   focus:s.shift.confirmedFocusPatientUid,readOnly:s.readOnly??false,
   ...(s.readOnly?{}:{patient:s.patient?.uid,vitals:s.patient?.liveVitals,orders:s.patient?.orders?.map(o=>({id:o.id,status:o.status,result:o.result})),lastMessages:s.messages?.slice(-5)}),
   progress:s.progress,team:s.communication?.team?.slice(-8),activity:s.communication?.activity?.slice(-5),
   disconnected:t.disconnected,pending:t.pending,lastAck:t.last?.ack,turn:s.shift.turn
  },null,2);
 }
 get('actor').addEventListener('change',render);
 root.addEventListener('click',async e=>{
  const a=e.target.closest('button[data-action]')?.dataset.action;if(!a||busy)return;
  busy=true;for(const b of root.querySelectorAll('button'))b.disabled=true;
  try{
   if(a==='new'||a==='load'){
    const saved=a==='load'?JSON.parse(window.localStorage.getItem(key)||'null'):null;
    if(a==='load'&&!saved)throw Error('No hay sesión guardada para esta compilación');
    const options=saved?{mode:saved.mode,caseId:saved.caseId,roomId:saved.roomId,checkpoint:saved.checkpoint}:{mode:get('mode').value,caseId:get('case').value,roomId:'offline-team:'+window.crypto.randomUUID()};
    const next=await createOfflineTeamLab({content,...options});if(lab)await lab.dispose();lab=next;
    get('mode').value=lab.mode;get('case').value=lab.caseId;status('Sesión nativa iniciada.');
   }else{
    if(!lab)throw Error('Inicia o carga una sesión primero');
    const actor=get('actor').value,uid=get('patient').value,latency=Number(get('latency').value);
    let result;
    if(a==='save'){window.localStorage.setItem(key,JSON.stringify({mode:lab.mode,caseId:lab.caseId,roomId:lab.roomId,checkpoint:await lab.checkpoint()}));result='Guardado local completo';}
    else if(a==='approach')result=await lab.approach(actor,uid);
    else if(a==='bot')result=await lab.botAssess(uid,latency);
    else if(a==='send')result=await lab.send(actor,get('message').value,{uid,latency,channel:get('channel').value});
    else if(a==='replay')result=await lab.replay();
    else if(a.startsWith('advance')){await lab.advance(Number(a.slice(7)));result='Reloj nativo avanzado';}
    else if(['disconnect','connect'].includes(a)){await lab.connect(actor,a==='connect');result=a;}
    else if(a==='restore')result=await lab.restore();
    else if(['leave','resume','continue'].includes(a))result=await lab.turn(actor,a);
    status(typeof result==='string'?result:JSON.stringify(result));
   }
   render();
  }catch(err){status('Error: '+err.message);}
  finally{busy=false;for(const b of root.querySelectorAll('button'))b.disabled=false;}
 });
 return root;
}

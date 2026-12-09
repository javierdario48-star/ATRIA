// Read-only social presentation. No room creation, friendship mutation,
// subscription, networking, or new listeners.
export function friendStatus(s,id){
 return s.friends?.some(x=>x.id===id)?'friend':
  s.requests?.incoming?.some(x=>x.id===id)?'incoming':
  s.requests?.outgoing?.some(x=>x.id===id)?'outgoing':'stranger';
}
export function lobbyCardState(s,id){
 const doctor=s.roster.find(x=>x.userId===id);
 return JSON.stringify([friendStatus(s,id),doctor?doctor.status||'disponible':'desconectado']);
}
export function presentInvitationNotice({ui,state:s,phase,roomId}){
 const notice=ui('coopInviteNotice');
 const invitation=s.invites?.find(x=>x.roomId!==s.room?.id);
 notice.hidden=phase!=='lobby'||!!roomId||!invitation;
 if(!notice.hidden){
  ui('coopInviteSender').textContent=invitation.host?.name||'Otro médico';
  notice.dataset.room=invitation.roomId;
 }else delete notice.dataset.room;
}
export function presentLobbyNotifications({ui,state:s,phase,roomId}){
 const incoming=s.requests?.incoming||[],invites=s.invites||[];
 const number=incoming.length+invites.length,count=ui('notificationsCount');
 count.textContent=number>99?'99+':String(number);count.hidden=number===0;
 ui('notificationsButton').setAttribute('aria-label','Notificaciones'+(number?' ('+number+' pendientes)':''));
 presentInvitationNotice({ui,state:s,phase,roomId});
 const notice=ui('friendRequestNotice'),request=incoming[0];
 notice.hidden=phase!=='lobby'||!request;
 if(request){
  ui('friendRequestSender').textContent=request.name||'Otro médico';
  notice.dataset.user=request.id;
 }else delete notice.dataset.user;
}

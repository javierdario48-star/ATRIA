import test from 'node:test';
import assert from 'node:assert/strict';
import {friendStatus,lobbyCardState,presentLobbyNotifications,presentInvitationNotice} from './lobby-notifications.js';
const fixture=()=>{const nodes=new Map();const ui=id=>{if(!nodes.has(id))nodes.set(id,{dataset:{},attributes:{},setAttribute(k,v){this.attributes[k]=v;}});return nodes.get(id);};return ui;};
test('friendship and presence remain independent in lobby cards',()=>{
 const s={roster:[{userId:'a',status:'en guardia'}],friends:[{id:'a'}],requests:{incoming:[{id:'b'}],outgoing:[{id:'c'}]}};
 assert.equal(friendStatus(s,'a'),'friend');assert.equal(friendStatus(s,'b'),'incoming');
 assert.equal(friendStatus(s,'c'),'outgoing');assert.equal(friendStatus(s,'d'),'stranger');
 assert.deepEqual(JSON.parse(lobbyCardState(s,'a')),['friend','en guardia']);assert.deepEqual(JSON.parse(lobbyCardState(s,'b')),['incoming','desconectado']);
});
test('notices preserve actual invite target and clear stale data on leave',()=>{
 const ui=fixture(),state={requests:{incoming:[{id:'b',name:'Bruno'}]},invites:[{roomId:'current',host:{name:'Ana'}},{roomId:'next',host:{name:'Lucía'}}],room:{id:'current'}};
 presentLobbyNotifications({ui,state,phase:'lobby',roomId:null});
 assert.equal(ui('notificationsCount').textContent,'3');assert.equal(ui('friendRequestNotice').dataset.user,'b');
 assert.equal(ui('coopInviteNotice').dataset.room,'next');assert.equal(ui('coopInviteSender').textContent,'Lucía');
 presentInvitationNotice({ui,state,phase:'guard',roomId:'current'});
 assert.equal(ui('coopInviteNotice').hidden,true);assert.equal(ui('coopInviteNotice').dataset.room,undefined);
 presentLobbyNotifications({ui,state:{},phase:'lobby',roomId:null});
 assert.equal(ui('notificationsCount').hidden,true);assert.equal(ui('friendRequestNotice').dataset.user,undefined);
 assert.equal(ui('notificationsButton').attributes['aria-label'],'Notificaciones');
});

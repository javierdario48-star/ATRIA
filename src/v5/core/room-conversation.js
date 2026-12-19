// Independent presentation watermark for the existing native team history.
// A delayed clinical view may update care/activity without rewinding chat.
export function withRoomConversation(base,conversation){
 if(!conversation||!Number.isSafeInteger(conversation.teamRevision)||
  conversation.teamRevision<=(base?.teamRevision??-1))return base;
 const source=base??conversation;
 return {...source,team:conversation.team,teamRevision:conversation.teamRevision,
  revision:conversation.teamRevision+(source.activityRevision??0)};
}

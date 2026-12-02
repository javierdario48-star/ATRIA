// Effective cs413-monitor-walk-v4_1_3 screen centres on the unchanged artwork.
const screens=Object.freeze({B1:[48,361],B2:[184,371],B3:[830,394],B4:[978,391],
 B5:[48,588],B6:[48,766],B7:[976,589],B8:[976,766]});
export function bedsideMonitor(patient,map,beds){
 const bed=beds.find(b=>b.id===patient.bedId),point=screens[patient.bedId];
 const mapped=bed&&point&&Math.hypot(patient.x-bed.patient[0],patient.y-bed.patient[1])<2;
 const [x,y]=mapped?point:[patient.x+(patient.x<map.source_size_px[0]/2?-42:42),patient.y-43];
 return {x,y,width:38,height:34,added:!mapped||patient.bedId==='B4'};
}

// Authored floor anchors in hospital pixels, not tile indices.
// Prefer lower-left; B5/B6 use the open right-hand floor to avoid wall/monitor.
const witnessFloor=Object.freeze({B1:[48,464],B2:[176,480],B3:[780,480],B4:[896,480],
 B5:[144,668],B6:[144,848],B7:[888,676],B8:[896,852]});
export function bedsideCompanion(patient,beds=[]){
 const bed=beds.find(b=>b.id===patient.bedId),anchor=witnessFloor[patient.bedId];
 const mapped=bed&&anchor&&Math.hypot(patient.x-bed.patient[0],patient.y-bed.patient[1])<2;
 const [x,y]=mapped?anchor:[patient.x-48,patient.y+56];
 return {x,y,speechBubble:patient.companionSpeech};
}

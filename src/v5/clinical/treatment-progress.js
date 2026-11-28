// Read-only presentation of authoritative deadlines and delivered dose.
 // No interpolation of medical time, no completion or clinical writes.
const clamp=x=>Math.max(0,Math.min(1,x));
const remaining=(end,now)=>Number.isFinite(end)&&Number.isFinite(now)?Math.max(0,end-now):null;
const fraction=(start,end,now)=>[start,end,now].every(Number.isFinite)&&end>start?clamp((now-start)/(end-start)):null;
export function treatmentProgress(patient,clock,{queued=[],labelFor=id=>id}={}){
 if(!patient?.uid||patient.caseEnded||patient.patientDied||!clock)return [];
 const rows=new Map(),uid=patient.uid;
 for(const task of queued)if(task.patientUid===uid&&task.eventId){
  rows.set(task.eventId,{eventId:task.eventId,label:labelFor(task.intent?.id),phase:'queued',status:'Enfermería pendiente',fraction:null,remaining:null});
 }
 for(const t of patient.pendingTreatments||[]){
  if(t.patientUid!==uid||!t.sourceEventId)continue;
  const native=t.status==='administering'||t.status==='executing';
  rows.set(t.sourceEventId,{eventId:t.sourceEventId,label:t.label||labelFor(t.id),phase:t.status||'preparing',
   status:t.status==='executing'?'Realizando procedimiento':t.status==='administering'?'Administrando':'Preparando',
   fraction:native?fraction(t.startedAtNativeMinute,t.readyAtNativeMinute,clock.nativeMinute):
    fraction(t.startedAtRealSecond,t.readyAtRealSecond,clock.clinicalMinute),
   remaining:remaining(native?t.readyAtNativeMinute:t.readyAtRealSecond,native?clock.nativeMinute:clock.clinicalMinute),
   unit:native?'clinical-min':'real-sec'});
 }
 for(const t of patient.administrationLog||[]){
  if(t.patientUid!==uid||!t.sourceEventId||t.status!=='administering')continue;
  const prior=rows.get(t.sourceEventId),reg=t.regimen||{};
  const duration=Number.isFinite(reg.administrationMinutes)?reg.administrationMinutes:
   Number.isFinite(reg.infusionMinutes)?(reg.bolusMinutes||0)+reg.infusionMinutes:null;
  const end=Number.isFinite(duration)&&Number.isFinite(t.administeredAtNativeMinute)?t.administeredAtNativeMinute+duration:null;
  rows.set(t.sourceEventId,{eventId:t.sourceEventId,label:t.label||prior?.label||labelFor(t.id),phase:'administering',
   status:'Administrando',fraction:Number.isFinite(t.deliveryFraction)?clamp(t.deliveryFraction):null,
   remaining:prior?.unit==='clinical-min'&&prior.remaining!==null?prior.remaining:remaining(end,clock.nativeMinute),unit:'clinical-min'});
 }
 return [...rows.values()].sort((a,b)=>Number(b.phase==='administering')-Number(a.phase==='administering'));
}
export function progressCaption(row){
 const pct=Number.isFinite(row.fraction)?Math.min(99,Math.floor(row.fraction*100))+' %':'';
 const time=row.remaining===null||!Number.isFinite(row.remaining)?'':row.unit==='clinical-min'?
  Math.ceil(row.remaining)+' min clín. restantes':Math.ceil(row.remaining)+' s restantes';
 return [pct,time].filter(Boolean).join(' · ')||'En curso automáticamente';
}

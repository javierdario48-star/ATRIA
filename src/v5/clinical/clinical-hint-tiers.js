// R10U original two-level Vega presentation. The detailed clinical action
// stays native; only the displayed wording and verified fee level differ.
export function tierClinicalHint(h,c,level){
 if(!h||!h.action||!h.chargeable)return h;
 const {kind:k,id}=h.action;
 const history={onset:'Aclara cuándo comenzaron los síntomas y cómo evolucionaron.',meds:'Revisa medicación habitual y reciente que pueda modificar la conducta.',allergies:'Comprueba la seguridad farmacológica antes de indicar tratamiento.',risk:'Completa los antecedentes relevantes para decidir la conducta y descartar contraindicaciones.',pmh:'Investiga antecedentes que puedan cambiar la hipótesis o el tratamiento.',function:'Evalúa el impacto funcional de los síntomas.',associated:'Busca síntomas asociados que orienten el diagnóstico diferencial.'};
 let detail=k==='history'?(c.mentorHistory?.[id]||h.text):h.text;
 if(k==='history'&&id==='risk'&&c.id==='NEUR-01')detail='Pregunta por independencia funcional previa, sangrado activo, cirugía mayor reciente y punción arterial no compresible. No presupongas las respuestas.';
 if(level===2)return {...h,level:2,text:detail};
 let general=k==='history'?(history[id]||'Completa la anamnesis dirigida a la decisión clínica.'):{vitals:'Obtén mediciones objetivas para valorar estabilidad.',reassess:'Reevalúa la respuesta clínica antes de avanzar.',diagnosis:'Formula una hipótesis que integre los hallazgos disponibles.',examination:'Completa la exploración física dirigida al síndrome.',study:'Selecciona el estudio que permita confirmar la hipótesis o descartar una contraindicación.',treatment:'Prioriza el tratamiento indicado según el estado actual y las contraindicaciones.',closure:'Decide el destino seguro según los resultados y la evolución.'}[k]||'Revisa cuál es el siguiente paso clínico seguro.';
 if(c.id==='NEUR-01'&&k==='history'&&id==='risk')general='Antes de decidir la reperfusión, evalúa la situación funcional previa y los antecedentes que podrían contraindicarla.';
 return {...h,level:1,text:general};
}

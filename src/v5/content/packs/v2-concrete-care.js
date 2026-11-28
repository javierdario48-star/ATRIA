// A plan is not a bedside intervention. Legacy catalog remains intact;
 // each migrated revision must replace any abstract plan gate with evidence.
export const abstractCareIds=Object.freeze(['stroke_prevention','followup','swallow_precaution']);
export function abstractCareGates(c,rule=c.clinicalPolicy?.closure||{}){
 const ids=[...(rule.treatment||[]).flat(),...Object.values(rule.treatmentByDestination||{}).flat(2),
  ...rule.dischargeTreatments||[],...c.keyInterventions||[]];
 return [...new Set(ids.filter(id=>abstractCareIds.includes(id)))];
}
export function assertConcreteV2Care(c){
 const ids=abstractCareGates(c);
 if(ids.length)throw Error('Abstract bedside completion gate: '+c.id+' '+ids.join(', '));
}

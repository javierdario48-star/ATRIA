import {csDxSpecificity487,csDxCatalog487,csDxSuggest487} from '../../clinical/diagnostic-impression-487.js';
import {esc,setHTML} from './render-content.js';
import {positionPatientOverlay} from './patient-overlay-layout.js';
import {setStyle,setHidden} from './presentation-properties.js';

import {DESTINATION_LABELS} from '../content/clinical-controls.js';
export {DESTINATION_LABELS};
export function destinationButtonsHTML(choices=[],{floating=false}={}){
 return choices.filter(id=>Object.hasOwn(DESTINATION_LABELS,id)).map(id=>
  '<button type="button" '+(floating?'data-patient-destination':'data-destination')+'="'+id+'">'+DESTINATION_LABELS[id]+'</button>').join('');
}
/** Global vocabulary only: no active case or hidden patient data is accepted. */
export function diagnosisSuggestionsHTML(cases,value){
 const terms=csDxSuggest487(csDxCatalog487(cases),value);
 return terms.map(label=>'<button type="button" data-action="diagnosis-suggestion" data-diagnosis="'+esc(label)+'">'+esc(label)+'</button>').join('')+
  '<p class="diagnosis-tip">'+esc(csDxSpecificity487(cases,value).tip)+'</p>';
}
export function diagnosisBadgeLabel(cases,value){
 const specificity=csDxSpecificity487(cases,value);
 return !value?'✎ Impresión diagnóstica':specificity.specific?'🩺 '+value+' ✎':'✎ Precisar: '+value;
}
export function diagnosisEditorHTML(p,{readOnly=false}={}){
 return '<section class="diagnosis-editor" aria-label="Impresión diagnóstica">'+
  '<label class="field" for="diagnosisInput">Impresión diagnóstica<input id="diagnosisInput" maxlength="200" autocomplete="off" '+
   'aria-controls="diagnosisSuggestions" value="'+esc(p.diagnosis)+'" placeholder="Escribí tu impresión diagnóstica"'+(readOnly?' readonly':'')+'></label>'+
  (readOnly?'<p>Observación: '+esc(p.diagnosis||'Sin impresión registrada.')+'</p>':
   '<div id="diagnosisSuggestions" class="diagnosis-suggestions"></div><div class="actions">'+
   '<button type="button" data-action="clear-diagnosis">Borrar</button><button type="button" data-action="save-diagnosis" class="primary">Registrar impresión</button></div>'+
   '<div id="diagnosisReveal" aria-live="polite"></div>')+'</section>';
}

/** Cached UI projection positioned by the existing application RAF. No clock,
 * event listeners, authority, navigation or clinical state writes live here.
 */
export function createPatientClinicalOverlay({document,window,cases}){
 const root=document.getElementById('patientClinicalActions');
 if(!root)throw Error('Patient clinical overlay host missing');
 let patient=null;
 return Object.freeze({root,
  update(worldPatient,clinical){
   if(!worldPatient||clinical?.patient.uid!==worldPatient.uid||clinical.patient.caseEnded){patient=null;setHidden(root,true);return;}
   patient={uid:worldPatient.uid,x:worldPatient.x,y:worldPatient.y};if(root.dataset.patientUid!==patient.uid)root.dataset.patientUid=patient.uid;
   const impression=String(clinical.patient.diagnosis||'').trim();
   const label=impression?'✎ '+impression:'✎ Impresión';
   const html='<button type="button" data-patient-diagnosis aria-label="Editar impresión diagnóstica" '+
    'title="'+esc(diagnosisBadgeLabel(cases,impression))+'">'+esc(label)+'</button>';
   setHTML(root,html);
  },
  position(renderer,hudBottom,dockTop,{obscured=false,isWalkableScreen=null,reserved=[]}={}){
   if(!patient||obscured){setHidden(root,true);return;}
   const [sx,sy]=renderer.screen(patient.x,patient.y);
   if(sx<0||sx>window.innerWidth||sy<hudBottom||sy>dockTop){setHidden(root,true);return;}
   setHidden(root,false);
   const rect=root.getBoundingClientRect(),scale=renderer.metrics().scale;
   const placement=positionPatientOverlay({x:sx,y:sy,width:rect.width,height:rect.height,
    viewportWidth:window.innerWidth,top:hudBottom,bottom:dockTop,scale,
    isWalkableScreen,reserved});
   // If no collision-free location exists, use the patient's existing
   // menu instead of stealing a map tap from the movement controller.
   // The same exam/diagnosis editor remains accessible through the patient.
   if(!placement.safe&&(isWalkableScreen||reserved.length)){setHidden(root,true);return;}
   setStyle(root,'left',placement.left+'px');
   setStyle(root,'top',placement.top+'px');
  },
  hide(){patient=null;root.hidden=true;delete root.dataset.patientUid;}
 });
}

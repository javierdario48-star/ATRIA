import map from '../content/hospital.json' with {type:'json'};
import beds from '../content/beds.json' with {type:'json'};
import cases from '../content/cases.json' with {type:'json'};
import therapies from '../content/therapies.json' with {type:'json'};
import defaultDoses from '../content/default-doses.json' with {type:'json'};
import certifiedCatalog from '../content/certified-case-packs.json' with {type:'json'};
import {freezeServerClinicalContent} from '../content/clinical-content.js';
import {createReleaseClinicalContent} from '../content/clinical-release.js';
export function createServerClinicalContent(options){
 return freezeServerClinicalContent(createReleaseClinicalContent({map,beds,cases,therapies,defaultDoses},certifiedCatalog,options));
}
export const clinicalContent=createServerClinicalContent();

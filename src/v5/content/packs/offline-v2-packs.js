// Explicit offline lab only. Never imported by the active server catalog.
import {resp01V2ExperimentalPack} from './respiratory-v2-candidate.js';
import {varixV2ExperimentalPack} from './varix-v2-candidate.js';
import {card08V2ExperimentalPack} from './card08-v2-candidate.js';
import {neur01V2ExperimentalPack} from './neur01-v2-candidate.js';
export const offlineV2Packs=Object.freeze([resp01V2ExperimentalPack,varixV2ExperimentalPack,card08V2ExperimentalPack,neur01V2ExperimentalPack]);
import {stageClinicalRevisions} from '../stage-clinical-revisions.js';
export function stageOfflineV2Packs(baseCases,additionalCases,packs=offlineV2Packs){
 return stageClinicalRevisions(baseCases,additionalCases,packs);
}

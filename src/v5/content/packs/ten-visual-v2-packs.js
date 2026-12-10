import {visualV2Packs,attachVisual} from './visual-v2-packs.js';
import {embolicPleuralV2Packs,embolicPleuralVisualRules} from './embolic-pleural-v2-candidates.js';
export const tenVisualV2Packs=Object.freeze([...visualV2Packs,...attachVisual(embolicPleuralV2Packs,embolicPleuralVisualRules)]);

import test from 'node:test';
import assert from 'node:assert/strict';
import {SEPSIS_MODEL_V1 as s,OXYGEN_MODEL_V1 as o} from './model-parameters/physiology-v1.js';
test('calibration V1 is immutable, finite, versioned data shared by clinical owners',()=>{
 for(const section of Object.values(s)){
  assert(Object.isFrozen(section));
  assert(Object.values(section).every(Number.isFinite));
 }
 assert(Object.isFrozen(s));assert(Object.isFrozen(o));assert(Object.isFrozen(o.supportedFlows));
 assert.deepEqual(o.supportedFlows,[2,4]);assert.equal(o.maxSaturationOffset,7);
 assert.equal(s.progression.maxStep,1.5);
 assert.throws(()=>{s.progression.recovery=10},TypeError);
});

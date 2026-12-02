import test from 'node:test';
import assert from 'node:assert/strict';
import * as parameters from './model-parameters/treatment-response-v1.js';
test('all treatment calibration values are finite and recursively immutable',()=>{
 function visit(value){
  if(typeof value==='number'){assert(Number.isFinite(value));return;}
  assert(value&&typeof value==='object'&&Object.isFrozen(value));
  for(const child of Object.values(value))visit(child);
 }
 Object.values(parameters).forEach(visit);
 assert.equal(parameters.MORPHINE_RESPONSE_V1.referenceAmount,4);
 assert.equal(parameters.CRYSTALLOID_OVERLOAD_V1.thresholdMl,2800);
 assert.deepEqual(parameters.SUPPORT_RESPONSE_V1.effects.transfusion,{sys:10,dia:5,hr:-9});
 assert.deepEqual(parameters.LEGACY_VITAL_RESPONSE_V1.bounds.spo2,[72,100]);
});

import * as disease from './model-parameters/disease-response-v1.js';
test('all disease calibration containers, including nested authored trajectories, are immutable',()=>{
 function visit(value){
  if(value===null||typeof value!=='object')return;
  assert(Object.isFrozen(value),'mutable disease calibration container');
  for(const child of Object.values(value))visit(child);
 }
 Object.values(disease).forEach(visit);
 const trajectory=disease.ORIGINAL_ADDITIONAL_TRAJECTORIES['CROHN-001'];
 assert.deepEqual(trajectory.early,[.25,7,1,-3,-2,-.3]);
 assert.throws(()=>{trajectory.early[0]=999;},TypeError);
 assert.throws(()=>{trajectory.therapy='other';},TypeError);
 assert.throws(()=>{trajectory.protectionAxes.push('sys');},TypeError);
});

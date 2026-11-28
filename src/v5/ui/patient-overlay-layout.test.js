import test from 'node:test';
import assert from 'node:assert/strict';
import {positionPatientOverlay,placeBedsideCard,overlapsOverlay} from './patient-overlay-layout.js';
test('beside-bed badge uses an exterior lane instead of intercepting approach tiles',()=>{
 const p=positionPatientOverlay({x:144,y:420,width:122,height:30,viewportWidth:694,
  top:180,bottom:930,scale:1});
 assert(p.left>=144+90,'badge must sit past the adjacent walking tiles');
 assert(p.left+122<694);
 assert(p.top>=188&&p.top+30<=922);
});
test('near the right border the same policy chooses the left exterior lane',()=>{
 const p=positionPatientOverlay({x:620,y:500,width:120,height:29,viewportWidth:694,
 top:200,bottom:950});
 assert(p.left+120<=620-76);
});
test('tiny landscape can clamp without moving the patient or altering hit-test world coordinates',()=>{
 const p=positionPatientOverlay({x:90,y:130,width:135,height:29,viewportWidth:260,
 top:70,bottom:171,scale:.74});
 assert(p.left>=8&&p.left+135<=252);
 assert(p.top>=78&&p.top+29<=163);
});

test('a known solid bedside region wins over a visible but walkable exterior lane',()=>{
 const p=positionPatientOverlay({x:144,y:420,width:122,height:30,viewportWidth:694,
  top:180,bottom:930,scale:1,
  isWalkableScreen:(cx,cy)=>cx>220&&cy>390&&cy<465});
 assert(!(p.left>=220&&p.top>=390&&p.top<=465),
  'prefer a nearby wall/bed region to a path-blocking diagnosis button');
});

test('when the whole bedside approach is walkable the badge yields to the map',()=>{
 const placement=positionPatientOverlay({x:144,y:420,width:122,height:30,
  viewportWidth:694,top:180,bottom:930,scale:1,isWalkableScreen:()=>true});
 assert.equal(placement.safe,false,'never claim a safe position on a walking lane');
});
test('when the badge fits over solid furniture it remains usable',()=>{
 const placement=positionPatientOverlay({x:144,y:420,width:122,height:30,
  viewportWidth:694,top:180,bottom:930,scale:1,isWalkableScreen:()=>false});
 assert.equal(placement.safe,true);
});

test('mobile bedside cards stay outside rail, chat and each other',()=>{
 const reserved=[{left:9,top:180,width:126,height:280},{left:0,top:550,width:411,height:230}];
 const args={x:247,y:320,width:185,height:43,viewportWidth:411,top:65,bottom:550,preferredTop:240};
 const infusion=placeBedsideCard({...args,reserved});assert(infusion);
 const a={...infusion,width:args.width,height:args.height};assert(!reserved.some(r=>overlapsOverlay(a,r)));
 const speech=placeBedsideCard({...args,width:120,height:45,reserved:[...reserved,a]});assert(speech);
 const q={...speech,width:120,height:45};assert(![...reserved,a].some(r=>overlapsOverlay(q,r)));
 const dx=positionPatientOverlay({x:247,y:320,width:120,height:29,viewportWidth:411,top:65,bottom:550,reserved:[...reserved,a,q]});
 if(dx.safe)assert(![...reserved,a,q].some(r=>overlapsOverlay({...dx,width:120,height:29},r)));
});
test('crowded viewport does not claim an overlapping location is safe',()=>{
 const reserved=[{left:0,top:0,width:320,height:400}];
 assert.equal(placeBedsideCard({x:160,y:200,width:180,height:43,viewportWidth:320,top:50,bottom:350,preferredTop:120,reserved}),null);
 assert.equal(positionPatientOverlay({x:160,y:200,width:120,height:29,viewportWidth:320,top:50,bottom:350,reserved}).safe,false);
});

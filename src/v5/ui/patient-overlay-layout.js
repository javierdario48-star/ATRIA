// Geometry only. Prefer nonwalkable tiles to avoid stealing movement taps.
// The world navigation owner supplies an optional read-only collision query.
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function overlapsOverlay(a,b,gap=6){
 return a.left<b.left+b.width+gap&&a.left+a.width+gap>b.left&&
  a.top<b.top+b.height+gap&&a.top+a.height+gap>b.top;
}
const clear=(p,width,height,reserved)=>!reserved.some(r=>overlapsOverlay({...p,width,height},r));
// Shared read-only screen geometry for canvas treatment cards and speech.
export function placeBedsideCard({x,y,width,height,viewportWidth,top,bottom,preferredTop,reserved=[]}){
 const margin=6,minX=margin,maxX=viewportWidth-width-margin,minY=top+margin,maxY=bottom-height-margin;
 if(maxX<minX||maxY<minY)return null;
 const left=clamp(x-width/2,minX,maxX),py=clamp(preferredTop,minY,maxY);
 const candidates=[{left,top:py},{left,top:clamp(y+18,minY,maxY)},
  {left:clamp(x+28,minX,maxX),top:py},{left:clamp(x-width-28,minX,maxX),top:py}];
 // Try the immediately adjacent free edges of existing rectangles rather
 // than scanning every pixel or jumping to a distant part of the hospital.
 for(const r of reserved){
  for(const xx of [r.left-width-7,r.left+r.width+7,left])
   for(const yy of [py,r.top-height-7,r.top+r.height+7])
    candidates.push({left:xx,top:yy});
 }
 const valid=candidates.filter(p=>p.left>=minX&&p.left<=maxX&&p.top>=minY&&p.top<=maxY&&clear(p,width,height,reserved));
 valid.sort((a,b)=>(a.left-left)**2+(a.top-py)**2-((b.left-left)**2+(b.top-py)**2));
 const best=valid[0];
 // Keep the visual association with the patient; full history and monitor
 // remain available even when a crowded viewport cannot show a card.
 return best&&Math.hypot(best.left+width/2-x,best.top+height/2-y)<=Math.max(180,width+height)?best:null;
}
export function positionPatientOverlay({x,y,width,height,viewportWidth,top,bottom,
 scale=1,isWalkableScreen=null,reserved=[]}){
 const margin=8,sideGap=Math.max(76,92*scale),verticalGap=Math.max(42,45*scale);
 const minX=margin,maxX=Math.max(minX,viewportWidth-width-margin);
 const minY=top+margin,maxY=Math.max(minY,bottom-height-margin);
 // Candidate order is a deterministic tie-breaker. Furniture and walls
 // are preferred over any walkable approach lane.
 const candidates=[
  {left:x+sideGap,top:y-height/2},
  {left:x-sideGap-width,top:y-height/2},
  {left:x+Math.max(35,36*scale),top:y-height-verticalGap},
  {left:x-width-Math.max(35,36*scale),top:y-height-verticalGap},
  {left:x-width/2,top:y-height-verticalGap},
  {left:x-width/2,top:y+verticalGap},
  {left:x+sideGap,top:y+verticalGap},
  {left:x-sideGap-width,top:y+verticalGap}
 ];
 const fits=p=>p.left>=minX&&p.left<=maxX&&p.top>=minY&&p.top<=maxY;
 // A candidate is safe only when its ENTIRE interactive rectangle avoids
 // walkable tiles. If all candidates overlap, choose the least obstruction.
 const overlap=p=>{
  if(typeof isWalkableScreen!=='function')return 0;
  let count=0;
  // Sample the full button footprint including edges. A single reachable
  // navigation lane under the badge is enough to make this unsafe.
  for(const fx of [.02,.14,.28,.42,.56,.70,.84,.98])
   for(const fy of [.04,.25,.5,.75,.96])
   if(isWalkableScreen(p.left+width*fx,p.top+height*fy))count++;
  return count;
 };
 const options=candidates.filter(p=>fits(p)&&clear(p,width,height,reserved));
 if(options.length){
  const ordered=options.map((p,index)=>({...p,collisions:overlap(p),index}))
   .sort((a,b)=>a.collisions-b.collisions||a.index-b.index);
  return {left:ordered[0].left,top:ordered[0].top,safe:ordered[0].collisions===0};
 }
 // Extremely narrow viewports retain a visible editor rather than overflow.
 const fallback=candidates.reduce((best,p)=>{
  const left=clamp(p.left,minX,maxX),py=clamp(p.top,minY,maxY);
  const collision=overlap({left,top:py})+(clear({left,top:py},width,height,reserved)?0:1000),clampDistance=(left-p.left)**2+(py-p.top)**2;
  const score=collision*1e6+clampDistance;
  return !best||score<best.score?{left,top:py,score}:best;
 },null);
 return {left:fallback.left,top:fallback.top,safe:overlap(fallback)===0&&clear(fallback,width,height,reserved)};
}

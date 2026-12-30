import {marinaHeight,marinaEdge,wallZ,bankEnd} from './marina-grade.js';
/**
 * UW shore, in local meters (x east, z south, y relative to lake level).
 * The landings and swimmable water have a real, sharp edge. These functions
 * drive render geometry, plant placement and the player collision surface.
 *
 * The Terrace swim pier is seasonal. The permanent Goodspeed pier in front
 * of Alumni Park stays in place when the finger docks are stowed in fall.
 * See the UW lakefront aerial, fall and swim-pier references in README.
 */
const length=41.45,half=1.14,head=5.49,width=14.26,level=.912;
const slope=16.4/83.3,cs=1/Math.sqrt(1+slope*slope),sn=slope*cs;
function point(u,v){return [49.26+cs*u+sn*v,4.8+sn*u-cs*v]}
export const swim={point,length,half,head,width,level};
const refuge=[
  [2.14,36.94,.78],[3.01,36.71,.36],[4.12,36.43,.4],[5.0,36.43,.4],
  [6.14,36.43,.39],[6.98,36.43,.39],[7.79,36.43,.39],[9.16,36.43,.4],
  [10.04,36.43,.4],[11.7,36.94,.78]
];
export function preparePiers(w){
  // Retain the original mooring slips for the summer configuration.
  const original=w.piers;
  w.swimPier=[[
    ...point(-half,0),...point(-half,length),...point(width-half,length),
    ...point(width-half,length-head),...point(half,length-head),...point(half,0)
  ]];
  // OSM includes all of the removable dock fingers in one polygon. The
  // permanent part is the narrow approach and its off-center end platform.
  w.octoberPier=[[144.3,-40.8,151.6,-40.6,151.38,-32.27,146.8,-32.4,
    145.9,-.8,148.4,-.7,148.3,3.1,140.8,2.9,140.9,-1.1,143.2,-1]];
  w.mooredPier=original[0];
  // Three survey samples rise through the permanent Goodspeed landing.
  // At z=2, 82 cm allows the bank to reach the 89 cm path at z=4
  // while staying below the 86 cm deck through its angled edge at z≈3.
  const [x0,z0]=w.bounds;
  for(let x=144;x<=148;x+=2){
    const i=((2-z0)*w.cols+x-x0)/2;
    w.elevation[i]=Math.min(w.elevation[i],82)
  }
  // At Porter the mapped board ends stop on the bank, just short of
  // the ground survey's steep shoreline break. Carry both approaches up
  // to the .86 m contour. The surface, map and navigation share this rim.
  w.otherPiers=original.slice(2).map(rings=>{
    const p=rings[0];
    if(p[0]===-1010.1&&p[1]===-183.1&&p.length===8)
      return [[-1010.11,-181.73,...p.slice(2,-2),-1008.11,-181.73]];
    if(p[0]===-999.7&&p[1]===-189.2&&p[2]===-999.9&&p[3]===-183)
      return [[p[0],p[1],-999.95,-181.45,-1001.95,-181.55,...p.slice(6)]];
    return rings
  });
  for(const [u,v,r] of refuge)w.circle(...point(u,v),r,'swimObject')
}
export function pierLayout(w,summer){
  w.summerPiers=!!summer;
  w.goodspeed=summer?w.mooredPier:w.octoberPier;
  w.piers=summer?[w.goodspeed,w.swimPier,...w.otherPiers]:[w.goodspeed,...w.otherPiers]
}

// The long diagonal bank changes into three shallow curves at Alumni Park.
// Each tuple is [east, south, slope] on the lake side of the last step.
const curve=[[55.7,3.2,.155],[66.4,2.45,-.218],[83.4,-.6,-.008],[95.1,.5,.174],
  [114.5,5,.084],[124.9,4.45,-.17],[140.8,1.4,-.083],[145,1.2,0]];
export function waterline(x){
  if(x<=55.7)return 3.2+(x-55.7)*slope;
  for(let i=1;i<curve.length;i++){
    const [b,B,db]=curve[i];if(x>b)continue;
    const [a,A,da]=curve[i-1],D=b-a,t=(x-a)/D,s=1-t;
    return A*(1+2*t)*s*s+B*(1+2*s)*t*t+D*t*s*(da*s-db*t);
  }
  return 1.2
}
// The three seating steps are much deeper than a flight of walking stairs.
export const seats=[.218,.453,.687],stepRun=.887;
export const deckLevel=level,center=26.5,stageRadius=7;
export const inArc=x=>Math.abs(x-center)<=stageRadius;
export const arc=x=>4.86+.151*(x-center)+4.58*(1-Math.sqrt(Math.max(0,1-((x-center)/stageRadius)**2)));
export const lowerStart=x=>5.39+.151*(x-14.7);
export const topOfStairs=2.352;
export const flights=[
  {z:21.12,n:4,run:.37,top:2.952},
  {z:28.37,n:4,run:.37,top:3.552},
  {z:36.17,n:5,run:.366,top:4.26}
];
export const lowerFlight={n:9,run:.349};

// The measured grid averages the steep north side of the west wing into
// the Howard Temin path. These two flights and the side stairs connect
// three surveyed landings. Dimensions are an estimate, in metres.
export const west={
  edge:-24,pierEdge:-23.04,corner:-12,join:-6,north:-4.65,upper:.70,
  n:13,run:.319,landing:3.046,top:5.18,
  sideFirst:6,sideLast:16,sideCount:17
};
// Shoreward edge of the cedar pier from (-25.2, -11.6) to (-23.4, -11.2).
// Overlap the boards by the width of the granite nosing.
export const pierEnd=x=>marinaEdge(x)-.011;
export function westStairs(z){
  const {north,upper,n,run,landing,top}=west;
  return z<upper?walkSteps(z,north,n,run,level,landing):walkSteps(z,upper,n,run,landing,top)
}
export function sideStairs(x){
  const {corner,join,sideCount:n,top}=west;
  return walkSteps(-x,-join,n,(join-corner)/n,topOfStairs,top)
}
export function westSide(x,z){
  return x>=west.corner&&x<west.join&&z>=west.sideFirst&&z<=west.sideLast
}
const unit=t=>Math.max(0,Math.min(1,t));
function walkSteps(z,start,n,run,y,top){
  const k=Math.ceil((z-start)/run+1e-6);
  return y+(top-y)*unit(k/n)
}
export function plaza(x,z){
  if(x<west.corner)return westStairs(z);
  if(westSide(x,z))return sideStairs(x);
  let current=topOfStairs;
  if(inArc(x)){
    if(z<arc(x))return level
  }else{
    const {n,run}=lowerFlight,a=lowerStart(x);
    if(z<a+n*run)return walkSteps(z,a,n,run,level,current)
  }
  for(const f of flights){
    if(z<f.z+f.n*f.run)return walkSteps(z,f.z,f.n,f.run,current,f.top);
    current=f.top
  }
  return current
}
// East of the paving, the park path climbs between the same landings.
// Keep a constant grade at each stair end. Farther across the path it
// spreads over a longer distance before meeting the surveyed park lawn.
function park(x,z,raw){
  if(z<=10.22)return level;
  const t=unit((z-10.22)/5.4);
  const natural=level+(raw-level)*t;
  if(x>=93)return natural;
  let y=level;
  const ramp=(start,run,n,top)=>{y+=(top-y)*unit((z-start+.5*run)/(n*run))};
  ramp(lowerStart(64),lowerFlight.run,lowerFlight.n,topOfStairs);
  for(const f of flights)ramp(f.z,f.run,f.n,f.top);
  const grade=level+(4.26-level)*unit((z-10.22)/27.28);
  y+=(grade-y)*unit((x-64.55)/7.45);
  return y+(natural-y)*unit((x-76)/17)
}
export function waterfrontHeight(x,z,raw){
  if(x<west.edge){
    return x>=-120&&z>=-40&&z<=12?marinaHeight(x,z,raw):raw
  }
  if(x>144||z>60||z< -20)return raw;
  const d=z-waterline(x);
  if(z>40){
    const fade=unit((60-z)/4)*unit((x+34)/10)*unit((93-x)/17);
    const target=x<west.corner?west.top:4.26;
    return raw+(target-raw)*fade
  }
  if(d<0)return -.52;
  if(x<west.pierEdge&&z>=pierEnd(x)&&d<stepRun*3)return deckLevel;
  if(d<stepRun*3)return seats[Math.floor(d/stepRun)];
  if(x<=64)return plaza(x,z);
  return park(x,z,raw)
}
export function isShore(x,z){
  if(x>=-114.4&&x<west.edge&&z>=-40&&z<0)
    return z<=(x<bankEnd?marinaEdge(x)+4.15:wallZ(x)+.32);
  // Keep the full spread of lawn clumps outside the pier apron too.
  if(x>144&&x<=149&&z>=-1&&z<=3.7)return true;
  return x>=-24&&x<=144&&z>=-20&&z<=(x>64?10.22:40)
}
export function onTread(x,z){
  if(x< -24||x>144||z>39||z< -20)return false;
  const d=z-waterline(x);
  if(d<3*stepRun)return d>=0&&(x>=west.pierEdge||z<pierEnd(x));
  if(x>64)return false;
  if(x<west.corner)return z>=west.north&&z<=west.upper+west.n*west.run;
  if(westSide(x,z))return true;
  return (!inArc(x)&&z>=lowerStart(x)&&z<=lowerStart(x)+lowerFlight.n*lowerFlight.run)||
    flights.some(f=>z>=f.z&&z<=f.z+f.n*f.run)
}

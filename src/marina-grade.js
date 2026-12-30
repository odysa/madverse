// Tong Family Marina. Coordinates are in campus metres. The dock rim
// follows the permanent pier polygons. The path heights are estimates
// from the Dane County ground returns. See docs/lakefront.md.
const rim=[[-114.4,-32.3],[-98.4,-28.6],[-78.9,-23.4],[-70.2,-21.7],
  [-55.3,-18.2],[-27.9,-12.2],[-25.2,-11.6],[-23.4,-11.2]];
const profile=[[-114.4,1.34],[-98.4,1.39],[-86,1.44],[-72,1.56],
  [-54,1.56],[-46,1.41],[-40,1.29],[-36,.998],[-31,.944],[-27.9,.912],[-24,.912]];
const unit=t=>Math.min(1,Math.max(0,t));
function sample(line,x,i=1){
  let j=1;
  while(j<line.length-1&&x>line[j][0])j++;
  const a=line[j-1],b=line[j];
  return a[i]+(b[i]-a[i])*(x-a[0])/(b[0]-a[0])
}
export const marinaEdge=x=>sample(rim,x);
export const pathLevel=x=>sample(profile,x);

// Local u runs along the railing, v inland up the two stair flights.
// All the treads, stair rails and collision probes use this same frame.
const angle=Math.atan2(2.8,10.5),c=Math.cos(angle),s=Math.sin(angle);
export const patio={x:-67.6,z:-18.1,angle,width:Math.hypot(10.5,2.8),depth:6.72,
  stair:1.74,base:1.56,top:4.6};
export const point=(u,v)=>[patio.x+c*u-s*v,patio.z+s*u+c*v];
export const runs=[{v:.1,n:10},{v:4.06,n:9}],pitch=.316,rise=(patio.top-patio.base)/19;
export function stairLevel(v){
  let n=0;
  for(const f of runs)n+=Math.max(0,Math.min(f.n,Math.floor((v-f.v)/pitch)+1));
  return patio.base+rise*n
}
const east=patio.width+patio.stair;
const wall=[[...point(0,patio.depth),patio.top],[...point(east,patio.depth),patio.top],
  [...point(east,4.08),patio.top],[-47.9,-8.7,4.91],[-41.7,-6.2,5.04],
  [-38.5,-5.9,5.13],[-32.1,-5.3,5.18],[-25.1,-4.65,5.18],[-24,-4.65,5.18] ];
export const bankEnd=wall[0][0],wallStart=bankEnd-2.6;
export const wallZ=x=>sample(wall,x);
export const wallY=x=>sample(wall,x,2);
const blend=(a,b,f)=>a+(b-a)*unit(f);
export const sideEnd=wall[2][0];
export const rampStart=-34,rampEnd=-28;
export const wallTop=x=>blend(wallY(x),pathLevel(x),(x-rampStart)/(rampEnd-rampStart));
// Extend the flat apron under the roof and stair. The risers, and the
// floor query above them, replace the triangular DEM at these coordinates.
function bankHeight(x,z,raw){
  const y=pathLevel(x),d=z-marinaEdge(x);
  if(d<0)return blend(raw,-.52,(x+120)/5.6);
  const delta=z-wallZ(x),top=wallY(x);
  if(x<bankEnd){
    const grade=blend(y,raw,(d-4.15)/4.5);
    const back=delta<0?y:blend(top,raw,(delta-.3)/3.6);
    return blend(raw,blend(grade,back,(x-wallStart)/2.6),(x+120)/5.6)
  }
  if(delta<0)return y;
  // The high retaining wall tapers into the ramp beside the Union stairs.
  const ramp=blend(y,top,delta/9.5);
  // The old height field includes the slope *through* the retaining
  // wall. Hold the upper walk level until it meets the inland path.
  const setback=blend(delta-.3,z-.4,(x-sideEnd+2)/2);
  const grade=blend(top,raw,setback/3.6);
  return blend(grade,blend(ramp,raw,(z-9)/3),(x-rampStart)/(rampEnd-rampStart))
}
export function marinaHeight(x,z,raw){
  if(z<0&&x>=-114.4&&x< -38){
    const d=marinaEdge(x)-z;
    if(d>0&&d<=dockLip+3*dockRun&&dockAccess(x))
      return d<=dockLip?pathLevel(x):dockHeight(x,Math.ceil((d-dockLip)/dockRun))
  }
  if(x>=bankEnd&&x<-55&&z>=patio.z&&z< -8){
    const v=c*(z-patio.z)-s*(x-patio.x);
    const u=c*(x-patio.x)+s*(z-patio.z);
    if(u>=0&&u<=east&&v>=0&&v<=patio.depth)
      return u<patio.width?patio.top:stairLevel(v)
  }
  return bankHeight(x,z,raw)
}
// The transverse connection at the foot of the stair and the gaps in
// the sheet piling. Keep the centre of the Temin path clear of steps.
export const crossings=[[-110,-107.6],[-79.4,-76.4],[-56.8,-53.8]];
export const dockRun=.292,dockLip=.014;
export const dockHeight=(x,n)=>pathLevel(x)+(.86-pathLevel(x))*n/4;
export const dockAccess=x=>crossings.some(([a,b])=>x>=a&&x<=b);
export const curbEnd=-37.4;
// A continuous barrier between openings, even at oblique approach angles.
// Only enter this routine within the small bounds of the marina.
export function marinaWall(x,z,r){
  if(x>=-114.4-r&&x<curbEnd+r){
    const d=marinaEdge(x)-z,margin=1.04*r+.05;
    if(Math.abs(d)<margin){
      if(!crossings.some(([a,b])=>x>=a+r&&x<=b-r))return true
    }else if(d>0&&d<dockLip+2*dockRun+margin){
      // The first two treads are too high to board from the side.
      for(const [a,b] of crossings)
        if(Math.abs(x-a)<r+.012||Math.abs(x-b)<r+.012)return true
    }
  }
  if(x>wallStart&&x<rampEnd&&Math.abs(z-wallZ(x))<1.1*r+.08&&
    (x<bankEnd||x>sideEnd))return true;
  if(x<bankEnd-r||x> -55+r||z<patio.z-r||z> -8)return false;
  const u=c*(x-patio.x)+s*(z-patio.z),v=c*(z-patio.z)-s*(x-patio.x);
  if(v< -r||v>patio.depth+r)return false;
  return Math.abs(u-.1)<r+.11||Math.abs(u-patio.width)<r+.093||
    Math.abs(u-east)<r+.084||(v<r+.04&&u> -r&&u<patio.width+r)
}
export const stations=[...new Set([...rim,...profile,...wall].map(p=>p[0]).concat(wallStart)
  .concat([-71.5,-71,-70.5,-69.5,sideEnd-2,sideEnd-1,-33,-31,-29])
  .concat(crossings.flat(),curbEnd)
  .concat(Array.from({length:53},(_,i)=>-128+i*2)).filter(x=>x<=-24))].sort((a,b)=>a-b);

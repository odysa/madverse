// Walking heights, solid handrails and closed doors for the front stairs of
// the halls, the Red Gym's west door and the sides of the Terrace stage.
// Each flight repeats the numbers it is drawn with, and the ramp under the
// feet runs through the middle of the treads as it does at Memorial Library.
// tests/landmarks.mjs compares it all with the model.
const {PI,abs,min,max,sign,cos,sin,hypot}=Math;

// Entrance frame, level of the model and middle of the stair. Flights go
// down as [y,z,width,treads,run,rise] from where the top landing begins.
// Solid parts are [side,from,to,half width]. The one in the middle is the
// front with the doors, which stands out from the mapped wall by up to a
// metre. Open edges are [side,from,to].
function stair(x,z,a,level,u,flights,back,solid,open=[]){
  const c=cos(a),s=sin(a),line=[],widths=[];
  let half,foot;
  for(const [y,v,w,n,run,rise] of flights){
    const first=v+.042,d=run/n,top=level+y+.054;
    if(!line.length)line.push([back,top]);
    half=w*.5+.02;foot=first+run;
    line.push([first+d*.5,top],[foot,top-rise+rise/n*.5]);
    widths.push([first,half])
  }
  // The last handrails end just above the foot of the stair.
  const below=solid.filter(([side])=>side).slice(-2).map(([side,,to])=>[sign(side)*half,min(to,foot),foot]);
  const m=(back+foot)*.5;
  return {x,z,c,s,u,back,foot,line,widths,solid,open:[...open,...below],
    X:x+u*c-m*s,Z:z+u*s+m*c,r:hypot(foot-m,max(...widths.map(w=>w[1])))+1.3}
}
const pair=(side,from,to,width)=>[[side,from,to,width],[-side,from,to,width]];
const hill=[[0,17,17.88,2],...pair(2.026,17,20.165)];
export const halls=[
  // Science Hall, landmark-east.js. A mapped walk crosses the foot of the
  // upper flight, so its handrails stay open there.
  stair(-74.7,125,-1.553,11.7,-.877,[[.361,1.316,6.35,13,7.286,1.975],
    [-1.702,9.134,4.94,11,4.698,1.854],[-3.566,13.828,5.07,1,.571,.183]],0,
    [[0,0,.75,2.9],...pair(2.935,0,6.7),...pair(2.935,8,8.66),...pair(2.841,8.81,9.42,.363),...pair(2.23,9.01,13.92)],
    [...pair(3.195,6.7,8),...pair(2.555,13.87,13.92)]),
  // Washburn Observatory, landmark-towers.js. A walk leaves its landing
  // to the west.
  stair(-736,99.254,.012,31.84,0,[[1.003,1.285,4.308,5,2.131,.778]],0,
    [[0,0,.46,1.9],[1.914,0,3.416],[-1.914,1.29,3.416]],[[-2.174,0,1.29]]),
  // North and South Halls, landmark-hill.js
  stair(-239.65,145.1,.144,26.78,0,[[.567,17.982,4.532,5,2.183,.657]],17,hill),
  stair(-239.65,145.1,.144+PI,26.78,0,[[.567,17.982,4.532,5,2.183,1.66]],17,hill),
  stair(-254.4,244.9,.137+PI,26.72,0,[[.567,17.982,4.532,5,2.183,.975]],17,hill),
  stair(-254.4,244.9,.137,26.72,0,[[.567,17.982,4.532,5,2.183,1.66]],17,hill),
  // Birge Hall, Education, Law and the University Club, landmark-hill.js.
  // Law has no handrails. A glazed bay hangs over both ends of its landing.
  // The east side is a ledge, and the lawn covers the west end of the steps.
  stair(-300.058,268.096,PI+.146,29.5717,0,[[0,1.229,11.909,5,2.933,.663]],0,[[0,0,1.15,6],...pair(5.714,0,4.162)]),
  stair(-187,159.78,.013,20.54,0,[[1.12,1.953,16.914,4,3.956,.546]],0,[[0,0,.85,8.2],...pair(8.217,0,5.909)]),
  stair(-189.72,238.92,PI+.005,20.232,0,[[0,2.525,11.813,5,2.44,.731]],0,[[0,0,.98,5.9],[-5.86,0,4.965]]),
  stair(56.986,244.287,PI+.012,4.85,0,[[.206,1.029,5.638,4,2.45,.66]],0,[[0,0,.95,2.7],...pair(2.579,0,3.479)]),
  // Agricultural Dean's Residence, landmark-garden.js
  stair(-1071.15,-5.4,.078,8.16,-2.389,[[.67,7.785,3.344,5,1.912,.845]],7.3,[[0,7.3,7.68,1.4],...pair(1.432,7.3,9.697)]),
  // Memorial Union south-east, landmark-union.js. Mapped walks cross both
  // ends of the landing.
  stair(12.58,99.72,.016,5.5,36.852,[[-.353,-4.692,11.566,1,2.728,0],[-.341,-1.922,11.278,9,3.783,1.469]],-4.65,
    pair(5.399,-2.02,1.958),pair(5.803,-4.65,-1.88)),
  // Red Gym west, landmark-armory.js. These steps go down to the doors. The
  // lawn is on the north side, and the south end of the top step is a ledge.
  stair(108.962,70.6,-PI/2+.016,2.86,0,[[1.792,-8.573,7.116,3,1.674,.474],[1.318,-6.899,7.116,6,1.722,.948],
    [.3585,-5.22,7.27,1,1.488,0]],-8.61,
    [[-2.765,-8.65,-8.61,.665],...pair(3.381,-8.605,-5.234)],[[3.578,-8.61,-5.234],[-2.1,-8.61,-8.61]]),
  // Both ends of the Terrace stage, bandstand.js
  ...[-1,1].map(s=>stair(26.54,10.483,.129-s*PI/2,2.352,-s*1.32,[[.538,4.954,2.48,4,1.204,.592]],4.9,
    pair(1.178,5,6.224)))
];

// The front of Bascom Hall, landmark-bascom.js, and the two flights beside
// the stone seat, landmark-plaza.js. landmark-floor.js has their solid parts.
// The ramp goes on for half a tread below the last step, down to the pavement.
export const summitSteps=[
  stair(-317.33,184.48,-1.423,31.01,0,[[2.406,.835,13.867,4,3.167,.851]],0,[],pair(6.95,0,4.44)),
  ...[-1,1].map(s=>stair(-300.52,186.88,-1.423,31.219,s*9.021,[[1.241,-4.271,5.449,7,6.388,1.198]],-4.271,
    [],pair(2.744,-4.271,2.615)))
];
// The Wisconsin Historical Society, landmark-history.js: from the landing to
// Library Mall, and down from both of its ends.
export const societySteps=[
  stair(27.926,177.593,.01547-PI/2,5.71,0,[[-.003,9.353,12.27,10,4.866,1.675]],9.353,[],pair(6.155,14.261,14.504)),
  ...[[-1,.556],[1,.492]].map(([s,rise])=>{
    const a=.01547-PI/2,c=cos(a),d=sin(a);
    return stair(27.926+s*32.42*c-3.078*d,177.593+s*32.42*d+3.078*c,a-s*PI/2,5.71,0,
      [[0,0,5.819,4,1.922,rise]],0,[],pair(2.93,0,2.204))
  })
];

// Shadow receivers can make hundreds of height queries per frame. Bucket
// the small, fixed flights once. Preserve survey order at shared corners
// and retain the original tests, including for wider collision probes.
const flights=new Map(),empty=[],padding=1;
const cell=v=>Math.floor(v/16);
for(const h of halls){
  const r=h.r+padding;
  for(let i=cell(h.X-r);i<=cell(h.X+r);i++)for(let j=cell(h.Z-r);j<=cell(h.Z+r);j++){
    const k=i+j*65536;
    if(!flights.has(k))flights.set(k,[]);
    flights.get(k).push(h)
  }
}
function nearby(x,z){
  return flights.get(cell(x)+cell(z)*65536)||empty
}

function height({line},v){
  let i=1;while(i<line.length-1&&v>line[i][0])i++;
  const [a,p]=line[i-1],[b,q]=line[i];
  return p+(q-p)*(v-a)/(b-a)
}
export function hallFloor(x,z,ground,list=nearby(x,z)){
  for(const h of list){
    if(abs(x-h.X)>h.r||abs(z-h.Z)>h.r)continue;
    const X=x-h.x,Z=z-h.z,u=X*h.c+Z*h.s-h.u,v=Z*h.c-X*h.s;
    // A landing is as wide as the flight above it.
    let half=h.widths[0][1];
    for(const [from,w] of h.widths)if(v>from)half=w;
    if(v>=h.back&&v<=h.foot&&abs(u)<=half)return max(ground,height(h,v));
    // Slope down from the open edges instead of dropping off them.
    let y=ground;
    for(const [side,from,to] of h.open){
      if(u*side<0)continue;
      const at=max(from,min(v,to));
      y=max(y,height(h,at)-hypot(max(0,abs(u)-abs(side)),v-at))
    }
    return y
  }
  return ground
}

export function hallWall(x,z,r){
  for(const h of r<=padding?nearby(x,z):halls){
    if(abs(x-h.X)>h.r+r||abs(z-h.Z)>h.r+r)continue;
    const X=x-h.x,Z=z-h.z,u=X*h.c+Z*h.s-h.u,v=Z*h.c-X*h.s;
    for(const [side,from,to,width=.046] of h.solid)
      if(abs(u-side)<width+r&&v>from-r&&v<to+r)return true
  }
  return false
}

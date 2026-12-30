import {Batch,shade,unit} from './mesh.js';
import {picnic} from './street.js';
import {stations,marinaEdge,pathLevel,wallZ,wallTop,sideEnd,wallStart,bankEnd,rampEnd,
  patio,point,pitch,runs,rise,stairLevel,dockRun,dockLip,dockAccess,dockHeight,curbEnd} from './marina-grade.js';

// See docs/lakefront.md for the UW and county views. This is a single
// static mesh sharing the existing brick, concrete and metal materials.
const iron=0x343c3c,cap=0xd7d1c3,brick=0xf2dcd2;
const up=[0,1,0];
function apron(m,x,X){
  const z=marinaEdge(x),Z=marinaEdge(X),a=pathLevel(x),b=pathLevel(X);
  const n=unit([Z-z,0,x-X]);
  const face=(d,y,Y,h,H,color)=>{
    m.quad([x,y,z-d],[X,Y,Z-d],[X,H,Z-d],[x,h,z-d],color,10,(X-x)/1.7,(h-y)/1.7,0,0,n)
  };
  const slab=(d,D,y,Y,color)=>{
    m.quad([x,y,z-d],[X,Y,Z-d],[X,Y,Z-D],[x,y,z-D],color,5,(X-x)*.53,(D-d)*.53,x*.53,d*.53,up)
  };
  if(dockAccess((x+X)*.5)){
    slab(0,dockLip,a,b,cap);
    for(let j=0;j<4;j++){
      const d=dockLip+j*dockRun,y=dockHeight(x,j),Y=dockHeight(X,j);
      const h=dockHeight(x,j+1),H=dockHeight(X,j+1);
      face(d,h-.009,H-.009,y,Y,0xbbb6a8);
      if(j<3)slab(d,d+dockRun,h,H,cap);
      for(const u of [x,X])if(!dockAccess(u+(u===x?-.001:.001))){
        const v=marinaEdge(u)-d;
        if(j<3)m.quad([u,.856,v],[u,.856,v-dockRun],[u,dockHeight(u,j+1),v-dockRun],
          [u,dockHeight(u,j+1),v],cap,10,.25,.5,0,0,[u===x?-1:1,0,0])
      }
    }
    return
  }
  const edge=X<=curbEnd;
  const h=edge?.096:0;
  face(.025,-.26,-.26,a+h-.022,b+h-.022,0xb3ada1);
  // Cope the low concrete curb, leaving the apron open at the boathouse.
  const g=edge?.194:0;
  m.quad([x,a+h-.022,z-.025],[X,b+h-.022,Z-.025],[X,b+h,Z-.006],
    [x,a+h,z-.006],cap,10,(X-x)*.41,.022,0,0,unit([n[0],1,n[2]]));
  if(!edge){slab(0,.006,a,b,cap);return}
  slab(-g,.006,a+h,b+h,cap);
  face(-g,a-.007,b-.007,a+h,b+h,0xc1bcaf);
  for(const u of [x,X])if(u===curbEnd||u===-114.4||dockAccess(u)){
    const v=marinaEdge(u),y=pathLevel(u);
    m.quad([u,.86,v-.024],[u,.86,v+g],[u,y+h,v+g],[u,y+h,v-.024],cap,10,.15,.5)
  }
}

function retainingWall(m,w,x,X){
  const z=wallZ(x),Z=wallZ(X);
  const a=x<bankEnd?w.altitude(x,z+.000001):wallTop(x);
  const b=X<bankEnd?w.altitude(X,Z+.000001):wallTop(X);
  const n=unit([Z-z,0,x-X]),L=Math.hypot(X-x,Z-z);
  const band=(d,D,y,Y,h,H,k,t=10)=>{
    m.quad([x,y,z-d],[X,Y,Z-d],[X,H,Z-D],[x,h,z-D],k,t,L/1.67,Math.hypot(h-y,d-D)/1.67,
      x/1.67,y/1.67,d===D?n:up)
  };
  band(.025,.025,.7,.7,a-.172,b-.172,0xb8b2a7);
  band(.096,.096,a-.174,b-.174,a+.07,b+.07,0xd4cdbf);
  band(.096,-.13,a+.07,b+.07,a+.07,b+.07,0xddd5c8);
  const posts=Math.ceil(L/1.84);
  for(const h of [.23,1.099])m.tube([x,a+h,z],[X,b+h,Z],.032,.032,iron,6);
  for(let i=0;i<posts+(X===rampEnd||X===bankEnd?1:0);i++){
    const f=i/posts;
    m.box(x+(X-x)*f,a+(b-a)*f+.584,z+(Z-z)*f,.053,1.049,.053,iron)
  }
}

function railing(m,length,y,skipFirst){
  const posts=Math.ceil(length/1.48),bars=Math.round(length/.138);
  for(const h of [.174,1.062])m.box(length*.5,y+h,0,length+.05,.054,.064,iron);
  for(let i=skipFirst?1:0;i<=posts;i++)m.box(length*i/posts,y+.536,0,.054,1.08,.054,iron);
  for(let i=1;i<bars;i++){
    const x=length*i/bars;
    m.box(x,y+.621,0,.019,.872,.019,iron)
  }
}
function platform(m){
  const {x,z,angle,width:L,depth:D,top:y,base}=patio;
  m.at(x,0,z,angle);
  m.quad([0,y,0],[L,y,0],[L,y,D],[0,y,D],0xf3ecdf,2,L/2,D/2,0,0,up);
  // The brick walls enclose the upper deck. Recessed ventilation grilles
  // and a wide coping are visible from the lake and from the stair.
  m.box(L*.5,(base+y-.29)*.5,D*.5,L,y-base-.28,D,brick,7,1.36,true);
  m.box(L*.5,y-.153,D*.5,L+.086,.296,D+.086,cap,10,1.52,true);
  m.box(L*.5,y-.313,-.018,L,.024,.04,0x756252);
  for(const u of [1.65,4.18,6.71,9.24]){
    m.box(u,y-.876,-.018,1.43,.656,.067,0x988d7b,10,1.5);
    m.box(u,y-.876,-.059,1.32,.55,.037,0x282626);
    for(let i=-3;i<=3;i++)m.box(u,y-.873+i*.071,-.091,1.29,.029,.048,0x5a574e)
  }
  const rail=(u,v,a,l)=>{
    m.at(x,0,z,angle);
    m.at(...m.point(u,0,v),angle+a);
    railing(m,l,y,a!==0) // The front rail already includes both corner posts.
  };
  rail(.108,.088,0,L-.196);
  rail(.108,.088,Math.PI/2,D-.166);
  rail(L-.088,.088,Math.PI/2,D-.166);
  m.at()
}

function stairs(m){
  const {x,z,angle,width:A,stair,depth:D,base,top}=patio,B=A+stair;
  m.at(x,0,z,angle);
  for(let i=0;i<runs.length;i++){
    const f=runs[i];
    for(let k=0;k<f.n;k++){
      const v=f.v+k*pitch,h=stairLevel(v+.001);
      const end=k===f.n-1?(runs[i+1]?.v??D):v+pitch;
      const stone=shade(0xe2dfd1,.934+.05*Math.cos(k*9.54));
      m.quad([A,h-rise,v],[B,h-rise,v],[B,h-.012,v],[A,h-.012,v],0xb8b4a8,10,1,.12,0,0,[0,0,-1]);
      m.quad([A,h-.012,v],[B,h-.012,v],[B,h,v+.012],[A,h,v+.012],cap,10,1,.01,0,0,[0,.707,-.707]);
      m.quad([A,h,v+.012],[B,h,v+.012],[B,h,end],[A,h,end],stone,5,1,(end-v)*.65,0,v*.65,up);
      if(!i)m.quad([B,base-.02,v],[B,base-.02,end],[B,h,end],[B,h,v],cap,10,end-v,h-base,0,0,[1,0,0])
    }
  }
  // The upper flight meets a vertical terrain seam. Face it with stone
  // so the paving texture stays on the horizontal walk.
  const landing=runs[1].v-.02;
  m.box(B,(base+top)/2,(landing+D)/2,.05,top-base+.03,D-landing,0xb8b2a7,10,1.67,true);
  for(const x of [A+.093,B-.093]){
    const rail=(u,y,v,h)=>{
      for(const d of [.552,.982])m.tube([x,y+d,u],[x,h+d,v],.023,.023,iron,8)
    };
    let start,h=base;
    for(const f of runs){
      const first=f.v+.039,last=first+(f.n-1)*pitch,H=h+f.n*rise;
      // Finish the tubes inside the first and last uprights.
      if(start!==undefined)rail(start,h,first,h);
      rail(first,h,last,H);
      for(let k=0;k<=2;k++){
        const v=first+(last-first)*k/2,y=stairLevel(v);
        m.tube([x,y-.015,v],[x,h+1.006+(H-h)*k/2,v],.026,.026,iron,8,0,0,true);
        m.cyl(x,y+.011,v,.059,.023,iron,8)
      }
      start=last;h=H
    }
  }
  m.at()
}

// The October lake-level view shows an arched green awning beside
// the lower flight. Its supports sit behind the through path.
function awning(m,w){
  const middle=patio.width+patio.stair+4.3,half=4,edge=3.89;
  const [x,z]=point(middle,0),y=3.96;
  m.at(x,0,z,patio.angle);
  const roof=u=>y+1.14*(1-(u/half)**2);
  const green=0x355947,trim=0x8d957b,canvas=0xeec643;
  for(let i=0;i<18;i++){
    const u=(i/9-1)*half,U=((i+1)/9-1)*half,h=roof(u),H=roof(U);
    m.quad([u,h,-.15],[u,h,edge],[U,H,edge],[U,H,-.15],green);
    for(const v of [.16,edge-.13]){
      m.quad([u,y-.06,v],[u,h,v],[U,H,v],[U,y-.06,v],canvas);
      m.tube([u,h-.007,v],[U,H-.007,v],.026,.026,trim,5)
    }
    if(i%2)m.tube([u,h-.037,-.15],[u,h-.037,edge],.021,.021,trim,5)
  }
  const sun=(r,a,d)=>[r*Math.cos(a),y+.015+r*Math.sin(a),d];
  for(let i=0;i<16;i++){
    const a=i*Math.PI/16,b=(i+1)*Math.PI/16;
    m.tri([0,y+.015,.15],sun(1.035,b,.15),sun(1.035,a,.15),0xd35e29);
    m.tri(sun(.324,(a+b)*.5,.14),sun(.936,b-.036,.14),sun(.936,a+.036,.14),green)
  }
  for(const u of [-1,1]){
    for(const v of [.2,edge-.19]){
      const X=u*(half-.17),[a,b]=point(middle+X,v),foot=pathLevel(a);
      m.tube([X,foot-.018,v],[X,y+.09,v],.033,.033,trim,7);
      m.cyl(X,foot+.026,v,.09,.058,iron,7);
      w.circle(a,b,.052,'post')
    }
    const U=u*2.28,[a,b]=point(middle+U,.18),floor=pathLevel(a);
    m.cyl(U,floor+.385,.18,.175,.788,cap,10,.17,10);
    m.cyl(U,floor+.604,.18,.18,.046,iron,10);
    m.oval(U,floor+.774,.18,.17,.14,.17,10,3,10,.5);
    w.circle(a,b,.179,'post',{height:.91})
  }
  for(const u of [-2.54,0,2.54]){
    const [a,b]=point(middle+u,2.04);
    m.at(a,pathLevel(a),b,patio.angle);picnic(m);
    for(const dx of [-.69,0,.69])w.circle(...point(middle+u+dx,2.04),.64,'furniture',{height:.81})
  }
  m.at()
}

export function marina(group,w,light){
  const m=new Batch();
  for(let i=1;i<stations.length;i++){
    const x=stations[i-1],X=stations[i];
    if(x>=-114.4)apron(m,x,X);
    if(x>=wallStart&&X<=bankEnd||x>=sideEnd&&X<=rampEnd)retainingWall(m,w,x,X)
  }
  platform(m);stairs(m);awning(m,w);
  const mesh=m.mesh(light.solid);
  mesh.name='Tong Family Marina landings';
  group.add(mesh)
}

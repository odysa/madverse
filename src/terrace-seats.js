// Stamped steel, rolled rims and continuous bent steel supports.
import {rgb,shade,cross,unit} from './mesh.js';
import {PI,TAU} from './geo.js';

// Wisconsin Union fall seating reference, also linked in README:
// https://union.wisc.edu/sites/default/files/image/2025-05/Fall2020Terrace.jpg
// Dish depth, tilt and tube dimensions are estimates.
const lean=.192;
const circles=[];
function circle(n){
  return circles[n]??=Array.from({length:n},(_,i)=>[Math.cos(TAU*i/n),Math.sin(TAU*i/n)])
}

// The enamel shader samples world positions on these plain tubes, so
// both loops can close on the first vertex without duplicating UV seams.
function rim(m,y,r,t,color,steps,sides,back=false){
  const start=m.tile.length,co=rgb(color),path=circle(steps),section=circle(sides);
  for(let i=0;i<steps;i++){
    const [u,v]=path[i],a=start+i*sides,b=start+(i+1)%steps*sides;
    for(let j=0;j<sides;j++){
      const [c,s]=section[j],d=r+c*t,k=(j+1)%sides;
      if(back){
        // z -= lean*y is a shear. The inverse transpose moves the
        // normal's y component too, so the highlight follows the dish.
        m.v([d*u,y+d*v,-.24+t*s-lean*d*v],unit([c*u,c*v+lean*s,s]),co,0,0,0)
      }else m.v([d*u,y+t*s,d*v],[c*u,s,c*v],co,0,0,0);
      m.idx.push(a+j,b+j,b+k,a+j,b+k,a+k)
    }
  }
}

const rod=(m,a,b,c,r=.014,n=5)=>m.tube(a,b,r,r,c,n);
function strip(m,x,y,z,X,Y,Z,w,c){
  m.quad([x-w,y,z-w],[x+w,y,z+w],[X+w,Y,Z+w],[X-w,Y,Z-w],c)
}
function bend(m,points,c,r=.014,segments=5){
  // Share one cross section at each elbow. Separate cylinders leave
  // openings between the three medium-distance sections.
  const start=m.tile.length,co=rgb(c),section=circle(segments);
  let side=[1,0,0];
  for(let i=0;i<points.length;i++){
    const p=points[i],a=i?points[i-1]:p,b=i+1<points.length?points[i+1]:p;
    const tangent=unit([b[0]-a[0],b[1]-a[1],b[2]-a[2]]);
    if(!i&&Math.abs(tangent[0])>.8)side=[0,0,1];
    const up=unit(cross(tangent,side));
    side=cross(up,tangent);
    for(let j=0;j<segments;j++){
      const [u,v]=section[j];
      const n=[side[0]*u+up[0]*v,side[1]*u+up[1]*v,side[2]*u+up[2]*v];
      m.v([p[0]+r*n[0],p[1]+r*n[1],p[2]+r*n[2]],n,co,0,0,0);
      if(i){
        const k=start+i*segments+j,l=start+i*segments+(j+1)%segments;
        m.idx.push(k-segments,l-segments,l,k-segments,l,k)
      }
    }
  }
}
function disk(m,y,r,c,n){
  const start=m.tile.length,path=circle(n),co=rgb(c);
  for(let i=0;i<n;i++){
    const [u,v]=path[i];
    m.v([r*u,y,r*v],[0,1,0],co,0,0,0);
    if(i>=2)m.idx.push(start,start+i,start+i-1)
  }
}
const corners=[[0,0],[1,0],[1,1],[0,1]];
function stamp(m,color,seat,near,wire=false){
  const size=seat?.209:.219;
  const id=wire?32:seat?31:30;
  const p=(u,v,h)=>seat?[u,.465+h,-v]:[u,.776+v,-.24-v*lean+h];
  const normal=(u,v)=>seat?[-u*.609,1,v*.61]:[-u*1.38,.194-v*1.05,.971];
  const co=rgb(color);
  if(!near){
    // Interpolate the same pressed-steel normals across the flat proxy.
    // Keep the four UV corners shared with the cutout and ray passes.
    const start=m.tile.length;
    for(const [x,y] of corners){
      const u=(2*x-1)*size,v=(2*y-1)*size;
      m.v(p(u,v,0),normal(u,v),co,x,y,id)
    }
    m.idx.push(start,start+1,start+2,start,start+2,start+3);
    return
  }
  // Bend the pressed dish. A matching cutout shader also punches the rays
  // into the shadows cast by the seat and the back.
  const count=24,start=m.tile.length,path=circle(count);
  for(let j=0;j<2;j++)for(let i=0;i<count;i++){
    const r=size*(j?1.019:.329);
    const u=r*path[i][0],v=r*path[i][1],index=start+i;
    m.v(p(u,v,j?0:seat?-.008:-.016),normal(u,v),co,.5+u/(2*size),.5+v/(2*size),id);
    if(j){
      const next=start+(i+1)%count;
      m.idx.push(index,index+count,next+count,index,next+count,next)
    }else if(i>=2)m.idx.push(start,index-1,index)
  }
}


function chair(m,x,y,z,a,c,lod){
  m.at(x,y,z,a);
  const near=lod===0,far=lod===2,wire=c===0x343533;
  const arms=!wire&&Math.cos(x*7.283+z*12.14)<-.254;
  const rounded=shade(c,1.079);
  for(const j of [-1,1]){
    if(far){
      strip(m,j*.183,0,-.176,j*.127,.685,-.225,.015,c);
      strip(m,j*.195,0,.176,j*.128,.455,.13,.015,c);
      continue
    }
    for(const s of [-1,1]){
      const top=[j*.132,.454,s*.127],bottom=[j*.182,.017,s*.176];
      rod(m,bottom,top,c,.013,near?6:4);
      if(near)rod(m,[bottom[0],.006,bottom[2]],[bottom[0],.032,bottom[2]],shade(c,.746),.016,6)
    }
    rod(m,[j*.128,.447,-.138],[j*.172,.677,-.219],rounded,.013,near?6:4);
    if(arms){
      const line=[[.128,.449,.127],[.191,.447,.128],[.237,.462,.129],[.262,.492,.129],
        [.273,.529,.129],[.273,.656,.129],[.264,.687,.111],[.246,.706,.082],
        [.236,.707,.029],[.221,.704,-.161],[.215,.708,-.213],[.194,.714,-.231]];
      const path=near?line:[line[0],line[3],line[6],line[11]];
      bend(m,path.map(([u,v,d])=>[u*j,v,d]),c,.013,near?5:4)
    }
  }
  if(!far){
    if(near){
      rim(m,.017,.252,.0125,c,22,4);
      rim(m,.461,.2061,.011,rounded,27,4);
      for(const j of [-1,1])rod(m,[-.144,.448,.127*j],[.144,.448,.127*j],c,.011);
      rim(m,.776,.214,.01,rounded,31,5,true)
    }else{
      // The middle-distance foot is a flat band. Share its edges and
      // roll the normals across its width to keep the tubular highlight.
      const start=m.tile.length,path=circle(12),co=rgb(c),h=Math.SQRT1_2;
      for(let i=0;i<12;i++){
        const [u,v]=path[i],a=start+i*2,b=start+(i+1)%12*2;
        m.v([.266*u,.016,.266*v],[h*u,h,h*v],co,0,0,0);
        m.v([.24*u,.016,.24*v],[-h*u,h,-h*v],co,0,0,0);
        m.idx.push(a,b,b+1,a,b+1,a+1)
      }
    }
    stamp(m,c,true,near,wire)
  }else disk(m,.463,.212,c,8);
  stamp(m,rounded,false,near,wire)
}
function autumnLeaf(m,x,z,tile,angle,r){
  const p=(u,v,h)=>[x+r*(u*Math.cos(angle)+v*Math.sin(angle)),.769+h,z+r*(u*Math.sin(angle)-v*Math.cos(angle))];
  const a=p(0,-1,0),b=p(0,1,.006),tint=0xf7e8cc;
  m.quad(p(-1,-1,.006),a,b,p(-1,1,.019),tint,tile,.5,1);
  m.quad(a,p(1,-1,.012),p(1,1,.022),b,tint,tile,.5,1,.5)
}


export function table(m,w,spot,lod){
  const {x,y,z,co,seats}=spot;
  const near=lod===0,far=lod===2;
  m.at(x,y,z);
  if(far){
    disk(m,.76,.531,co,13);
    m.cyl(0,.38,0,.051,.764,shade(co,.788),4,.051,0,false)
  }else{
    m.cyl(0,.748,0,.526,.031,co,near?33:17);
    for(let j=0;j<4;j++){
      const a=j*PI*.5+.146,u=Math.cos(a),v=Math.sin(a);
      const line=[[.421,.019],[.224,.019],[.151,.03],[.081,.069],[.047,.112],
        [.036,.169],[.036,.583],[.056,.646],[.096,.694],[.149,.718],[.339,.728]];
      const path=near?line:[line[0],line[4],line[6],line[10]];
      bend(m,path.map(([r,y])=>[u*r,y,r*v]),co,near?.0213:.022,near?7:4)
    }
    m.cyl(0,.384,0,.052,.242,shade(co,.906),8,.052,0,false);
    if(near){
      rim(m,.749,.527,.0155,shade(co,1.071),36,5);
      rim(m,.019,.416,.018,co,28,5);
      rim(m,.765,.02,.006,shade(co,.683),13,4);
      disk(m,.766,.019,0x292721,14);
      for(const v of [.31,.46])rod(m,[.056,v,0],[.059,v,0],0xa29166,.006,6);
      const seed=Math.sin(134.47*x+19.697*z);
      if(z>14&&seed<.034)autumnLeaf(m,.242*seed,.158,seed<-.4?48:50,x+z,.073);
      if(z>17&&seed<-.879)autumnLeaf(m,.284,-.056,49,z,.065)
    }
  }
  for(const [u,v,a,c] of seats)chair(m,u,y,v,a,c,lod);
  m.at()
}


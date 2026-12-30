import * as T from 'three';
import {clamp,closest,contains,TAU} from './geo.js';
import {waterline} from './waterfront.js';
import {marinaEdge,wallZ,wallStart,bankEnd} from './marina-grade.js';

// Allen's low planters are part of the residence model and are absent
// from the garden survey. Mirror the 24-sided rims in landmark-garden.js.
const planters=[
  [-1080.25,16.5,4.1,2.35,.354],[-1074.425,13.073,5.761,2.046,-.496],
  [-1098.198,17.046,5.129,2.56,.081],[-1094.946,4.897,5.759,1.563,.082],
  [-1080.12,30.066,4.027,2.123,-.302]
].map(([x,z,a,b,angle])=>{
  const c=Math.cos(angle),s=Math.sin(angle),p=[];
  for(let i=0;i<24;i++){
    const u=a*Math.cos(TAU*i/24),v=b*Math.sin(TAU*i/24);
    p.push(x+c*u-s*v,z+s*u+c*v)
  }
  return p
});

// Same 2 m triangles as the nearest ground tiles. Each texel holds four
// corner heights so one unfiltered vertex fetch locates a root, even at a
// change in grade between two parts of the same clump. The 48 m square
// covers the outermost 4 m swatch, including 4 m of cache alignment.
export class LawnGround{
  constructor(){
    this.corner=new T.Vector2(Infinity,Infinity);
    this.heights=new T.DataTexture(new Float32Array(24*24*4),24,24,T.RGBAFormat,T.FloatType);
    this.uniforms={sodCorner:{value:this.corner},sodHeights:{value:this.heights}};
    this.grid=new Float32Array(25*25)
  }
  update(w,x,z){
    const a=8*Math.round(x/8)-24,b=8*Math.round(z/8)-24;
    if(this.corner.x===a&&this.corner.y===b)return;
    this.corner.set(a,b);
    const g=this.grid,d=this.heights.image.data;
    for(let j=0;j<=24;j++)for(let i=0;i<=24;i++)g[j*25+i]=w.altitude(a+2*i,b+2*j);
    for(let j=0;j<24;j++)for(let i=0;i<24;i++){
      const k=j*25+i,p=4*(j*24+i);
      d[p]=g[k];d[p+1]=g[k+1];d[p+2]=g[k+25];d[p+3]=g[k+26]
    }
    this.heights.needsUpdate=true
  }
}

export const sodHeight=`
uniform sampler2D sodHeights;
uniform vec2 sodCorner;
float groundY(vec2 p){
  vec2 t=(p-sodCorner)*.5;
  vec4 h=texelFetch(sodHeights,ivec2(floor(t)),0);
  vec2 f=fract(t);
  float a=1.-f.x-f.y;
  return a>=0.?dot(vec3(a,f),h.xyz):
    dot(vec3(1.-f.y,1.-f.x,-a),h.yzw);
}
`;

// Site the swatch as an area, not just its centre. Clip the spread near
// paving, gravel, curb lips and planted borders. Discard distant segments
// here, once per cell, rather than evaluating whole streets per shoot.
export function lawnEdges(w,X,Z,size){
  const x=X+size*.5,z=Z+size*.5,r=size*.708+.63,edges=[],beds=[];
  function add(p,pad,closed){
    for(let i=closed?0:2,j=closed?p.length-2:0;i<p.length;j=i,i+=2){
      const a=p[j],b=p[j+1],u=p[i]-a,v=p[i+1]-b;
      const inv=1/(u*u+v*v||1);
      const f=clamp(((x-a)*u+(z-b)*v)*inv);
      if((x-a-f*u)**2+(z-b-f*v)**2<(r+pad)**2)edges.push([a,b,u,v,inv,pad])
    }
  }
  // At a sharp fold in a bank, both ends of a card could be
  // rooted but its middle would span open air. At each mesh edge compare
  // the two adjacent planes and constrain the footprint only for folds
  // whose sag can exceed the buried part of a stem.
  const heights=new Float32Array(25);
  for(let j=0;j<5;j++)for(let i=0;i<5;i++)heights[j*5+i]=w.altitude(X+2*i-2,Z+2*j-2);
  for(let j=0;j<4;j++)for(let i=0;i<4;i++){
    const a=X+2*i-2,b=Z+2*j-2,k=j*5+i;
    const bend=heights[k+1]-heights[k]-heights[k+5];
    if(i&&bend+heights[k+4]>.319)add([a,b,a,b+2],-.031,false);
    const cross=heights[k+5]-heights[k]-heights[k+1];
    if(j&&cross+heights[k-4]>.319)add([a,b,a+2,b],-.031,false);
    const seam=heights[k+6]+heights[k]-heights[k+1]-heights[k+5];
    if(seam>.226)add([a,b+2,a+2,b],-.031,false)
  }
  for(const [kind,width,m,name,p] of w.street.near(x,z,r)){
    const lip=(kind===1||kind===2)&&m!==4?.293:name==='Howard Temin Lakeshore Path'&&m===4?.105:.061;
    add(p,width*.5+lip,false)
  }
  for(const area of w.paved.near(x,z,r)){
    for(const p of area[1])add(p,.013,true);
    const islands=w.islands.get(area);
    if(islands)for(const rings of islands)for(const p of rings)add(p,.013,true)
  }
  if(X>=-32&&X<=148&&Z>=-28&&Z<=44){
    add([-24,-20,-24,waterline(-24)+6.4,8,waterline(8)+6.4,8,40,64,40,64,10.22,144,10.22,144,-20],.01,true)
  }
  // The material mask also includes broad planted areas and sand which
  // have no individual flowers in the close planting pass.
  const planted=[];
  for(const [type,rings] of w.areasGrid.get(X,Z)){
    if(type===5||type===8)planted.push(rings[0])
  }
  const allen=X>-1112&&X< -1060&&Z>=-4&&Z<=36;
  for(const p of allen?planted.concat(planters):planted){
    if(contains(p,x,z)||closest(p,x,z,true).dist<=r){
      beds.push(p);add(p,.022,true)
    }
  }
  // The marina apron and retaining wall are off the 2 m grid that anchors
  // grass. Keep the spread off those cells and the wall's tapered end.
  if(X>=-128&&X< -24&&Z>=-40&&Z<0){
    const a=-114.4,b=wallStart;
    add([a,marinaEdge(a)+4.15,b,marinaEdge(b)+4.15],1.42,false);
    const x=(wallStart+bankEnd)*.5;
    add([x,marinaEdge(x)+4.15,x,wallZ(x)+.6],2.5,false);
    add([a,-14,a,-12],1,false);
    for(const x of [-98.4,-78.9,-70.2,-56.8])add([x,-4,x,0],1.93,false)
  }
  const trees=[];
  for(const [a,b,height] of w.treesGrid.near(x,z,r+18)){
    if(Math.hypot(x-a,z-b)<r+height*.53)trees.push([a,b,1/height])
  }
  // Match ground.js's two overlapping radial shadows at the trunk
  // and canopy. A leaf-covered tree well supports less green growth.
  const fall=d=>d>=1?0:d<.36?1-d*(.35/.36):.65*(1-d)/.64;
  return {
    space(x,z){
      for(const p of beds)if(contains(p,x,z))return 0;
      let room=.6;
      for(const [a,b,u,v,inv,pad] of edges){
        const f=clamp(((x-a)*u+(z-b)*v)*inv);
        room=Math.min(room,Math.sqrt((x-a-f*u)**2+(z-b-f*v)**2)-pad)
      }
      return room
    },
    cover(x,z){
      let light=1;
      for(const [a,b,inv] of trees){
        const d=Math.sqrt((x-a)**2+(z-b)**2)*inv;
        light*=(1-.22*fall(d/.53))*(1-.4*fall(d/.105))
      }
      return 1-light
    }
  }
}


import {squareGrade} from './henry.js';
import * as T from 'three';
import {clamp,mix,random,skylineGrid} from './geo.js';
import {Batch,shade} from './mesh.js';
import {common,material} from './light.js';

// scripts/backdrop.py packs two rasters. The first is USGS elevation in
// metres relative to Mendota. 255 means lake. The second is a signed band
// derived from actual shoreline polygons on the game's finer two-metre grid.
const {cols,rows}=skylineGrid,step=64,left=-8960,top=-10112,water=255;
const offset=cols*rows;
export const skylineHeights=world=>world.backdrop?.slice(0,offset);

export function shoreField(world){
  const [x,z,u,v]=world.bounds;
  const width=(u-x)/2+1,height=(v-z)/2+1;
  const data=world.backdrop?.subarray(offset);
  if(data && data.length!==width*height)throw Error('Invalid Lake Mendota shoreline grid');
  const map=data?new T.DataTexture(data,width,height,T.RedFormat):
    new T.DataTexture(new Uint8Array([255]),1,1,T.RedFormat);
  map.minFilter=map.magFilter=T.LinearFilter;
  map.unpackAlignment=1;
  map.needsUpdate=true;
  // The first grid sample is at (x,z), so address texel centers.
  const scale=new T.Vector4(.5/width,.5/height,(1-x)*.5/width,(1-z)*.5/height);
  return {shore:{value:map},shoreUV:{value:scale}};
}

function dem(raw,x,z){
  const u=clamp((x-left)/step,0,cols-1.001),v=clamp((z-top)/step,0,rows-1.001);
  const i=u|0,j=v|0,k=i+j*cols;
  const h=q=>raw[q]===water?0:raw[q];
  return mix(mix(h(k),h(k+1),u-i),mix(h(k+cols),h(k+cols+1),u-i),v-j);
}

const up=[0,1,0];
// One row of the relief lies right on the south edge of the map. Near the
// camera the shader sinks the row before it to -3 m, and the slope between
// them must run under the last streets. Return the height that this row needs
// there: just below the lowest ground on either side of the point. The two
// ends of the row before it are on the west and east edges and do not sink by
// themselves. They get the lowest ground of their corner.
function southEdge(world,x,z){
  const [x0,,x1,z1]=world.bounds,end=z<z1;
  let h=Infinity;
  for(let a=Math.max(x0,x-128);a<=Math.min(x1,x+128);a+=4)for(let s=4;s<=128;s+=4){
    const ground=world.altitude(a,z1-128+s);
    h=Math.min(h,end?ground:(ground+3)*128/s-3);
  }
  return Math.max(.1,h-.3);
}
// Inland relief is sampled at 128 m. Preserve part of each neighboring
// 64 m summit so small ridges survive decimation without exaggerating the
// vertical scale. The wet cells dip below the separate bank at the shore.
function hills(b,world,rng){
  const {backdrop:raw,east}=world,[x0,,x1,z1]=world.bounds;
  const width=(cols+1)/2;
  for(let j=0;j<rows;j+=2)for(let i=0;i<cols;i+=2){
    const k=i+j*cols,x=left+step*i,z=top+step*j;
    let h=raw[k],peak=h;
    if(h===water)h=-36;
    else{
      let coast=false;
      for(let s=-1;s<=1;s++)for(let t=-1;t<=1;t++){
        const q=raw[clamp(i+s,0,cols-1)+clamp(j+t,0,rows-1)*cols];
        if(q===water)coast=true;
        else peak=Math.max(peak,q);
      }
      h=coast?Math.min(h,6):mix(h,peak,.47)+3.7+rng()*6.6;
    }
    // Sink only the six ridge samples under the approach. Keep consuming
    // the same random numbers for the rest of the coastline and hills.
    if(east&&z>=128&&z<=384&&x>=1024&&x<=1280)h=x===1280?raw[k]:6;
    const color=shade(rng()>.45?0x636244:0x555f43,.77+rng()*.26);
    const a=b.tile.length;
    const edge=x>=x0&&x<=x1&&(z===z1||z===z1-128&&(x===x0||x===x1))&&raw[k]!==water;
    b.v([x,h,z],edge?[southEdge(world,x,z),1,0]:up,color,x,z,0);
    if(i&&j){
      const c=a-width-1;
      if(h>0||b.pos[(a-1)*3+1]>0||b.pos[c*3+1]>0||b.pos[(c+1)*3+1]>0)
        b.idx.push(c,a-1,c+1,c+1,a-1,a);
    }
  }
}

// At the east end of State Street the 128 m wooded ridges used to
// occlude the Capitol. Stitch the shopfronts to the square in the same
// horizon batch. Offsets follow Dane County's 2024 3-inch orthophoto.
// No additional terrain chunks, render passes or collision surfaces.
function capitolApproach(b,field){
  const axis=x=>249.9+(x-1024)*.026;
  const p=(x,d)=>{
    const z=axis(x)+d;
    return [x,squareGrade(field,x,z),z]
  };
  const road=0x777572,walk=0xbeb8ab,plaza=0xb59e8b,grass=0x67723e,curb=0xc1b9a9;
  b.at();
  // Two diagonal streets wrap around the western corner of the park.
  const line=d=>{
    const k=Math.hypot(Math.min(Math.abs(d),78),7)-7;
    return [1024,1030,1040,1056,1078,1086,1092,1102+k*.72,1109+k,1124+k,
      1130+k,1150+k,1168+k*.8,1184+k*.72,1200+k*.65,1216+k*.57,1248+k*.28,1280]
  };
  const bands=[-121.9,-78,-50,-32,-20,-12,-9,-5.35,-4.04,-3.66,0,3.66,4.04,5.35,9,12,20,32,50,78,134.1];
  const trees=[
    [1027,5.4,7],[1035,-6,5],[1041,5.2,8],[1048,-5.4,8],
    [1056,5.5,6],[1063,-5.3,6],[1070,5.4,8],[1082,-9,9],
    [1121,-18,9],[1131,23,11],[1149,-42,8],[1156,43,9],
    [1154,-16,14],[1159,22,13],[1175,-30,16],[1178,13,12],
    [1195,26,17],[1196,-19,16],[1207,47,15],[1215,-57,17]
  ];
  function quad(a,c,d,e,tint){
    const n=b.tile.length;
    for(const v of [a,c,d,e]){
      // Dapple the plaza next to the crowns, which are too distant
      // to participate in the local shadow map.
      let light=1;
      for(const [x,d,h] of trees){
        const r2=(v[0]-x+h*.3)**2+(v[2]-axis(x)-d)**2;
        light=Math.min(light,.69+r2/(h*h))
      }
      b.v(v,up,shade(tint,light),0,1,1)
    }
    b.idx.push(n,n+1,n+2,n,n+2,n+3)
  }
  for(let i=1;i<bands.length;i++){
    const a=bands[i-1],c=bands[i],d=Math.abs((a+c)/2);
    const l=line(a),r=line(c);
    // Meet every 2 m vertex on the last streamed tile, including the
    // more steeply sloping blocks on either side of the avenue.
    const edge=p(1030,a),tint=d<3.66?0xa39988:d<4.04?curb:plaza;
    let start=p(1024,a);
    for(let z=Math.floor(start[2]/2)*2+2;z<axis(1024)+c-.001;z+=2){
      const next=p(1024,z-axis(1024));
      const n=b.tile.length;
      for(const v of [start,next,edge])b.v(v,up,shade(tint,1),0,1,1);
      b.idx.push(n,n+1,n+2);
      start=next
    }
    quad(start,p(1024,c),p(1030,c),edge,tint);
    for(let j=2;j<l.length;j++){
      let color;
      if(j<=4)color=d<3.66?0x928b80:d<4.04?curb:d<9?plaza:0x827b74;
      else if(j<=8)color=d>20?0x89847f:plaza;
      else if(j===9)color=road;
      else if(j===10)color=walk;
      else color=d<5.35?0xc4b9a3:d<9&&j===13?walk:grass;
      quad(p(l[j-1],a),p(r[j-1],c),p(r[j],c),p(l[j],a),color)
    }
  }
  // Extend the surveyed tree rows with silhouettes from the same
  // tree atlas. The centre line stays open to the dome.
  const rng=random(1985);
  for(const [x,d,h] of trees){
    const [,y,z]=p(x,d);
    tree(b,x,z,y-.12,h,rng)
  }
  const lamps=b.tile.length;
  for(const [x,d] of [[1033,5.4],[1043,-5.5],[1057,-5.4],[1073,5.5],
    [1096,8.7],[1100,-11],[1134,-10],[1134,10],[1174,-8],[1174,8]]){
    const [,y,z]=p(x,d);
    b.at(x,y,z);
    b.cyl(0,2.52,0,.118,5.44,0x2c2824,5,.066,1,false);
    b.box(0,4.98,0,.14,.15,1.66,0x242522,1);
    for(const s of [-1,1]){
      b.cyl(0,4.72,s*.76,.145,.41,0xc9b89c,5,.235,1,false);
      b.cyl(0,5,s*.76,.32,.19,0x302d28,5,.074,1,false)
    }
  }
  for(let i=lamps;i<b.tile.length;i++)b.uv[2*i+1]=1;
  b.at()
}

function tree(b,x,z,y,h,rng){
  // Store a horizontal half-span and species in the normal attribute.
  // The GPU turns these four vertices toward each camera independently.
  const n=[(.39+.145*rng())*h,Math.floor(rng()*4),0];
  const start=b.tile.length;
  const co=shade(rng()>.19?0xd6d3c9:0xa8bcad,.71+rng()*.38);
  b.v([x,y,z],n,co,0,0,2);
  b.v([x,y,z],n,co,1,0,2);
  b.v([x,y+h,z],n,co,1,1,2);
  b.v([x,y+h,z],n,co,0,1,2);
  b.idx.push(start,start+1,start+2,start,start+2,start+3);
}

function bank(b,world,rng){
  const path=world.shore[0],raw=world.backdrop;
  const [x0,z0,x1,z1]=world.bounds;
  const used=new Set();
  let first=null,previous=null;
  function edge(x,z,h,base){
    const a=b.tile.length;
    b.v([x,-.3,z],up,shade(base,.55),x,0,1);
    b.v([x,h,z],up,shade(base,1.05),x,1,1);
    if(previous!==null)b.idx.push(previous,a,a+1,previous,a+1,previous+1);
    else first=a;
    previous=a;
  }
  // The ring winds counterclockwise in the x,z map. Set trees back from
  // the measured bank on its landward side, including on narrow points.
  for(let i=0;i<path.length;i+=2){
    const j=(i+2)%path.length;
    const x=path[i],z=path[i+1],dx=path[j]-x,dz=path[j+1]-z;
    const length=Math.hypot(dx,dz);
    if(length<.1)continue;
    const nx=dz/length,nz=-dx/length;
    const local=x>=x0&&z>=z0&&x<x1&&z<z1;
    const steps=Math.ceil(length/(local?26:50));
    for(let s=0;s<steps;s++){
      const a=x+dx*s/steps,c=z+dz*s/steps;
      const root=dem(raw,a+nx*20,c+nz*20);
      const bankHeight=local?1.65:3.6+2.42*rng();
      edge(a,c,bankHeight+Math.min(root*.42,3.6),rng()>.37?0x65613b:0x4d572e);
    }
    const trees=Math.ceil(length/(local?5.2:8.3));
    for(let s=0;s<trees;s++){
      const u=(s+.19+.62*rng())/trees;
      const behind=2.7+rng()*(local?21:13);
      const a=x+dx*u+nx*behind,c=z+dz*u+nz*behind;
      if(local){
        // The local point survey includes actual tree positions and heights.
        // Keep these visible from across University Bay after the detailed
        // near-camera blocks have streamed out.
        let d=22*22,crown;
        for(const t of world.treesGrid.get(a,c)){
          if(used.has(t))continue;
          const r=(t[0]-a)**2+(t[1]-c)**2;
          if(r<d){crown=t;d=r}
        }
        if(!crown)continue;
        used.add(crown);
        const [X,Z,h]=crown;
        tree(b,X,Z,world.altitude(X,Z)-.7,h*1.075,rng);
      }else{
        const y=Math.min(5,dem(raw,a,c)*.46);
        tree(b,a,c,y-.55,9.67+9.84*rng(),rng);
      }
    }
  }
  if(previous!==null)b.idx.push(previous,first,first+1,previous,first+1,previous+1);

  // The cattail marsh along University Bay has few trees at the waterline.
  // Keep a sparse second rank of *surveyed* crowns on the ridge beyond
  // the marsh, then decimate more aggressively inland elsewhere.
  const canopies=new Map();
  for(const t of world.trees){
    const [x,z,h]=t;
    if(z>120||h<10||used.has(t))continue;
    const high=world.altitude(x,z)+h;
    if(high<17)continue;
    const dense=x< -2220&&z< -365&&z> -1140;
    const cell=dense?19:43;
    const key=Math.floor(x/cell)+Math.floor(z/cell)*65536+(dense?4096:0);
    const current=canopies.get(key);
    if(!current||current.high<high)canopies.set(key,{t,high});
  }
  for(const {t:[x,z,h],high} of canopies.values())tree(b,x,z,high-h-.7,h*1.04,rng);
}

// In the State Street view off Bascom Hill, a rectangular proxy for
// ōLiv Madison crosses the street and obscures the entire west portico
// of the Capitol. Trace the actual wings of the blocks framing that gap.
// Finishes, bay spacing and small inset rooftop equipment are estimates.
const stateStreet={
  1059739111:[0xb5886d,0x534941,3.27,694,278,13,16,2.51,4], // ōLiv
  880849781:[0x667685,0x434954,4.41,803,302,18,12,2.13,7], // Ovation
  100403771:[0x796c61,0xb4aa9d,3.72,1092,162,18,13,2.82,6], // Concourse
  305446413:[0xbfa58a,0x827971,3.03,1107,209,11,7,1.76,8], // Veterans Museum
  386569015:[0xbca18b,0xd9c8ae,3.15,1128,316,6,6,1.38,8], // Churchill
  245018515:[0xb57958,0xc8c0b8,3.35,401,287,9,11,1.72,6] // The Hub
};
function downtownBlock(b,block,roof,style){
  const [body,trim,bay,x,z,w,d,h,pattern]=style,p=block[6][0],levels=block[5];
  b.at();
  for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
    const X=p[i],Z=p[i+1],u=p[j],v=p[j+1],end=roof-.87;
    const bays=Math.max(1,Math.round(Math.hypot(u-X,v-Z)/bay));
    const repeats=levels*end/(block[4]-.87);
    b.quad([X,0,Z],[u,0,v],[u,end,v],[X,end,Z],body,pattern,bays,repeats,0,-repeats);
    b.quad([X,end,Z],[u,end,v],[u,roof,v],[X,roof,Z],trim,5)
  }
  b.flat(block[6],roof,0x8e8781,5);
  b.box(x,roof+h*.5,z,w,h,d,0x8f9496,5,0,true);
  b.box(x+w*.34,roof+h+.41,z,1.83,.82,2.4,0x6e757c,5,0,true)
}

// Keep the real skyline readable across the lake. Fit each distant block
// to the long side of its footprint. The Capitol already has its own dome.
function rooftops(b,world,rng){
  const [x0,z0,x1,z1]=world.bounds,cells=[];
  for(const block of world.buildings){
    const [id,,,base,h,,rings,finish]=block;
    const {x,z}=block;
    if(id===26720999||h<14||x< -3670||z>970||z< -1500||block.r<6)continue;
    const p=rings[0];
    let longest=0,angle=0;
    for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
      const u=p[i]-p[j],v=p[i+1]-p[j+1],d=u*u+v*v;
      if(d>longest){angle=Math.atan2(v,u);longest=d}
    }
    const c=Math.cos(angle),s=Math.sin(angle);
    let l=Infinity,r=-Infinity,t=Infinity,d=-Infinity;
    for(let i=0;i<p.length;i+=2){
      const a=p[i]-x,f=p[i+1]-z;
      const u=a*c+f*s,v=f*c-a*s;
      l=Math.min(l,u);r=Math.max(r,u);
      t=Math.min(t,v);d=Math.max(d,v);
    }
    const ground=x<x0||x>x1||z<z0||z>z1?dem(world.backdrop,x,z):base;
    const roof=ground+h;
    const colors=[0x8a6958,0xc5b797,0x9b9a91,0xa7a197,0x8a918e,0xb4a08a];
    const grey=colors[Math.floor(rng()*colors.length)];
    const co=shade(finish==='brick'?0x976449:finish==='glass'?0x697f8d:grey,.74+.27*rng());
    const start=b.tile.length;
    const style=stateStreet[id];
    if(style) downtownBlock(b,block,roof,style);
    else if(x>490&&z<15){
      // The Edgewater and other waterfront blocks have irregular wings
      // beside the bank. Their enclosing rectangles would spill into water.
      b.at();
      for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
        const a=p[j],f=p[j+1],u=p[i],v=p[i+1];
        // The exterior rings use the same winding as the downtown blocks.
        // Point each wall normal away from the building, toward the lake.
        b.quad([u,.006,v],[a,.006,f],[a,roof,f],[u,roof,v],co,3,
          Math.hypot(u-a,v-f)/3.7,roof/3.56);
      }
      b.flat(rings,roof,co,3,3.6);
    }else{
      b.at(x,0,z,angle);
      b.box((l+r)*.5,roof*.5,(t+d)*.5,r-l,roof,d-t,co,3,3.7,true);
    }
    cells.push([start,b.tile.length,Math.floor(x/128)*128,ground,Math.floor(z/128)*128]);
  }
  b.at();
  // Keep the 128 m transition keys used by WorldStream separate from
  // movable illumination. Three normalized bytes per vertex suffice.
  const faces=new Int8Array(b.ns.length);
  for(const [start,end,x,h,z] of cells)for(let i=start;i<end;i++){
    const j=i*3;
    for(let k=j;k<j+3;k++)faces[k]=Math.round(127*b.ns[k]);
    b.ns[j]=x;b.ns[j+1]=h;b.ns[j+2]=z;
  }
  return new T.BufferAttribute(faces,3,true);
}
const vertex=`
attribute vec3 tint,blockN;
attribute float tile;
uniform vec3 sun;
uniform float highQuality;
uniform vec4 bounds;
varying vec3 vP,vColor;
varying vec2 vUv;
varying float kind;
varying float baseHeight;
void main(){
  vec3 p=position;
  vColor=tint;kind=tile;baseHeight=normal.y;
  vUv=uv;
  vec2 eye=cameraPosition.xz-position.xz;
  float distanceToEye=length(eye);
  vec2 outside=max(bounds.xy-position.xz,position.xz-bounds.zw);
  float farSide=1.-smoothstep(-32.,.1,max(outside.x,outside.y));
  // Keep the coarse backdrop below the extended State Street terrain.
  if(position.x>=768.&&position.x<1024.&&position.z>0.&&position.z<512.)farSide=1.;
  float nearLimit=highQuality<.5?446.:highQuality<1.5?704.:940.,sunk=-3.;
  // The points on the south edge bring their own height, see southEdge().
  if(tile<.5&&normal.x>0.){farSide=1.;sunk=normal.x;}
  if(tile>1.5&&tile<2.5){
    nearLimit=highQuality<.5?393.:highQuality<1.5?658.:892.;
    p.xz+=vec2(eye.y,-eye.x)/max(.01,distanceToEye)*(uv.x-.5)*normal.x*2.;
    vUv=(vec2(mod(normal.y,2.),1.-floor(normal.y*.5))+uv)*.5;
  }
  if(tile>2.5){
    float shoreLate=1.-smoothstep(.275637,.601815,sun.y);
    vec3 ambient=mix(vec3(.695),vec3(.563,.589,.649),shoreLate);
    vec3 direct=mix(vec3(.46),vec3(.554,.382,.224),shoreLate);
    vColor*=ambient+direct*max(0.,dot(blockN,sun));
    nearLimit=highQuality<.5?580.:highQuality<1.5?875.:1190.;
    distanceToEye=length(cameraPosition.xz-clamp(cameraPosition.xz,normal.xz,normal.xz+128.))+22.;
    farSide=1.;
  }
  float reveal=1.-farSide*(1.-smoothstep(nearLimit-107.,nearLimit,distanceToEye));
  p.y=mix(sunk,p.y,reveal);
  vP=p;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;

const fragment=common+`
uniform sampler2D woods;
varying float baseHeight;
varying vec3 vP,vColor;
varying vec2 vUv;
varying float kind;
void main(){
  if(vP.y<0.)discard;
  vec3 ray=vP-cameraPosition;
  float d=length(ray);
  vec3 base=vColor;
  if(kind<1.5){
    vec2 coord=vec2(vP.x*.57+vP.z*.82,vP.z*.57-vP.x*.82);
    float grove=tex(31.,coord*.00279).x;
    float trees=tex(37.,coord*.0179+vP.y*.025).g;
    base*=.55+.43*grove+.32*trees;
    if(kind>.5)base*=.68+.32*vUv.y;
  }else if(kind<2.5){
    vec4 leaf=texture2D(woods,vUv);
    if(leaf.a<.34)discard;
    base*=mix(leaf.rgb,leaf.rgb*vec3(.81,.98,1.05),.58);
    base*=.92+smoothstep(.04,.74,fract(vUv.y*2.))*.25;
  }else{
    // Horizontal ribbons of windows disappear into the haze at distance.
    if(kind<3.5){
      float window=step(.38,fract(vUv.y))*step(.15,fract(vUv.x));
      float amount=1.-smoothstep(.4,1.2,fwidth(vUv.y));
      base*=mix(.935,1.-window*.169,amount);
    }else if(kind<4.5||kind>5.5){
      // Vary the rhythm from the Concourse piers to the projecting
      // Ovation balconies. Filter the narrow glazing at normal FOV.
      vec2 edge=abs(fract(vUv)-.5);
      vec2 fw=clamp(fwidth(vUv),.001,.99);
      vec2 width=kind<4.5?vec2(.348,.392):kind<6.5?vec2(.31,.352):
                 kind<7.5?vec2(.475,.367):vec2(.354,.46);
      vec2 glass=1.-smoothstep(width-fw*.47,width+fw*.47,edge);
      glass=mix(glass,width*2.,smoothstep(.37,.87,fw));
      float reflection=hash12(floor(vUv));
      vec3 pane=mix(vec3(.094,.137,.179),vec3(.343,.423,.46),reflection*reflection);
      if(kind>6.5&&kind<7.5)base*=1.32;
      else if(kind<4.5&&mod(floor(vUv.x),4.)<.5)base*=.63;
      base=mix(base,pane,glass.x*glass.y);
    }
    if(vP.y<baseHeight)base=mix(base,vec3(.218,.222,.163),.85);
  }
  float glare=pow(max(.0,dot(ray/max(1.,d),sun)),4.);
  float shoreLate=lowSun();
  if(kind<2.5)base*=mix(vec3(1.),vec3(.966,.841,.739)*(.99-.379*glare),shoreLate);
  vec3 air=mix(vec3(.717,.808,.907),vec3(.984,.918,.804),glare*.74);
  air=mix(air,mix(vec3(.637,.713,.799),vec3(.991,.762,.506),glare),shoreLate);
  // Match the streamed shore at the swap distance. Preserve contrast
  // across kilometres of open water as the intervening air clears.
  float path=max(d-30.,0.);
  float lightAir=.000143*path;
  float lowHaze=min(.29,path*(highQuality<.5?.00052:.00036));
  lowHaze*=1.-smoothstep(870.,3420.,d);
  float hazeAmount=1.-exp(-lightAir-lowHaze);
  vec3 color=mix(base,air,hazeAmount);
  gl_FragColor=vec4(color,1.);
}`;

export function horizonGeometry(world){
  const b=new Batch(),rng=random(4937);
  hills(b,world,rng);
  if(world.east)capitolApproach(b,world.henryField);
  bank(b,world,rng);
  const faces=rooftops(b,world,random(984));
  const geometry=b.geometry();
  geometry.setAttribute('blockN',faces);
  return geometry
}
export function buildHorizon(world,light,geometry){
  if(!world.backdrop)return null;
  const shader=material({...light.u,woods:light.plants.uniforms.trees,
    bounds:{value:new T.Vector4(...world.bounds)}},vertex,fragment);
  const mesh=new T.Mesh(geometry??horizonGeometry(world),shader);
  mesh.name='Mendota far shore and Madison skyline';
  // Draw the local campus first for early depth rejection inland.
  mesh.renderOrder=44;
  return mesh;
}

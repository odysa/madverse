import * as T from 'three';
import {recTile} from './rec-courts.js';
import {recPaint} from './rec-paint.js';
import {fieldTile} from './lakeshore-fields.js';
import {lakeshorePaint} from './lakeshore-paint.js';
import {selleryPaint} from './district-sellery.js';
import {mallBase,treeWells,mallFunctions,mallJoints,mallFinish,stateCrossing} from './state-street.js';
import {shoulderField} from './trail.js';
import {walkPreamble,walkSample,walkJoints,walkEdges} from './walk-surface.js';
import {grassField,grassBase,grassNear,grassFinish} from './grass-field.js';
import {common,material,relief} from './light.js';
import {closeSurface} from './closeup.js';
import {physicallyBased} from './surface.js';
import {asphaltBase,asphaltFine,asphaltWear} from './road-surface.js';
import {clamp,dist,bbox} from './geo.js';
import {oneWay} from './oneway.js';
import {fitLandings} from './quay-grade.js';
import {marinaGround} from './marina-ground.js';

const vert=`
varying vec3 vP,vN;
varying vec2 vUv;
varying float groundLens;
void main(){
  vP=position;vN=normal;vUv=uv;
  groundLens=clamp(projectionMatrix[1][1]*.625,1.,8.);
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
}`;
const frag=common+relief+physicallyBased+closeSurface+`
uniform sampler2D groundMap;
uniform sampler2D grassMap;
${walkPreamble}
#ifdef TEMIN
  uniform sampler2D shoulders;
  uniform vec2 tileOrigin;
#endif
varying vec3 vP,vN;
varying vec2 vUv;
varying float groundLens;
float seam(vec2 uv,float w){
  vec2 f=abs(fract(uv-.5)-.5);
  vec2 dx=fwidth(uv)*.6;
  vec2 edge=smoothstep(vec2(w)-dx,vec2(w)+dx,f);
  return (1.-edge.x*edge.y);
}
${mallFunctions}
${lakeshorePaint}
${recPaint}
void main(){
  if(vP.y<.001)discard;
  // A separate continuous mesh owns the Terrace and the hard water's edge.
  if(vP.x>=-24. && vP.x<=144. && vP.z>=-20.){
    float end=vP.x>64.?10.22:40.;
    if(vP.z<end)discard;
  }
  vec4 m=texture2D(groundMap,vUv);
  vec2 p=vP.xz;
  vec3 detail=tex(31.,p*.026).rgb-.5;
  float trail=0.,verge=0.,shoulder=0.;
  #ifdef TEMIN
    float field=texture2D(shoulders,((p-tileOrigin)*4.+2.)/516.).r;
    float offset=(1.-field)*4.46-2.1;
    shoulder=clamp(1.+offset/2.1,0.,1.);
    // Wheel ruts remain straight while the edge crumbles over a few
    // centimetres. Exposed patches run well into the adjoining turf.
    float gravelPatch=tex(31.,p*.319+detail.xy*.071).g-.5;
    float crumbs=tex(37.,p/.941+detail.yx*.018).b-.53;
    float windrow=.221*sin(.62*p.x-.966*p.y)+.18*sin(.821*p.y+1.492*p.x);
    float brink=offset+windrow*.413+detail.r*.748+gravelPatch*.632+crumbs*.368;
    trail=1.-smoothstep(-.174,.368,brink);
    // Keep gravel off the road at paved intersections. The middle of the
    // path still replaces any paved area mapped below the gravel.
    float crossing=mix(1.,1.-smoothstep(.54,.93,m.r+m.g*.77)*(1.-m.b),smoothstep(-1.07,.85,brink));
    trail*=crossing;
    float gust=sin(.823*p.x+.491*p.y+1.52*sin(.75*p.y))*.151+.16*cos(.451*p.x-.672*p.y);
    float pockets=smoothstep(-.158,.217,gust+gravelPatch*.912+detail.y*.726);
    float inside=smoothstep(-.807,.286,brink+.52*windrow+gravelPatch*1.36+.51*(pockets-.524));
    float outside=1.-smoothstep(.084,1.22,brink+windrow+.912*gravelPatch-.74*(pockets-.51));
    verge=inside*outside*crossing*smoothstep(.004,.169,field)*(.379+.621*pockets);
    m.rgb=mix(m.rgb,vec3(0.,0.,1.),trail);
  #endif
  float d=length(vP-cameraPosition);
  ${walkSample}
  // Sharpen nearby surveyed curbs within the footprint of a mask texel.
  m.rgb=mix(m.rgb,smoothstep(vec3(.132),vec3(.868),m.rgb),.69*(1.-smoothstep(7.,34.,d)));
  vec3 base;
  vec2 uv=mat2(.99984,-.018,.018,.99984)*p;
  vec2 stoneUV=uv/1.98;
  float joint=seam(stoneUV,.0038)*.21+seam(stoneUV,.015)*.038;
  ${walkJoints}
  ${mallJoints}
  vec3 fineStone=tex(37.,p/1.94).rgb;
  vec3 pavement=mix(tex(2.,p/4.31).rgb,fineStone,.81)*(1.-joint)*vec3(1.027,1.032,1.064);
  pavement*=.956+.084*hash12(floor(stoneUV));
  ${asphaltBase}
  ${grassBase}
  bool dirt=m.b>.47,hard=m.r>.47,drive=m.g>.47;
  // Loose limestone is scanned separately from pavement. Keep its
  // directional height response through the centre of the riding line.
  float detailId=dirt?(hard?-1.:drive?4.:6.):drive?(hard?-1.:3.):hard?5.:2.;
  vec2 closeUV=detailId==2.?stems/1.75:
    (detailId==3.?asphaltUV:detailId==4.?p/1.698+detail.yx*.046:p/1.86);
  vec2 grainUV=mat2(.971,.239,-.239,.971)*p/1.848+detail.rg*.052;
  if(detailId==6.)closeUV=grainUV;
  vec2 smoothUV=closeUV;
  float nearby=1.-smoothstep(11.,24.,d);
  vec3 gravel=tex(5.,p/2.489).rgb;
  vec3 blocks=tex(4.,uv/1.8).rgb;
  vec3 forest=tex(38.,p/1.75+detail.yx*.127).rgb*vec3(.87,.899,.864);
  if(nearby>0.&&detailId>1.){
    float depth=detailId==2.?.011:detailId==4.?.012:detailId==3.?.0048:detailId==6.?.0082:.0025;
    vec4 hit=closeSample(detailId,closeUV,vP,normalize(vN),depth);
    vec3 rolled=hit.rgb*(.897+.168*hit.a);
    if(detailId==2.){
      ${grassNear}
    }else if(detailId==4.)forest=mix(forest,rolled,.778*nearby);
    else if(detailId==3.){${asphaltFine}}
    else if(detailId==6.)gravel=mix(gravel,rolled,.884*nearby);
    else if(detailId==5.)pavement=mix(pavement,rolled*(1.-joint)*(.961+.08*hash12(floor(stoneUV))),.44*nearby);
  }
  ${mallFinish}
  ${grassFinish}
  #ifdef LAKESHORE_FIELDS
    lawn=turfAt(lawn,grassTone,p);
  #endif
  // Preserve the irregular breaks in the woodland and leaf covering.
  vec3 patchwork=tex(31.,mat2(.864,.503,-.503,.864)*p*.186+detail.xy*.062).rgb-.5;
  vec2 tuftUV=mat2(.677,.736,-.736,.677)*sod*.813;
  vec3 cutEnds=tex(31.,tuftUV+patchwork.xz*.11).rgb-.5;
  float woodland=(1.-smoothstep(.12,.479,m.r))*smoothstep(.483,.703,m.b)*smoothstep(.478,.713,m.g);
  float corridor=step(p.x,-214.)*step(-999.,p.x)*(1.-smoothstep(-40.,65.,p.y));
  float clearing=smoothstep(.73,.998,m.a+patchwork.x*.292+detail.b*.226);
  vec3 understory=mix(forest*vec3(.963,1.041,.947),lawn*vec3(1.078,.964,.911),
    clearing*(.618+corridor*.347));
  gravel=mix(gravel,fineStone,.46-.362*nearby)*vec3(.96,.998,1.03);
  float edgeDrift=verge;
  #ifdef TEMIN
    if(trail>.01){
      float mottling=tex(31.,p*.329+detail.yz*.056).x-.5;
      vec3 fines=gravel*vec3(1.223,1.147,1.026);
      float track=1.-smoothstep(.031,.169,abs(shoulder-.295));
      fines*=1.061-.077*shoulder+.225*mottling+.048*track;
      gravel=mix(gravel,fines,trail);
    }
  #endif
  ${asphaltWear}
  vec3 color0=mix(mix(lawn,pavement,m.r),mix(asphalt,vec3(.928,.902,.83),m.r),m.g);
  #ifdef STATE_MALL
    // At an open junction the red and green masks blend concrete directly
    // into asphalt. A four-way mix would leave a green fringe across the road.
    if(onMall&&abs(m.r+m.g-1.)<.01)color0=mix(pavement,asphalt,m.g);
  #endif
  vec3 color1=mix(mix(gravel,blocks,m.r),mix(forest,vec3(.98,.69,.23),m.r),m.g);
  base=mix(mix(color0,color1,m.b),understory,woodland);
  #ifdef NIELSEN_COURTS
    base=nielsenSurface(base,asphalt,p);
  #elif defined(REC_COURTS)
    base=recSurface(base,asphalt,gravel,p,detail);
  #endif
  ${walkEdges}
  base=mix(base,forest*vec3(.98,.876,.786),edgeDrift*.84);
  float leafMask=clamp((1.-m.a)*4.1+detail.z*.72+.061,0.,1.);
  // Dry leaves collect between exposed roots and where foot traffic has
  // pushed them off the stone. Preserve the contrast of the curled edges
  // while blending the colour into the undergrowth at distance.
  float rakeMask=smoothstep(-.057,.18,.577*patchwork.y+.313*cutEnds.z+detail.y*.48+.097*leafMask);
  float piles=clamp((.163+.626*rakeMask)*max(edgeDrift,woodland*(1.-.73*clearing))+
    (.311+.319*rakeMask)*leafMask*(1.-m.r)*(1.-m.g)*(1.-m.b),0.,.946);
  piles=max(piles,verge*(.343+.504*rakeMask));
  piles*=1.-smoothstep(10.,26.,d);
  vec2 fallUV=mat2(.489,-.872,.872,.489)*p/1.534+detail.gb*.075;
  vec2 fallU=fallUV;
  if(piles>.032){
    vec4 fallen=closeSample(7.,fallUV,vP,normalize(vN),.014);
    float slope=clamp(1.+(fallen.a-.612)*1.89,.28,1.843);
    piles=clamp(piles*slope,0.,.964);
    base=mix(base,fallen.rgb*(.619+fallen.a*.634),piles);
  }
  if(d<49.){
    // Wind collects smaller dry leaves into pockets at the edges of a path.
    vec2 litter=mat2(.887,.462,-.462,.887)*p/2.05;
    vec4 leaves=tex(hash12(floor(litter))>.834?71.:70.,litter);
    float pile=leafMask*smoothstep(-.063,.151,detail.b)+woodland*(.24+.18*patchwork.z);
    float cover=max(pile,edgeDrift+.151*trail);
    // The close pass has curled blades with true parallax. Reserve the
    // footprint texture for distances where individual detail is subpixel.
    cover=clamp(cover,0.,1.)*(1.-smoothstep(23.,42.,d))*smoothstep(6.37,14.3,d/groundLens);
    base=mix(base,leaves.rgb/max(.26,leaves.a),smoothstep(.29,.66,leaves.a)*cover*.82);
    float stain=smoothstep(.62,1.,leafMask)*smoothstep(.014,.27,detail.y);
    base=mix(base,forest,stain*.39*(1.-m.r));
  }
  base*=1.+detail.y*.17;
  float bank=1.-smoothstep(.1,.78,vP.y);
  base=mix(base,mix(tex(9.,p*.3).rgb,fineStone,.73)*.738,bank);
  base*=.78+.22*smoothstep(.04,.26,vP.y);
  vec3 N=normalize(vN);
  float sh=visibility(vP,N);
  float ao=m.a;
  // The mask encodes up to eight terrain types. Select the strongest
  // layer per fragment for normal mapping, but retain blended colour and
  // occlusion along soft transitions such as trail shoulders.
  float channel=dirt?(hard?4.:drive?6.:5.):(drive?3.:hard?0.:1.);
  if(edgeDrift>.55)channel=6.;
  vec2 uvDetail=dirt?(hard?uv/1.8:drive?p/1.75:p/2.489):
    (drive?asphaltUV:hard?p/1.94:p/2.863);
  float amount=1.-smoothstep(12.,55.,d);
  vec4 micro=properties(channel,uvDetail);
  float gain=dirt?.773:hard?.814:drive?1.22:1.23;
  vec3 bumped=texturedNormal(vP,N,uvDetail,micro.xy,gain*amount);
  if(detailId>1.&&nearby>0.){
    vec4 reliefLayer=textureGrad(reliefMap,vec3(closeUV,16.+detailId),dFdx(smoothUV),dFdy(smoothUV));
    float roughGain=detailId==2.?.604:detailId==4.?.714:detailId==3.?.857:detailId==6.?1.19:.563;
    vec3 accented=texturedNormal(vP,N,smoothUV,reliefLayer.xy,roughGain*amount);
    bumped=normalize(mix(bumped,accented,nearby*.842));
    micro=mix(micro,reliefLayer,nearby*.862);
  }
  if(piles>.032){
    vec4 dryLayer=textureGrad(reliefMap,vec3(fallUV,23.),dFdx(fallU),dFdy(fallU));
    vec3 curl=texturedNormal(vP,N,fallU,dryLayer.xy,.932*amount);
    bumped=normalize(mix(bumped,curl,piles));
    micro=mix(micro,dryLayer,piles);
  }
  float amplitude=dirt?.0054:hard?.0052:drive?.0042:.00361;
  float scalar=dot(base,vec3(.29,.59,.12));
  float h=scalar-(hard&&!drive&&!dirt?joint*.99:0.);
  vec3 normal=surfaceNormal(vP,bumped,h,amplitude*amount);
  float shine=dirt?.32:drive?.8:hard?.52:.087;
  float rough=detailId==2.?max(micro.b,.653):micro.b;
  // The aggregate and compact wheel wear pick up broad soft reflections.
  rough=drive?mix(rough*.827+.09*detail.r,.759,castStone)-.109*wheelGloss:rough;
  float occ=mix(.509+micro.a*.491,1.,.74*(1.-amount));
  vec3 result=daylight(base,normal,vP,sh,rough,occ,shine)*ao;
  // Lit tips of backlit grass catch the low eastern sky long after the
  // individual mesh blades disappear. Mask out hardscape completely.
  float turf=max((1.-m.r)*(1.-m.g)*(1.-m.b),woodland*clearing);
  float rake=dot(normalize(vP-cameraPosition),sun);
  float glint=smoothstep(.342,.917,rake)*(.039+.025*faded+.048*roughGrass)*sh;
  result+=vec3(.964,.948,.682)*turf*glint*(1.-smoothstep(54.,110.,d));
  gl_FragColor=vec4(fogged(result,vP),1.-.767*turf);
}`;

const terrainColors=['#000000','#ff0000','#00ff00','#ff00ff','#0000ff','#00f4fe','#00bcb6','#f232db','#1900ee','#fc0a0e'];
const transparent='#0000',white='#ffff00',yellow='#ffffff';
const path=(ctx,pts,s=0)=>{
  if(pts.length<2)return;
  ctx.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)ctx.lineTo(pts[i],pts[i+1]);
};
// A detail change retires one mask and shortly needs another at the
// same resolution. Keep a few idle backing stores for the next tile.
// A canvas stays exclusive to its texture until the mesh is released.
// Under 1 MiB of idle RGBA pixels per world. Do not keep the 1028² maps.
const masks=new WeakMap(),maskLimit=[0,3,8,8];
function maskPool(world){
  let pool=masks.get(world);
  if(!pool)masks.set(world,pool=[[],[],[],[]]);
  return pool
}
function splat(world,x,z,scale,pool){
  // Cartographic polygons and road centerlines are antialiased directly
  // into a local material mask, keeping crosswalks and markings crisp.
  let c=pool.pop();
  if(!c){
    c=document.createElement('canvas');
    c.width=c.height=128*scale+4
  }
  // Eclipsemos (#340, #341) traced an Intel Arc context loss to distant
  // masks. Hint CPU backing for the 36 and 68 px canvases on first use.
  const ctx=c.getContext('2d',scale<1?{willReadFrequently:true}:undefined);
  ctx.save();
  ctx.fillStyle='#000';ctx.fillRect(0,0,c.width,c.height);
  ctx.setTransform(scale,0,0,scale,2-scale*x,2-scale*z);
  const areas=world.areasGrid.get(x,z),roads=world.roadsGrid.get(x,z);
  const shape=(color,rings)=>{
    ctx.beginPath();
    for(const p of rings){path(ctx,p);ctx.closePath()}
    ctx.fillStyle=color;ctx.fill('evenodd')
  };
  function stroke(p,w,k,cap='round',dash=null){
    ctx.beginPath();path(ctx,p);ctx.lineCap=cap;ctx.lineJoin='round';ctx.lineWidth=w;
    ctx.strokeStyle=k;if(dash)ctx.setLineDash(dash);ctx.stroke();if(dash)ctx.setLineDash([])
  }
  for(const n of [6,2,7,0,8,4,9,1,3,5])for(const area of areas){
    if(area[0]!==n)continue;
    // An acrylic court has asphalt relief. Its geometry still
    // belongs to the athletic layer, separate from parking lots.
    const court=n===7&&(world.coleSurfaces?.[0]===area||world.eastCourts?.includes(area)||world.nielsenCourts===area);
    shape(terrainColors[court?2:n],area[1]);
    if(world.islands.has(area))for(const p of world.islands.get(area))shape(terrainColors[0],p);
  }
  if(x===0&&(z===512||z===640)&&world.selleryCourts)
    selleryPaint(ctx,world.selleryCourts,scale,terrainColors[2],white);
  mallBase(ctx,x,z);
  for(const list of [[7],[3],[0,4,6,8],[1,2]]){
    for(const [k,w,m,,p] of roads)if(list.includes(k)&&m!==4){
      if(k===1||k===2)stroke(p,w+.55,'#eb1500')
    }
    for(const [k,w,m,name,p] of roads)if(list.includes(k)){
      if(m===4&&name==='Howard Temin Lakeshore Path'&&x< -128&&z<128)continue;
      stroke(p,w,name==='Howard Temin Lakeshore Path'&&x>=-128&&z<128?terrainColors[1]:terrainColors[m]);
      if(k===7&&scale>=1){
        stroke(p,2.62,'#01cffe','butt',[.2,.44]);stroke(p,1.72,'#193000');
        stroke(p,1.45,'#1200ea')
      }
      if(k===6&&scale>=2&&!(world.southCourt&&p[0]===-662.5&&p[1]===605.8)&&
         !(p[0]===-58&&p[1]===-8.7))stroke(p,w,'#812402','butt',[.05,.33]);
    }
  }
  if(scale>=1)for(const road of roads){
    const [k,w,m,name,p]=road;
    if(k===1&&w>6&&!oneWay(road)){
      // Langdon has the same single dashes as the close paint in roadside.js.
      if(name==='Langdon Street')stroke(p,.133,yellow,'butt',[3.16,8.8]);
      else{stroke(p,.23,yellow,'butt');stroke(p,.07,'#00ff00','butt')}
    }else if(k===4&&m===2&&w>2.7&&name!=='Howard Temin Lakeshore Path'){
      stroke(p,.092,yellow,'butt',[2,3])
    }else if(k===5&&p.length>2&&stateCrossing(p)!=='state-lines'&&dist(p[0],p[1],p.at(-2),p.at(-1))>3.55){
      stroke(p,w,white,'butt',[.46,.54])
    }
  }
  if(x===-768&&z===512&&world.southCourt)shape(terrainColors[4],[world.southCourt]);
  treeWells(ctx,world,x,z);
  // Baked soft contact shadows beneath footprints and the measured canopy.
  ctx.globalCompositeOperation='destination-out';
  for(const b of world.buildingsGrid.get(x,z)){
    for(const p of b.groundRings??b[6]){
      ctx.beginPath();path(ctx,p);ctx.closePath();ctx.lineJoin='round';
      for(const [w,o] of [[5,.056],[2.2,.084],[.88,.14],[.26,.24]]){
        ctx.lineWidth=w;ctx.strokeStyle='rgba(0,0,0,'+o+')';ctx.stroke()
      }
    }
  }
  function spot(a,b,r,o){
    const g=ctx.createRadialGradient(a,b,0,a,b,r);
    g.addColorStop(0,'rgba(0,0,0,'+o+')');g.addColorStop(.36,'rgba(0,0,0,'+o*.65+')');g.addColorStop(1,transparent);
    ctx.fillStyle=g;ctx.fillRect(a-r,b-r,2*r,2*r);
  }
  for(const t of world.treesGrid.near(x+64,z+64,84)){
    const [a,b,h]=t,s=h*.53;
    if(a<x-s||a>x+128+s||b<z-s||b>z+128+s)continue;
    spot(a,b,s,.22);spot(a,b,h*.105,.4);
  }
  if(scale>=1){
    const ps=world.solid.near(x+64,z+64,68);
    for(const o of ps)if(o.r&&o.type!=='tree'&&o.type!=='building'){
      spot(o.x,o.z,o.r*2+.22,.36)
    }
  }
  ctx.restore();
  const t=new T.CanvasTexture(c);
  t.flipY=false;t.anisotropy=scale>=4?8:1;t.needsUpdate=true;
  return t
}

export function terrainGeo(w,x,z,step,scale){
  if(x===-128&&z===-128){
    const {positions,normals,uv,indices}=marinaGround(w,step,scale);
    return geometry(positions,normals,uv,indices)
  }
  const n=128/step,m=n+1,count=m*(m+4);
  const dto=scale*128+4,raw=w.regularTerrainTile?.(x,z,step)?w.elevation:null;
  const pitch=w.cols,base=raw?((z-w.bounds[1])*pitch+x-w.bounds[0])*.5:0;
  // Most of the lake is submerged at every detail level. A tile with no
  // positive samples needs neither slope calculations nor geometry storage.
  let above=false;
  if(raw){
    for(let j=0;j<=n&&!above;j++){
      const row=base+j*pitch*step*.5;
      for(let i=0;i<=n;i++)if(raw[row+i*step*.5]>0){above=true;break}
    }
    if(!above)return
  }
  const positions=new Array(count*3),normals=new Array(count*3),uv=new Array(count*2),indices=[];
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const X=x+i*step,Z=z+j*step;
    let y,nx,nz;
    if(raw){
      // The four slope probes fall on edges of the 2 m raster. Interpolate
      // each to 3/4 of the way to the adjacent post and subtract in metres,
      // in the same order as Campus.survey.
      const t=base+(j*pitch+i)*step*.5,center=raw[t]*.25;
      y=.01*raw[t];
      nx=.01*(center+.75*raw[t-1])-.01*(center+.75*raw[t+1]);
      nz=.01*(center+.75*raw[t-pitch])-.01*(center+.75*raw[t+pitch])
    }else{
      y=w.altitude(X,Z);
      nx=w.altitude(X-1.5,Z)-w.altitude(X+1.5,Z);
      nz=w.altitude(X,Z-1.5)-w.altitude(X,Z+1.5)
    }
    const k=j*m+i,p=k*3,d=Math.hypot(nx,3,nz);
    positions[p]=X;positions[p+1]=y;positions[p+2]=Z;
    normals[p]=nx/d;normals[p+1]=3/d;normals[p+2]=nz/d;
    uv[2*k]=(i*step*scale+2)/dto;uv[2*k+1]=(j*step*scale+2)/dto;
    if(y>0)above=true;
    if(i&&j&&Math.max(positions[3*(k-m-1)+1],positions[3*(k-m)+1],positions[p-2],y)>0)
      indices.push(k-m-1,k-1,k-m,k-1,k,k-m)
  }
  if(!above)return;
  const drop=Math.min(7,step*.65);
  for(let edge=0;edge<4;edge++){
    let prev;
    for(let t=0;t<=n;t++){
      const i=edge===0||edge===2?t:edge===1?n:0,j=edge===1||edge===3?t:edge===2?n:0;
      const a=j*m+i,b=(m+edge)*m+t;
      // A skirt duplicates an existing edge, including its normal.
      positions[3*b]=positions[3*a];positions[3*b+1]=positions[3*a+1]-drop;positions[3*b+2]=positions[3*a+2];
      normals[3*b]=normals[3*a];normals[3*b+1]=normals[3*a+1];normals[3*b+2]=normals[3*a+2];
      uv[2*b]=uv[2*a];uv[2*b+1]=uv[2*a+1];
      if(t)indices.push(prev,b-1,a,a,b-1,b);
      prev=a
    }
  }
  fitLandings(w,x,z,step,positions,normals,uv,indices,scale);
  return geometry(positions,normals,uv,indices)
}
function geometry(positions,normals,uv,indices){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
  return g;
}

export function buildGround(w,light,x,z,lod,walk){
  const scale=[8,2,.5,.25][lod],step=[2,4,8,16][lod];
  const g=terrainGeo(w,x,z,step,scale);
  if(!g)return null;
  const pool=maskPool(w)[lod],t=splat(w,x,z,scale,pool);
  const bank=shoulderField(w.roadsGrid.get(x,z),x,z);
  const extra=bank?{shoulders:{value:bank},tileOrigin:{value:new T.Vector2(x,z)}}:{};
  const defines=bank?{TEMIN:1}:{};
  if((z===128&&x>=128)||(z===256&&x>=768))defines.STATE_MALL=1;
  if(w.nielsenCourts&&w.areasGrid.get(x,z).includes(w.nielsenCourts))defines.NIELSEN_COURTS=1;
  else if(recTile(w,x,z))defines.REC_COURTS=1;
  if(fieldTile(w,x,z))defines.LAKESHORE_FIELDS=1;
  extra.grassMap={value:grassField()};
  if(!lod&&walk){defines.WALK_FIELD=1;Object.assign(extra,walk.u)}
  const shader=material({...light.u,...extra,groundMap:{value:t}},vert,frag,{defines});
  const m=new T.Mesh(g,shader);
  m.userData.dispose=()=>{
    if(!t.image)return;
    t.dispose();bank?.dispose();shader.dispose();
    const image=t.image;
    t.image=null;
    if(pool.length<maskLimit[lod])pool.push(image)
  };
  return m
}


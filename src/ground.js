import {nearbyTrees} from './tree-index.js';
import {nativeKernels} from './walk-bridge.js';
import {enableFade} from './lod-fade.js';
import {terrainGeometry,scales,steps,stitchTerrain} from './terrain-geometry.js';
import {localTerrain} from './terrain-sample.js';
import {terrainMorph} from './terrain-lod.js';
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
import {asphaltFine,asphaltWear} from './road-surface.js';
import {clamp,dist,bbox} from './geo.js';
import {oneWay} from './oneway.js';
import {fitLandings} from './quay-grade.js';
import {EBLING_CIRCLE} from './picnic-point-site.js';

const vert=`
attribute float heightDelta;
uniform float levelCoverage;
uniform float morphDirection;
varying vec3 vP,vN;
varying vec2 vUv;
varying float groundLens;
void main(){
  vP=position;vN=normal;vUv=uv;
  if(levelCoverage!=0.&&morphDirection!=0.){
    float t=clamp(abs(levelCoverage)-1.,0.,1.);
    vP.y+=heightDelta*(morphDirection>0.?1.-t:t);
  }
  groundLens=clamp(projectionMatrix[1][1]*.625,1.,8.);
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`;
const frag='#define HEADLIGHTS_FIRST\n'+common+relief+physicallyBased+closeSurface+`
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
float seamGrad(vec2 uv,vec2 dx,float w){
  vec2 f=abs(fract(uv-.5)-.5);
  vec2 edge=smoothstep(vec2(w)-dx,vec2(w)+dx,f);
  return (1.-edge.x*edge.y);
}
float seam(vec2 uv,float w){return seamGrad(uv,fwidth(uv)*.6,w);}
vec4 gtex(float id,vec2 uv,vec2 dx,vec2 dy){
  return textureGrad(palette,vec3(uv,id),dx,dy);
}
${mallFunctions}
${lakeshorePaint}
${recPaint}
void main(){
  #ifdef GROUND_CLIP
    if(vP.y<.001)discard;
    // A separate continuous mesh owns the Terrace and the hard water's edge.
    if(vP.x>=-24. && vP.x<=144. && vP.z>=-20.){
      float end=vP.x>64.?10.22:40.;
      if(vP.z<end)discard;
    }
  #endif
  if(climate.y>.004&&beamAt[0].w>0.)headlights=beamLight(vP);
  vec4 m=texture2D(groundMap,vUv);
  vec2 p=vP.xz;
  vec2 dpx=dFdx(p),dpy=dFdy(p);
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
  mat2 rotUV=mat2(.99984,-.018,.018,.99984);
  vec2 uv=rotUV*p,duvx=rotUV*dpx,duvy=rotUV*dpy;
  vec2 stoneUV=uv/1.98;
  float joint=0.;
  ${mallJoints}
  float bank=1.-smoothstep(.1,.78,vP.y);
  float edgeDrift=verge;
  float woodland=(1.-smoothstep(.12,.479,m.r))*smoothstep(.483,.703,m.b)*smoothstep(.478,.713,m.g);
  bool needPave=m.r>.001&&(m.b<.999||m.g<.999);
  #ifdef STATE_MALL
    needPave=needPave||onMall;
  #endif
  bool needAsphalt=m.g>.001&&m.b<.999;
  #if defined(REC_COURTS)||defined(NIELSEN_COURTS)
    needAsphalt=true;
  #endif
  bool needGravel=m.b>.001&&m.r<.999&&m.g<.999;
  #ifdef REC_COURTS
    needGravel=true;
  #endif
  bool needBlocks=m.b>.001&&m.r>.001&&m.g<.999;
  float leafMask=clamp((1.-m.a)*4.1+detail.z*.72+.061,0.,1.)*(1.-foliageYear.w);
  bool needForest=(m.b>.001&&m.g>.001)||edgeDrift>.001||(d<49.&&m.r<.999&&leafMask>.62);
  bool needLawn=(m.r<.999&&m.g<.999&&m.b<.999)||woodland>.001;
  bool needFineStone=needPave||needGravel||bank>.001||(needAsphalt&&d<135.);

  vec3 fineStone=needFineStone?gtex(37.,p/1.94,dpx/1.94,dpy/1.94).rgb:vec3(0.);
  vec3 pavement=vec3(0.);
  if(needPave){
    vec2 stoneDx=(abs(duvx)+abs(duvy))*(.6/1.98);
    joint=seamGrad(stoneUV,stoneDx,.0038)*.21+seamGrad(stoneUV,stoneDx,.015)*.038;
    ${walkJoints}
    #ifdef STATE_MALL
      if(onMall)joint=0.;
    #endif
    pavement=mix(gtex(2.,p/4.31,dpx/4.31,dpy/4.31).rgb,fineStone,.81)*(1.-joint)*vec3(1.027,1.032,1.064);
    pavement*=.956+.084*hash12(floor(stoneUV));
  }
  vec2 asphaltUV=(p+.277*detail.rg)/3.62;
  vec3 grit=vec3(0.),asphalt=vec3(0.);
  float wheelGloss=0.,castStone=0.;
  if(needAsphalt){
    mat2 gRot=mat2(.862,.507,-.507,.862)/1.93;
    grit=gtex(45.,gRot*p+detail.rg*.036,gRot*dpx,gRot*dpy).rgb;
    asphalt=mix(gtex(3.,asphaltUV,dpx/3.62,dpy/3.62).rgb,grit,.471);
    asphalt*=vec3(.954,.966,.981)*(.995+.211*detail.y+.129*detail.x);
  }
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
  vec3 gravel=needGravel?gtex(5.,p/2.489,dpx/2.489,dpy/2.489).rgb:vec3(0.);
  vec3 blocks=needBlocks?gtex(4.,uv/1.8,duvx/1.8,duvy/1.8).rgb:vec3(0.);
  vec3 forest=needForest?gtex(38.,p/1.75+detail.yx*.127,dpx/1.75,dpy/1.75).rgb*vec3(.87,.899,.864):vec3(0.);
  float concretePores=0.;
  if(nearby>0.&&detailId>1.){
    float depth=detailId==2.?.011:detailId==4.?.012:detailId==3.?.0048:detailId==6.?.0082:.0025;
    vec4 hit=closeSample(detailId,closeUV,vP,normalize(vN),depth);
    if(detailId==5.)concretePores=(hit.a-.612)*(1.-smoothstep(3.5,11.,d));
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
  if(needLawn)lawn=seasonTurf(lawn);
  // Preserve the irregular breaks in the woodland and leaf covering.
  bool needPatch=woodland>.001||edgeDrift>.001||d<26.;
  mat2 patchRot=mat2(.864,.503,-.503,.864)*.186;
  vec3 patchwork=needPatch?gtex(31.,patchRot*p+detail.xy*.062,patchRot*dpx,patchRot*dpy).rgb-.5:vec3(0.);
  mat2 tuftRot=mat2(.677,.736,-.736,.677)*.813;
  vec2 tuftUV=tuftRot*sod;
  vec3 cutEnds=needPatch?gtex(31.,tuftUV+patchwork.xz*.11,tuftRot*dpx,tuftRot*dpy).rgb-.5:vec3(0.);
  float corridor=step(p.x,-214.)*step(-999.,p.x)*(1.-smoothstep(-40.,65.,p.y));
  float clearing=smoothstep(.73,.998,m.a+patchwork.x*.292+detail.b*.226);
  vec3 understory=mix(forest*vec3(.963,1.041,.947),lawn*vec3(1.078,.964,.911),
    clearing*(.618+corridor*.347));
  if(needGravel)gravel=mix(gravel,fineStone,.46-.362*nearby)*vec3(.96,.998,1.03);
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
  base=mix(base,forest*vec3(.98,.876,.786),edgeDrift*.84*(1.-.68*foliageYear.w));
  // Dry leaves collect between exposed roots and where foot traffic has
  // pushed them off the stone. Preserve the contrast of the curled edges
  // while blending the colour into the undergrowth at distance.
  float rakeMask=smoothstep(-.057,.18,.577*patchwork.y+.313*cutEnds.z+detail.y*.48+.097*leafMask);
  float piles=clamp((.163+.626*rakeMask)*max(edgeDrift,woodland*(1.-.73*clearing))+
    (.311+.319*rakeMask)*leafMask*(1.-m.r)*(1.-m.g)*(1.-m.b),0.,.946);
  piles=max(piles,verge*(.343+.504*rakeMask));
  piles*=(1.-smoothstep(10.,26.,d))*(1.-foliageYear.w);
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
    float pile=leafMask*smoothstep(-.063,.151,detail.b)+woodland*(.24+.18*patchwork.z);
    float cover=max(pile,edgeDrift+.151*trail);
    // The close pass has curled blades with true parallax. Reserve the
    // footprint texture for distances where individual detail is subpixel.
    cover=clamp(cover,0.,1.)*(1.-foliageYear.w)*(1.-smoothstep(23.,42.,d))*smoothstep(6.37,14.3,d/groundLens);
    if(cover>.001){
      mat2 litRot=mat2(.887,.462,-.462,.887)/2.05;
      vec2 litter=litRot*p;
      vec4 leaves=gtex(hash12(floor(litter))>.834?71.:70.,litter,litRot*dpx,litRot*dpy);
      base=mix(base,leaves.rgb/max(.26,leaves.a),smoothstep(.29,.66,leaves.a)*cover*.82);
    }
    float stain=smoothstep(.62,1.,leafMask)*smoothstep(.014,.27,detail.y);
    base=mix(base,forest,stain*.39*(1.-m.r));
  }
  base*=1.+detail.y*.17;
  if(bank>.001)base=mix(base,mix(gtex(9.,p*.3,dpx*.3,dpy*.3).rgb,fineStone,.73)*.738,bank);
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
  float rough=detailId==2.?max(micro.b,.653):clamp(micro.b-.189*concretePores,0.,1.);
  // The aggregate and compact wheel wear pick up broad soft reflections.
  rough=drive?mix(rough*.827+.09*detail.r,.759,castStone)-.109*wheelGloss:rough;
  float occ=mix(.509+micro.a*.491,1.,.74*(1.-amount));
  // Plows and feet keep roads and walks mostly clear, with a dusting left
  // between the wheel tracks. Fresh snow falls faster than they work.
  float cleared=max(max(m.r,m.g),trail*.62)*(1.-woodland);
  exposedSurface=1.-cleared*(climate.x>.94&&climate.w<.5?.52:.79);
  vec3 result=daylight(base,normal,vP,sh,rough,occ,shine)*ao;
  float puddle=climate.w<.004?0.:climate.w*cleared*smoothstep(.47,.71,softNoise(p*.37)*.6+softNoise(p*1.7)*.4);
  if(puddle>.01){
    vec3 eye=normalize(vP-cameraPosition);
    float skim=pow(1.-sat(-eye.y),3.);
    result=mix(result*(1.-.3*puddle),atmosphere(vec3(.7,.75,.8),vec3(eye.x,-eye.y,eye.z)),puddle*(.1+.62*skim));
  }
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
// Only the vehicle surface takes paint. The rest of each crossing is
// a paved approach. Build the union once per marked tile, with the same
// winding for round joints and rectangles, including reversed streets.
export function crossingPaint(ctx,roads,stroke,white,style=()=>null){
  if(!roads.some(([k])=>k===5))return;
  ctx.save();
  ctx.beginPath();
  for(const [kind,width,material,,p] of roads){
    if(kind<1||kind>3||material===4||width<=0||width>24)continue;
    const r=width*.5;
    for(let i=0;i<p.length;i+=2){
      const x=p[i],z=p[i+1];
      ctx.moveTo(x+r,z);ctx.arc(x,z,r,0,Math.PI*2);
      if(!i)continue;
      const a=p[i-2],b=p[i-1],u=x-a,v=z-b,d=Math.hypot(u,v);
      if(d<.001)continue;
      const h=-v*r/d,j=u*r/d;
      ctx.moveTo(a-h,b-j);ctx.lineTo(x-h,z-j);
      ctx.lineTo(x+h,z+j);ctx.lineTo(a+h,b+j);ctx.closePath()
    }
  }
  ctx.clip();
  for(const [k,w,,,p] of roads){
    if(k===5&&p.length>2&&style(p)!=='state-lines'&&Math.hypot(p[0]-p.at(-2),p[1]-p.at(-1))>3.55)
      stroke(p,w,white,'butt',[.46,.54])
  }
  ctx.restore()
}
// Do not bake a pale border under the removed interior curb. The
// ordinary asphalt, pedestrian connections and lane paint are unchanged.
export function clipCourtLip(ctx,areas,x,z){
  if(x> -896||x+128< -1056||z>0||z+128< -128)return false;
  for(const [kind,rings] of areas){
    const p=rings[0];
    if(kind!==2||p.length!==46||p[0]!==-1039.6||p[1]!==-98.9)continue;
    ctx.save();ctx.beginPath();ctx.rect(x-16,z-16,160,160);
    ctx.moveTo(p[0],p[1]);
    for(let i=2;i<p.length;i+=2)ctx.lineTo(p[i],p[i+1]);
    ctx.closePath();ctx.clip('evenodd');
    return true
  }
  return false
}
function splat(world,x,z,scale){
  // Cartographic polygons and road centerlines are antialiased directly
  // into a local material mask, keeping crosswalks and markings crisp.
  const c=document.createElement('canvas'),D=128*scale;
  c.width=c.height=D+4;
  // Prefer CPU rasterization for the many small, distant masks. Streaming
  // them as accelerated canvases can crash Chrome's GPU process on Intel Arc.
  const ctx=c.getContext('2d',scale<1?{willReadFrequently:true}:undefined);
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
  for(const list of [[5],[7],[3],[0,4,6,8],[1,2]]){
    const clipped=list[0]===1&&clipCourtLip(ctx,areas,x,z);
    for(const [k,w,m,,p] of roads)if(list.includes(k)&&m!==4){
      if(k===1||k===2)stroke(p,w+.55,'#eb1500')
    }
    if(clipped)ctx.restore();
    for(const [k,w,m,name,p] of roads)if(list.includes(k)){
      if(m===4&&name==='Howard Temin Lakeshore Path'&&x< -128&&z<128)continue;
      if(k===5){if(stateCrossing(p)==='state-lines')continue;stroke(p,w,terrainColors[1],'butt');continue}
      stroke(p,w,name==='Howard Temin Lakeshore Path'&&x>=-128&&z<128?terrainColors[1]:terrainColors[m]);
      if(k===6&&scale>=2&&!(world.southCourt&&p[0]===-662.5&&p[1]===605.8))stroke(p,w,'#812402','butt',[.05,.33]);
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
    }
  }
  if(scale>=1)crossingPaint(ctx,roads,stroke,white,stateCrossing);
  if(x===-768&&z===512&&world.southCourt)shape(terrainColors[4],[world.southCourt]);
  if(x<=EBLING_CIRCLE.x+6&&x+128>=EBLING_CIRCLE.x-6&&z<=EBLING_CIRCLE.z+6&&z+128>=EBLING_CIRCLE.z-6){
    ctx.beginPath();
    ctx.arc(EBLING_CIRCLE.x,EBLING_CIRCLE.z,EBLING_CIRCLE.padRadius,0,Math.PI*2);
    ctx.fillStyle=terrainColors[4];
    ctx.fill()
  }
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
  for(const t of nearbyTrees(world,x+64,z+64,84,64,.53)){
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
  const t=new T.CanvasTexture(c);
  t.flipY=false;t.anisotropy=scale>=4?8:1;t.needsUpdate=true;
  return t
}

export function terrainGeo(w,x,z,step,scale){
  // An 8 m grid is the coarsest one with a column at the west stair
  // joint (x=-24). Keep it on these two tiles so the 2 m boundary fans
  // do not fold back when fitting the landing.
  if(x===-128&&(z===-128||z===0))step=Math.min(step,8);
  const tile=stitchTerrain(w,x,z,step,scale);
  if(!tile)return;
  const {position:positions,normal:normals,uv,index:indices}=tile;
  fitLandings(w,x,z,step,positions,normals,uv,indices,scale);
  let minY=Infinity;
  for(let i=1;i<positions.length;i+=3)minY=Math.min(minY,positions[i]);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
  // Only tiles touching lake level or the Terrace cutout need fragment discard;
  // omitting discard on inland tiles keeps hardware early-Z / HSR active.
  g.userData.step=step;
  g.userData.needsClip=minY<=.0015||(x+128>=-24&&x<=144&&z+128>=-20&&z<=40);
  return g;
}

export function buildGround(w,light,x,z,lod,walk,packet){
  const scale=scales[lod],step=steps[lod];
  if(packet===undefined)packet=localTerrain(nativeKernels('terrain'),w,x,z,lod);
  const g=packet===undefined?terrainGeo(w,x,z,step,scale):terrainGeometry(packet);
  if(!g)return null;
  const t=splat(w,x,z,scale);
  const bank=shoulderField(w.roadsGrid.get(x,z),x,z,nativeKernels('path'));
  const extra=bank?{shoulders:{value:bank},tileOrigin:{value:new T.Vector2(x,z)}}:{};
  // Three includes define insertion order in the program key. Match warmup.
  const defines=g.userData.needsClip?{GROUND_CLIP:1}:{};
  if(bank)defines.TEMIN=1;
  if((z===128&&x>=128)||(z===256&&x>=768))defines.STATE_MALL=1;
  if(w.nielsenCourts&&w.areasGrid.get(x,z).includes(w.nielsenCourts))defines.NIELSEN_COURTS=1;
  else if(recTile(w,x,z))defines.REC_COURTS=1;
  if(fieldTile(w,x,z))defines.LAKESHORE_FIELDS=1;
  extra.grassMap={value:grassField(nativeKernels('textures'))};
  if(!lod&&walk){defines.WALK_FIELD=1;Object.assign(extra,walk.u)}
  const shader=material({...light.u,...extra,groundMap:{value:t}},vert,frag,{defines});
  enableFade(shader);
  shader.defaultAttributeValues={...shader.defaultAttributeValues,heightDelta:[0]};
  shader.uniforms.morphDirection={value:0};
  const m=new T.Mesh(g,shader);m.userData.dispose=()=>{t.dispose();bank?.dispose();shader.dispose()};
  m.userData.morphFrom=old=>{
    if(g.userData.step===old.geometry.userData.step){
      old.material.uniforms.morphDirection.value=0;return
    }
    const entering=g.userData.step<old.geometry.userData.step;
    const [fine,coarse]=entering?[m,old]:[old,m];
    coarse.material.uniforms.morphDirection.value=0;
    fine.material.uniforms.morphDirection.value=terrainMorph(fine.geometry,coarse.geometry,entering)
  };
  return m
}


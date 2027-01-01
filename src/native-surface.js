import {RepeatWrapping} from 'three';
import {angle as fuguAngle,floor as fuguFloor,origin as fuguOrigin} from './fugu-plan.js';
import {snackWGSL} from './native-snack.js';
import {riderWGSL} from './native-rider.js';
import {machineWGSL} from './native-machine.js';
import {contactWGSL} from './native-contact.js';
import {buckyWGSL} from './native-bucky.js';
import {visitorWGSL} from './native-visitors.js';
import {trafficWGSL} from './native-traffic.js';
import {waterfrontKind} from './native-waterfront.js';
import {armoryWGSL} from './armory-light.js';
import {pondWGSL} from './native-pond.js';
import {terraceWGSL} from './terrace-field.js';
import {vehicleWGSL} from './native-vehicles.js';
import {swatches} from './outdoor-materials.js';
import {architectureWGSL,streetWGSL} from './native-architecture.js';
import {outlookKinds} from './native-surface-textures.js';
import {indoorWGSL} from './native-indoor.js';
import {BLEACHERS} from './landmark-bleachers.js';
import {PANEL as BANNER_PANEL} from './landmark-banners.js';
import {side as trailSide,pixels as trailPixels} from './trail.js';
import {hagenah} from './hagenah-site.js';
import {roomStride} from './window-programs.js';
import {windowWGSL} from './native-windows.js';
export {createSurface} from './native-surface-textures.js';

// Depth materials intentionally disable colorWrite. The colour-pass skip
// rules must never turn their cutout geometry into an opaque rectangle.
export function depthKind(m,light){
  if(m===light.armoryDepth)return 22;
  if(m.userData?.terraceEnamel)return 24;
  if(m.map&&m.alphaTest>0)return 4;
  const u=m.uniforms;
  return u?.nature?20:u?.florets?21:u?.trees?3:0
}

// Traffic shares its uniforms between the opaque body and the transparent
// windows. The paddle shaft distinguishes the kayak from the other cockpits.
export function rayReceiverMaterial(m){
  const tag=m.userData?.raySurface,u=m.uniforms;
  if(tag==='glass'||tag==='enamel')return true;
  if(u?.ride)return u.ride.value.z>=.42&&u.shape?.value.y>.5;
  return !!(u?.rider&&u.shaft)
}

// Lighting and palette samplers are shared. Keep material-specific data
// alongside the per-draw transform, including the current streaming fade.
export function classify(material,geometry,object){
  const u=material.uniforms||{},a=geometry.attributes;
  // These have their own depth and blend state. The draw list still sorts
  // reflection and lamp cards by material.transparent.
  const outlook=object.name==='Opal light'?87:outlookKinds.get(material.name);
  if(outlook)return {kind:outlook,extra:[u.late?.value||0,+!!(u.panorama??u.skyDome)?.value,u.seconds?.value||0,0]};
  const waterfront=waterfrontKind(material,a,object);
  if(waterfront)return {kind:waterfront,waterfront:true,transparent:material.transparent};
  if(u.pantry)return {kind:64,transparent:material.transparent};
  if(material.userData?.roomSnack)return {kind:68,extra:[material.userData.roomService?1:0,0,0,0],transparent:false};
  if(u.hot&&u.source&&u.progress)return {kind:65,transparent:true};
  if(u.moves)return {kind:62,transparent:material.transparent};
  if(object.userData?.motoShadow)return {kind:63,transparent:true};
  if(u.bodies)return {kind:a.who?61:60,transparent:true};
  if(u.buckyMap)return {kind:66,extra:[u.emote?.value?.x||0,0,0,0],transparent:false};
  if(material.userData?.buckySign)return {kind:66,extra:[0,1,0,0],transparent:false};
  if(u.buckySegs)return {kind:67,transparent:true};
  if(material.colorWrite===false||a.emitter||a.leafOrigin||a.rainSeed||
     object.name==='Rain streaks'||object.name==='Lights at night'||
     (!material.depthWrite&&material.side===1&&u.skyDome&&!a.tint))return {skip:true};
  const kind=(material.userData?.raySurface==='enamel'||material.userData?.terraceEnamel)?24:u.notices?25:object.name==='Hearths'?11:
    material.userData?.fieldWire?30:
    object.name==='Terrace tree wells and cast iron grates'?29:
    object.name==='Limestone coping and mulched beds'?26:
    object.name==='Granite seating steps and level promenades'?27:u.campusSignals?28:a.spot?15:object.name==='Terrace table and foot contacts'?16:
    object.name==='Soft interior contacts'?17:object.name==='Madison curbs and streetwork'?19:a.footprint?18:u.groundMap?1:u.tufts?2:u.nature?20:u.florets?21:u.trees?3:u.crowns?4:u.woods?5:
    u.rider?7:u.wardrobe?8:u.ride?9:u.signs||u.plates?10:a.coat?11:u.letterMask?12:u.banners?31:
    u.board||u.map||material.map||material.emissiveMap?13:a.joint?14:0;
  const fade=object.userData?.treePhase?.value||u.levelCoverage?.value||0;
  let x=u.wallBlend?.value||0,y=0,z=0;
  if(kind===1&&u.shoulders?.value){
    y=u.tileOrigin.value.x;z=u.tileOrigin.value.y
  }
  if(kind===1&&fade&&u.morphDirection?.value){
    const t=Math.abs(fade)-1;
    x=u.morphDirection.value>0?1-t:t
  }else if(kind===5){
    x=u.bounds.value.x
  }else if(kind===7){
    x=u.steering?.value||0;y=u.rolling?.value||0;z=u.braking?.value||0
    const heading=u.direction?.value
    return {kind,extra:[x,y,z,Math.atan2(heading?.y||0,heading?.x??1)],transparent:material.transparent}
  }else if(kind===12&&u.bayPlate){
    // Match the actual ready plate bound to each slot. A stale completion
    // from another street must not replace the current tenant.
    if(u.sideMap.value.image?.width)y=u.bakery.value?2:1;
    if(u.bayMap.value.image?.width)z=u.bayPlate.value
  }else if(kind===11){
    x=u.illumination?2:u.wool?0:1;
    // The second floor of College Library adds two to the hour of the light.
    y=(u.late?.value||0)+(u.letters?2:0);
    z=object.name==='Hearths'?3:material.transparent?1:0
  }else if(kind===28){
    const phases=u.campusSignals.value
    return {kind,extra:[phases.x,phases.z,phases.y,phases.w],transparent:material.transparent}
  }else if(kind===9){
    const paint=u.bodyColor?.value;
    x=paint?.r??paint?.x??paint?.[0]??1;y=paint?.g??paint?.y??paint?.[1]??1;z=paint?.b??paint?.z??paint?.[2]??1
  }else if((kind===0||kind===13)&&(material.isMeshStandardMaterial||material.isMeshBasicMaterial)){
    const map=material.map||material.emissiveMap,basic=material.isMeshBasicMaterial?1:0;
    const emMap=material.emissiveMap?1:0;
    const rx=map?Math.max(1,Math.min(15,Math.round(map.repeat.x))):1;
    const ry=map?Math.max(1,Math.min(15,Math.round(map.repeat.y))):1;
    const wrap=map&&(map.wrapS===RepeatWrapping||map.wrapT===RepeatWrapping||rx>1||ry>1)?1:0;
    const r6=Math.max(0,Math.min(63,Math.round((material.roughness??.5)*63)));
    const m6=Math.max(0,Math.min(63,Math.round((material.metalness??0)*63)));
    x=1|(basic<<1)|(emMap<<2)|(wrap<<3)|(r6<<4)|(m6<<10)|(rx<<16)|(ry<<20);
    const em=material.emissive,ei=material.emissiveIntensity??1;
    if(em&&ei>0){
      const er=em.r*ei,eg=em.g*ei,eb=em.b*ei,peak=Math.max(er,eg,eb);
      if(peak>1e-6){
        const r8=Math.round(er/peak*255),g8=Math.round(eg/peak*255),b8=Math.round(eb/peak*255);
        y=r8|(g8<<8)|(b8<<16);
        z=peak
      }
    }
  }
  return {kind,extra:[x,y,z,kind===11?0:fade],transparent:material.transparent}
}


export const surfaceWGSL=`
@group(1) @binding(0) var repeating:sampler;
@group(1) @binding(1) var clamped:sampler;
@group(1) @binding(2) var colors:texture_2d_array<f32>;
@group(1) @binding(3) var relief:texture_2d_array<f32>;
@group(1) @binding(4) var closeUp:texture_2d_array<f32>;
@group(1) @binding(5) var detailSheet:texture_2d<f32>;

${armoryWGSL}
${pondWGSL}
${indoorWGSL}
${architectureWGSL}
${streetWGSL}
${vehicleWGSL}
${riderWGSL}
${snackWGSL}
${trafficWGSL}
${visitorWGSL}
${contactWGSL}
${buckyWGSL}
${machineWGSL}
${terraceWGSL}
override coverEdges:bool=false;
fn bannerDrape(s:vec2f,panel:f32,t:f32)->f32{
  let loose=sin(3.14159*s.x)*sin(3.14159*s.y);
  let crease=sin(s.x*31.+panel*2.1+s.y*2.4)*.011*(.35+s.y*s.y)
    +sin(s.x*13.+s.y*5.-panel)*.012;
  return crease+loose*(.055*sin(t*.9+panel*1.3+s.y*3.)+.018*sin(t*2.3-s.x*5.+panel));
}
fn bannerPoint(source:vec3f,normal:vec3f,s:vec2f,panel:f32,t:f32)->Arm{
  let size=vec2f(${BANNER_PANEL.width},${(BANNER_PANEL.top-BANNER_PANEL.bottom).toFixed(3)});
  let right=cross(vec3f(0.,1.,0.),normal);
  let d=bannerDrape(s,panel,t);
  let e=.01;
  let across=(bannerDrape(s+vec2f(e,0.),panel,t)-d)/(e*size.x);
  let up=(bannerDrape(s+vec2f(0.,e),panel,t)-d)/(e*size.y);
  return Arm(source+normal*d,normalize(normal-right*across-vec3f(0.,up,0.)));
}
fn deform(p:vec3f,n:vec3f,tile:f32,uv:vec2f,hinge:vec3f)->vec3f {
  let k=select(i32(obj.params.x),surfaceKind,surfaceKind>=0);
  let t=frame.eyeTime.w;
  var point=p;
  if(k==1){
    point.y+=obj.extra.x*hinge.x;
  }else if(k==4||(k==5&&abs(tile-2.)<.5)){
    let delta=frame.eyeTime.xz-p.xz;
    let right=vec2f(delta.y,-delta.x)/max(.001,length(delta));
    point+=vec3f(right.x,0.,right.y)*n.x*(2.*uv.x-1.);
  }else if(k==0||k==12){
    if(tile==21.){
      point.z+=.063*uv.x*sin(t*3.82-10.7*uv.x+1.83*uv.y+p.x*.11);
    }
    if(k==12){point+=.25*obj.extra.x*hinge;}
  }
  return point;
}

fn paletteAt(id:i32,uv:vec2f)->vec4f {
  return textureSample(colors,repeating,uv,clamp(id,0,75));
}
fn campusHash(p:vec2f)->f32 {
  var a=fract(p.xyx*vec3f(.1031,.103,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
// Same two drift scales as the campus climate shader. Anchor the
// pattern to the ground so it stays still while the camera moves.
fn driftNoise(p:vec2f)->f32{
  let a=floor(p);
  let f=smoothstep(vec2f(0.),vec2f(1.),fract(p));
  return mix(mix(campusHash(a),campusHash(a+vec2f(1.,0.)),f.x),
    mix(campusHash(a+vec2f(0.,1.)),campusHash(a+1.),f.x),f.y);
}
fn snowDepth(p:vec3f,exposure:f32)->f32{
  let drift=.62*driftNoise(p.xz*.73)+.38*driftNoise(p.xz*3.9+p.y);
  return smoothstep(0.,.3,frame.weather.y*exposure*1.32-drift);
}
fn seamMask(uv:vec2f,halfGap:vec2f)->f32{
  let d=.5-abs(fract(uv)-.5);
  let footprint=max(fwidth(uv),vec2f(.0001));
  let a=1.-smoothstep(halfGap-footprint*.48,halfGap+footprint*.48,d);
  return max(a.x,a.y)*(1.-smoothstep(.17,.95,max(footprint.x,footprint.y)));
}
fn campusSky(r:vec3f)->vec3f {
  let daylight=mix(vec3f(.71,.79,.89),vec3f(.25,.43,.69),saturate(r.y));
  let deck=mix(daylight,vec3f(.563,.598,.625),frame.climate.x);
  return mix(vec3f(.106,.113,.123),deck,smoothstep(-.08,.2,r.y));
}
// Match the seasonal pigments in climate-shader.js. Keep the original
// variation in brightness across the survey and within each tree.
fn seasonTurf(turf:vec3f)->vec3f{
  let year=frame.foliageYear;
  let value=dot(turf,vec3f(.33,.56,.11));
  let lush=mix(vec3f(.62,1.12,.36),vec3f(.7,1.19,.37),year.z)*value;
  return mix(mix(turf,lush,.62*year.y),vec3f(1.12,1.,.7)*value,.85*year.x);
}
fn seasonCrown(pigment:vec3f)->vec3f{
  let year=frame.foliageYear;
  let green=mix(vec3f(.52,.86,.27),vec3f(.78,1.08,.34),year.z)*dot(pigment,vec3f(.38,.52,.1));
  let twig=vec3f(.46,.41,.37)*(.45+.75*dot(pigment,vec3f(.33,.55,.12)));
  return mix(mix(pigment,green,year.y),twig,year.x);
}
// The terrain material supplies the same 64 KiB growth field as
// grass-field.js in the binding otherwise reserved for room light charts.
fn meadowAt(p:vec2f,h:f32,dist:f32,detail:vec2f)->vec3f{
  let growth=textureSample(roomLight,repeating,mat2x2f(.019078,.011358,-.011358,.019078)*p)-.5;
  let fine=mat2x2f(.147231,-.085612,.085612,.147231)*p+.107*growth.rg;
  let fescue=textureSample(roomLight,repeating,fine)-.5;
  let laid=p+.137*detail+.174*growth.rg+.023*fescue.rg;
  let sod=mat2x2f(.833,.553,-.553,.833)*laid;
  let cut=paletteAt(36,sod/2.27).rgb-vec3f(.322,.379,.1);
  let stem=paletteAt(1,p/2.863).rgb-vec3f(.514,.529,.238);
  var lawn=.671*cut+.43*stem;
  let range=select(24.,50.,frame.lawnInfo.w>1.5);
  if(dist<range){
    let blades=textureSample(closeUp,repeating,sod/1.75,2);
    let rolled=blades.rgb*(.897+.168*blades.a)-vec3f(.426,.493,.241);
    lawn=mix(lawn,rolled*1.117,.829*(1.-smoothstep(11.,range,dist)));
  }
  let stress=dot(growth.rgb,vec3f(.765,.478,.227))+.413*fescue.r+.052*smoothstep(2.,14.,h)-.039;
  let straw=.134*growth.g+.497*fescue.g+.911*fescue.b;
  let faded=.091+.639*smoothstep(-.165,.374,stress)+.27*smoothstep(.013,.29,straw);
  let tone=mix(vec3f(${swatches.turf.join(',')}),vec3f(${swatches.dormant.join(',')}),faded)/255.;
  let across=.9877*p.y-.1564*p.x;
  let nap=sin(across*1.82+.931*growth.r+.057*sin(.186*dot(p,vec2f(.9877,.1564))));
  let stripe=(smoothstep(-.36,.36,nap)-.5)*.031*(1.-.56*faded)*(1.-smoothstep(.31,1.61,fwidth(across)));
  let rough=dot(growth.yzw,vec3f(.018,.069,.082))+dot(fescue,vec4f(.064,.148,.197,.238));
  let grey=dot(lawn,vec3f(.25,.65,.1));
  return max(vec3f(.023),tone+mix(vec3f(grey),lawn,.62)*.87)*(1.+stripe+rough);
}
// Match curb masks from the terrain worker. RGB selects one of eight
// surveyed substrates and alpha encodes building / tree contact shadows.
struct TerrainSample { color:vec3f, rough:f32, pores:f32 }
fn terrainAt(i:Vary,dist:f32)->TerrainSample {
  let p=i.world.xz;
  let mask=textureSample(detailSheet,clamped,i.uv);
  let detail=paletteAt(31,p*.026).rgb-.5;
  var layers=mask.rgb;
  var trail=0.;
  var shoulder=0.;
  // ground.js omits the unpaved Temin path from the ordinary splat.
  // Terrain reuses the indoor sunlight slot for its surveyed shoulders.
  if(textureDimensions(roomSun).x==${trailSide}u){
    let field=textureSampleLevel(roomSun,clamped,((p-obj.extra.yz)*${trailPixels}.+2.)/${trailSide}.,0.).r;
    let offset=(1.-field)*4.46-2.1;
    shoulder=saturate(1.+offset/2.1);
    let patchNoise=paletteAt(31,p*.319+detail.xy*.071).g-.5;
    let crumbs=paletteAt(37,p/.941+detail.yx*.018).b-.53;
    let windrow=.221*sin(.62*p.x-.966*p.y)+.18*sin(.821*p.y+1.492*p.x);
    let brink=offset+windrow*.413+detail.r*.748+patchNoise*.632+crumbs*.368;
    let crossing=1.-smoothstep(.54,.93,mask.r+mask.g*.77)*(1.-mask.b)*smoothstep(-1.07,.85,brink);
    trail=(1.-smoothstep(-.174,.368,brink))*crossing;
    layers=mix(layers,vec3f(0.,0.,1.),trail);
  }
  let m=mix(layers,smoothstep(vec3f(.132),vec3f(.868),layers),.69*(1.-smoothstep(7.,34.,dist)));

  let uv=mat2x2f(.99984,-.018,.018,.99984)*p;
  let joint=seamMask(uv/1.98,vec2f(.004));
  var road=paletteAt(3,p/3.).rgb;
  // Poured carriageway sections from road-surface.js. Paint remains a
  // separate mask, so the road finish cannot cover crossings or lane lines.
  let johnson=p.y>520.&&p.y<563.&&p.x> -579.&&p.x<432.6;
  let university=p.y>390.&&p.y<428.&&p.x> -819.&&p.x<339.1;
  let paved=(p.x>= -495.8&&p.x< -334.6)||(p.x>= -57.&&p.x<76.9)||p.x>=207.;
  if(m.g>.01&&(johnson||(university&&paved))){
    let slab=vec2f(p.x+.02*p.y,p.y-.02*p.x)/vec2f(4.58,3.31);
    let fines=paletteAt(37,uv/2.23).rgb;
    let seam=seamMask(slab,vec2f(.0017,.0022));
    road=mix(road,fines,.77)*vec3f(1.043,1.023,1.)*(.979+.045*campusHash(floor(slab))-.28*seam);
  }
  var lawn=vec3f(0.);
  if(all(m<vec3f(.999))){lawn=seasonTurf(meadowAt(p,i.world.y,dist,detail.yx));}
  var pavement=(paletteAt(37,p/1.94).rgb+vec3f(-.061,-.034,.009))*(1.-.24*joint);
  var gravel=paletteAt(5,p/2.489).rgb;
  if(trail>.01){
    let nearby=1.-smoothstep(11.,24.,dist);
    let grain=mat2x2f(.971,.239,-.239,.971)*p/1.848+detail.rg*.052;
    let hit=textureSample(closeUp,repeating,grain,6);
    let rolled=mix(gravel,hit.rgb*(.897+.168*hit.a),.884*nearby);
    let stone=mix(rolled,paletteAt(37,p/1.94).rgb,.46-.362*nearby)*vec3f(.96,.998,1.03);
    let mottling=paletteAt(31,p*.329+detail.yz*.056).x-.5;
    let track=1.-smoothstep(.031,.169,abs(shoulder-.295));
    gravel=mix(gravel,stone*vec3f(1.223,1.147,1.026)*(1.061-.077*shoulder+.225*mottling+.048*track),trail);
  }
  let brick=paletteAt(4,uv/1.8).rgb;
  let forest=paletteAt(38,p/1.75).rgb;
  var pores=0.;
  if(dist<38.&&m.r>0.&&m.b<.4){
    let slab=textureSample(closeUp,repeating,p/1.86,5);
    let worn=slab.rgb*(1.-.24*joint);
    pores=(slab.a-.612)*m.r*(1.-m.g)*(1.-m.b)*(1.-smoothstep(3.5,11.,dist));
    pavement=mix(pavement,worn,(1.-smoothstep(10.,38.,dist))*.33);
  }
  let hard=mix(mix(lawn,pavement,m.r),mix(road,vec3f(.928,.902,.83),m.r),m.g);
  let dirt=mix(mix(gravel,brick,m.r),mix(forest,vec3f(.98,.69,.23),m.r),m.g);
  var tint=mix(hard,dirt,m.b);
  let bed=(1.-m.r)*(1.-m.g)*(1.-m.b);
  let piles=saturate((1.-mask.a)*4.1+detail.z*.72+.061)*.48*bed*(1.-smoothstep(10.,26.,dist))*(1.-frame.foliageYear.w);
  if(piles>.032){
    let uvFall=mat2x2f(.489,-.872,.872,.489)*p/1.534+detail.gb*.075;
    let fall=textureSample(closeUp,repeating,uvFall,7);
    tint=mix(tint,fall.rgb*(.619+fall.a*.634),piles*clamp(1.+(fall.a-.612)*1.89,.28,1.843));
  }
  // The same splat weights drive snow retention. Cleared, worn
  // pavement remains darker than turf, especially along brick joints.
  let cover=frame.weather.y;
  if(cover>0.){
    let cleared=max(max(m.r,m.g),trail*.62);
    let exposure=1.-cleared*select(.79,.52,frame.climate.z>.5);
    let frost=vec3f(.902,.921,.951)*(.96+.04*tint.g);
    tint=mix(tint*(1.-.12*cover),frost,snowDepth(i.world,exposure));
  }
  return TerrainSample(tint*(1.+.17*detail.y)*(.56+.44*mask.a),mix(.86,.67,m.r)-.189*pores,pores);
}

${windowWGSL}
fn shopInterior(entry:vec2f,rear:vec2f,slope:vec2f,style:i32,lake:bool)->vec3f{
  // The lakefront has wider display cases than the street cafes.
  // Keep all lights, joinery and display glazing on the room planes.
  let pitch=select(.89,1.53,lake);
  let bay=abs(fract(rear.x/pitch+.5)-.5);
  let menu=1.-smoothstep(.39,.43,max(bay,abs(rear.y-2.17)));
  let line=smoothstep(.28,.46,abs(fract(rear.y*9.)-.5))*(1.-smoothstep(.23,.32,bay));
  let boardLight=.79+.24*smoothstep(1.58,2.85,rear.y);
  let wallTone=select(vec3f(.51,.453,.38),vec3f(.395,.332,.267),style==11);
  let row=abs(fract(rear.x/select(5.34,pitch*4.,lake)+.5)-.5);
  let panel=mix(vec3f(.221,.229,.211),vec3f(.14,.118,.09)+line*.39,smoothstep(.195,.209,row));
  var room=mix(wallTone,panel,menu)*boardLight;
  if(lake){
    let rim=1.-smoothstep(.405,.433,max(bay,abs(rear.y-2.17)));
    let screen=mix(vec3f(.146,.224,.27),vec3f(.394,.461,.476),smoothstep(1.77,2.59,rear.y));
    let display=mix(screen,panel,smoothstep(.168,.196,row));
    room=mix(vec3f(.581,.54,.473)*boardLight,vec3f(.186,.142,.108),rim);
    room=mix(room,display,menu);
  }
  let downlight=.13*exp(-2.4*length(vec2f(row*3.1,rear.y-2.97)));
  room+=vec3f(1.,.831,.621)*downlight;
  let slab=(entry.y-3.58)/min(-.001,slope.y);
  if(rear.y>3.58){
    let tiles=vec2f((entry.x-slab*slope.x)/1.38,slab/1.22);
    let slat=seamMask(tiles,vec2f(.026));
    room=vec3f(.68,.631,.541)*(1.-.32*slat);
    let strip=1.-smoothstep(.04,.08,abs(fract(tiles.y)-.62));
    room+=select(.24,-.089,lake)*strip;
    if(lake){room*=vec3f(.881,.925,1.)*(1.-.27*slat);}
  }
  let counter=entry-2.96*slope;
  if(counter.y<1.11){
    let edge=seamMask(counter*vec2f(select(4.,1.31,lake),.02),vec2f(.016,.001));
    let wood=paletteAt(44,counter.yx/vec2f(1.41,.73)).g;
    room=vec3f(.58,.48,.331)*(.66-.33*edge+.23*wood+.39*smoothstep(.92,1.08,counter.y));
  }
  if(style==11){
    let machine=entry-3.24*slope;
    let front=abs(fract(machine.x/4.41+.5)-.5)*4.41;
    if(machine.y>1.103&&machine.y<1.525&&front<.56){
      room=vec3f(.157,.108,.071)+vec3f(.36,.204,.081)*smoothstep(1.18,1.53,machine.y);
      if(abs(machine.y-1.386)<.046){room+=vec3f(.137,.109,.077);}
    }
  }
  if(lake&&counter.y>.97&&counter.y<1.25){
    let glass=vec3f(.443,.503,.535)+.073*smoothstep(1.12,1.23,counter.y);
    room=mix(glass,vec3f(.214,.166,.127),seamMask(counter*vec2f(.83,3.23),vec2f(.013,.055)));
  }
  return room;
}

fn paneFraction(id:i32,uv:vec2f)->f32{
  if(id== -1){return 1.;}
  let edge=abs(fract(uv+.5)-.5);
  let px=clamp(fwidth(uv),vec2f(.0003),vec2f(.28));
  let size=select(select(.025,.032,id== -13),.048,id== -15);
  let bars=smoothstep(max(vec2f(0.),vec2f(size)-.44*px),vec2f(size)+.44*px,edge);
  var amount=bars.x*bars.y;
  if(id== -26){
    let diag=abs(fract(vec2f(uv.x+uv.y,uv.x-uv.y)+.5)-.5);
    amount*=smoothstep(.007,.034+max(px.x,px.y)*.56,min(diag.x,diag.y));
  }
  return amount;
}
fn paneSpecular(cosine:f32,seed:f32)->f32{
  return mix(.115+.041*seed,.793,pow(max(0.,1.-max(.16,cosine)),4.));
}
fn glassColor(i:Vary,n:vec3f,view:vec3f)->vec3f {
  // Keep the room on a common wall grid when moving across mullions.
  let horizontal=vec3f(n.z,0.,-n.x);
  let eye=vec2f(dot(view,horizontal),view.y);
  let d=max(.16,abs(dot(view,n)));
  let coord=vec2f(dot(horizontal,i.world),i.world.y);
  let style=select(0,i32(max(0.,-floor((i.uv.x+.01)/${roomStride}.))),i.tile<0.);
  let slope=eye/d;
  let plane=(coord-2.91*slope)/vec2f(4.73,3.24);
  let cell=fract(plane);
  let repeated=i.tile>=100.||(i.tile<= -51.&&i.tile>= -53.);
  let bay=select(floor(coord/vec2f(4.73,3.24)),floor(i.uv)+floor(n.xz*73.+.5),repeated);
  let registered=i.local.z>.01;
  let lit=select(campusHash(bay),round(i.local.x*255.)/255.,registered);
  let range=distance(frame.eyeTime.xyz,i.world);
  let id=i32(round(i.tile));
  let tenant=i32(round((i.tile-round(i.tile))*16.));
  let surveyed=style==1||(style>=11&&style<=14);
  let shop=surveyed||((id== -1||id== -14)&&tenant!=0);
  // Sills, fabric shades and the reveal follow the building, with a
  // separate depth plane for the furniture. Avoid the repeating barcode
  // pattern formerly shared by libraries, lecture rooms and doorways.
  let aaPane=clamp(.0017*range,.003,.064);
  let flavor=campusHash(bay+vec2f(17.,22.));
  let wall=mix(vec3f(.443,.417,.374),vec3f(.34,.379,.39),flavor);
  let shade=.55+.32*smoothstep(.0,.73,cell.y);
  var room=wall*shade;
  let strip=(1.-smoothstep(.023,.034+aaPane,abs(cell.y-.91)))*(1.-smoothstep(.28,.32,abs(cell.x-.5)));
  room+=vec3f(.872,.773,.611)*strip*.412;
  if(style==4||style==5||style==3){
    let stacks=abs(fract(plane*vec2f(4.,8.))-.5);
    let shelves=step(.24,cell.x)*step(.142,cell.y)*step(cell.y,.716);
    let timber=vec3f(.267,.182,.11);
    let books=vec3f(.136,.131,.117)+.163*campusHash(floor(plane*vec2f(67.,8.)));
    let shelf=smoothstep(.411-aaPane,.47,max(stacks.y,stacks.x));
    room=mix(room,mix(books,timber,shelf),shelves*(1.-smoothstep(.022,.055,aaPane)));
  }else if(style==2||style==9){
    let pier=1.-smoothstep(.041,.093,abs(cell.x-.5));
    room=mix(room,vec3f(.156,.112,.088),max(pier,step(.775,cell.y)));
  }else{
    let work=fract((coord-1.66*slope)/vec2f(4.73,3.24));
    let desktop=1.-smoothstep(.015,.021+aaPane,abs(work.y-.26));
    let bureau=(1.-smoothstep(.29,.32,abs(work.x-.48)))*desktop;
    let box=max(abs(work.x-.38)-.097,abs(work.y-.361)-.067);
    let equipment=(1.-smoothstep(-aaPane,aaPane,box))*step(.34,lit);
    room=mix(room,vec3f(.29,.204,.139),bureau);
    room=mix(room,mix(vec3f(.089,.107,.121),vec3f(.189,.27,.315),flavor),equipment);
    if(style==7){room*=vec3f(1.1,1.06,.94);}
    if(style==8){room*=vec3f(1.19,1.,.82);}
    if(style==6||style==10){room=mix(room,vec3f(.139,.22,.19),.71*step(.38,cell.y)*step(cell.y,.74));}
  }

  if(surveyed){
    let plate=max(0,style-10);
    let origin=programs[plate];
    let entry=vec2f(dot(i.world.xz-origin.xy,horizontal.xz),coord.y-origin.z);
    if(textureDimensions(roomFabric,0).y>1u){
      room=furnishedBay(f32(plate),entry,slope,range);
    }else{
      let rear=entry-4.65*slope;
      let aa=min(.084,.002*range+.006);
      // Cross-fade two fixed layouts. Interpolating bay pitch would slide
      // all the cabinets sideways while approaching the lakeside windows.
      let blend=select(0.,1.-smoothstep(32.,62.,range),style==1);
      if(blend<1.){room=shopInterior(entry,rear,slope,style,false);}
      if(blend>0.){
        let display=shopInterior(entry,rear,slope,style,true);
        room=mix(room,display,blend);
      }
      let frontPlane=entry-1.42*slope;
      let leg=abs(fract(frontPlane.x/1.326+.25)-.5);
      if(frontPlane.y<.818&&leg<.375){
        if(frontPlane.y>.733){room=vec3f(.527,.383,.243);}
        else if(leg<.032||abs(leg-.335)<.021){room=vec3f(.114,.09,.086);}
      }
      let fixture=entry-2.12*slope;
      let cable=abs(fract(fixture.x/2.23+.5)-.5)*2.23;
      if(fixture.y>2.71&&cable<.013){room*=.29;}
      let bulb=length(vec2f(cable,fixture.y-2.71));
      let pendant=1.-smoothstep(.093-aa,.093+aa,bulb);
      room+=vec3f(.353,.298,.166)*exp(-bulb*4.83);
      room+=vec3f(1.,.94,.77)*pendant;
    }
  }
  // A surveyed counter takes precedence over a generic room. The latter
  // remains visible during streaming, on decode failure and at distance.
  if(range<49.&&(id== -1||id== -14)&&(tenant!=0||obj.extra.z==3.)){
    room=storefront(room,i.world,n,view,tenant,range);
  }
  if((id== -13||id>=100)&&registered&&lit>=.433){
    let pane=.5-.5*i.local.y/i.local.z;
    let amount=fract(lit*9.173);
    let drop=.124+.789*amount*amount;
    let span=clamp(.56*fwidth(pane),.0013,.096);
    let blind=1.-smoothstep(drop-span,drop+span,pane+slope.y*(.109+.045*lit)/max(.48,i.local.z));
    let cloth=mix(vec3f(.334,.357,.369),vec3f(.592,.562,.496),fract(lit*16.831));
    room=mix(room,cloth,.96*blind);
  }else if(repeated&&!registered){
    let q=fract(i.uv);
    let w=max(.001,fwidth(i.uv.y));
    let resolved=1.-smoothstep(.11,.49,w);
    let drop=.535+.55*flavor;
    let cloth=vec3f(.404,.391,.343)*(.84+.16*lit);
    room=mix(room,cloth,.78*smoothstep(drop-w,drop+w,q.y)*resolved);
    room*=1.-.26*resolved*smoothstep(.62,.81,q.y);
    room=mix(mix(vec3f(.249,.218,.173),vec3f(.169,.214,.257),lit),room,resolved);
  }
  let reflected=campusSky(reflect(-view,n));
  let r=paneSpecular(d,lit);
  let indoor=room*select(.81,.94,shop);
  // Use the exact quantized pane seed and onset used by ClusterLight.
  let onset=select(.18+.57*fract(17.37*lit),.09,shop);
  let occupancy=step(.34,fract(lit*7.31));
  let gain=select(.76*occupancy,1.06,shop)*smoothstep(onset,onset+.19,frame.climate.w);
  let lamp=room*vec3f(1.19,1.07,.88)*(.074+gain);
  let inside=mix(indoor*indoor,lamp*lamp,frame.climate.w);
  let outside=reflected*reflected*mix(1.,.21*.21,frame.climate.w);
  return sqrt(mix(inside,outside,r));
}
fn stoneAt(wall:i32,point:vec2f,base:vec3f)->vec3f {
  let brick=wall==7||wall== -31||wall== -33||wall== -34||wall== -41;
  let armory=wall== -33||wall== -34||wall== -41;
  let size=select(vec2f(.93,.427),vec2f(.211,.0758),brick);
  let st=point/size;
  let blocks=vec2f(st.x+.5*(floor(st.y)-2.*floor(.5*st.y)),st.y);
  let joint=seamMask(blocks,select(.006,.0041,brick)/size);
  let grit=paletteAt(37,point/1.32).rgb-vec3f(.697,.660,.583);
  let age=paletteAt(31,point*.143).g-.5;
  let variation=campusHash(floor(blocks))-.5;
  // BUFF_BRICK already carries its firing colour in the vertex tint.
  let color=select(select(vec3f(.741,.714,.651),vec3f(.62,.376,.286),brick),
                   vec3f(.974),wall== -31);
  let oxide=vec3f(.539,.36,.295);
  let firing=paletteAt(7,point*vec2f(.217,.357)).rgb-vec3f(.624,.337,.251);
  let unlit=select(color,oxide,armory)*base+grit*.25+age*.09+select(vec3f(0.),firing*.28,brick);
  let seam=select(unlit*.62,vec3f(.672,.549,.468),brick);
  let resolution=1.-smoothstep(.22,1.21,fwidth(st.y));
  return mix(unlit*(1.+.13*variation*resolution),seam,.69*joint);
}
// The relief array slot is rebound per plant family. Use identical
// layers in both passes so foliage casts the visible leaf silhouette.
fn shootMask(tile:f32,uv:vec2f)->f32{
  if(tile>60.5&&tile<69.5&&fract(tile*4.+.0625)>.3125){
    return .07+.93*textureSample(relief,clamped,uv,i32(floor(tile+.5))-61).a;
  }
  return 1.;
}
fn gardenLeaf(tile:f32,uv:vec2f)->vec4f{
  let id=i32(floor(tile+.5));
  if(id==72||id==73){
    let floret=textureSample(relief,clamped,uv,i32(round((tile-f32(id))*16.)));
    return floret*select(1.,1.-smoothstep(.384,.501,length(uv-.5)),id==73);
  }
  if(id<40){return vec4f(1.);}
  return paletteAt(id,uv);
}
fn foliageColor(i:Vary,k:i32,id:i32)->vec4f{
  // Tile 35.25 is a tapered triangle, not a textured bough card.
  // Use screen coverage for the 18–32 m fade on the single-sample target.
  if(k==3&&i.tile>35.15&&i.tile<35.4){
    let fade=1.-smoothstep(18.,32.,distance(i.world,frame.eyeTime.xyz));
    let green=mix(vec3f(.18,.29,.12),vec3f(.34,.50,.18),i.uv.y);
    return select(vec4f(0.),vec4f(green,1.),campusHash(floor(i.pos.xy))<fade);
  }
  if(k==2){
    if(i.tile<.5){return vec4f(1.);}
    let blade=vec2f(i.uv.x,(.054+.887*i.uv.y+4.-i.tile)*.25);
    return textureSample(detailSheet,clamped,blade);
  }
  if(k==4){
    let dir=frame.eyeTime.xz-i.local.xz;
    let turn=atan2(dir.x,dir.y)*1.27323954+8.;
    let species=round(i.normal.y);
    let row=floor(.5*species);
    let a=8.*(species-2.*row);
    let sub=clamp(i.uv,vec2f(.009,.005),vec2f(.991,.995));
    let cell=vec2f(a+floor(turn%8.),7.-row);
    let uv=(cell+sub)*vec2f(.0625,.125);
    return textureSample(detailSheet,clamped,uv);
  }
  if(k==20){return textureSample(relief,repeating,i.uv,id*2);}
  if(k==21){return gardenLeaf(i.tile,i.uv);}
  if(k==5||id==30||id==31){
    let cell=select(floor(i.uv.x*4.),i.normal.y,k==5);
    let st=select(vec2f(fract(i.uv.x*4.),i.uv.y),i.uv,k==5);
    let uv=.5*(vec2f(cell%2.,1.-floor(cell*.5))+st);
    let leaf=textureSample(detailSheet,clamped,uv);
    return vec4f(leaf.rgb*leaf.a,leaf.a);
  }
  if(id<1){return vec4f(1.);}
  let d=distance(i.world,frame.eyeTime.xyz)/frame.lawnInfo.z;
  return paletteAt(id,i.uv)*mix(shootMask(i.tile,i.uv),1.,smoothstep(33.,78.,d));
}
fn castsShadow(uv:vec2f,tile:f32)->bool{
  let k=i32(obj.params.x);
  // Keep the resting shape in cached cascades, independent of camera fade.
  if(k==3&&tile>35.15&&tile<35.4){return true;}
  let id=i32(floor(tile+.5));
  if(k==3&&tile>47.5&&tile<69.5&&frame.foliageYear.x>.5){return false;}
  if(k==4){return textureSample(detailSheet,clamped,uv).a>=.316;}
  if(k==20){return textureSample(relief,repeating,uv,id*2).a>=.43;}
  if(k==21){return gardenLeaf(tile,uv).a>=.409;}
  if(k==22){
    if(id==33||id==34||id==41){return paletteAt(id,uv).a>=.4;}
    return id!= -12;
  }
  if(k==24){return enamelMask(tile,uv)>.5;}
  return paletteAt(id,uv).a*shootMask(tile,uv)>=select(.48,.31,tile>60.);
}
fn microNormal(i:Vary,n:vec3f,uv:vec2f,layer:i32,amount:f32)->vec4f {
  let info=textureSample(relief,repeating,uv,clamp(layer,0,23));
  let dx=dpdx(i.world);
  let dy=dpdy(i.world);
  let a=cross(dy,n);
  let b=cross(n,dx);
  let s=dpdx(uv);let t=dpdy(uv);
  let tangent=a*s.x+b*t.x;
  let bitangent=a*s.y+b*t.y;
  let unit=sign(dot(a,dx))*inverseSqrt(max(1e-14,max(dot(tangent,tangent),dot(bitangent,bitangent))));
  let tilt=amount*(2.*info.xy-1.);
  return vec4f(normalize(n+unit*(tilt.x*tangent+tilt.y*bitangent)),clamp(info.z,.25,.94));
}
// Match RoadShadows' swept hull in vehicle space. XY are slopes of
// the light ray over the road plane, Z is the roof height, W is LOD fade.
fn sweptHull(p:vec2f,a:vec2f,b:vec2f,ext:vec2f,r:f32)->f32{
  let line=(b-a)*.5;
  let q=p-(a+b)*.5;
  let perp=vec2f(line.y,-line.x)/max(.0001,length(line));
  let d=abs(q)-abs(line)-ext;
  let edge=abs(dot(q,perp))-dot(abs(perp),ext-r)-r;
  return max(max(d.x,d.y),edge);
}
fn vehicleShade(i:Vary)->vec4f{
  let info=i.tint;
  let coach=info.z>2.;
  let ray=info.xy;
  let size=select(vec2f(.902,2.157),vec2f(1.256,5.976),coach);
  var body=sweptHull(i.uv,.211*ray,select(.853,3.076,coach)*ray,size,.161);
  if(!coach){
    body=min(body,sweptHull(i.uv+vec2f(0.,.371),.792*ray,info.z*ray,vec2f(.738,1.18),.194));
  }
  let p=abs(i.uv);
  let dp=p-select(vec2f(.806,1.35),vec2f(1.054,3.12),coach);
  let rubber=length(dp/select(vec2f(.184,.227),vec2f(.261,.334),coach));
  let tire=1.-smoothstep(.452,1.124,rubber);
  let core=length(max(p-size+vec2f(.307,.441),vec2f(0.)));
  let ambient=.594*(1.-smoothstep(.115,.672,core));
  var direct=0.;
  if(body<.069){
    let daylight=visibility(i.world,vec3f(0.,1.,0.));
    direct=.504*(.096+.904*daylight)*(1.-smoothstep(-.057,.069,body));
  }
  let coverage=(1.-(1.-ambient)*(1.-direct)*(1.-.754*tire))*i.tile;
  // The campus framebuffer blends in linear space.
  return vec4f(vec3f(.001,.001,.0016),coverage*(2.-coverage));
}
fn wellFill(d:f32,px:f32)->f32{
  return 1.-smoothstep(-px,px,d);
}
fn fuguLit(point:vec3f,n:vec3f,view:vec3f,albedo:vec3f,rough:f32,metal:f32)->vec3f{
  let c=${Math.cos(fuguAngle).toFixed(8)};
  let s=${Math.sin(fuguAngle).toFixed(8)};
  let d=point-vec3f(${fuguOrigin.x},${fuguFloor},${fuguOrigin.z});
  let p=vec3f(d.x*c+d.z*s,d.y,d.z*c-d.x*s);
  let ln=vec3f(n.x*c+n.z*s,n.y,n.z*c-n.x*s);
  let lv=vec3f(view.x*c+view.z*s,view.y,view.z*c-view.x*s);
  let diff=albedo*(1.-metal);
  // Warm AmbientLight(0xffe0c4, 0.72) + HemisphereLight(0xffd2a4, 0x3b261d, 0.58)
  let amb=vec3f(.72,.536,.397);
  let hemi=mix(vec3f(.025,.012,.007),vec3f(.58,.374,.215),.5*ln.y+.5);
  var lit=diff*(amb+hemi)*.31831;
  let r=max(.08,rough);
  let a2=r*r*r*r;
  let nv=max(.001,saturate(dot(ln,lv)));
  let f0=mix(vec3f(.04),albedo,metal);
  let pos=array<vec4f,6>(
    vec4f(.1,2.5,3.2,11.),vec4f(-1.4,2.35,7.2,11.),vec4f(1.8,2.45,7.6,9.),
    vec4f(-1.,2.35,12.6,11.),vec4f(0.,2.25,18.6,10.),vec4f(0.,1.55,19.6,6.5)
  );
  let col=array<vec3f,6>(
    vec3f(4.5,1.76,.48),vec3f(5.2,1.36,.28),vec3f(4.2,2.71,1.28),
    vec3f(5.2,1.28,.24),vec3f(4.4,3.28,1.96),vec3f(.19,1.52,2.16)
  );
  for(var idx=0;idx<6;idx++){
    let toL=pos[idx].xyz-p;
    let dist=length(toL);
    let range=pos[idx].w;
    if(dist>=range){continue;}
    let l=toL/max(.001,dist);
    let nl=saturate(dot(ln,l));
    if(nl<=0.){continue;}
    let ratio=dist/range;
    let fade=saturate(1.-ratio*ratio*ratio*ratio);
    let atten=fade*fade/pow(max(dist,.25),1.5);
    let irr=col[idx]*atten*nl;
    let h=normalize(lv+l);
    let nh=saturate(dot(ln,h));
    let denom=nh*nh*(a2-1.)+1.;
    let spec=a2/(3.14159*denom*denom);
    let fres=f0+(1.-f0)*pow(1.-saturate(dot(h,lv)),5.);
    lit+=diff*irr*.31831+min(vec3f(3.),spec*fres*irr/(.26+3.5*max(nl,nv)));
  }
  let refl=reflect(-lv,ln);
  let env=mix(vec3f(.07,.04,.025),vec3f(.34,.21,.12),smoothstep(-.3,.8,refl.y));
  let fresEnv=f0+(1.-f0)*pow(1.-nv,4.)*(1.-.65*r);
  lit+=env*fresEnv*(metal*.75+(1.-r)*.28);
  return lit;
}
override surfaceKind:i32 = -1;
fn grilleMask(id:i32,uv:vec2f)->f32{
  let x=abs(uv.x);
  let y=uv.y;
  let grille=select(0.,1.-smoothstep(.003,.011,max(abs(y-.614)-.091,x-.366-(y-.594)*.683)),id== -9);
  let inlet=1.-smoothstep(.002,.01,max(abs(y-.348)-.073,x-.513+(y-.387)*.332));
  return max(max(grille,inlet),1.-smoothstep(.246,.273,y));
}
fn vehicleGlass(id:i32)->bool{
  return id== -1||id== -8||id== -13||id== -19;
}
fn vehiclePaint(id:i32)->bool{
  return id== -2||id== -9||id== -10||id== -12;
}
fn windowGlass(id:i32)->bool{
  return id== -1||id== -13||id== -14||id== -26;
}
// A whole building can share one material. Collapse non-reflective faces
// before rasterization, using only the tile code shared by all three corners.
@vertex fn rayReceiverVertex(v:Vertex)->Vary{
  let k=i32(obj.params.x);
  let id=i32(floor(v.coat.w+.5));
  let pane=windowGlass(id)||id>=100||(id>=16&&id<=19);
  if(((k==12||k==0)&&pane)||(k==24&&v.coat.w<47.5)||
     (k==9&&(vehicleGlass(id)||vehiclePaint(id)))||(k==7&&(id==1||id==3||id==18))){
    return sceneVertex(v);
  }
  var absent:Vary;
  absent.pos=vec4f(2.,2.,2.,1.);
  return absent;
}

// Reflective pixels only. Store the facing normal and the fraction of the
// surface response due to reflection. The depth attachment locates the
// ray origin. The kayak has its own projection and uses rider-local axes.
@fragment fn rayReceiver(i:Vary)->@location(0) vec4f{
  let k=i32(obj.params.x);
  let id=i32(floor(i.tile+.5));
  let eye=select(frame.eyeTime.xyz,vec3f(0.),k==7);
  let dist=distance(eye,i.world);
  let view=(eye-i.world)/max(.0001,dist);
  let n=faceForward(normalize(i.normal),-view,i.normal);
  let grazing=1.-saturate(dot(view,n));
  var weight=0.;
  if(k==12||k==0){
    if(dist>48.){discard;}
    var glass=0.;
    if(windowGlass(id)){
      glass=paneFraction(id,i.uv);
    }else if(id>=100||(id>=16&&id<=19)){
      glass=aperture(select(id-16,(id-100)%4,id>=100),i.uv).a;
    }
    let seed=select(.5,round(i.local.x*255.)/255.,i.local.z>.01);
    weight=glass*paneSpecular(1.-grazing,seed);
  }else if(k==24){
    if(dist>14.||i.tile>47.5||enamelMask(i.tile,i.uv)<.5){discard;}
    weight=.819*(.037+.211*pow(grazing,4.))*(1.-smoothstep(6.,14.,dist));
  }else if(k==9){
    let edge=pow(grazing,3.);
    if(vehicleGlass(id)){
      weight=(.46+.49*edge)*(1.-.85*trafficSeal(id,i.uv));
      weight*=mix(select(.58,.68,id== -19),1.,edge);
    }else if(vehiclePaint(id)){
      weight=.135+.448*edge;
      if(id== -9||id== -10){weight*=1.-.91*grilleMask(id,i.uv);}
    }
    weight*=1.-smoothstep(12.,20.,dist);
  }else if(k==7){
    if(id==1){weight=.90*.84;}
    if(id==3||id==18){weight=(.094+.41*pow(grazing,4.))*select(.82,.76,id==18);}
  }
  if(weight<.009){discard;}
  return vec4f(n,weight);
}
fn surface(i:Vary,front:bool)->vec4f {
  let k=select(i32(obj.params.x),surfaceKind,surfaceKind>=0);
  let id=i32(floor(i.tile+.5));
  let point=i.world;
  let delta=select(frame.eyeTime.xyz-point,-point,frame.counts.w==2.&&!(k==8&&obj.extra.w>.5));
  let dist=max(.0001,length(delta));
  if(k==65){return wispFinish(i);}
  if(k==63){return bikeContact(i);}
  if(k==60||k==61){return visitorContact(i,k==61);}
  if(k==67){return buckyShadow(i);}
  if(k==30){
    // fieldWire uses a transparent ribbon for iron bars, nets and chain link.
    // Average the wire coverage as its period shrinks below one pixel.
    var grid=vec2f(i.uv.x+i.uv.y,i.uv.x-i.uv.y)*12.5;
    var radius=vec2f(.028);
    var fade=1.-smoothstep(18.,47.,dist);
    if(id<0){
      grid=vec2f(i.uv.x*7.,0.);
      radius=vec2f(.092,0.);
      fade=1.-smoothstep(32.,76.,dist);
    }else if(id>0){
      grid=i.uv*f32(id);
      radius=vec2f(select(.023,.034,id>15));
      fade=1.-smoothstep(29.,65.,dist);
    }
    let width=max(fwidth(grid),vec2f(.001));
    let edge=abs(fract(grid+.5)-.5);
    let line=clamp(.5+(radius-edge)/width,vec2f(0.),min(vec2f(1.),2.*radius/width));
    let coverage=mix(line,2.*radius,smoothstep(vec2f(.48),vec2f(1.),width));
    return vec4f(.115,.142,.151,(1.-(1.-coverage.x)*(1.-coverage.y))*fade);
  }
  let view=delta/dist;
  var n=normalize(i.normal);
  if(dot(n,view)<0.){n=-n;}
  let geomN=n;
  if(k==64){return snackFinish(i,id,n,view,front);}
  if(k==68){return roomSnackFinish(i,n,view);}
  if(k==62){return machineFinish(i,id,n,view);}
  let sunDir=frame.dir.xyz;
  let cloud=frame.climate.x;
  let rain=frame.weather.x;
  let snow=frame.weather.y;
  let night=frame.climate.w;
  let day=1.-night;
  let time=frame.eyeTime.w;
  // Match skyModel at y=0 and weatherTint. The distant shore approaches
  // this value even when rain or snow completely obscures its material.
  let clearAir=mix(vec3f(.75,.83,.91),vec3f(.104,.153,.248),night);
  let deckAir=sqrt((vec3f(.4,.455,.53)+vec3f(.185*frame.climate.z-.184*frame.climate.y+.078))*
    mix(vec3f(1.),vec3f(.02,.042,.099),night));
  let grayAir=dot(deckAir,vec3f(.299,.587,.114))*.87;
  let airDusk=saturate((1.-frame.light.b)/.55);
  let stormAir=mix(deckAir,vec3f(grayAir),.53*cloud)*mix(vec3f(1.),vec3f(1.04,.81,.65),airDusk);
  let skyTint=mix(clearAir,stormAir,smoothstep(.25,.95,cloud));
  let blade=k==2||k==3||k==4||k==20||k==21||(k==5&&id==2);
  let cockpit=k==7;
  let wallId=select(id,(id-100)/4,id>=100);
  var color=i.tint*obj.base.rgb;
  var opacity=obj.base.a;
  var rough=.81;
  var metal=0.;
  var window=0.;
  var glow=vec3f(0.);
  var map=-1;
  var buckySheen=vec2f(0.);
  var uv=i.uv;
  if(k==0||k==13){
    let stdFlags=u32(max(0.,obj.extra.x));
    if((stdFlags&1u)!=0u){
      let isBasic=(stdFlags&2u)!=0u;
      let hasEmMap=(stdFlags&4u)!=0u;
      let wrapRepeat=(stdFlags&8u)!=0u;
      rough=f32((stdFlags>>4u)&63u)/63.;
      metal=f32((stdFlags>>10u)&63u)/63.;
      let rep=vec2f(f32(max(1u,(stdFlags>>16u)&15u)),f32(max(1u,(stdFlags>>20u)&15u)));
      var texLin=vec3f(1.);
      if(k==13){
        let stUv=uv*rep;
        var texel:vec4f;
        if(wrapRepeat){texel=textureSample(detailSheet,repeating,stUv);}
        else{texel=textureSample(detailSheet,clamped,stUv);}
        texLin=texel.rgb*texel.rgb;
      }
      // Three.js MeshStandardMaterial / MeshBasicMaterial color & emissive are already linear.
      let albedo=obj.base.rgb*i.tint*texLin;
      let eBits=u32(max(0.,obj.extra.y));
      let emColor=vec3f(f32(eBits&255u),f32((eBits>>8u)&255u),f32((eBits>>16u)&255u))*(obj.extra.z/255.);
      let emissive=emColor*select(vec3f(1.),texLin,hasEmMap);
      if(frame.counts.w==1.){
        if(isBasic){return vec4f(max(albedo+emissive,vec3f(0.)),opacity);}
        let roomLit=fuguLit(point,n,view,albedo,rough,metal);
        return vec4f(max(roomLit+emissive,vec3f(0.)),opacity);
      }
      if(isBasic){
        let basicLit=albedo*mix(vec3f(1.),vec3f(.25,.32,.45),night)+emissive;
        let weatherHaze=frame.weather.z;
        let haze=1.-exp(-max(0.,dist-7.)*(.00114+weatherHaze));
        let stdFog=mix(sqrt(max(basicLit,vec3f(0.))),skyTint,haze);
        return vec4f(stdFog*stdFog,opacity);
      }
      var shStd=1.;
      if(frame.sun.w>0.){shStd=visibility(point,n);}
      let towards=dot(n,sunDir);
      let key=keyRadiance()*vec3f(1.083,.962,.834)*shStd;
      let overcast=mix(vec3f(1.),vec3f(1.46,1.51,1.56),cloud);
      let fill=mix(vec3f(.277,.317,.388)*overcast,vec3f(.009,.017,.043),night)*(.72+.33*saturate(n.y)+.11*towards);
      var litStd=albedo*(1.-metal)*(fill*indirect(point,n)+key*pow(saturate(towards),.74)+localLights(point,n));
      let nv=saturate(dot(n,view));
      let nl=saturate(towards);
      let halfway=normalize(view+sunDir);
      let nh=saturate(dot(n,halfway));
      let r=max(.04,rough);
      let a2=r*r*r*r;
      let denom=nh*nh*(a2-1.)+1.;
      let lobe=a2/(3.14159*denom*denom);
      let f0=mix(vec3f(.04),albedo,metal);
      let fres=f0+(1.-f0)*pow(1.-saturate(dot(halfway,view)),5.);
      let spec=min(vec3f(5.),key*lobe*fres*nl/(.26+3.5*max(nl,nv)));
      let reflection=campusSky(reflect(-view,n));
      let env=reflection*reflection*(day+.067);
      let gloss=1.-smoothstep(.05,.25,rough);
      let grazing=pow(1.-nv,4.);
      litStd+=env*(metal*.64*(.26+.74*fres)+(.14+.76*grazing)*gloss)+spec;
      if(opacity<.9){opacity=mix(opacity,min(.88,opacity+.54),grazing*gloss);}
      let weatherHaze=frame.weather.z;
      let haze=1.-exp(-max(0.,dist-7.)*(.00114+weatherHaze));
      let stdFog=mix(sqrt(max(litStd+emissive,vec3f(0.))),skyTint,haze);
      return vec4f(stdFog*stdFog,opacity);
    }
  }
  if(k==11){return vec4f(interior(i),interiorOpacity(i));}
  if(k==15){
    let a=abs(uv);
    let d=select(length(max(a-.58,vec2f(0.)))+.58,length(a),i.local.x<0.);
    return vec4f(vec3f(.002),(1.-smoothstep(abs(i.local.x),1.,d))*i.local.y);
  }else if(k==16||k==17){
    let d=uv*2.-1.;
    let mask=saturate(1.-dot(d,d));
    return vec4f(vec3f(.002),mask*mask*select(i.tile,.47,k==17));
  }else if(k==18){
    return vehicleShade(i);
  }else if(k==19&&id== -12){
    // Crossing aprons and curb ramps use the same cast concrete as WebGL.
    // Filter the saw cut over the pixel footprint so it fades at a distance.
    let stone=paletteAt(37,point.xz/1.923).rgb;
    let width=max(fwidth(uv.x),.0001);
    let edge=abs(fract(uv.x+.5)-.5);
    let cut=clamp((.5*width+.0035-edge)/width,0.,min(1.,.007/width));
    color*=stone*(1.-.221*cut);
    rough=.782;
  }else if(k==19&&id<0){
    let p=point.xz;
    let grain=paletteAt(37,p*1.61).rgb;
    color*=.769+.35*grain;
    if(id== -3){
      let peak=max(color.r,max(color.g,color.b));
      let excess=max(0.,peak-.88);
      color*=1.-excess*excess/((.076+excess)*max(.001,peak));
    }
    if(id== -1||id== -2){
      let wear=paletteAt(45,p*1.934).r;
      color*=.71+.422*wear;
      let peak=max(color.r,max(color.g,color.b));
      let excess=max(0.,peak-.88);
      color*=1.-excess*excess/((.076+excess)*max(.001,peak));
      rough=.69;
    }else if((id<= -6&&id>= -9)||id== -13){
      if(id== -9&&length(uv)>.97){discard;return vec4f(0.);}
      let q=uv*vec2f(9.,7.);
      color*=.411-.19*seamMask(q,vec2f(.076));
      metal=.46;rough=.61;
    }else if(id== -10){
      let stud=length(fract(uv*17.)-.5);
      color*=.75+.34*(1.-smoothstep(.21,.34,stud));
    }
  }else if(k==1){
    if(point.y<.001||(point.x>= -24.&&point.x<=144.&&point.z>= -20.&&point.z<select(40.,10.22,point.x>64.))){discard;return vec4f(0.);}
    let soil=terrainAt(i,dist);
    color=soil.color;rough=soil.rough;
    // The concrete scan stores height over a 2.5 mm range. Evaluate
    // both derivatives before deciding whether this pixel is pavement.
    let dp=dpdx(point);let dq=dpdy(point);
    let a=cross(dq,n);let b=cross(n,dp);
    let det=dot(dp,a);
    let slope=a*dpdx(soil.pores)+b*dpdy(soil.pores);
    if(abs(det)>1e-9&&abs(soil.pores)>0.){
      n=normalize(n-clamp(.0025*slope/det,vec3f(-.18),vec3f(.18)));
    }
    uv=point.xz/1.94;map=2;
  }else if(k==5&&(point.y<0.||((id>2||point.x>obj.extra.x)&&length(delta.xz)<select(830.,1050.,id>2)))){discard;return vec4f(0.);}
  else if(blade){
    let leaf=foliageColor(i,k,id);
    var cut=.42-.135*smoothstep(15.,78.,dist);
    if(k==2){cut=.55;}
    if(k==3){cut=.446-.212*smoothstep(5.,56.,dist/frame.lawnInfo.z);}
    if(k==20){cut=.366;}
    if(k==21){cut=.35;}
    // Atlas rows 14 and 15 are conifers. Thin the deciduous cards
    // in texture space so gaps stay attached to branches as we move.
    let distant=(k==4&&round(i.normal.y)<14.)||(k==3&&(id==30||id==31))||k==5;
    if(distant&&frame.foliageYear.x>.01){
      let rgb=leaf.rgb/max(.089,leaf.a);
      let value=dot(rgb,vec3f(.242,.67,.088));
      let chroma=max(rgb.r,max(rgb.g,rgb.b))-min(rgb.r,min(rgb.g,rgb.b));
      let wood=(1.-smoothstep(.091,.211,chroma))*(1.-smoothstep(.192,.363,value));
      let gaps=campusHash(floor(uv*vec2f(118.,96.)));
      cut+=frame.foliageYear.x*smoothstep(.18,.38,uv.y)*(1.-.8*wood)*(.12+.68*smoothstep(.3,.62,gaps));
    }
    if(coverEdges){
      let w=clamp(fwidth(leaf.a)*.461,.055,.32);
      opacity=smoothstep(max(.018,cut-w),cut+w,leaf.a);
    }else if(leaf.a<cut){discard;return vec4f(0.);}
    if(k==21&&(id==72||id==73)){
      // Florets store brightness, centre mask and vein relief, not RGB.
      let stamp=leaf.rgb/max(.147,leaf.a);
      let center=smoothstep(.467,.93,stamp.g);
      let ivory=smoothstep(.563,.849,color.b);
      color=mix(color,vec3f(1.,.679,.239),center*(.36+.59*ivory));
      color*=(1.-stamp.g*vec3f(.034,.252,.357)*(1.-.836*ivory))*(.128+stamp.r*.94);
    }else if(k==21&&id==5){
      // The floral mass is a support for overlapping deep green leaves.
      // Project the leaf scan on all three axes to avoid a polar seam.
      let power=n*n*n*n;
      let w=power/dot(power,vec3f(1.));
      let bed=point*1.533;
      let green=w.x*paletteAt(41,bed.yz)+w.y*paletteAt(41,bed.xz)+w.z*paletteAt(41,bed.xy);
      color*=1.17*(green.rgb+vec3f(.231,.314,.126)*(1.-green.a));
    }else if(k==21&&(id==1||id==4)){
      let s=abs(uv.x-.5);
      let f=saturate(uv.y);
      let lines=abs(fract((f-.623*s+s*s*.41)*6.42)-.5);
      let tooth=.032*sin(f*62.+sin(f*17.))+.057*(lines-.5);
      if(.494+tooth-s<.021){discard;return vec4f(0.);}
      let rib=1.-smoothstep(.005,.052,s);
      let branches=1.-smoothstep(.016,.104,lines);
      let bones=(.298*rib+.136*branches*(1.-s))*(1.-smoothstep(2.8,7.6,dist))*select(.41,1.,id==4);
      color=mix(color,vec3f(.94,.926,.762),bones);
      color*=.844+.44*paletteAt(41,point.xz*vec2f(3.83,4.17)+point.y*.974).g;
    }else if(k==21&&id==6){
      let bloom=paletteAt(73,uv);
      color=vec3f(.137,.191,.069)*(1.-bloom.a)+color*bloom.rgb*.824;
    }else{
      color*=leaf.rgb/max(.114,leaf.a);
    }
    if(k==4){color*=1.37;n=normalize(view+vec3f(0.,1.,0.));}
    if(k==2){n=normalize(.4*n+vec3f(0.,1.,0.));color*=vec3f(.928,.814,.919);}
    if(distant||(k==3&&id>=48&&id<=69)){color=seasonCrown(color);}
    if(k==2||(k==20&&(id==3||id==4||id==5||id==7))||(k==3&&id>=40&&id<=43)){color=seasonTurf(color);}
    if(k==21){color=mix(color,vec3f(.52,.41,.29)*(.35+.75*dot(color,vec3f(.33,.52,.15))),.88*frame.foliageYear.x);}
    color=mix(color,vec3f(dot(color,vec3f(.25,.65,.1))),.17);
    if(k==3||k==4||k==21){
      let peak=max(color.r,max(color.g,color.b));
      let excess=max(0.,peak-.818);
      color*=1.-(excess*excess)/((.148+excess)*max(.001,peak));
    }
    if(k==3&&id>=48){
      let vein=dot(leaf.rgb,vec3f(.2126,.7152,.0722))/max(.114,leaf.a);
      rough=mix(clamp(.568-.128*vein,.45,.56),.81,smoothstep(18.,55.,dist));
    }
  }else if(k==5){
    if(id<2){color=seasonCrown(color);}
    n=vec3f(0.,1.,0.);
  }else if(id== ${hagenah.tile}){
    let p=point.xz;
    let offset=p-vec2f(${hagenah.x},${hagenah.z});
    let radius=length(offset);
    let clock=select(0.,time,frame.wind.z>.001);
    let noise=paletteAt(31,offset*.38+vec2f(.025,-.039)*clock).rg-.5;
    let phase=radius*28.-clock*6.7+noise.y*2.4;
    let resolve=1.-smoothstep(1.,4.,fwidth(phase));
    let wave=sin(phase)+.48*sin(radius*37.-8.*clock+noise.x*5.);
    let ripple=(noise*.154+.059*wave*offset/max(radius,.25))*resolve;
    let normal=normalize(vec3f(ripple.x,1.,ripple.y));
    let reflection=campusSky(reflect(-view,normal));
    let bottom=vec3f(.334,.373,.292)*(1.+.13*noise.x);
    let pool=mix(bottom,reflection,.065+.71*pow(1.-saturate(dot(view,normal)),4.));
    let foam=(1.-smoothstep(.08,.75,abs(radius-1.08+noise.x*.42)))*smoothstep(.42,.72,noise.y+.51);
    let lit=(pool+.19*foam)*(1.-.46*smoothstep(4.08,4.31,radius));
    return vec4f(lit*lit*(day+.06+localLights(point,normal)),1.);
  }else if(cockpit){
    return vec4f(riderFinish(i,id,color,n,view),opacity);
  }else if(k==8){
    color=visitorColor(i);
    let relief=visitorSurface(i,n,dist);
    n=relief.xyz;rough=relief.w;
    if(i.tile< -5.5){metal=.72;}
    if(obj.coach.w>.5){return vec4f(portrait(i,color,n,view,rough),1.);}
  }else if(k==31){
    if(i.tile> -.5){
      color=textureSample(detailSheet,clamped,uv).rgb;
      rough=.88;
    }
  }else if(k==66){
    let bucky=buckySurface(i,n,dist);
    color=bucky.color;n=bucky.normal;rough=bucky.rough;buckySheen=bucky.sheen;
  }else if(k==13||(k==10&&id>0)){
    let texel=textureSample(detailSheet,clamped,uv);
    if(texel.a<.4&&(k!=8||id==2)){discard;return vec4f(0.);}
    color*=texel.rgb;
  }else if(k==9){
    let ray=reflect(-view,n);
    let detail=1.-smoothstep(12.,26.,dist);
    let edge=pow(1.-saturate(dot(view,n)),3.);
    let body=vehiclePaint(id);
    let finish=select(color,color*obj.extra.rgb,body);
    var basePaint=finish;
    var baseMetal=select(0.,.24,body);
    var baseRough=select(.81,.27,body);
    let baseGlow=select(vec3f(0.),color*.47*night,id== -5||id== -15);
    if(detail<1.&&vehicleGlass(id)){
      let canopy=paletteAt(31,ray.xy*.781+point.xz*.014).g;
      let field=mix(vec3f(.145,.133,.108),campusSky(ray),smoothstep(-.083,.081,ray.y-.17-(canopy-.53)*.53));
      basePaint=mix(vec3f(.092,.117,.136),field,.43);
      baseMetal=.16;baseRough=.24;
    }
    let bus=obj.coach.y>0.;
    if(!bus&&obj.ride.z<.998&&campusHash(floor(i.pos.xy))>obj.ride.z){discard;}
    if(id== -7){basePaint*=textureSample(roomLight,clamped,uv).rgb;color=basePaint;}
    if(bus&&id== -20){basePaint=coachPaint(uv);color=basePaint;}
    if(bus&&(id== -11||id== -23||id== -22)){
      basePaint=coachSign(uv,id);color=basePaint;
      if(id== -22&&color.r<.5){discard;return vec4f(0.);}
    }else if(id== -11||id== -18){basePaint*=textureSample(detailSheet,clamped,uv).rgb;}
    if(detail>0.){
      if(vehicleGlass(id)){
        let seal=trafficSeal(id,uv);
        let field=trafficReflection(ray,point);
        let coat=(.088+.39*edge+.032*rain)*(1.-.94*seal);
        color=mix(vec3f(.133,.163,.176),vec3f(.068,.071,.074),seal);
        opacity*=mix(mix(select(.58,.68,id== -19),1.,edge),.996,seal);
        glow=field*field*coat*(day+.047);
        rough=mix(.245,.79,seal);
      }else if(body){
        color=finish*.81;
        let grain=paletteAt(31,i.local.xz*.77+i.local.y*vec2f(.63,-.68)).r;
        let dirt=(1.-smoothstep(.21,.76,i.local.y))*(.3+.7*grain)*(1.-rain);
        color=mix(color,vec3f(.32,.28,.235),dirt*.27);
        rough=.31-.09*rain+.18*dirt;
        var coat=.037+.167*edge;
        if(id== -9||id== -10){
          let y=uv.y;
          let mask=grilleMask(id,uv);
          let slats=smoothstep(.6,.873,cos(y*179.))*(1.-smoothstep(.007,.021,fwidth(y)));
          color=mix(color,vec3f(.084,.089,.094)+.139*slats,mask);
          rough=mix(rough,.69,mask);
          coat*=1.-.91*mask;
        }
        let field=trafficReflection(ray,point);
        glow=field*field*coat*(day+.047);
      }else if(id== -3){
        metal=.79;rough=.36;color*=.82;
      }else if(id== -11||id== -18){
        color=basePaint;
      }else if(id== -5||id== -16){
        let ring=1.-smoothstep(.034,.087,abs(length((uv-vec2f(.394,.44))*vec2f(select(4.9,2.4,id== -16),1.))-.315));
        let lens=1.-smoothstep(.106,.239,abs(uv.x-.317));
        color*=.398+.412*lens+.49*ring;
        rough=.29;
        glow=color*(.47*night+.17*rain);
      }else if(id== -15){glow=color*.47*night;}
    }
    color=mix(basePaint,color,detail);
    metal=mix(baseMetal,metal,detail);
    rough=mix(baseRough,rough,detail);
    glow=mix(baseGlow,glow,detail);
    opacity=mix(obj.base.a,opacity,detail);
    if(bus){
      if(id== -11||id== -23){glow=color*color*.93;}
      if(id== -14){glow=color*vec3f(.5,.48,.42)*night;}
      if(vehicleGlass(id)){opacity=.31;}
      opacity*=obj.ride.z;
    }
    if((id== -5||id== -16||id== -15)&&i.tint.g<select(.32,.26,id== -15)){
      let stop=obj.ride.y;
      color+=vec3f(.489,.072,.011)*stop;
      glow+=vec3f(.855,.071,.016)*stop*(.56+.47*night);
    }
  }else if(k==29){
    // terrace-wells.js stores the root opening, frame half-width and
    // individual casting age in tint. Only the UVs are local metres.
    let root=i.tint.x;
    let width=i.tint.y;
    let q=abs(uv);
    let r=length(uv);
    let cut=r-root;
    let edge=width-max(q.x,q.y);
    let corner=length(q-(width-.074));
    let px=max(.00045,.42*length(fwidth(uv)));
    let near=1.-smoothstep(.008,.033,px);
    let angle=atan2(uv.y,uv.x+.00001);
    let spoke=abs(fract(angle*12.732395)-.5)*.07854*r;
    let row=abs(cut-(width-root)*.5);
    let opening=max(.051-cut,max(.067-edge,max(.018-row,.076-corner)));
    let slot=length(vec2f(spoke,max(0.,opening)))-.0107;
    let seam=min(abs(edge-.032)-.004,min(abs(cut-.026)-.003,min(q.x,q.y)-.0036));
    let vent=mix(.233*wellFill(opening,px),wellFill(slot,px),near);
    let bolt=wellFill(corner-.017,px);
    let socket=wellFill(corner-.025,px)-bolt;
    let shade=max(max(vent,wellFill(seam,px)*near),max(socket,wellFill(edge-.013,px)));
    let wear=.57*wellFill(abs(slot)-.005,px)*near+.423*wellFill(abs(cut-.012)-.007,px)+.76*bolt;
    let grain=paletteAt(31,point.xz*1.961+point.y*.458).rgb;
    let soil=textureSample(closeUp,repeating,point.xz*1.28,4);
    let rust=smoothstep(.17,.86,grain.r*.64+soil.a*.38+i.tint.z*.34);
    let iron=mix(vec3f(.267,.245,.212),vec3f(.514,.328,.217),rust)*(.724+.536*grain.g);
    let patina=mix(iron,vec3f(.526,.479,.403),wear);
    let grate=mix(patina,vec3f(.083,.062,.045),shade);
    let dirt=wellFill(cut,px);
    let ao=(.614+.386*smoothstep(.306,root,r))*(.536+.464*smoothstep(0.,.059,-cut));
    color=mix(grate,soil.rgb*vec3f(.868,.761,.656)*ao,dirt);
    rough=mix(.591+rust*.247-.217*wear,.96,dirt);
    n=microNormal(i,n,point.xz*1.28,20,dirt*(1.-smoothstep(8.,26.,dist))*.926).xyz;
  }else if(k==27){
    let p=point.xz;
    if(id==3){
      uv=mat2x2f(.99982,-.018,.018,.99982)*p/1.817;
      let fine=mix(paletteAt(2,p*.726).rgb,textureSample(closeUp,repeating,p/1.469,5).rgb,.841);
      let sand=paletteAt(37,uv).rgb;
      let line=seamMask(uv,vec2f(.0037));
      let grout=seamMask(uv,vec2f(.0118));
      color*=mix(vec3f(.73,.718,.663),mix(sand,fine,.483),.885)*vec3f(1.047,1.039,1.021);
      color*=(.962+.068*campusHash(floor(uv)))*(1.-.32*line-.082*grout);
      map=0;
    }else{
      uv=select(p*.514,vec2f(dot(p,vec2f(.98116,.19318))*.475,point.y*.61),id==1||id==4);
      let worn=paletteAt(37,uv).rgb;
      let grain=mix(paletteAt(5,uv*.87+.181).rgb,paletteAt(10,uv*.469).rgb,.53);
      color*=mix(worn,grain,select(.33,.52,id<=2))*select(vec3f(1.048,1.044,1.028),vec3f(.918,.913,.893),id<=2);
      map=5;
    }
  }else if(k==28){
    if(id== -24||id== -25){
      let phase=select(obj.extra.xz,obj.extra.yw,id== -25);
      return vec4f(walkFace(uv,phase.x,phase.y),1.);
    }
    if(id>= -23&&id<= -20){
      return vec4f(signalFace(-id,uv,select(obj.extra.x,obj.extra.y,(-id)%2==1)),1.);
    }
    if(id== -26){
      if(front){
        color=textureSample(detailSheet,clamped,uv).rgb;
        rough=.55;
        glow=color*color*.14*(day+.08);
      }else{
        color=vec3f(.568,.589,.598);
        rough=.52;metal=.26;
      }
    }else if(id== -27){
      color*=textureSample(roomLight,clamped,uv).rgb;
      rough=.42;
      let edge=pow(1.-saturate(dot(view,n)),3.);
      let skyRef=campusSky(reflect(-view,n));
      glow=skyRef*skyRef*(.022+.092*edge)*(day+.05);
    }else if(id== -7){
      color*=textureSample(roomSun,clamped,uv).rgb;
      rough=.46;
    }else if(id== -1||id== -8){
      var seal=0.;
      if(id== -8){
        let pillar=abs(uv.x+.194+.119*uv.y);
        let divider=abs(uv.x+1.19+.092*uv.y);
        seal=max(1.-smoothstep(.053,.067,pillar),1.-smoothstep(.009,.018,divider));
        seal=max(seal,1.-smoothstep(.014,.061,min(uv.y,1.-uv.y)));
      }
      color=mix(color*(.72+.16*uv.y)+vec3f(.016,.026,.032)*smoothstep(.09,.27,uv.y),vec3f(.082,.085,.092),seal);
      rough=mix(.12,.79,seal);
      metal=mix(.18,0.,seal);
      let edge=pow(1.-saturate(dot(view,n)),3.);
      let skyRef=campusSky(reflect(-view,n));
      glow=skyRef*skyRef*(.26+.46*edge)*(1.-.85*seal)*(day+.05);
    }else if(id== -2||id== -9||id== -10){
      let edge=pow(1.-saturate(dot(view,n)),3.);
      rough=.22;metal=.16;
      var coat=.09+.34*edge;
      if(id== -9||id== -10){
        let mask=grilleMask(id,uv);
        let slats=smoothstep(.6,.873,cos(uv.y*179.))*(1.-smoothstep(.007,.021,fwidth(uv.y)));
        color=mix(color,vec3f(.074,.079,.084)+.139*slats,mask);
        rough=mix(rough,.69,mask);
        metal=mix(metal,.05,mask);
        coat*=1.-.88*mask;
      }
      let skyRef=campusSky(reflect(-view,n));
      glow=skyRef*skyRef*coat*(day+.05);
    }else if(id== -3){
      metal=.84;rough=.24;
    }else if(id== -4){
      if(uv.y>.315){color*=.76+.24*smoothstep(-.66,-.46,sin(uv.x*502.65+uv.y*469.));}
      rough=.88;metal=0.;
    }else if(id== -5){
      rough=.24;metal=.08;
      glow=color*color*(.36+.62*night);
    }else if(id==12||id== -13){
      // Unpainted street slats carry only a tint in the vertex color.
      // The other grain pattern belongs to a painted surface.
      if(id==12){color*=mix(paletteAt(12,uv).rgb,vec3f(.807,.543,.33),.71);}
      color*=1.+benchGrain(uv,id== -13)*(1.-smoothstep(11.,38.,dist));
      rough=.56;
    }else if(id== -11){rough=.4;metal=.51;}
    else if(id>0){color*=paletteAt(id,uv).rgb;}
  }else if(k==24){
    if(enamelMask(i.tile,uv)<.5){discard;return vec4f(0.);}
    if(i.tile>47.5){color*=paletteAt(id,uv).rgb;}
    else{
      color=mix(vec3f(dot(color,vec3f(.2126,.7152,.0722))),color,.88)*.933;
      rough=.372+.104*paletteAt(37,point.xz*3.56+point.y*vec2f(.357,2.88)).r;
    }
  }else if(k==25){
    // This marine family includes sailcloth, bright stripes and gelcoat.
    if(color.r>1.&&color.g>.98&&color.b>.93){color*=.832;}
    if(id== -10){color*=textureSample(detailSheet,clamped,uv).rgb;}
    if(id== -4||id== -16){
      // The lower right quadrant of the shared pier atlas holds the UW stencil.
      if(id== -16){
        var x=(uv.x-.235)*1.64;
        let y=uv.y-3.88;
        if(front==(y<0.)){x=1.-x;}
        if(x>=0.&&x<=1.&&abs(y)<1.){
          let ink=textureSample(detailSheet,clamped,vec2f(.507+.486*x,.007+.486*fract(y))).rgb;
          color*=mix(vec3f(1.),ink,select(.861,.317,y<0.));
        }
      }
      let seam=1.-smoothstep(0.,.024+min(fwidth(uv.y)*.7,.237),abs(fract(uv.y+.5)-.5));
      color*=.931+.128*paletteAt(31,uv*vec2f(2.1,1.26)).r-.173*seam;
    }
    if(id== -4||id== -16||id== -3){
      let peak=max(color.r,max(color.g,color.b));
      color*=min(1.,.931/max(.001,peak));
      rough=select(.68,.52,id== -3);
    }
    if(id== -9){color*=cedarDeck(uv);}
    else if(id== -5||id== -11){metal=.39;rough=.43;}
    else if(id>0){color*=paletteAt(id,uv).rgb;}
  }else if(k==26){
    if(id==4){
      uv=mat2x2f(.91,-.34,.34,.91)*point.xz*1.411;
      let bark=textureSample(closeUp,repeating,uv,4);
      color*=mix(bark.rgb,textureSample(closeUp,repeating,uv*1.588+.139,4).rgb,.287)*vec3f(.956,.909,.846)*(.532+.753*bark.a);
      map=20;
    }else if(id>=1){
      let run=vec2f(dot(point.xz,vec2f(n.z,-n.x)),point.y);
      uv=select(run,point.xz,abs(n.y)>.53)*select(.708,1.012,id==1);
      color*=textureSample(closeUp,repeating,uv,5).rgb;
      map=21;
    }
  }else if(k==0||k==12||k==19){
    let glass=windowGlass(id)||id== -15;
    let wall=vec2f(dot(point.xz,vec2f(n.z,-n.x)),point.y);
    if(id== -12&&k==12){
      // The ink is a separate layer. Match inscription's legibility and
      // atlas gradients without brightening the signboard or shop interior.
      let dx=dpdx(uv);
      let dy=dpdy(uv);
      let span=(abs(dx)+abs(dy))*vec2f(8.,5.);
      let px=max(span.x,span.y);
      let scale=.71/max(1.,px*3.);
      let atlas=vec2f(1.,.4);
      let mark=textureSampleGrad(detailSheet,clamped,uv*atlas,dx*scale*atlas,dy*scale*atlas).a;
      if(mark<.28||px>.86){discard;return vec4f(0.);}
      let glint=saturate(.31+dot(normalize(sunDir+view),n));
      let ink=color*(.761+.189*glint)*(.911+.089*mark);
      glow=mix(ink*ink,color*color*vec3f(.071,.066,.129),night);
      color*=night;
    }
    if(k==12&&id<= -16&&id>= -29&&id!= -26){
      let cell=select(vec2f(f32(-id-14),1.),vec2f(f32(-id-select(22,23,id<= -27)),0.),id<= -22);
      let mask=textureSample(detailSheet,clamped,(cell+.017+fract(uv)*.966)*vec2f(.125,.08));
      if(mask.a<.285){discard;return vec4f(0.);}
      color*=.196+.98*mask.r;
    }
    if(id== ${BLEACHERS}){
      // Match the paired rows and seams in landmark-bleachers.js.
      let px=fwidth(uv);
      let fine=1.-smoothstep(.16,.59,px.y);
      let pairWeight=1.-smoothstep(.37,1.02,px.y);
      let seam=1.-smoothstep(.01,.04+px.x,abs(fract(uv.x)-.5));
      color*=.786+.328*cos(uv.y*6.2831853)*fine+.206*cos(uv.y*3.14159265)*pairWeight*(1.-fine)
        -.135*(1.-smoothstep(.09,.41,px.x))*seam;
    }
    if(id== -50){
      // Match cutPickets in landmark-pickets.js, including the shaded recess
      // represented by the closed quad when bars are no longer resolved.
      let footprint=fwidth(uv.x);
      if(footprint>.4){
        color*=.58;
      }else{
        if(uv.y>.055&&uv.y<.945&&abs(fract(uv.x)-.5)>.15+.26*footprint){discard;return vec4f(0.);}
        color*=mix(1.,.8,smoothstep(.2,.4,footprint));
      }
    }
    if((wallId>=7&&wallId<=10&&abs(n.y)<.76)||(wallId<= -33&&wallId>= -36)||wallId== -41||wallId== -31){
      uv=wall/1.24;
      color=stoneAt(wallId,wall,color);
      map=select(9,7,wallId==7||wallId== -33||wallId== -34||wallId== -41);
    }else if(id>=100){
      color*=paletteAt(wallId,wall/3.3).rgb;
    }else if(id>0&&id<76&&(id<16||id>19)){
      let texel=paletteAt(id,uv);
      if(texel.a<.4){discard;return vec4f(0.);}
      if(id==12){color*=mix(texel.rgb,paletteAt(44,uv).rgb*vec3f(1.073,.987,.89),.79);}
      else{color*=texel.rgb;}
      if(id==27||id==30||id>=48){color/=max(.4,texel.a);}
      if(id<=15){map=id;}
    }
    if(glass){
      window=paneFraction(id,uv);
      if(id!= -1){
        color=select(vec3f(.788,.769,.676),vec3f(.165,.198,.177),id== -14||id== -26);
        if(id== -15){
          // Pressed glass blocks scatter light. Match the frosted joints
          // and rolled surface in windowSurface without a visible room.
          let edge=abs(fract(uv+.5)-.5);
          let px=clamp(fwidth(uv),vec2f(.0003),vec2f(.28));
          let grain=paletteAt(37,wall*1.724).rg;
          let block=mix(.5,campusHash(floor(uv)),1.-smoothstep(.12,.48,max(px.x,px.y)));
          let rim=smoothstep(.056,.223,min(edge.x,edge.y));
          let frost=vec3f(.57,.637,.594)*(.66+.34*grain.r+.11*block)*(.83+.19*rim)
            +vec3f(.056,.086,.11)*smoothstep(.09,.27,grain.g);
          color=mix(vec3f(.719,.722,.661),frost,window);
          rough=mix(.81,.58,window);
          window=0.;
        }
      }
    }else if(id>=100||(id>=16&&id<=19)){
      let pane=aperture(select(id-16,(id-100)%4,id>=100),i.uv);
      // Tiles 16–19 are cutout sash panels placed over real walls.
      // Combined wall tiles (100+) own the masonry outside each opening.
      if(id<100&&pane.a<0.){discard;return vec4f(0.);}
      if(pane.a>=0.){window=pane.a;color=pane.rgb;map=-1;}
    }
    if(id== -11||id== -5){metal=.68;rough=.37;}
    if(id== -54||id== -51){
      let brick=wall/vec2f(.2032,.0677);
      let q=brick+vec2f(.5*(floor(brick.y)%2.),0.);
      let joint=seamMask(q,vec2f(.019,.052));
      let soot=paletteAt(31,wall*.18).b;
      let firing=(campusHash(floor(q))-.5)*(1.-smoothstep(.13,.76,fwidth(q.y)));
      color=mix(color*(.916+.18*soot+.25*firing),mix(vec3f(.62,.59,.54),color,.35),joint*.81+.05);
    }
    if(id== -51||id== -52||id== -53){
      let cell=abs(fract(uv)-.5);
      let span=select(vec2f(.278,.319),vec2f(.438,.419),id== -53);
      let pixel=min(vec2f(.4),fwidth(uv))+.001;
      let cover=1.-smoothstep(span-pixel,span+pixel,cell);
      window=cover.x*cover.y;
    }
    if(id== -9||id== -10||id== -3||id== -8||id== -30){
      let proj=select(wall,point.xz,abs(n.y)>.57);
      let stone=paletteAt(37,proj/1.83).rgb;
      color*=.691+.461*stone;
      // Cut stone only. Grain can amplify even a corrected architectural tint.
      if(k==12&&id== -3){
        let stonePeak=max(color.r,max(color.g,color.b));
        let extra=max(0.,stonePeak-.98);
        color*=1.-extra*extra/((.018+extra)*max(.001,stonePeak));
      }
      if(id== -30&&i.tile< -30.125){
        let width=max(fwidth(i.uv.x),.0001);
        let edge=abs(fract(i.uv.x+.5)-.5);
        let coverage=clamp((.5*width+.003-edge)/width,0.,min(1.,.006/width));
        color*=vec3f(1.025,1.024,1.)*(1.-.63*coverage);
      }
      if(id== -9){
        color*=1.-.22*seamMask(proj/vec2f(.91,.46),vec2f(.005));
      }
    }
    if(id== -4){
      if(k==12){
        // Keep the paint under the grain. Project decks on XZ so their
        // horizontal boards don't collapse to one dark texture sample.
        let p=select(vec2f(select(point.x,point.z,abs(n.x)>abs(n.z)),point.y),point.xz,abs(n.y)>.75);
        let oak=paletteAt(44,p.yx/vec2f(1.823,.811)).rgb;
        let grain=paletteAt(12,p*vec2f(1.57,.18)).rgb;
        color*=(.616+.426*oak+.293*grain)*(.971+.083*paletteAt(31,p*vec2f(.532,.177)).g);
      }else{
        color*=paletteAt(44,wall.yx/vec2f(1.82,.81)).rgb;
      }
    }
    if(k==12&&id== -38){
      let flat=abs(n.y)>.99997;
      let axis=normalize(select(vec3f(n.z,0.,-n.x),vec3f(1.,0.,0.),flat));
      let slope=select(vec2f(dot(point,axis),dot(point,cross(n,axis))),point.xz,flat);
      let variation=paletteAt(31,slope*vec2f(.29,.049)).rg-.5;
      let tileGrain=paletteAt(31,slope*vec2f(1.33,.173)).gb-.5;
      let pixel=fwidth(slope);
      let resolve=1.-smoothstep(.21*.226,.962*.226,pixel.x);
      let phase=slope.x/.226;
      let offset=fract(phase);
      let edge=min(offset,1.-offset)*.226;
      let halfPx=max(.00032,.5*pixel.x);
      let ridge=clamp((.015+halfPx-edge)/(2.*halfPx),0.,min(1.,.015/halfPx));
      let lap=(1.-smoothstep(.018,.141,fract(slope.y/.331)))*(1.-smoothstep(.039,.234,pixel.y));
      let batch=(campusHash(vec2f(floor(phase),.63))-.5)*resolve;
      color*=vec3f(.609,.681,.624)*(1.+.212*variation.x+.164*variation.y);
      color*=1.+.128*batch+.075*tileGrain.y-.129*resolve*ridge-.269*lap;
      n=normalize(n+axis*(.416*sin(6.283185*offset)*resolve));
      rough=.633+.071*tileGrain.x;
      color*=.96-.117*lap;
    }
    if((k!=19&&(id==0||id== -2))||(k==12&&id== -3)){
      let peak=max(color.r,max(color.g,color.b));
      let excess=max(0.,peak-.82);
      color*=1.-excess*excess/((.112+excess)*max(.001,peak));
    }
  }
  var sh=1.;
  let shN=select(n,geomN,k==8);
  let shOffset=select(select(vec3f(0.),.027*shN,id== -30),.11*shN,k==31);
  if(frame.sun.w>0.){sh=visibility(point+shOffset,shN);}
  if(k==8&&obj.extra.w>.5){sh=sliceShadow(0u,point,shN);}
  if(map>=0&&dist<74.){
    let rel=microNormal(i,n,uv,map,.71*(1.-smoothstep(13.,74.,dist)));
    n=rel.xyz;rough=mix(rough,rel.w,.59);
  }
  let up=saturate(n.y);
  let wet=select(rain*up*(1.-metal),0.,k==66);
  color*=1.-.175*wet;
  rough=mix(rough,.27,wet);
  if(snow>.004&&k!=1&&!cockpit&&k!=8&&k!=9&&k!=14&&k!=11&&k!=66){
    let cleared=k==19||k==27;
    let expose=select(1.,select(.21,.48,frame.climate.z>.5),cleared);
    let catchment=select(snowDepth(point,expose)/snow,.18,blade)*smoothstep(.42,.77,up);
    // The shortened tips of low turf peek through the snowpack. Coat
    // those tips like the lawn below, keeping tall reeds and hedges dark.
    let hold=select(catchment,.83,k==2&&i.tile> -1.5);
    color=mix(color,vec3f(.866,.902,.941),hold*snow);
  }
  let lin=color*color;
  let towards=dot(n,sunDir);
  let key=keyRadiance()*vec3f(1.083,.962,.834)*sh;
  // A cloud deck replaces the lost direct key with diffuse skylight.
  let overcast=mix(vec3f(1.),vec3f(1.46,1.51,1.56),cloud);
  let fill=mix(vec3f(.277,.317,.388)*overcast,vec3f(.009,.017,.043),night)*(.72+.33*up+.11*towards);
  let direct=key*pow(saturate(towards),.74);
  // Diffuse skylight in deep shadow. Keep a little blue sky bounce on
  // vertical walls rather than raising exposure on the illuminated windows.
  let skyBounce=vec3f(.0021,.0034,.0061)*night*(1.-.76*up);
  var lit=lin*(fill*indirect(point,n)+direct+localLights(point,n))+skyBounce;
  if(k==31&&i.tile> -.5){
    let backSh=select(1.,visibility(point-.11*n,-n),frame.sun.w>0.);
    let backFill=mix(vec3f(.277,.317,.388)*overcast,vec3f(.009,.017,.043),night)*(.72+.33*saturate(-n.y)-.11*towards);
    let backDirect=keyRadiance()*vec3f(1.083,.962,.834)*backSh*pow(saturate(-towards),.74);
    let backLit=lin*(backFill*indirect(point,-n)+backDirect+localLights(point,-n))+skyBounce;
    lit=mix(lit,backLit,.22);
  }
  if(blade){
    lit+=lin*key*vec3f(.61,.49,.24)*saturate(-towards);
  }
  if(metal>0.||wet>.02||rough<.66){
    let halfway=normalize(view+sunDir);
    let nh=saturate(dot(n,halfway));
    let nv=saturate(dot(n,view));
    let nl=saturate(towards);
    let a2=max(.002,rough*rough*rough*rough);
    let denom=nh*nh*(a2-1.)+1.;
    let lobe=a2/(3.14159*denom*denom);
    let f0=mix(vec3f(.036),lin,metal);
    let fres=f0+(1.-f0)*pow(1.-saturate(dot(halfway,view)),5.);
    let spec=key*lobe*fres*nl/(.26+3.5*max(nl,nv));
    let reflection=campusSky(reflect(-view,n));
    let env=reflection*reflection*(day+.067);
    var reflectedLight=env*(metal*.64+.19*wet)*(.26+.74*fres);
    var highlight=min(vec3f(5.),spec);
    if(k==3&&id>=48){
      let wax=(1.-.532*rough)*(1.-smoothstep(.546,.66,rough));
      let sky=smoothstep(-.22,.91,reflect(-view,n).y);
      reflectedLight+=fill*(.174+.651*sky)*wax*(.021+.246*pow(1.-nv,5.));
      highlight=min(vec3f(.33),spec)*wax;
    }
    if(k==24&&i.tile<47.5&&dist<22.){
      let local=terraceField(reflect(-view,n),smoothstep(38.,51.,point.x));
      let radius=min(distance(point.xz,vec2f(51.,26.4)),distance(point.xz,vec2f(38.,27.)));
      let fade=(1.-smoothstep(7.,15.,radius))*(1.-smoothstep(12.,22.,dist));
      let amount=fade*day*(1.-.72*cloud)*(1.-.68*snow);
      let relight=clamp(dot(fill,vec3f(.81,1.89,.3)),.18,1.14);
      reflectedLight+=mix(env,local*relight,.89*amount)*(.037+.211*pow(1.-nv,4.))*fade;
      highlight=spec/(1.+1.58*max(spec.r,max(spec.g,spec.b)));
    }
    lit+=reflectedLight+highlight;
  }
  if(k==12&&(id== -33||id== -34||id== -41)){
    lit*=armoryIrradiance(point,n);
  }
  if(k==12&&id== -56){
    lit=pondColor(point,view,i.pos.xy/frame.counts.xy,lit);
  }
  if(window>.01){
    let pane=glassColor(i,n,view);
    lit=mix(lit,pane*pane,window);
  }
  if(k==66){
    glow=buckyVelvet(lin,n,view,sunDir,sh,buckySheen);
  }
  if(k==8){
    glow=visitorOutdoorGlow(i,color,lin,n,view,sunDir,sh,dist);
  }
  // Use the same extinction coefficient per metre as the GL path. Keep
  // visibility independent of wet or snow-covered ground.
  let weatherHaze=frame.weather.z;
  var path=max(0.,dist-7.)*(.00114+weatherHaze);
  if(k==5){
    let metres=max(dist-30.,0.);
    path=metres*(.000143+weatherHaze+.00021*cloud)
      +min(.29,.00036*metres)*(1.-smoothstep(870.,3420.,dist));
  }
  let haze=1.-exp(-path);
  let fogged=mix(sqrt(max(lit+glow,vec3f(0.))),skyTint,haze);
  return vec4f(fogged*fogged,opacity);
}
`;

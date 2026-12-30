import * as T from 'three';
import {musicSeats,musicSeat} from './hamel-seats.js';
import {courtArt,courtProps} from './union-court-art.js';
import {galleryRacks} from './union-plaza.js';
import {recFixtures,drawNet} from './rec-fixtures.js';
import {lakeshoreFixtures} from './lakeshore-fields.js';
import {fieldFixture,fieldWire} from './lakeshore-fixtures.js';
import {courtFurniture} from './white-site.js';
import {selleryPosts,selleryHoop,selleryGlass} from './district-sellery.js';
import {Batch,shade} from './mesh.js';
import {PI, TAU, RAD, bbox, clamp, closest, dist, Grid, inPolygon, random} from './geo.js';
import {lamp as mallLamp,planter as mallPlanter,furnishMall,shelter} from './mall-furniture.js';
import {car} from './life-motor.js';
import {placeCarts,foodCart,cartPrint} from './food-carts.js';
import {finish,STOP} from './life-enamel.js';
import {StreetShadows} from './life-shadows.js';
import {tourer,parkBicycle} from './commuter.js';
import {completeSignals,crossing,setSignalClock} from './signals.js';
import {front as watersFront,watersPoint} from './district-waters-site.js';
import {isStateRoad,onStateMall,stateHalfWidth,streetCenter} from './state-street.js';
import {roadAlong,stopApproaches} from './stops.js';

// Local +z is forward. The moving bikes share their geometry with the ones
// parked in racks. A rider rig assigns the rotating wheels and pedals to bones.
const black=0x212528, iron=0x314038, steel=0xa6adb0, cream=0xfff5d9;
const paint=[0xc4312b,0x174650,0xe5a348,0x333540,0x498478,0x859496,0x536889];
function rail(m,a,b,r,c=iron,n=5){m.tube(a,b,r,r,c,n)}
export function bicycle(m,color,detail,part=null){
  const close=detail===0,n=close?7:4;
  const metal=part?-9:-3,frame=part?-12:-2,rubber=part?-10:-6;
  const tube=(m,a,b,r,c,k)=>m.tube(a,b,r,r,c,k,c===color?frame:c===steel?metal:rubber);
  const tire=(x,y,z,r,width,color,n,k,id)=>{
    const from=m.tile.length;
    m.ring(x,y,z,r,width,color,n,k,'zy');
    m.tile.fill(id,from)
  };
  const rear=[0,.343,-.524],front=[0,.343,.524],bracket=[0,.308,-.077];
  const post=[0,.81,-.19],stem=[0,.82,.395];
  for(const j of [-1,1]){
    const z=j*.524;
    if(part)part(j===-1?'rear':'front');
    const Y=part?0:.343,Z=part?0:z;
    tire(0,Y,Z,.324,.022,0x222325,close?(part?32:26):14,close&&part?6:4,rubber);
    if(close){
      tire(0,Y,Z,.302,.009,steel,part?27:21,4,metal);
      const spokes=part?20:14;
      for(let i=0;i<spokes;i++){
        const a=i*TAU/spokes;
        tube(m,[(i%2-.5)*.084,Y,Z],[0,Y+.3*Math.sin(a),Z+.3*Math.cos(a)],.00166,steel,3)
      }
      m.tube([-.05,Y,Z],[.05,Y,Z],.024,.024,steel,8,metal,0,true);
      if(part){
        tire(-.042,Y,Z,.072,.009,0x8c8985,15,3,metal);
        for(let i=0;i<5;i++){
          const a=i*TAU/5;
          tube(m,[-.042,Y,Z],[-.042,Y+.072*Math.sin(a),Z+.072*Math.cos(a)],.007,steel,3)
        }
        m.tube([0,Y+.215,Z],[-.002,Y+.245,Z],.01,.01,0xd59a3e,5,-12,0,true)
      }
    }
    if(part)part('base')
  }
  tube(m,rear,post,.013,color,n);tube(m,rear,bracket,.013,color,n);
  tube(m,bracket,post,.022,color,n);tube(m,post,stem,.018,color,n);
  tube(m,bracket,[0,.684,.432],.025,color,n);tube(m,[0,.66,.432],stem,.026,color,n);
  if(part)part('steer');
  for(const side of [-1,1])tube(m,[side*.038,front[1],front[2]],[side*.028,.703,.428],.014,color,n);
  if(part)part('base');
  tube(m,post,[0,.935,-.217],.016,steel,n);
  m.oval(0,.944,-.201,.082,.027,.108,black,close?10:6,4,rubber);
  if(close)m.oval(0,.941,-.119,.037,.021,.084,black,8,3,rubber);
  if(part)part('steer');
  tube(m,stem,[0,1.017,.35],.018,black,n);
  tube(m,[0,1.017,.35],[0,1.065,.467],.019,black,n);
  tube(m,[-.203,1.065,.467],[.203,1.065,.467],.014,steel,n);
  for(const side of [-1,1])tube(m,[side*.178,1.065,.467],[side*.303,1.064,.424],.021,black,n);
  if(close){
    if(part)part('base');
    tube(m,[0,.413,-.08],[0,.594,-.12],.037,cream,7);
    tube(m,[0,.595,-.12],[0,.627,-.126],.027,black,6);
    m.box(0,.862,-.229,.067,.044,.041,black,rubber);
    m.box(0,.862,-.252,.058,.031,.012,0xcd3027,frame);
    if(part){
      // Polished headset races, seat clamp and bottle cage.
      for(const y of [.681,.818])tube(m,[0,y,.431-.272*(y-.681)],[0,y+.012,.427-.272*(y-.681)],.028,steel,8);
      tube(m,[0,.811,-.19],[0,.839,-.197],.024,steel,8);
      for(const side of [-1,1]){
        const p=[.038*side,.445,-.086];
        tube(m,[0,.421,-.119],p,.004,black,4);
        tube(m,p,[.038*side,.552,-.092],.004,black,4)
      }
      part('steer');
      m.box(0,1.061,.45,.057,.047,.04,0x414246,metal);
      m.box(0,1.061,.473,.046,.041,.013,0xffedc2,frame)
    }
    for(const side of [-1,1]){
      tube(m,[side*.184,1.062,.469],[side*.246,1.037,.522],.009,steel,4);
      tube(m,[side*.246,1.037,.522],[side*.291,1.033,.508],.008,steel,4)
    }
    for(const side of [-1,1]){
      const a=[side*.163,1.051,.468],b=[side*.158,.936,.54],c=[side*.13,.858,.537];
      tube(m,a,b,.005,black,3);tube(m,b,c,.005,black,3);
      tube(m,c,[0,.753,.431],.005,black,3)
    }
    if(part)part('base');
    tire(.065,bracket[1],bracket[2],.079,.011,black,14,3,metal);
    for(const j of [-1,1])tube(m,[.065,.308+j*.079,-.077],[.043,.343+j*.043,-.524],.005,black,3)
  }
  if(part)part('pedal');
  const cy=part?0:.308,cz=part?0:-.077;
  for(const j of [-1,1]){
    tube(m,[j*.068,cy,cz],[j*.083,cy,cz+j*.165],.014,black,n);
    if(part)tube(m,[j*.079,cy,cz+j*.165],[j*.146,cy,cz+j*.165],.009,steel,5);
    else m.box(j*.138,cy,cz+j*.165,.104,.023,.071,black)
  }
  if(part)part('base')
}

// Two curved faces keep the lettering correct from either direction.
function banner(m,side){
  const near=.135*side,far=.983*side,bottom=2.46,top=4.12;
  for(const y of [top+.024,bottom-.024]){
    rail(m,[0,y,0],[far*1.06,y,0],.023);
    m.cyl(0,y,0,.097,.09,black,8)
  }
  const count=6;
  const point=(u,h,s)=>[Math.min(near,far)+u*Math.abs(far-near),h,.058*Math.sin(PI*u)+s*.008];
  for(let i=0;i<count;i++){
    const u=i/count,v=(i+1)/count;
    m.quad(point(u,bottom,1),point(v,bottom,1),point(v,top,1),point(u,top,1),
      0xffffff,20,1/count,1,u);
    m.quad(point(v,bottom,-1),point(u,bottom,-1),point(u,top,-1),point(v,top,-1),
      0xffffff,20,1/count,1,1-v);
  }
}
function lantern(m,level,side){
  const close=level===0,n=close?15:7;
  m.cyl(0,2.13,0,.083,4.61,iron,n,.052);
  if(level<2){
    m.cyl(0,.364,0,.169,1.08,iron,n,.127);
    for(const [y,r,h,R] of [[.11,.206,.133,.206],[.19,.21,.068,.162],[.92,.14,.101,.139],
      [1.03,.14,.144,.074],[4.287,.069,.116,.147],[4.37,.159,.075,.155]]){
      m.cyl(0,y,0,r,h,iron,n,R,0,false)
    }
  }
  m.cyl(0,4.639,0,.138,.475,cream,8,.247);
  m.cyl(0,4.95,0,.309,.162,iron,8,.036);
  if(level<2){
    m.cyl(0,4.88,0,.263,.058,iron,8);
    m.oval(0,5.074,0,.055,.087,.055,iron,6,3);
    for(let i=0;i<8;i+=2){
      const u=Math.cos(i*TAU/8),v=Math.sin(i*TAU/8);
      rail(m,[.144*u,4.394,.144*v],[.25*u,4.89,.25*v],.015,iron,4)
    }
  }
  if(close){
    m.cyl(0,.224,0,.162,.028,0x475449,14,.153);
    m.cyl(0,.969,0,.139,.024,0x455146,14,.141);
    for(let j=0;j<10;j++){
      const c=Math.cos(j*TAU/10),s=Math.sin(j*TAU/10);
      rail(m,[c*.165,.235,s*.165],[c*.127,.873,s*.127],.008,0x405045,3)
    }
  }
  if(side)banner(m,side)
}

function bench(m,level,slat=0xe5c9ab){
  const fine=level===0;
  for(const x of [-.704,.704]){
    for(const f of [-1,1])rail(m,[x,-.165,f*.217],[x,.43,f*.191],.034,iron);
    rail(m,[x,.39,-.235],[x,.39,.25],.041);
    rail(m,[x,.292,-.183],[x,.954,-.347],.032);
    if(fine){
      rail(m,[x,.319,.202],[x,.661,.205],.024);
      rail(m,[x,.668,.205],[x,.668,-.272],.024);
      m.oval(x,.662,.205,.025,.025,.025,iron,6,3);
      for(const i of [0,2,4]){
        m.tube([x,.565+i*.0944,-.201-i*.0246],[x,.565+i*.0944,-.19-i*.0246],.009,.009,0x676457,5,-3,0,true)
      }
      rail(m,[x,.669,-.079],[x,.389,-.019],.011)
    }
  }
  const n=fine?5:2;
  for(let i=0;i<n;i++){
    const tint=shade(slat,.967+.059*Math.cos(3.43*i));
    m.box(0,.462,.249-(i+.5)*.5/n,1.898,.058,.5/n-.009,tint,12,1.14);
    m.box(0,.518+(i+.5)*.472/n,-.222-i*.123/n,1.898,.472/n-.007,.054,tint,12,1.33)
  }
  if(fine)rail(m,[-.72,.213,0],[.72,.213,0],.022)
}
export function picnic(m){
  for(const x of [-.62,.62])for(const s of [-1,1]){
    rail(m,[x,-.12,s*.66],[x,.72,s*.212],.063,iron,5);
    rail(m,[x,.375,0],[x,.375,s*.79],.04,iron,5)
  }
  for(let i=-2;i<=2;i++)m.box(0,.777,i*.159,1.92,.068,.153,0xf5ebdb,12,1.3);
  for(const s of [-1,1])m.box(0,.446,s*.683,1.92,.066,.284,0xf6e5d2,12,1.3)
}
function basket(m,level){
  m.cyl(0,.453,0,.274,1.083,0x2d332e,10,.315);
  m.cyl(0,1.014,0,.344,.104,iron,12,.305);
  m.cyl(0,1.071,0,.196,.008,0x0c0f0f,12);
  if(!level){
    m.cyl(0,.141,0,.303,.07,iron,12,.31);
    for(let i=0;i<16;i++){
      const u=Math.sin(i*TAU/16),v=Math.cos(i*TAU/16);
      rail(m,[u*.288,.143,v*.288],[u*.322,.989,v*.322],.016,0x45514b,4)
    }
  }
}
function rack(m,o,lod,world){
  const {x,z,a,seed,rental}=o,r=random(seed);
  o.wheels=[];
  const n=rental?4:3,count=rental?3:r()>.42?2:1;
  for(let j=0;j<n;j++){
    const u=(j-(n-1)/2)*.813;
    if(rental)m.box(u,.431,.338,.155,.951,.16,0x40484b);
    else{
      const h=.721,w=.344,b=.109;
      for(const s of [-1,1]){
        rail(m,[u,-.128,w*s],[u,h-b,w*s],.024,steel);
        const steps=lod?1:4;
        const arc=k=>[u,h-b+b*Math.sin(k*PI/(2*steps)),s*(w-b+b*Math.cos(k*PI/(2*steps)))];
        for(let k=0;k<steps;k++)m.tube(arc(k),arc(k+1),.024,.024,steel,6,-3);
        if(!lod){
          const y=world.altitude(x+u*Math.cos(a)-w*s*Math.sin(a),z+u*Math.sin(a)+w*s*Math.cos(a))-o.y;
          m.cyl(u,y+.011,w*s,.059,.022,0x848b90,8,.059,-3)
        }
      }
      rail(m,[u,h,-w+b],[u,h,w-b],.024,steel)
    }
  }
  for(let j=0;j<count;j++){
    let v=(j*2%n-(n-1)/2)*.813+.113,f=(r()-.5)*.26;
    if(rental)v=(j-1.5)*.813+.094;
    const X=x+v*Math.cos(a)-f*Math.sin(a),Z=z+v*Math.sin(a)+f*Math.cos(a);
    const heading=a+(r()-.5)*.095+(r()>.58&&!rental?PI:0);
    const dx=-Math.sin(heading),dz=Math.cos(heading);
    if(!lod)for(const s of [-1,1])o.wheels.push({x:X+s*.524*dx,z:Z+s*.524*dz,a:heading});
    const rear=world.altitude(X-.524*dx,Z-.524*dz),front=world.altitude(X+.524*dx,Z+.524*dz);
    const begin=m.pos.length,grade=(front-rear)/1.048;
    m.at(X,(front+rear)*.5,Z,heading);
    bicycle(m,rental?0xca2433:paint[Math.floor(r()*paint.length)],lod);
    for(let i=begin;i<m.pos.length;i+=3)m.pos[i+1]+=grade*((m.pos[i]-X)*dx+(m.pos[i+2]-Z)*dz)
  }
}
// West Dayton at North Bassett. The taper and upper straps match
// the April 2026 curb view. See tests/stops.mjs.
function daytonPole(m,lod){
  const wood=0x91745a,band=0x44423e;
  m.cyl(0,6.295,0,.164,13.07,wood,lod?5:9,.094,12);
  if(lod===2)return;
  m.box(0,12.69,0,1.07,.069,.073,band);
  for(const x of [-.44,0,.44])m.cyl(x,12.814,0,.05,.151,0x52656a,5);
  if(lod)return;
  for(const h of [7.01,11.34,12.58])m.cyl(0,h,0,.139-(h-7)*.005,.057,band,8);
  m.box(.065,11.42,0,.691,.053,.061,band);
  m.box(0,2.075,.16,.078,.144,.013,0xcbb796)
}

// R1-1, measured across the flats. All six triangles share an
// enamel face and continuous UVs. Its rear is bare metal.
function stopSign(m){
  m.cyl(0,1.27,-.044,.031,2.727,0x899089,5);
  const a=.381,b=a*(Math.SQRT2-1),start=m.tile.length;
  for(const [x,y] of [[a,b],[b,a],[-b,a],[-a,b],[-a,-b],[-b,-a],[b,-a],[a,-b]])
    m.v([x,2.31+y,0],[0,0,1],[1,1,1],.5+x/(2*a),.5+y/(2*a),STOP);
  for(let i=1;i<=6;i++)m.idx.push(start,start+i,start+i+1)
}
function bus(m){
  m.cyl(0,1.33,0,.039,2.925,0x69757d,6);
  m.box(0,2.458,0,.491,.652,.042,0xf1ecdc);
  m.box(0,2.536,.025,.416,.388,.022,0x1f4267);
  m.box(0,2.573,.039,.286,.135,.015,0xeff2e9);
  for(const s of [-1,1])m.box(s*.106,2.427,.039,.045,.048,.014,0xfff2d6)
}
function pole(m){
  m.cyl(0,6.65,0,.093,13.77,0xc4c6bb,8,.051);
  m.oval(0,13.586,0,.095,.095,.095,0xe1c070,7,4);
  m.panel(1.62,12.4,0,3.16,1.66,0xffffff,21)
}
// Fit a few parked cars to the long, straight sides of mapped surface lots.
// Reject footprints that touch walks, drive aisles, buildings or uneven ground.
function lots(w,tiles){
  const rng=random(2189);
  for(const [type,poly] of w.areas){
    if(type!==2)continue;
    const p=poly[0],[x,z,X,Z]=bbox(p);
    if(x< -2050||X>185||z< -350||Z>930||X-x<10||Z-z<8)continue;
    const edges=[];
    for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
      const u=p[i]-p[j],v=p[i+1]-p[j+1],d=Math.hypot(u,v);
      if(d>11)edges.push({x:p[j],z:p[j+1],u:u/d,v:v/d,d})
    }
    let remaining=2+Math.floor(rng()*3);
    for(const e of edges.sort((a,b)=>b.d-a.d).slice(0,3)){
      if(remaining<=0)break;
      const {u,v}=e,edge=e.d*(.17+.5*rng());
      const sign=inPolygon(poly,e.x+u*edge-v,e.z+v*edge+u)?1:-1;
      spots:for(let n=0;n<9&&remaining>0;n++){
        const t=edge+(n%2?-1:1)*Math.ceil(n*.5)*3.31;
        if(t<1.71||t>e.d-1.71)continue;
        const x=e.x+u*t-v*sign*3.17,z=e.z+v*t+u*sign*3.17;
        const y=w.altitude(x,z),sx=w.altitude(x+.5,z)-w.altitude(x-.5,z);
        const sz=w.altitude(x,z+.5)-w.altitude(x,z-.5);
        if(Math.abs(sx)+Math.abs(sz)>.064||w.collide(x,z,1.18))continue;
        for(const a of [-1,1])for(const b of [-2.31,2.31]){
          const dx=a*u-b*v,dz=a*v+b*u;
          if(!inPolygon(poly,x+dx,z+dz)||Math.abs(w.altitude(x+dx,z+dz)-y-sx*dx-sz*dz)>.069)continue spots
        }
        for(const d of [-1.31,0,1.31]){
          const a=x-v*d,b=z+u*d;
          if(w.collide(a,b,1.14))continue spots;
          for(const [,width,,,p] of w.street.get(a,b))if(closest(p,a,b).dist<1.16+width*.5)continue spots
        }
        const a=Math.atan2(v,u)+(rng()>.68?PI:0)+(rng()-.5)*.036;
        tiles.insert({x,y,z,a,sx,sz,kind:'car',seed:Math.floor(rng()*3072)},x,z);
        for(const d of [-1.31,0,1.31])w.circle(x-v*d,z+u*d,.929,'furniture');
        remaining--
      }
    }
  }
}
function renderProps(group,surface,lod,world,small){
  const m=new Batch();
  let glass,panes,wire;
  for(const o of group){
    m.at(o.x,o.y,o.z,o.a);
    if(o.musicSeat){if(lod<2)musicSeat(m,lod);continue}
    switch(o.kind){
      case 'union-court': courtArt(m,world,lod); break;
      case 'sports-field':
        if(o.model==='net'){
          drawNet(m,world,o,lod,lod<2?(wire??=new Batch()):null);
        }else{
          const bars=o.model==='rail'&&(!lod||lod===1&&o.detail.finish==='iron');
          fieldFixture(m,world,o,lod,bars?(wire??=new Batch()):null)
        }
        break;
      case 'basketball':
        selleryHoop(m,lod);
        if(lod<2)selleryGlass(panes??=new Batch(),o);
        break;
      case 'food-cart':
        if(lod<2)cartPrint(surface,small);
        foodCart(m,o,lod,lod<2?(panes??=new Batch()):null);
        break;
      case 'mall-pot': mallPlanter(m,o,lod); break;
      case 'mall-light': mallLamp(m,lod); break;
      case 'bus_shelter': glass=shelter(m,o,lod,world); break;
      case 'touring': tourer(m,lod); break;
      case 'street_lamp': lantern(m,lod,o.side); break;
      case 'traffic_signals': crossing(m,o,lod); break;
      case 'utility-pole': daytonPole(m,lod);break;
      case 'stop': stopSign(m); break;
      case 'bus_stop': bus(m); break;
      case 'flagpole': pole(m); break;
      case 'car': if(lod<2)car(m,o,lod); break;
      case 'bench': if(lod<2)bench(m,lod,o.color);break;
      case 'waste_basket': if(lod<2)basket(m,lod);break;
      case 'bicycle_parking': case 'bicycle_rental':
        if(lod<2)rack(m,o,lod,world);break;
      case 'picnic_table': if(lod<2)picnic(m);break
    }
  }
  if(!m.idx.length)return null;
  const obj=m.mesh(surface,lod<2);
  if(glass)attachPane(obj,glass);
  if(wire)attachPane(obj,fieldWire(wire));
  if(panes){
    const tint=new T.MeshBasicMaterial({color:0x78aec0,transparent:true,opacity:.16,
      depthWrite:false,side:T.DoubleSide,forceSinglePass:true});
    attachPane(obj,panes.mesh(tint,false))
  }
  obj.name='Campus furnishings';return obj
}

function attachPane(obj,pane){
  obj.add(pane);
  obj.geometry.addEventListener('dispose',()=>{
    pane.geometry.dispose();
    pane.material.dispose()
  })
}

function nearest(world,x,z,traffic){
  let best,score=Infinity;
  for(const [code,width,,,p] of world.street.get(x,z)){
    if(code===5||code===7)continue;
    const lane=code===1||code===2||code===3;
    const q=closest(p,x,z),s=q.dist-.5*width+(lane===traffic?0:7);
    if(s<score){score=s;best={...q,width,lane}}
  }
  return best
}

function clearOfTraffic(w,x,z,r,checkWalks=false){
  for(const [code,width,,name,p] of w.street.get(x,z)){
    if(code===7)continue;
    const roadway=code===1||code===2||code===3;
    const space=isStateRoad(name,p)?stateHalfWidth+.2+r:
      roadway?.5*width+r:checkWalks?Math.min(.5*width,.76)+r:0;
    if(space&&closest(p,x,z).dist<space)return false
  }
  return true
}

// Signal nodes commonly describe a controlled intersection or a stop line
// at road center. Find the curb on the driver's right, upstream.
function curb(w,x,z,p){
  if(!p?.lane)return;
  const c=Math.cos(p.angle),s=Math.sin(p.angle);
  const side=c*(z-p.z)-s*(x-p.x)<-.35?-1:1;
  for(const k of [side,-side])for(const setBack of [0,2,4.9,6.1,7.4,9.1,11]){
    for(const d of [.63,1.62,2.76]){
      const a=p.x-k*(s*(.5*p.width+d)+setBack*c);
      const b=p.z+k*(c*(.5*p.width+d)-setBack*s);
      if(!w.collide(a,b,.436)&&clearOfTraffic(w,a,b,.29,true))return [a,b,p.angle+k*PI/2]
    }
  }
}

// Room for a stop sign: off roads, bike paths and walks, 1.9 m from anything else, with no
// trunk or building in front of it for a driver at a, b, who may still be inside a garage.
function roomForSign(w,tiles,x,z,a,b){
  if(w.collide(x,z,.436)||!clearOfTraffic(w,x,z,.29,true))return false;
  if(w.street.get(x,z).some(([code,width,,,p])=>code===4&&closest(p,x,z).dist<.5*width+.29))return false;
  for(let t=.06;t<.5;t+=.06)if(['tree','building'].includes(w.collide(x+(a-x)*t,z+(b-z)*t,.2)))return false;
  return [...tiles.near(x,z,1.9)].every(o=>dist(o.x,o.z,x,z)>1.9)
}

// Each stop sign faces its traffic from the right-hand curb, beside the stop or
// the next free spot. Without room there it is left out, never put across the road.
function postStops(w,tiles,add){
  signs:for(const {x,z,u,v,street} of stopApproaches(w)){
    // The two on Park Street at Langdon Street are in wayfinding.js.
    if(street==='North Park Street'&&z<150)continue;
    for(const back of [.3,1,2,3,-1.5,-3,-4.5,4,5,6,7.5,9,11]){
      const at=roadAlong(w,x-u*back,z-v*back,u,v);
      if(!at)continue;
      const width=at.road[1],lane=[at.x-at.u*14-at.v*width*.25,at.z-at.v*14+at.u*width*.25];
      for(const d of [.63,1.1,1.62,2.2,2.76]){
        const side=width*.5+d,a=at.x-at.v*side,b=at.z+at.u*side;
        if(roomForSign(w,tiles,a,b,...lane)&&add('stop',a,b,Math.atan2(at.v,at.u)+PI/2))continue signs
      }
    }
  }
}

// Orient mapped furniture relative to the walkway. Reject objects on road
// centers or steep grades before registering any solid footprint.
// Seat, tabletop or rim heights of the models below. Posts stay solid.
const JUMPABLE={bench:.49,picnic_table:.81,waste_basket:1.07,bicycle_parking:1.05,
  bicycle_rental:1.05,'mall-pot':.48};
function gather(w){
  const tiles=new Grid(52),banners=new Grid(38);
  let serial=482;
  const add=(kind,x,z,a,side=0,color)=>{
    const y=w.altitude(x,z),wide=kind==='bench'||kind==='picnic_table',
      rack=kind==='bicycle_parking'||kind==='bicycle_rental';
    const r=kind==='utility-pole'?.164:kind==='mall-pot'?.555:kind==='mall-light'?.167:rack?.436:kind==='picnic_table'?.64:wide?.277:kind==='waste_basket'?.287:.099;
    if(y<.35||w.collide(x,z,r+.05)||!clearOfTraffic(w,x,z,r))return;
    const height=JUMPABLE[kind];
    const extent=wide?.695:rack?.86:0;
    const c=Math.cos(a)*extent,s=Math.sin(a)*extent;
    if(extent){
      const maxSlope=rack?.18:.27;
      for(const j of [-1,1]){
        const u=x+c*j,v=z+s*j;
        if(w.collide(u,v,r)||Math.abs(y-w.altitude(u,v))>maxSlope||!clearOfTraffic(w,u,v,r))return;
        if(rack&&(Math.abs(w.altitude(u-.62*Math.sin(a),v+.62*Math.cos(a))-y)>.117||
            Math.abs(w.altitude(u+.62*Math.sin(a),v-.62*Math.cos(a))-y)>.117))return;
      }
    }
    const obj={kind,x,y,z,a,seed:serial++*977,side,rental:kind==='bicycle_rental'};
    if(color!==undefined)obj.color=color;
    tiles.insert(obj,x,z);
    if(side)banners.insert(obj,x,z);
    const isDecor=kind==='bus_stop'||kind==='stop'||kind==='flagpole';
    if(!isDecor){
      w.circle(x,z,r,'furniture',{height});
      if(extent)for(const j of [-1,1])w.circle(x+c*j,z+s*j,r,'furniture',{height});
    }
    return obj
  };
  const accents=[
    [-103,188,.14,-1],[-154,180,.15,-1],[-212,171,.16,-1],[-265,163,.16,-1],
    [-118,244,.15,1],[-175,235,.15,1],[-227,227,.15,1],[-277,219,.15,1],
    [74.3,9.3,.04,-1],[-2.9,1,.21,1],[-65.3,-13.4,.22,1],
    [-20,114,.02,1],[41,115,.02,1],
    [-1141,708,1.57,1],[-1141,770,1.57,1],[-1141,816,1.57,1],
    [-1141,855,1.57,1],[-1141,889,1.57,1],[-1125,844,1.57,-1],
    [-693,494,.05,-1],[-644,492,.05,1],
  ];
  for(const [x,z,a,side] of accents)add('street_lamp',x,z,a+PI/2,side);
  for(const [kind,x,z,direction] of w.props){
    if(kind==='picnic_table'&&x>-40&&x<90&&z<15)continue;
    const traffic=['traffic_signals','stop','bus_stop'].includes(kind);
    const p=nearest(w,x,z,traffic);
    if(kind==='stop'){
      // Posted last, but counted here as before. The count picks the bikes in later racks.
      if(curb(w,x,z,p))serial++;
      continue
    }
    if(kind==='traffic_signals'){
      const place=curb(w,x,z,p);
      if(place)add(kind,...place);
      continue
    }
    let a=direction<0?(p?.angle??0):PI+direction*RAD;
    if(p&&direction<0&&(-Math.sin(a)*(p.x-x)+Math.cos(a)*(p.z-z)<0))a+=PI;
    if(kind==='bench'&&direction<0&&z<0&&x<120)a=PI;
    let side=0;
    if(kind==='street_lamp'){
      const onCampus=x>-2020&&x<201&&z>-198&&z<871;
      const spaced=[...banners.near(x,z,36)].every(t=>dist(t.x,t.z,x,z)>36);
      if(onCampus&&spaced&&p){
        a+=PI/2;side=1;
      }
    }
    if(kind==='flagpole')a=-.42;
    if(p&&p.dist<.47)continue;
    // Set mapped fixtures back behind State's curb. Parked bikes project
    // farther into the street than the U-shaped racks holding them.
    let at=z;
    if(x>213.5&&onStateMall(x,z)){
      const offset=z-streetCenter(x),gap=stateHalfWidth+(kind==='bicycle_parking'?1.18:.69);
      if(Math.abs(offset)<gap)at=streetCenter(x)+Math.sign(offset)*gap
    }
    add(kind,x,at,a,side)
  }
  lots(w,tiles);
  completeSignals(tiles,add);
  if(w.buildings.some(b=>b[0]===37751511))for(const side of [-1,1])
    add('bench',...watersPoint(side*5.112,3),watersFront.a+side*PI/2);
  parkBicycle(tiles,w);
  furnishMall(w,tiles,add);
  courtFurniture(w,add);
  postStops(w,tiles,add);
  selleryPosts(w,add);
  galleryRacks(w,tiles);
  placeCarts(w,tiles);
  courtProps(w,tiles);
  lakeshoreFixtures(w,tiles);
  recFixtures(w,tiles,add);
  if(w.daytonPole)add('utility-pole',606.49,582.66,-.781);
  if(w.buildings.some(b=>b[0]===484383229&&b[6]?.[0]?.length===52))musicSeats(tiles,add);
  return tiles
}

export class Street{
  constructor(scene,world,light){
    this.group=new T.Group();this.group.name='Street life';scene.add(this.group);
    this.surface=finish(light);this.world=world;
    this.contact=new StreetShadows(this.group,world);
    this.tiles=gather(world);this.compact=!!light.compact;
    this.visible=new Map();
    this.x=Infinity;this.z=Infinity;this.todo=[]
  }
  update(x,z,q,seconds){
    const {campusSignals,time}=this.surface.uniforms;
    setSignalClock(campusSignals.value,seconds??time?.value??0);
    const delta=dist(x,z,this.x,this.z),jump=delta>46;
    let shadows=false,rebatch=false;
    if(delta>8||this.q!==q){
      rebatch=true;
      if(this.q!==q&&this.surface.uniforms.cartPrint.value)cartPrint(this.surface,this.compact||!q);
      const grid=this.tiles,s=grid.step,range=[110,176,215][q]||176;
      this.x=x;this.z=z;this.q=q;
      const keep=new Set();this.todo=[];
      for(let i=Math.floor((x-range)/s);i<=Math.floor((x+range)/s);i++){
        for(let j=Math.floor((z-range)/s);j<=Math.floor((z+range)/s);j++){
          const items=grid.get(i*s,j*s);if(!items.length)continue;
          const d=dist(x,z,clamp(x,i*s,i*s+s),clamp(z,j*s,j*s+s));
          if(d>range)continue;
          const key=grid.key(i*s,j*s),old=this.visible.get(key);
          const lod=d<(q===0?9:18)?0:d<(q===0?48:76)?1:2;
          keep.add(key);
          if(lod!==old?.lod)this.todo.push({key,items,lod,d})
        }
      }
      this.todo.sort((a,b)=>a.d-b.d);
      for(const [key,entry] of this.visible)if(!keep.has(key)){
        if(entry.mesh){this.group.remove(entry.mesh);entry.mesh.geometry.dispose()}
        this.visible.delete(key)
      }
    }
    const start=performance.now();
    while(this.todo.length&&(jump||performance.now()-start<1.75)){
      const {key,items,lod,d}=this.todo.shift();
      const old=this.visible.get(key)?.mesh;
      if(old){this.group.remove(old);old.geometry.dispose()}
      const mesh=renderProps(items,this.surface,lod,this.world,this.compact||!q);
      if(mesh)this.group.add(mesh);
      this.visible.set(key,{mesh,lod,items});
      if(!lod)rebatch=true;
      if(d<45)shadows=true
    }
    if(rebatch)this.contact.update(this.visible);
    return shadows
  }
}

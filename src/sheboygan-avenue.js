/** Sheboygan Avenue, west of Hilldale: the apartments, offices and ramps along
 * the street and the towers on Segoe Road. Outlines and most heights come from
 * the map and lidar. Colors, materials and the order of windows follow street
 * photographs, see tests/hilldale-references.md. The backs are estimates. */
import {shade} from './mesh.js';
import {streetBuilding,survey,part,entrance,railing} from './street-kit.js';
import {face,belt,doors} from './landmark-corridor-kit.js';
import {STREET_BRICK as B,CUT_STONE as S,ENAMEL,IRON_SASH as I,MILK_GLASS,PANELS as P,PAINTED_SASH,SIDING,COLUMN,FAR_BRICK,LOUVRES} from './landmark-surfaces.js';

const SHINGLE=13;
const white=0xe9e6dd,black=0x25282a,asphalt=0x4b4846,pane=0xc3ced3,dark=0x8fa0a8;

/* ---- Roofs ---------------------------------------------------------------
 * Points are [along the wall, height, out of the wall], like the mesh. */
function slope(m,points,tint,tile){
  const [a,b,c]=points,y=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
  const p=y<0?[...points].reverse():points,w=Math.hypot(p[1][0]-p[0][0],p[1][2]-p[0][2])/3;
  if(p.length===3)m.tri(...p,tint,tile,w||2,2);else m.quad(...p,tint,tile,w||2,2)
}
/** A ridge parallel to the wall. Gable ends, or hips of the given length. */
function along(m,l,r,front,back,y,rise,hip,roof,end){
  const c=(front+back)/2,o=.45,f=front+o,b=back-o,L=l-o,R=r+o,A=l+(hip||-o),Z=r-(hip||-o),t=y+rise;
  slope(m,[[L,y,f],[R,y,f],[Z,t,c],[A,t,c]],...roof);
  slope(m,[[L,y,b],[R,y,b],[Z,t,c],[A,t,c]],...roof);
  if(hip){slope(m,[[L,y,f],[A,t,c],[L,y,b]],...roof);slope(m,[[R,y,f],[Z,t,c],[R,y,b]],...roof);return}
  m.tri([l,y,back],[l,y,front],[l,t,c],end[1],end[0],3,1);
  m.tri([r,y,front],[r,y,back],[r,t,c],end[1],end[0],3,1)
}
/** A gable that faces the street, with its ridge running back from the wall. */
function toward(m,l,r,front,back,y,rise,roof,end){
  const c=(l+r)/2,o=.4,drop=rise*o/(c-l),f=front+o,t=y+rise;
  m.tri([l,y,front],[r,y,front],[c,t,front],end[1],end[0],(r-l)/3.25,rise/3.25);
  for(const [x,s] of [[l-o,-1],[r+o,1]]){
    slope(m,[[x,y-drop,f],[c,t,f],[c,t,back],[x,y-drop,back]],...roof);
    if(m.buildingLod<2){
      // White boards along the slope of the gable.
      const a=[x,y-drop-.05,f+.02],b=[c,t-.05,f+.02],q=[[a[0],a[1]-.3,a[2]],[b[0],b[1]-.3,b[2]],b,a];
      m.quad(...(s>0?q.reverse():q),white,ENAMEL)
    }
  }
  m.tri([r,y,back],[l,y,back],[c,t,back],end[1],end[0],3,1)
}
function disc(m,x,y,z,r,tint,tile=ENAMEL){
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
    m.tri([x,y,z],[x+Math.cos(a)*r,y+Math.sin(a)*r,z],[x+Math.cos(b)*r,y+Math.sin(b)*r,z],tint,tile)
  }
}
const chimney=(m,x,y0,y1,z,w,brick)=>{
  m.box(x,(y0+y1)/2,z,w,y1-y0,1.1,brick[1],brick[0],3.25);
  if(m.buildingLod<2)m.box(x,y1+.08,z,w+.24,.2,1.34,shade(brick[1],.8),S)
};

/* ---- Walk-ups ----------------------------------------------------------- */
function pane1(m,x,y,w,h,{shutters,arch,cols=2,glass=pane}){
  const near=m.buildingLod===0;
  if(near)m.box(x,y+h/2,.02,w+.18,h+.16,.06,white,ENAMEL);
  m.panel(x,y+h/2,near?.056:.03,w,h,glass,PAINTED_SASH,cols,2);
  if(arch)for(let i=0,n=near?8:4;i<n;i++){
    const at=(k,f,z)=>[x+Math.cos(k*Math.PI/n)*w/2*f,y+h+Math.sin(k*Math.PI/n)*w/3*f,z];
    m.tri([x,y+h,.056],at(i,1,.056),at(i+1,1,.056),0x6e7f87,ENAMEL);
    if(near)m.quad(at(i,1,.06),at(i,1.2,.06),at(i+1,1.2,.06),at(i+1,1,.06),white,ENAMEL)
  }
  if(shutters)for(const s of [-1,1])m.panel(x+s*(w/2+.31),y+h/2+(arch?w/12:0),.05,.42,h+(arch?w/6:0),shutters,LOUVRES,1,Math.round(h/.12))
}
function deckAt(m,x,y,w,d,tint,rail='picket'){
  if(m.buildingLod===2){m.panel(x,y+.42,d*.8,w,1.15,shade(tint,rail==='lace'?.95:.62),ENAMEL);return}
  m.box(x,y-.1,d/2,w,.2,d,tint,ENAMEL);
  if(rail!=='lace'){railing(m,x-w/2+.04,x+w/2-.04,y+.02,d-.05,0,rail,tint);return}
  // White ornamental panels: open at the top and bottom, a plump middle.
  const l=x-w/2+.04,r=x+w/2-.04,f=d-.05;
  railing(m,l,r,y+.02,f,0,'picket',tint);
  if(m.buildingLod)return;
  const n=Math.round((r-l)/.46);
  for(let i=0;i<n;i++)m.panel(l+(r-l)*(i+.5)/n,y+.56,f+.02,.21,.5,tint,ENAMEL)
}
/** Columns of openings up a wall of n floors. A column is [fraction or
 * metres from the left, kind], where a kind is a window or a balcony. */
function rows(m,e,top,level,foot,{n,wall,columns,first=0,base=0}){
  const L=e.len,H=(top-base)/n,ground=Math.max(level(0),level(L/2),level(L));
  face(m,0,L,foot,top,wall[1],wall[0]);
  for(const [x,o] of columns)for(let k=first;k<n;k++){
    const y=base+k*H;
    if(y+1.9<ground)continue;
    if(o.deck){
      m.panel(x,y+.1+1.05,.03,o.w,2.1,dark,PAINTED_SASH,o.cols||3,1);
      deckAt(m,x,Math.max(y+.1,k?0:ground+.12),o.deck,o.d||1.3,o.tint,o.rail)
    }else if(m.buildingLod<2||o.far)pane1(m,x,y+(o.y??.9),o.w,o.h,o)
  }
}
/** The same rhythm along any wall, far away a single quad. */
function repeat(m,e,top,level,foot,{n,wall,pitch,kinds,base=0}){
  const L=e.len;
  if(L<2.2||m.buildingLod===2&&!kinds.some(k=>k.deck)){
    face(m,0,L,foot,L<2.2?top:base,wall[1],wall[0]);
    if(L>=2.2)m.quad([0,base,0],[L,base,0],[L,top,0],[0,top,0],wall[1],FAR_BRICK,Math.max(1,Math.round(L/pitch)),n);
    return
  }
  const c=Math.max(1,Math.round(L/pitch)),odd=c%2?0:1;
  rows(m,e,top,level,foot,{n,wall,base,columns:Array.from({length:c},(_,i)=>[L*(i+.5)/c,L<4?kinds.find(k=>!k.deck):kinds[(i+odd)%kinds.length]])})
}
const wallIndex=(plan,i)=>plan.walls.find(e=>!e.ring&&e.index===i);
function frame(m,b,e){m.at(e.x,b[3],e.z,e.angle);return e.len}

// Three walk-ups of whitewashed brick. Wings reach the street with a gable,
// tall chimney and nine arched windows. The third stands behind the others.
const gables={334112553:{15:.165},334112554:{15:.8},334112566:{2:.165,6:.8}};
function whitewashed(m,b,w,lod){
  const brick=[B,0xd0cbc1],fronts=gables[b[0]],far=b[0]===334112566,eave=b[4]-.9,roof=[asphalt,SHINGLE];
  const shutters=0x2f3634,win={w:1.25,h:1.15,y:.8,arch:true,shutters,far:true},H=eave/3;
  const gable=(m,e,top,level,foot)=>{
    const L=e.len,c=L*.49,d=level(c);
    rows(m,e,top,level,foot,{n:3,wall:brick,columns:[[L*.285,win],[L*.695,win]]});
    for(let k=1;k<3;k++)pane1(m,c,k*H+.8,1.25,1.15,win);
    const y=Math.max(0,d);
    face(m,c-.62,c+.62,y,y+2.1,0x2a2f2e,ENAMEL,.05);
    if(m.buildingLod===2)return;
    m.box(c,y+2.25,.14,1.7,.22,.3,0x39413e,ENAMEL);
    entrance(m,'',c,y,.05);
    for(let y1=y-.16,z=.6;y1>d-.35&&z<3.6;y1-=.17,z+=.3)m.box(c,y1,z/2,1.9,.17,z,0xaaa69c,S)
  };
  const side=(m,e,top,level,foot)=>repeat(m,e,top,level,foot,{n:3,wall:brick,pitch:3.6,kinds:[
    {w:2.3,deck:3.3,d:1.4,tint:0x3b3a37},{w:1.2,h:1.35,shutters}]});
  const trimmed=(m,e,top,level,foot)=>{side(m,e,top,level,foot);belt(m,0,e.len,top-.28,top+.1,.16,white,ENAMEL)};
  streetBuilding(m,b,w,lod,{
    eave,roof:asphalt,crown:{type:'none'},
    zones:[[{wall:brick,draw:trimmed}],[{wall:brick,draw:gable}]],pick:e=>fronts[e.index]?1:0,
    extra(m,b,plan,lod){
      for(const [i,at] of Object.entries(fronts)){
        const L=frame(m,b,wallIndex(plan,+i)),rise=2.9;
        toward(m,0,L,0,far?-79:-39,eave,rise,roof,brick);
        if(lod<2){disc(m,L/2,eave+rise*.52,.03,.52,white);disc(m,L/2,eave+rise*.52,.045,.38,0x3a4145)}
        chimney(m,L*at,0,eave+rise+.9,.3,1.55,brick)
      }
      // The wide part across the back.
      if(far){const L=frame(m,b,wallIndex(plan,0));along(m,0,L,0,-22,eave,2.9,0,roof,brick)}
      else{
        // Measured from the long south wall.
        const e=wallIndex(plan,37);frame(m,b,e);
        let l=0,r=0;
        for(let i=0,p=b[6][0];i<p.length;i+=2){
          const u=(p[i]-e.x)*e.dx+(p[i+1]-e.z)*e.dz,v=(p[i]-e.x)*e.nx+(p[i+1]-e.z)*e.nz;
          if(v>-22){l=Math.min(l,u);r=Math.max(r,u)}
        }
        along(m,l,r,-.4,-21,eave,2.7,0,roof,brick)
      }
    }
  })
}
// 4849 and 4859: red brick, white lace balconies, and a portico of four tall
// columns under a boarded pediment.
function portico(m,b,w,lod){
  const brick=[B,0x8f4b3b],eave=b[4]-.5,H=eave/3,roof=[asphalt,SHINGLE],shutters=0x34302f;
  const win={w:1.25,h:1.5,shutters},deck={w:2.9,deck:4.6,d:1.35,tint:white,rail:'lace'};
  const split=b[0]===332623600;
  const wing=(m,e,top,level,foot)=>{
    const L=e.len;
    rows(m,e,top,level,foot,{n:3,wall:brick,columns:[[L*.07,win],[L*.24,deck],[L*.42,win],[L*.56,win],[L*.75,deck],[L*.93,win]]});
    if(m.buildingLod<2)for(const f of [.33,.66])m.box(L*f,eave/2,.06,.09,eave,.09,white,ENAMEL)
  };
  // The portico of 4849 is drawn as two walls, so both halves share one order.
  const middle=(m,e,top,level,foot)=>{
    const L=e.len,half=split,small={w:2,deck:3,d:.9,tint:white,rail:'lace'};
    const all=half?e.index===4?[[L*.27,small],[L*.7,win]]:[[L*.3,win],[L*.73,small]]:[[L*.135,small],[L*.35,win],[L*.65,win],[L*.865,small]];
    rows(m,e,top,level,foot,{n:3,wall:brick,columns:all})
  };
  const side=(m,e,top,level,foot)=>repeat(m,e,top,level,foot,{n:3,wall:brick,pitch:4.1,kinds:[deck,win]});
  const street=split?[3,4]:[3];
  streetBuilding(m,b,w,lod,{
    eave,roof:asphalt,crown:{type:'coping',tint:white,h:.34,d:.2},
    zones:[[{wall:brick,draw:side}],[{wall:brick,draw:wing}],[{wall:brick,draw:middle}]],
    pick:e=>e.index===1||e.index===(split?6:5)?1:street.includes(e.index)?2:0,
    extra(m,b,plan,lod,w){
      const near=lod<2,first=wallIndex(plan,street.at(-1)),last=wallIndex(plan,street[0]);
      const L=first.len+(split?last.len:0);
      // Seen from the street, the wall with the higher number is on the left.
      frame(m,b,first);
      const grade=(u,v)=>{const [X,,Z]=m.point(u,0,v);return w.altitude(X,Z)-b[3]};
      toward(m,0,L,1.25,-9,eave+.5,3.5,roof,[SIDING,white]);
      m.box(L/2,eave+.18,.62,L,.64,1.26,white,ENAMEL);
      for(const f of [.02,.25,.75,.98]){
        const y=Math.min(0,grade(L*f,.85))-.05;
        m.cyl(L*f,(y+eave)/2,.86,.27,eave-y,white,lod?8:14,.23,ENAMEL,false);
        if(near)for(const [a,h] of [[y+.12,.3],[eave-.16,.22]])m.box(L*f,a,.86,.74,h,.74,white,ENAMEL)
      }
      if(near){
        disc(m,L/2,eave+2.1,1.27,.62,white);disc(m,L/2,eave+2.1,1.285,.48,0xa9aba8,LOUVRES);
        const d=Math.max(0,grade(L/2,.4)),z=.05;
        doors(m,L/2,d,z,1,white,pane);entrance(m,'',L/2,d,z);
        m.box(L/2,d+2.5,.3,3.1,.24,.55,white,ENAMEL);
        m.tri([L/2-1.6,d+2.62,.56],[L/2+1.6,d+2.62,.56],[L/2,d+3.25,.56],white,ENAMEL);
        for(const s of [-1,1])m.box(L/2+s*1.35,d+1.2,.2,.24,2.4,.3,white,ENAMEL)
      }
      // A low roof over the street wing, with louvred vents, and over the two behind.
      const e=wallIndex(plan,1),a=wallIndex(plan,split?6:5),W=Math.hypot(a.x-e.x-e.dx*e.len,a.z-e.z-e.dz*e.len);
      frame(m,b,a);along(m,0,W,0,-21,eave+.1,1.9,10,roof);
      if(near)for(const f of [.16,.84])m.box(W*f,eave+1.9,-7,1.5,1.3,1.5,white,LOUVRES);
      for(const i of split?[7,0]:[6,0]){const L=frame(m,b,wallIndex(plan,i));along(m,i?0:17,i?L-17:L,0,-21,eave+.1,1.9,10,roof)}
    }
  })
}
// 5001 and 5015: red brick under a hipped roof, white cornice and balconies.
function colonial(m,b,w,lod){
  const brick=[B,0x8d4636],roof=[asphalt,SHINGLE],eave=b[4]-.9;
  const win={w:1.15,h:1.5},deck={w:2.9,deck:5.6,d:1.35,tint:white,rail:'lace'};
  const draw=(m,e,top,level,foot)=>{
    const L=e.len,i=e.index;
    if(i>13&&i<61||L<3)return repeat(m,e,top,level,foot,{n:3,wall:brick,pitch:3.5,kinds:[{...deck,deck:3.1},win]});
    const columns=i===1||i===5||i===9||i===13?[[L/2,deck]]:[[L*.27,win],[L*.73,win]];
    rows(m,e,top,level,foot,{n:3,wall:brick,columns:L<6.5&&columns.length<2?[[L/2,{...deck,deck:L-1}]]:columns})
  };
  streetBuilding(m,b,w,lod,{
    eave,roof:asphalt,zones:[{wall:brick,draw}],crown:{type:'cornice',tint:white,d:.5},
    extra(m,b,plan,lod,w){
      const e=wallIndex(plan,13),z=wallIndex(plan,1),W=Math.hypot(z.x+z.dx*z.len-e.x,z.z+z.dz*z.len-e.z);
      frame(m,b,e);along(m,0,W,0,-15,eave+.2,3.5,8,roof);
      for(const x of [1.2,W-1.2])chimney(m,x,eave-.2,eave+3.9,-2.4,1.5,[B,0xa4533e]);
      const door=wallIndex(plan,7),L=frame(m,b,door);
      if(lod<2){
        const [X,,Z]=m.point(L/2,0,.6),d=Math.max(0,w.altitude(X,Z)-b[3]);
        doors(m,L/2,d,.06,1,white,pane);entrance(m,'',L/2,d,.06);
        for(const s of [-1,1])m.cyl(L/2+s*1.35,d+1.4,1.35,.19,2.8,white,lod?6:12,.17,ENAMEL,false);
        m.box(L/2,d+2.98,.75,3.5,.42,1.6,white,ENAMEL);
        railing(m,L/2-1.6,L/2+1.6,d+3.2,1.45,0,'picket',white)
      }
      // The two wings that run south.
      for(const [i,far] of [[62,36],[18,34]]){
        const a=wallIndex(plan,i),c=i===18;
        frame(m,b,a);
        if(c)along(m,a.len-far,a.len,0,-19,eave+.2,3.5,9,roof);else along(m,0,far,0,-19,eave+.2,3.5,9,roof)
      }
    }
  })
}
// 4833: buff brick, tall strips of windows and a brown mansard.
function mansard(m,b,w,lod){
  const buff=[B,0xa89a86],brown=[SHINGLE,0xf0c6ab],strip=[P,0x74402f],low=b[4]*.68;
  streetBuilding(m,b,w,lod,{
    zones:[{h:low,wall:buff,n:2,bays:[{p:3.9,w:1.45,h:1.5,y:.8,c:2,strip},{p:3.9,w:2.2,h:2,y:.25,c:2,balcony:{w:3,d:1.2,tint:0x3c302b,up:true}}],belt:0x3a2c26,beltTile:ENAMEL,beltHeight:.24},
      {wall:brown,n:1,bays:[{p:3.9,w:1.15,h:1.35,y:.75,c:2,frame:0x8f8574}]}],
    crown:{type:'coping',tint:0x3a2c26,h:.24,d:.24},roof:0x8b857c,
    extra(m,b,plan,lod,w){
      const L=frame(m,b,wallIndex(plan,1)),c=L*.5,[X,,Z]=m.point(c,0,.5),d=Math.max(0,w.altitude(X,Z)-b[3]);
      // Lit hall behind tall glass, between two piers.
      m.box(c,(d+low)/2,.12,3.1,low-d,.3,0xc2b193,S);
      m.panel(c,(d+2.3+low)/2,.285,2.2,low-d-2.7,0xffe3ad,MILK_GLASS,2,2);
      if(lod===2)return;
      for(const s of [-1,1])m.box(c+s*1.42,(d+low)/2,.34,.34,low-d,.5,0xa08d6e,S);
      doors(m,c,d,.29,1,0x4a3a31,0xf3e4c4);entrance(m,'',c,d,.29)
    }
  })
}
// Chapel Hill: cream brick, black balconies and white panels under the windows.
function chapelHill(m,b,w,lod){
  const strip=[P,0xe9e6de],win={p:3.7,w:2.4,h:1.3,y:.85,c:2,strip};
  streetBuilding(m,b,w,lod,{
    zones:[{wall:[B,0xd3cab5],n:3,bays:[{p:4.6,w:2.3,h:2.05,y:.25,c:2,glass:dark,balcony:{w:4,d:1.45,tint:black,rail:'picket'}},win,win]}],
    crown:{type:'eave',tint:white,d:.75,soffit:0xbdb9b0},roof:0xa8a49c
  })
}
// Cream brick walk-ups farther along: 5019, 5021, 5022 and 530 behind them.
function creamWalkup(m,b,w,lod){
  const n=b[5],hip=b[0]===332623611,wall=[B,0xcbbb98],win={w:1.5,h:1.25,y:.85,shutters:0x34312d};
  const eave=hip?b[4]-.5:b[4];
  const draw=(m,e,top,level,foot)=>repeat(m,e,top,level,foot,{n,wall,pitch:3.7,kinds:n===3?[win,{w:2.2,deck:3.1,d:1.3,tint:0x3a3835}]:[win]});
  streetBuilding(m,b,w,lod,{
    eave,zones:[{wall,draw}],crown:{type:'eave',tint:0xe2dccb,d:.55},roof:hip?asphalt:0xa8a49c,
    extra(m,b,plan){if(hip){const L=frame(m,b,wallIndex(plan,1));along(m,0,L,.1,-17.1,eave+.2,2.1,8,[asphalt,SHINGLE])}}
  })
}
// Red-brown brick with white strips of windows, at the west end.
function strips(m,b,w,lod){
  streetBuilding(m,b,w,lod,{
    zones:[{wall:[B,0x74463a],n:3,bays:[{p:4.2,w:1.25,h:1.25,y:.8,c:2,strip:[P,0xe4e1d8]}]}],
    crown:{type:'coping',tint:0xd8d4c9,h:.3,d:.14}
  })
}

/* ---- Towers ------------------------------------------------------------- */
// A pale edge at every floor, as on the slabs of the 1960s.
const edges=(b,n,tint,h,d)=>(m,_,plan,lod)=>{
  if(lod===2)return;
  for(const e of plan.walls)if(!e.ring&&e.len>3&&e.party<1){
    frame(m,b,e);
    for(let k=1;k<=n;k++)belt(m,0,e.len,b[4]*k/n-h,b[4]*k/n,d,tint,ENAMEL)
  }
};
function parkTower(m,b,w,lod){
  streetBuilding(m,b,w,lod,{
    zones:[{wall:[B,0x9a6f55],n:8,bays:[{p:4.1,w:3.3,h:1.45,y:.95,c:3,glass:dark}]}],
    crown:{type:'coping',tint:0xcfc8b9,h:.5,d:.14},extra:edges(b,8,0xcfc8b9,.26,.1)
  })
}
function hilldaleTower(m,b,w,lod){
  const strip=[P,0x66513f],pair={p:6.1,w:3.7,h:1.4,y:1.1,c:4,strip},edge=edges(b,8,0xa2937c,.2,.34);
  streetBuilding(m,b,w,lod,{
    zones:[{wall:[S,0xb5a58c],n:8,bays:[pair,{p:3.5,w:1.15,h:1.15,y:1.25,c:1},pair]}],
    crown:{type:'coping',tint:0x3b342e,h:.55,d:.2},
    extra(m,b,plan,lod){
      edge(m,b,plan,lod);
      if(!lod)for(const e of plan.walls){
        const L=frame(m,b,e),n=Math.round(L/1.15);
        for(let i=0;i<n;i++)m.box(L*(i+.5)/n,b[4]+.28,0,.4,.3,.3,0x3b342e,ENAMEL)
      }
    }
  })
}
// Hill Farms State Office Building. Green glass fills the two inner corners
// and the top floor.
function stateOffice(m,b,w,lod){
  const buff=[P,0xcba77d],green=0x6f9d92,sash=[P,0x4f7a70];
  const office=[{wall:buff,n:8,bays:[{p:3.4,w:2.95,h:1.75,y:1.25,c:3,glass:dark}]},
    {h:b[4]/9,wall:sash,n:1,bays:[{p:2.6,w:2.4,h:3.3,y:.4,c:2,r:2,glass:green,tight:true}]}];
  const atrium=[{wall:sash,n:9,bays:[{p:2.3,w:2.15,h:3.6,y:.3,c:2,r:2,glass:green,tight:true}]}];
  streetBuilding(m,b,w,lod,{
    zones:[office,atrium],pick:e=>e.part??0,
    split:e=>e.ring?null:[2,6].includes(e.index)?[part(e,0,9,1),part(e,9,e.len,0)]:[3,7].includes(e.index)?[part(e,0,e.len-9,0),part(e,e.len-9,e.len,1)]:null,
    crown:{type:'coping',tint:0x5d8077,h:.5,d:.2}
  })
}
// EO Madison Yards: pale frames, blue glass and balconies above a dark base.
function eoMadison(m,b,w,lod){
  const pale=[P,0xd6d9d8],glass=0x86a6b4,win={p:3.3,w:2.75,h:2.3,y:.45,c:2,glass};
  streetBuilding(m,b,w,lod,{
    zones:[{h:5.2,wall:[P,0x3a3f43],n:1,bays:[{p:4.4,w:3.7,h:3.6,y:.5,c:3,glass}]},
      {wall:pale,n:14,bays:[win,win,{...win,balcony:{w:3,d:1.3,tint:0x9fa6a9,rail:'glass'}}]}],
    crown:{type:'coping',tint:0xbfc4c5,h:.5,d:.14}
  })
}
// The dark glass offices next to it.
function glassOffice(m,b,w,lod){
  streetBuilding(m,b,w,lod,{
    zones:[{h:4.6,wall:[P,0x2b3034],n:1,bays:[{p:5,w:4.5,h:3.5,y:.4,c:3,glass:0x7f98a3}],belt:0x1f2326,beltTile:ENAMEL},
      {wall:[P,0x343b40],n:6,bays:[{p:3.2,w:2.95,h:2.75,y:.6,c:2,glass:0x6d8a98}]}],
    crown:{type:'coping',tint:0x1f2326,h:.7,d:.3}
  })
}
// Weston Place and the Venture: buff piers, dark red panels, and dark glass
// at the corners and on the top floors.
function segoeTower(m,b,w,lod){
  const buff=[B,0xc9a670],red=[P,0x5d2a26],metal=[P,0x3d4448],glass=0x7d949d,weston=b[0]===107454778;
  const bays=[{p:3.5,w:2.1,h:1.9,y:.7,c:2,strip:red,glass},{p:4,w:2.6,h:2.3,y:.3,c:2,glass,strip:metal,balcony:{w:3.3,d:1.3,tint:0x2e3335,rail:'picket'}},{p:3.5,w:2.1,h:1.9,y:.7,c:2,strip:red,glass}];
  const long=e=>!e.ring&&e.len>13;
  streetBuilding(m,b,w,lod,{
    zones:[{h:4.3,wall:[S,0x9b8f7d],n:1,bays:[{p:4.4,w:3,h:2.8,y:.5,c:3,glass}],belt:0x6f675b},{wall:buff,n:9,bays},
      {h:6.2,wall:metal,n:2,bays:[{p:3,w:2.6,h:2.5,y:.4,c:2,glass}]}],
    corner:Object.fromEntries(survey(b,w).walls.filter(e=>weston?false:long(e)).map(e=>[e.index,[4.2,0]])),cornerGlass:0xc4dde8,
    crown:{type:'eave',tint:0x2e3335,d:.9},
    // The glass corner is banded at every floor.
    extra(m,b,plan,lod){
      if(weston||lod===2)return;
      const floor=(b[4]-10.5)/9;
      for(const e of plan.walls.filter(long)){
        frame(m,b,e);
        for(let k=0;k<9;k++)m.box(2.1,4.3+k*floor+.2,.03,4.2,.4,.08,0xa9b4b8,ENAMEL)
      }
    }
  })
}
// Coventry: dark brick and timber balconies.
function coventry(m,b,w,lod){
  streetBuilding(m,b,w,lod,{
    zones:[{wall:[B,0x6e3e31],n:4,bays:[{p:4.4,w:2.4,h:2.1,y:.25,c:2,glass:dark,balcony:{w:3.8,d:1.6,tint:0x6b4a33,rail:'picket'}},{p:3.6,w:1.5,h:1.5,y:.9,c:2}]}],
    crown:{type:'coping',tint:0x4a352b,h:.4,d:.14}
  })
}

/* ---- Ramps and the rest ------------------------------------------------- */
// The state ramp, 4846: long dark slots between beige panels, and a stair
// tower with one small window per floor at the corner nearest Segoe Road.
function stateRamp(m,b,w,lod){
  const beige=[P,0xc4b49c],n=7,W=5.6;
  const stair=(m,e,top,level,foot)=>{
    const L=e.len;
    face(m,0,L,foot,top,beige[1],beige[0]);
    if(m.buildingLod<2)for(let k=0;k<n;k++){const y=top*(k+.38)/n;if(y>level(L/2)+.3)m.panel(L*.5,y+.7,.03,1.15,1.4,0x77868b,I,1,1)}
  };
  streetBuilding(m,b,w,lod,{
    zones:[[{type:'deck',n,wall:beige}],[{wall:beige,draw:stair}]],pick:e=>e.part??0,
    split:e=>e.index===1?[part(e,0,e.len-W,0),part(e,e.len-W,e.len,1)]:e.index===0?[part(e,0,W,1),part(e,W,e.len,0)]:null,
    crown:{type:'coping',tint:0xb0a086,h:.25,d:.06},plant:null,
    extra(m,b,plan){
      const L=frame(m,b,wallIndex(plan,1));
      m.box(L-W/2,b[4]+1.35,-W/2,W,2.7,W,beige[1],beige[0],3.25);
      m.box(L-W/2,b[4]+2.78,-W/2,W+.2,.16,W+.2,0xb0a086,ENAMEL)
    }
  })
}
// The ramp at Madison Yards: blank concrete toward the avenue, open decks
// toward Segoe Road. Two openings near the west end are boarded up.
function blankRamp(m,b,w,lod){
  const concrete=[ENAMEL,0xa9aaa6],frameTint=[P,0x2c2a28];
  const blank=(m,e,top,level,foot)=>{
    const L=e.len;
    face(m,0,L,foot,top,concrete[1],concrete[0]);
    if(m.buildingLod)return;
    for(let x=3.05;x<L-1;x+=3.05)face(m,x-.012,x+.012,Math.max(foot,level(x)),top,0x8f908d,ENAMEL,.008);
    face(m,0,L,top*.52,top*.52+.022,0x8f908d,ENAMEL,.008);
    if(e.index===3)for(const y of [Math.max(level(3),0)+.7,top-3.2])face(m,2.3,3.7,y,y+1.6,0x8a6446,P,.02)
  };
  streetBuilding(m,b,w,lod,{
    zones:[[{wall:concrete,draw:blank}],[{wall:frameTint,n:5,bays:[{p:3.1,w:2.3,h:1.9,y:.7,c:1,glass:0x9a9a90,blind:false}]}]],
    pick:e=>e.index===2?1:0,plant:null,crown:{type:'coping',tint:0xa3a4a0,h:.16,d:.02}
  })
}
function redCross(m,b,w,lod){
  streetBuilding(m,b,w,lod,{
    zones:[{wall:[B,0x8a5440],n:1,bays:[{p:5,w:3.6,h:1.6,y:1,c:3,glass:dark}]}],
    crown:{type:'coping',tint:0x54433a,h:.9,d:.35}
  })
}

const each=(ids,model)=>ids.map(id=>[id,model]);
export const sheboyganModels=new Map([
  ...each([334112553,334112554,334112566],whitewashed),
  ...each([332623600,332623599],portico),...each([332623606,332623607],colonial),
  ...each([332623601,332623605,332623611,332623613],creamWalkup),
  ...each([107454778,107454806],segoeTower),
  [330738155,mansard],[332623614,chapelHill],[332623609,strips],[107454777,coventry],
  [220682041,parkTower],[332623604,hilldaleTower],[430450674,stateOffice],
  [1171784690,eoMadison],[1175813036,glassOffice],
  [119917658,stateRamp],[1175813037,blankRamp],[119917659,redCross]
]);

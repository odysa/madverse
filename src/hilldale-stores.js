/** Store fronts of Hilldale that do not share the ordinary front in
 * hilldale-mall.js: Apple, lululemon, Sur La Table and the way in to Macy's.
 * Apple, Sur La Table and Macy's follow photographs. lululemon is an
 * estimate. See tests/hilldale-references.md. Names are lettered, never
 * logos. Each one draws a wall in local coordinates, left to right as seen
 * from the street. */
import {shade} from './mesh.js';
import {entrance,lettering} from './street-kit.js';
import {face,blade,belt,glazing,recess,doors,shelf,threshold} from './landmark-corridor-kit.js';
import {slopedAwning,mixedText} from './street-university-ave.js';
import {casework} from './street-displays.js';
import {STREET_BRICK as B,CUT_STONE as S,ENAMEL,IRON_SASH as I,MILK_GLASS,OAK,BRONZE} from './landmark-surfaces.js';

const ink=0x24272a,ivory=0xf6f1e6,limestone=0xd0c6b2,clear=0xccd7d9,steel=0x8f9496;
const signed=(m,e,text,signBot,signTop)=>m.uaveMetrics?.push({kind:'sign',wall:e.index,signBot,signTop,text});
const grade=(level,L)=>Math.max(level(0),level(L/2),level(L));

// A lit room behind an open front. Every surface faces the street.
function room(m,l,r,y,h,front,back,{wall=0xf1efe9,floor=0xcfcac0,ceiling=0xffffff}={}){
  const end=(x,a,b)=>m.quad([x,y,a],[x,y,b],[x,h,b],[x,h,a],shade(wall,.95),MILK_GLASS);
  face(m,l,r,y,h,wall,MILK_GLASS,back);
  end(l,front,back);end(r,back,front);
  shelf(m,l,r,y,back,front,floor,true,S);
  shelf(m,l,r,h,back,front,ceiling,false,MILK_GLASS)
}

/* ---- Apple --------------------------------------------------------------
 * A portal of pale panels, higher than the brick on each side of it. Five
 * panes of clear glass are as high as the opening, with the doors in the
 * middle one. The whole room behind them can be seen from the lawn. */
export const APPLE_DEPTH=8.5;
function table(m,x,y,z,near){
  const oak=0xc99a63,w=1.5,d=.95;
  m.box(x,y+.86,z,w,.1,d,oak,OAK);
  for(const a of [-1,1])for(const c of near?[-1,1]:[1])m.box(x+a*(w/2-.08),y+.4,z+c*(d/2-.08),.14,.82,.14,shade(oak,.94),OAK,0,true);
  if(!near)return;
  for(const a of [-.5,-.17,.17,.5]){
    const u=x+a,f=z+.18,t=z+.02;
    m.quad([u-.1,y+.93,f],[u+.1,y+.93,f],[u+.1,y+1.1,t],[u-.1,y+1.1,t],0x2b3036,ENAMEL)
  }
}
// Shelves of boxes behind an oak frame, along a side wall of the room.
function niche(m,x,side,y,z0,z1){
  const oak=0xc0905a,stock=[0xf4f3ef,0xe5e3dc,0x38404a,0xdb7a52,0x9db7c6,0xf4f3ef];
  const plate=(a,b,bot,top,inset,tint,tile)=>{
    const u=x+side*inset,[p,q]=side>0?[a,b]:[b,a];
    m.quad([u,bot,p],[u,bot,q],[u,top,q],[u,top,p],tint,tile)
  };
  // z runs from the street (z0) to the back (z1).
  plate(z0,z1,y+.75,y+2.35,.03,oak,OAK);plate(z0-.1,z1+.1,y+.87,y+2.23,.05,shade(oak,.55),OAK);
  const n=8,w=(z0-z1-.2)/n;
  for(let i=0;i<n;i++)for(let k=0;k<4;k++){
    const a=z0-.1-w*(i+.12),b=a-w*.76,bot=y+.92+k*.33;
    plate(a,b,bot,bot+(i+k)%3*.04+.17,.08,stock[(i*2+k)%6],0)
  }
}
export function apple(m,e,top,level,foot){
  const L=e.len,c=L/2,W=Math.min(13.4,L-1.2),l=c-W/2,r=c+W/2,g=grade(level,L),near=!m.buildingLod,far=m.buildingLod===2;
  const brick=0xd8d4ca,panel=0xd9dadb,out=.36,H=top+.5,head=g+(H-g)*.67,jamb=W*.085,a=l+jamb,b=r-jamb,pane=-.35;
  // White brick on a stone base beside the portal, under a dark coping.
  for(const [u,v] of [[0,l],[r,L]]){
    face(m,u,v,foot,top,brick,B);
    belt(m,u,v,foot,g+.45,.04,0xa9a6a0,S);belt(m,u,v,top-.1,top+.05,.12,0x3f4143,ENAMEL)
  }
  for(const [u,v] of [[l,a],[b,r]])face(m,u,v,foot,H,panel,ENAMEL,out);
  face(m,a,b,head,H,panel,ENAMEL,out);
  for(const [x,s] of [[l,-1],[r,1]])m.quad([x,foot,s>0?out:-.4],[x,foot,s>0?-.4:out],[x,H,s>0?-.4:out],[x,H,s>0?out:-.4],shade(panel,.86),ENAMEL);
  shelf(m,l,r,H,-.4,out,shade(panel,1.04),true,ENAMEL);
  // Nothing but sky is behind the top of the portal.
  m.quad([r,top-.1,-.4],[l,top-.1,-.4],[l,H,-.4],[r,H,-.4],shade(panel,.8),ENAMEL);
  face(m,a,b,foot,g+.02,limestone,S,out);
  m.uaveMetrics?.push({kind:'room',wall:e.index,l:a,r:b,depth:APPLE_DEPTH});
  if(far){
    face(m,a,b,g+.02,head,0xe9e7e0,MILK_GLASS,.02);
    face(m,a,b,head-.55,head,0xffffff,MILK_GLASS,.03);
    return
  }
  // Panel joints: twelve columns and one line at the head of the opening.
  if(near){
    for(let i=1;i<12;i++)face(m,l+W*i/12-.012,l+W*i/12+.012,i===1||i===11?foot:head,H,0x9da0a2,ENAMEL,out+.006);
    for(const [u,v] of [[l,a],[b,r]])face(m,u,v,head-.012,head+.012,0x9da0a2,ENAMEL,out+.006)
  }
  lettering(m,'APPLE',c,(head+H)/2,out+.02,2.2,.62,0xffffff);
  signed(m,e,'APPLE',head,H);
  room(m,a,b,g+.02,head,out,-APPLE_DEPTH);
  // Dark tracks between the light panels of the ceiling.
  for(let i=1;i<5;i++){
    const x=a+(b-a)*i/5;
    m.quad([x-.05,head-.01,-.9],[x-.05,head-.01,.5-APPLE_DEPTH],[x+.05,head-.01,.5-APPLE_DEPTH],[x+.05,head-.01,-.9],0x26292b,ENAMEL)
  }
  const sw=4.3,sh=2.25,sy=g+.75+sh/2,z=.04-APPLE_DEPTH;
  m.box(c,sy,z,sw+.06,sh+.06,.04,ink,ENAMEL);
  m.quad([c-sw/2,sy-sh/2,z+.05],[c+sw/2,sy-sh/2,z+.05],[c+sw/2,sy+sh/2,z+.05],[c-sw/2,sy+sh/2,z+.05],0x8cc6ea,MILK_GLASS);
  if(near)for(const [u,y,w,h,tint] of [[-.9,-.62,1.9,.7,0x3f7fb0],[.7,-.35,1.7,.9,0x2b5d8c],[.1,.5,2.6,.35,0xd6ecf7]])
    m.panel(c+u,sy+y,z+.06+Math.abs(u)*.01,w,h,tint,MILK_GLASS);
  for(const x of [-4,-1.45,1.45,4])for(let k=0;k<(near?3:1);k++)table(m,c+x*(b-a)/11.2,g+.02,-2.3-k*2.1,near);
  niche(m,a,1,g,-1.2,-5.6);niche(m,b,-1,g,-1.2,-5.6);
  // The joints of the clear glass, and the steel frame of the doors.
  const P=(b-a)/5,dl=c-P/2,dr=c+P/2,dh=Math.min(head-.35,g+2.75);
  for(let i=0;i<=5;i++)m.box(a+P*i,(g+head)/2,pane,.022,head-g,.05,0xaebcc0,ENAMEL);
  m.box(c,head-.14,pane,b-a,.03,.05,0xaebcc0,ENAMEL);
  for(const x of [dl,dr])m.box(x,(g+dh)/2,pane,.07,dh-g,.09,steel,ENAMEL);
  m.box(c,dh,pane,P+.07,.07,.09,steel,ENAMEL);m.box(c,g+.05,pane,P,.07,.09,steel,ENAMEL);
  m.box(c,(g+dh)/2,pane,.02,dh-g,.05,steel,ENAMEL);
  if(near)for(const s of [-1,1])m.box(c+s*.13,g+1.25,pane+.09,.035,1,.035,ink,BRONZE);
  entrance(m,'Apple Store, Hilldale',c,g,pane)
}

/* ---- Window displays ------------------------------------------------------ */
function figure(m,x,y,z,top,legs){
  const skin=0xe9e5dc;
  m.box(x,y+.03,z,.5,.06,.4,0xd8d3c8,ENAMEL,0,true);
  for(const s of [-1,1])m.tube([x+s*.1,y+.06,z],[x+s*.09,y+.92,z],.06,.085,legs,6,ENAMEL);
  m.tube([x,y+.9,z],[x,y+1.45,z],.15,.2,top,8,ENAMEL);
  for(const s of [-1,1])m.tube([x+s*.23,y+1.42,z],[x+s*.28,y+.92,z+.05],.055,.042,top,5,ENAMEL);
  m.tube([x,y+1.45,z],[x,y+1.56,z],.055,.05,skin,6,ENAMEL);
  m.tube([x,y+1.55,z],[x,y+1.82,z],.085,.07,skin,8,ENAMEL,0,true)
}
function rail(m,x,y,z,w,tints){
  for(const s of [-1,1])m.box(x+s*w/2,y+.8,z,.03,1.6,.03,0xb89a68,BRONZE);
  m.box(x,y+1.6,z,w+.03,.03,.03,0xb89a68,BRONZE);
  for(let i=0,n=Math.round(w/.16);i<n;i++){
    const u=x+w*((i+.5)/n-.5),tint=tints[(i>>1)%tints.length];
    m.quad([u-.055,y+.62,z+.16],[u+.055,y+.62,z+.16],[u+.055,y+1.5,z+.12],[u-.055,y+1.5,z+.12],tint,0)
  }
}

/* ---- lululemon ------------------------------------------------------------
 * The plan cuts the corner of the block, which is where a door would be.
 * Pale plaster above tall clear windows in black frames, and a soffit of
 * wood over the door. No photograph of this front was found. */
export const LULU_DEPTH=1.7;
const wear=[0x23262b,0x7a8f8a,0x9f2f3c,0xd7cdbd,0x46536b,0xb99a86];
export function lululemon(entry,text=true){
  return (m,e,top,level,foot)=>{
    const L=e.len,g=grade(level,L),near=!m.buildingLod,plaster=0xe6e1d6,wood=0xb07d4b,frame=0x202326;
    const head=Math.min(top-1.55,g+4.05),n=Math.max(1,Math.round(L/4.6)),edge=.38,W=(L-edge)/n;
    face(m,0,L,head,top,plaster,ENAMEL);
    belt(m,0,L,top-.16,top+.05,.16,frame,ENAMEL);
    belt(m,0,L,head-.02,head+.16,.1,frame,ENAMEL);
    for(let i=0;i<=n;i++)blade(m,i===0?edge/2:i===n?L-edge/2:edge/2+W*i,edge,foot,head,.06,plaster,ENAMEL);
    if(text&&L>4){
      lettering(m,'LULULEMON',L/2,(head+.2+top-.2)/2,.04,Math.min(L*.72,5.2),.62,ink);
      signed(m,e,'LULULEMON',head+.16,top-.16)
    }
    for(let i=0;i<n;i++){
      const l=edge/2+W*i+edge/2,r=l+W-edge,c=(l+r)/2,y=level(c);
      if(entry){
        const d=near?-1.1:0,half=.96;
        face(m,l,r,foot,y+.01,limestone,S);
        if(near){recess(m,l,r,y+.01,head,-d,wood,OAK);threshold(m,level,l,r,d,.2,y+.01)}
        face(m,l,r,y+2.5,head,wood,OAK,d);
        for(const [a,b] of [[l,c-half],[c+half,r]])glazing(m,a,b,y+.01,y+2.5,d,1,1,clear,I);
        doors(m,c,y+.01,d+.01,1,frame,0xe6ebe6);
        face(m,c-half,c+half,y+2.28,y+2.5,wood,OAK,d+.01);
        entrance(m,'Lululemon',c,y,d);
        continue
      }
      const sill=Math.max(level(l),level(r))+.3;
      face(m,l,r,foot,sill,frame,ENAMEL,.02);
      if(!near){glazing(m,l,r,sill,head,0,3,1,clear,I);continue}
      m.uaveMetrics?.push({kind:'room',wall:e.index,l,r,depth:LULU_DEPTH});
      room(m,l,r,sill,head,0,-LULU_DEPTH,{wall:0xe9e2d6,floor:0xb58a5c});
      // Wood slats on the middle of the back wall.
      for(let k=-4;k<=4;k++)m.panel(c+k*.19,(sill+head)/2,.03-LULU_DEPTH,.13,head-sill-.5,shade(wood,k%2?1:.9),OAK);
      if(i%2)for(const [k,s] of [-1,0,1].entries())figure(m,c+s*.85,sill,-.85+(s?.1:-.1),wear[(i+k)%6],wear[(i+k*2+3)%6]);
      else{
        figure(m,l+.65,sill,-.7,wear[(i+2)%6],wear[i%6]);
        rail(m,c+.55,sill,-.95,Math.min(1.9,W*.45),wear.map((_,k)=>wear[(k+i)%6]))
      }
      for(let k=0;k<=3;k++)m.box(l+(r-l)*k/3,(sill+head)/2,-.05,k%3?.035:.08,head-sill,.07,frame,ENAMEL);
      for(const v of [sill+.04,head-.75,head-.04])m.box(c,v,-.05,r-l,.06,.07,frame,ENAMEL)
    }
  }
}

/* ---- Sur La Table ----------------------------------------------------------
 * 712: tan split stone, a dark grey front with black and white awnings, red
 * doors, and a steel pylon before the next shop. */
export function surLaTable(m,e,top,level,foot){
  const L=e.len,g=grade(level,L),near=!m.buildingLod,dark=0x45484b,stone=0xc6ab85,base=Math.min(top-1.2,g+3.55);
  face(m,0,L,base,top,stone,S);belt(m,0,L,top-.2,top+.05,.16,0xa58c69,ENAMEL);
  face(m,0,L,base-.5,base+.1,dark,ENAMEL,.06);
  belt(m,0,L,base+.06,base+.18,.14,shade(dark,1.15),ENAMEL);
  lettering(m,'SUR LA TABLE',L*.46,(base+top)/2+.05,.05,Math.min(6.4,L*.5),.78,0x211b18);
  signed(m,e,'SUR LA TABLE',base+.2,top-.2);
  // Four windows and the door between the second and the third.
  const slots=[['w',.16],['w',.16],['d',.2],['w',.16],['w',.16],['b',.16]];
  let x=.35;const room=L-1.25;
  face(m,0,x,foot,base-.5,dark,ENAMEL);
  for(const [kind,share] of slots){
    const l=x,r=x+room*share,c=(l+r)/2,y=level(c);x=r;
    blade(m,l,.3,foot,base-.5,.1,dark,ENAMEL);
    if(kind==='b'){face(m,l,r,foot,base-.5,0x74777a,S);continue}
    if(kind==='d'){
      const d=near?-.45:0,half=Math.min(.97,(r-l)/2-.16);
      face(m,l,r,foot,y+.01,limestone,S);face(m,l,c-half,y,base-.5,dark,ENAMEL);face(m,c+half,r,y,base-.5,dark,ENAMEL);
      recess(m,c-half,c+half,y+.01,base-.5,-d,dark,ENAMEL);
      if(near)threshold(m,level,c-half,c+half,d,.2,y+.01);
      if(half>.9)doors(m,c,y+.01,d,1,0xa3262b,0xe6ebe6);else glazing(m,c-half,c+half,y+.01,y+2.3,d,2,1,clear,I);
      glazing(m,c-half,c+half,y+2.3,base-.5,d+.01,2,1,clear,I);
      if(near)mixedText(m,'712',c,y+2.52,d+.03,.5,.2,ivory);
      entrance(m,'Sur La Table',c,y,d);
      continue
    }
    const sill=y+.75,d=near?-.3:0;
    face(m,l,r,foot,sill,0x34373a,S,.03);belt(m,l,r,sill-.06,sill+.02,.08,0x26282a,ENAMEL);
    recess(m,l+.15,r-.15,sill,base-.5,-d,dark,ENAMEL);
    glazing(m,l+.15,r-.15,sill,base-.5,d,1,1,clear,I);
    if(near){
      casework(m,c,sill,d+.16,r-l-.5,.2,.2,0xc8a06d);
      for(let k=0,n=4;k<n;k++)m.cyl(l+.4+(r-l-.8)*k/(n-1),sill+.31,d+.16,.1,.2,[0xb3262b,0xe8e2d2,0x2d4a63,0xd98a35][k%4],8,.11,ENAMEL)
    }
    slopedAwning(m,l+.18,r-.18,g,base-.02,.85,0xf0ede4,0x1f2122,{wall:e.index,shop:'SUR LA TABLE'})
  }
  blade(m,x,.3,foot,base-.5,.1,dark,ENAMEL);face(m,x,L,foot,base-.5,0x74777a,S);
  pylon(m,L-.45,foot,top)
}
// Rust-colored steel on both sides of a pale insert, higher than the roof.
export function pylon(m,x,foot,top){
  m.box(x,(foot+top+.9)/2,.16,.3,top+.9-foot,.34,0xb9bcbd,ENAMEL,0,true);
  for(const s of [-1,1])m.box(x+s*.24,(foot+top+.55)/2,.2,.16,top+.55-foot,.42,0xa85a2c,ENAMEL,0,true);
  if(!m.buildingLod)for(let y=1.2;y<top;y+=1.25)m.box(x,y,.35,.32,.05,.03,0x6f7375,ENAMEL)
}

/* ---- Macy's -----------------------------------------------------------------
 * The hall on Price Place: glass in dark green frames under a bowed roof,
 * between brick piers on stone bases, with a low pavilion on each side. */
export function macysHall(m,e,top,level,foot){
  const L=e.len,c=L/2,g=level(c),near=!m.buildingLod,green=0x20382f,brick=0x8c4b38,tan=0xc9a77d;
  const W=Math.min(10.4,L-6),l=c-W/2,r=c+W/2,spring=Math.min(top-2,g+6),rise=Math.min(2.6,top+1.3-spring),d=near?-.35:0,n=m.buildingLod?6:12;
  const bow=t=>spring+rise*(1-(2*t-1)**2);
  face(m,l,r,foot,g+.02,limestone,S);
  face(m,l,r,spring,top,tan,ENAMEL,d-.03);
  recess(m,l,r,g+.02,spring,-d,green,ENAMEL);
  glazing(m,l,r,g+2.5,spring,d,8,3,clear,I);
  for(let i=0;i<n;i++){
    const u=l+W*i/n,v=l+W*(i+1)/n,a=bow(i/n),b=bow((i+1)/n);
    m.quad([u,spring,.02],[v,spring,.02],[v,b,.02],[u,a,.02],0x7f989c,ENAMEL);
    m.quad([u,a,.3],[v,b,.3],[v,b+.34,.3],[u,a+.34,.3],green,ENAMEL);
    m.quad([u,a+.34,.3],[v,b+.34,.3],[v,b+.34,-.6],[u,a+.34,-.6],shade(green,1.2),ENAMEL);
    m.quad([v,a>b?b:b,0],[u,a,0],[u,a,.3],[v,b,.3],shade(green,.6),ENAMEL);
    // The back of the bow, above the roof.
    m.quad([v,spring,-.6],[u,spring,-.6],[u,a+.34,-.6],[v,b+.34,-.6],shade(tan,.8),ENAMEL);
    if(near&&i)face(m,u-.035,u+.035,spring,a,green,ENAMEL,.05)
  }
  m.box(c,spring,.06,W,.16,.14,green,ENAMEL);
  lettering(m,"MACY'S",c,spring-.95,d+.12,4.6,1,0xfbf8ef);
  lettering(m,'HILLDALE',c,spring+rise*.42,.07,3,.42,0xe9efe8);
  signed(m,e,"MACY'S",spring-1.5,spring-.4);
  entrance(m,"Macy's",c,g,d);
  doors(m,c,g+.02,d,2,green,0xe6ebe6);
  for(const [a,b] of [[l,c-1.92],[c+1.92,r]])glazing(m,a,b,g+.02,g+2.5,d,2,1,clear,I);
  m.box(c,g+2.5,d+.08,W,.14,.14,green,ENAMEL);
  for(const s of [-1,1]){
    const p=s<0?l-.45:r+.45,[a,b]=s<0?[0,l-.9]:[r+.9,L],mid=(a+b)/2,y=level(mid),H=Math.min(top,g+5);
    // A brick pier on a stone base, then the pavilion.
    m.box(p,(foot+g+2.2)/2,.2,.9,g+2.2-foot,.5,limestone,S);m.box(p,(g+2.2+spring+.5)/2,.2,.86,spring+.5-g-2.2,.44,brick,B);
    m.box(p,spring+.56,.2,1,.14,.6,limestone,S);
    face(m,Math.min(p-.45,p+.45),Math.max(p-.45,p+.45),spring,top,tan,ENAMEL);
    face(m,a,b,foot,y+.35,limestone,S);face(m,a,b,y+3,top,tan,ENAMEL);
    glazing(m,a,b,y+.35,y+3,0,2,2,clear,I);
    m.box(mid,y+3.04,.07,b-a,.14,.14,green,ENAMEL);
    m.box(mid,H,.5,b-a,.24,1,green,ENAMEL);
    if(near)m.box(s<0?a+.16:b-.16,(foot+H)/2,.12,.32,H-foot,.24,brick,B)
  }
}

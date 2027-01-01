import {cross,vec,unit,rgb,shade} from './mesh.js';
import {clamp,TAU,PI} from './geo.js';

// Signed surface codes share one draw with the campus texture array.
export const cloth=-1,denim=-2,knit=-3,nylon=-4,skin=-5,hair=-6,
  lens=-7,leather=-8,metal=-9,rubber=-10,fleece=-11,helmet=-12,eye=-13;
const zip=0x878680,buckle=0x282828;
export const sides=[-1,1];
export function mark(m,tile,fn){
  const start=m.tile.length;fn();
  for(let i=start;i<m.tile.length;i++)if(!m.tile[i])m.tile[i]=tile
}
export function cord(m,pts,r,color,tile=0,n=5){
  for(let i=1;i<pts.length;i++)m.tube(pts[i-1],pts[i],r,r,color,n,tile)
}
// Reuse the pedal joint for a vertical cup on the Terrace. The tabletop
// is 63 mm below the joint. Keep the sleeve inside the tapered contact
// surface used by the finger solver, including at its rolled upper edge.
export function coffeeCup(m,detail){
  const shell=0xeee5d7,kraft=0xba8957,lid=0x373839;
  const n=[8,12,18][detail];
  m.cyl(0,.002,0,.03,.128,shell,n,.043);
  if(!detail){
    m.cyl(0,.002,0,.0359,.066,kraft,n,.04145);
    m.cyl(0,.072,0,.0466,.016,lid,n,.04);
    return
  }
  // A small red line just below the lid matches the takeaway cups
  // served at the counters. The corrugated sleeve has two cut edges.
  m.cyl(0,.052,0,.04150,.0041,0x9a3634,n,.04205,0,false);
  const ring=(rows,color,tile)=>surface(m,rows.length,n,(i,t)=>{
    const [height,radius,shadeAt]=rows[i];
    return {p:[radius*Math.sin(t),height,radius*Math.cos(t)],tint:shade(color,shadeAt)}
  },tile,false);
  ring([
    [-.0314,.0328,.59],[-.0306,.03581,.88],[.0343,.04142,1.09],[.035,.0393,.72]
  ],kraft,leather);
  // Rolled snap bead, tapered skirt, raised drinking lip and inset well.
  const rim=.0804;
  const outer=.0398,inner=.0292;
  ring(detail===2?[
    [.063,.0423,.54],[.0635,.0461,.78],[.066,.0468,1.28],
    [.0672,.0435,.71],[.072,.043,.92],[.078,.0416,1.26],[rim,outer,1.17]
  ]:[
    [.063,.0423,.68],[.064,.0468,.96],[.068,.0435,.84],[rim,outer,1.23]
  ],lid,rubber);
  const edge=(radius,count=n)=>Array.from({length:count},(_,i)=>{
    const t=TAU*i/count;
    return [radius*Math.sin(t),radius*Math.cos(t)]
  }).flat();
  const top=[edge(outer),edge(inner)];
  if(detail===2){
    // A real cut in the rim. Use its boundary for both the short wall
    // and the darker bottom so there is no floating painted detail.
    const sip=edge(1,10).map((v,i)=>i%2?-.03478+.00247*v:.00738*v);
    surface(m,2,10,(i,t,j)=>({
      p:[sip[j*2],i?rim-.00159:rim,sip[j*2+1]],
      tint:i?0x101010:0x202323
    }),rubber,false);
    top.push(sip);
    m.flat([sip],rim-.00159,0x141210)
  }
  m.flat(top,rim,0x434443,rubber);
  ring([[rim,inner,1.14],[.0752,.0274,.67]],lid,rubber);
  m.flat([edge(.0274)],.0752,0x343634,rubber)
}

// Central differences across displaced rings keep both tailored surfaces and
// small creases smooth. Each ring closes with a duplicate texture seam.
export function surface(m,rows,n,sample,mat,cap=true){
  const start=m.tile.length,verts=[];
  for(let i=0;i<rows;i++){
    const ring=[];
    for(let j=0;j<n;j++)ring.push(sample(i,j/n*TAU,j));
    verts.push(ring)
  }
  for(let i=0;i<rows;i++){
    const before=verts[Math.max(0,i-1)],after=verts[Math.min(rows-1,i+1)];
    const ring=verts[i];
    for(let j=0;j<=n;j++){
      const k=j%n,{p,tint,uv,tile=mat}=ring[k];
      const dy=vec(before[k].p,after[k].p);
      const dx=vec(ring[(k+n-1)%n].p,ring[(k+1)%n].p);
      const normal=unit(cross(dx,dy));
      m.v(p,normal,rgb(tint),uv?.[0]??j/n,uv?.[1]??p[1],tile);
      if(i&&j){
        const v=start+i*(n+1)+j;
        m.idx.push(v-n-2,v-n-1,v,v-n-2,v,v-1)
      }
      if(cap&&j>1&&j<n){
        const v=start+i*(n+1);
        if(!i)m.idx.push(v,v+j,v+j-1);
        if(i===rows-1)m.idx.push(v,v+j-1,v+j)
      }
    }
  }
}
const round=(v,k)=>Math.sign(v)*Math.abs(v)**k;
// Sections are height, width and depth radii, center offset and occlusion.
// A little asymmetry in both ring height and radius models cloth bunching.
function sew(m,sections,n,dye,tile,phase=0,fold=0,power=.91){
  surface(m,sections.length,n,(i,u)=>{
    const [h,w,d,z=0,t=1,alternate]=sections[i];
    const f=i/(sections.length-1);
    const s=Math.sin(u),c=Math.cos(u);
    const bend=phase+u*2.0+6.1*h;
    const crease=.55*Math.sin(53*h+1.35*Math.cos(bend))+.28*Math.sin(91*h+3*u+phase)+.19*Math.sin(33*h-u*3);
    const ripple=fold*Math.min(1,9*f,9-9*f)*(.25*Math.sin(u*6+phase+4*h)+crease);
    const lift=fold*Math.min(1,5*f,5-5*f)*(1.1*Math.cos(bend)+.77*Math.sin(u*3+phase));
    const p=[round(s,power)*(w+ripple),h+lift,z+round(c,power)*(d+.94*ripple)];
    const ao=fold?1+.056*crease+.022*Math.cos(4*u+h*17):1;
    return {p,tint:shade(alternate??dye,t*ao)}
  },tile)
}
// Follow the measured garment with a rounded, padded cross section. The
// width axis turns from the shoulder across the chest and under the arm.
function webbing(m,s,bag,high,{path,buckle:clip}){
  const curve=[];
  for(let i=0;i<path.length;i++){
    const a=path[i],b=path[i+1];
    curve.push(a);
    if(high&&i<7){
      const prev=path[i-1]||a,after=path[i+2];
      curve.push(a.map((v,j)=>(9*(v+b[j])-prev[j]-after[j])*.0625))
    }
  }
  const centers=curve.map(([x,y,z])=>[s*x,y,z]);
  const sections=curve.map(([,,,radius,nx,ny,nz],i)=>{
    const axis=unit(vec(centers[Math.max(0,i-1)],centers[Math.min(curve.length-1,i+1)]));
    const side=unit(cross(axis,[s*nx,ny,nz]));
    const normal=cross(side,axis);
    return {side,normal,radius}
  });
  surface(m,curve.length,high?8:4,(i,u)=>{
    const {side,normal,radius}=sections[i];
    const a=u+(high?0:PI*.25),dx=round(Math.sin(a),.46),dn=round(Math.cos(a),.52);
    const w=radius*dx*(high?1:1.13),h=(radius>.018?.0065:.0038)*dn;
    const p=centers[i].map((v,j)=>v+w*side[j]+h*normal[j]);
    const edge=Math.abs(dx)>.97;
    return {p,tint:shade(bag,(edge?.71:dn>0?1.09:.83)*(radius>.018?1:.79))}
  },nylon);
  // Tip the buckle to lie flush with the curved webbing.
  const [x,y,z]=clip;
  m.at(s*x,y,z,-.239*s);
  m.box(0,0,0,.051,.038,.014,buckle,rubber);
  if(high){
    m.box(0,0,.007,.037,.029,.005,shade(bag,.88),nylon);
    m.box(0,0,.011,.045,.005,.005,0x565956,metal)
  }
  m.at()
}
function straps(m,s,bag,high,fit){
  if(fit)return webbing(m,s,bag,high,fit);
  // Flat, padded canvas follows the tops of the shoulders and then
  // narrows to flexible webbing where it wraps around the waist.
  const path=[
    [.093,.51,-.157,.024],[.109,.581,-.131,.031],[.125,.606,-.07,.031],
    [.132,.608,.005,.031],[.131,.584,.083,.03],[.123,.532,.124,.03],
    [.119,.44,.137,.028],[.123,.347,.127,.024],[.139,.288,.114,.018],
    [.161,.248,.086,.017],[.188,.214,.047,.016],[.195,.192,-.047,.016],
    [.164,.162,-.137,.017],[.126,.132,-.208,.018]
  ];
  const pt=(i,t)=>{
    const [x,y,z,r]=path[i],a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)];
    const normal=unit([s*.39,b[2]-a[2],a[1]-b[1]]);
    const bend=Math.max(0,(i-7)/6);
    const v=[s*(x+t*r*(1-bend)),y+t*r*bend,z-(x-.085)*t*.28];
    return {v,normal}
  };
  for(let i=1;i<path.length;i++){
    for(const sign of [-1,1]){
      const a=pt(i-1,sign),b=pt(i,sign),A=pt(i-1,0),B=pt(i,0);
      A.v[2]+=.005;B.v[2]+=.005;
      const shadeAt=i<8?1.09:.74;
      const norm=unit([s*(sign*.36+.2),b.normal[1]*2,b.normal[2]*2]);
      m.quad(a.v,b.v,B.v,A.v,shade(bag,shadeAt*(sign<0?.94:1)),nylon,1,1,0,0,norm);
      if(high)cord(m,[a.v,b.v],.0035,shade(bag,.73),nylon,4)
    }
  }
  const x=.122,y=.395,z=.135;
  m.box(s*x,y,z,.053,.046,.021,buckle,nylon);
  if(high){
    m.box(s*x,y,z+.014,.036,.027,.008,shade(bag,.79),nylon);
    m.box(s*x,y,z+.021,.047,.006,.006,0x535755,nylon)
  }
}
// The pack and its details share the body joint. Sample the actual two
// triangles of each fabric cell when laying down a zipper or a strap.
// This keeps a small pull against its pocket even on the coarser mesh.
function panel(m,rows,n,dye,style,k=.68){
  const rings=rows.map(([h,w,d,z,t=1,c=dye])=>Array.from({length:n},(_,i)=>{
    const a=TAU*i/n,s=round(Math.sin(a),k),r=round(Math.cos(a),k);
    const crease=.58*Math.sin(5*a+37*h+style)+.42*Math.cos(3*a-53*h-style);
    const p=[(w+.0026*crease)*s,h,z+(d+.0032*crease)*r];
    return {p,tint:shade(c,t*(1+.076*crease-.078*s*s))}
  }));
  surface(m,rings.length,n,(i,u,j)=>rings[i][j],nylon);
  // u is angular position across the outer face, from left to right.
  const face=(u,y,offset=.0015)=>{
    let i=1;
    while(i<rows.length-1&&y>rows[i][0])i++;
    const x=n*(.5-u*.25),j=Math.floor(x),s=x-j;
    const t=clamp((y-rows[i-1][0])/(rows[i][0]-rows[i-1][0]));
    const a=rings[i-1][j].p,c=rings[i][j+1].p;
    const b=s>t?rings[i-1][j+1].p:rings[i][j].p;
    const lo=Math.min(s,t),hi=Math.max(s,t);
    const p=a.map((q,j)=>q*(1-hi)+b[j]*(hi-lo)+c[j]*lo);
    p[2]-=offset;
    return p
  };
  face.columns=n/4;face.rows=rows;
  return face
}
function rollTop(m,face,bag,high,style){
  const belt=style&1?0x332f2d:0x644336;
  const flap=panel(m,[
    [.372,.124,.017,-.279,.49],[.381,.142,.03,-.274,.86],
    [.458,.147,.035,-.267,1.12],[.515,.151,.048,-.246,1.02],
    [.552,.149,.073,-.201,1.08],[.574,.137,.061,-.191,.91]
  ],high?12:8,shade(bag,.935),style,.58);
  for(const s of sides){
    const strap=(u,f,y,o=.004)=>{
      // Canvas changes width at the edge of the flap. Keep each
      // leather strap a constant width as it turns under that edge.
      const p=f(.274*s,y,o);
      p[0]=s*.083+u;return p
    };
    const edge=u=>[strap(u,flap,.541),strap(u,flap,.515),strap(u,flap,.458),
      strap(u,flap,.381),strap(u,flap,.372),strap(u,face,.32,.01),strap(u,face,.231)];
    const a=edge(-.012),b=edge(.012);
    for(let j=1;j<a.length;j++)m.quad(a[j-1],b[j-1],b[j],a[j],belt,leather);
    const [x,y,z]=strap(0,face,.32,.009);
    m.box(x,y,z,.039,.046,.015,0x282828,rubber);
    if(high){
      m.box(x,y,z-.008,.029,.031,.005,shade(belt,1.21),leather);
      m.box(x,y+.009,z-.012,.038,.006,.005,0x989085,metal);
      m.box(x,y-.017,z-.009,.028,.003,.004,0x4e4d44,metal);
      const pin=strap(0,flap,.421,.005);
      m.tube(pin,[x,.421,pin[2]-.0017],.0039,.0035,0xb09877,6,metal,0,true)
    }
  }
}
// A reinforced side pocket, cinch rim and double-walled bottle.
function sidePocket(m,bag,high,style){
  m.at(-.15,0,-.193);
  const trim=shade(bag,.71),cap=0x28292a;
  const bottle=[0x778784,0x54647a,0x956144][style%3];
  if(high){
    sew(m,[[.139,.033,.036,0,.66],[.172,.045,.046],[.253,.042,.044,0,1.04],
      [.269,.043,.045,0,.76],[.278,.043,.045,0,1.11],[.281,.037,.041,0,.6]],
      8,trim,nylon,style,.002,.81);
    sew(m,[[.272,.035,.035,0,.49],[.283,.035,.035,0,.84],
      [.354,.035,.035],[.367,.025,.025]],8,bottle,metal);
    sew(m,[[.366,.028,.028,0,.6],[.371,.029,.029],[.39,.029,.029],
      [.395,.024,.024,0,1.4]],8,cap,rubber)
  }else{
    m.cyl(0,.212,0,.037,.138,trim,6,.045,nylon);
    m.cyl(0,.322,0,.036,.097,bottle,6,.028,metal,false);
    m.cyl(0,.38,0,.029,.027,cap,6,.029,rubber)
  }
  m.at()
}
function carryLoop(m,h,trim){
  const path=[[-.053,.514],[-.049,h-.018],[-.036,h-.004],
    [0,h],[.036,h-.004],[.049,h-.018],[.053,.514]];
  surface(m,path.length,4,(i,u)=>{
    const [x,y]=path[i],a=path[Math.max(i-1,0)],b=path[Math.min(i+1,6)];
    const [dx,dy]=unit([b[0]-a[0],b[1]-a[1],0]);
    const angle=u+PI/4,r=.0067*Math.cos(angle);
    return {p:[x-dy*r,y+dx*r,-.161+.019*Math.sin(angle)],tint:shade(trim,1+.19*Math.cos(angle))}
  },nylon,false)
}
export function backpack(m,bag,high,style,fit){
  const kind=(style^(style>>2))&3;
  const roll=kind===0,school=kind===1,commute=kind===2,trail=kind===3;
  const n=high?16:8,trim=shade(bag,.58),lit=shade(bag,trail?1.23:1.14);
  const base=school&&style%3?0x90613d:trim;
  const face=panel(m,[
    [.077,.112,.061,-.181,.61,base],[.096,commute?.132:.141,.084,-.18,.93,base],
    [.145,.151,.094,-.185,1,base],[.159,.153,.095,-.186,.89],
    [.231,.154,.101,-.186,1.04],[.367,trail?.154:.148,commute?.104:.093,-.186,1.02],
    [.471,school?.132:.143,commute?.096:.084,-.168,1.08],
    [.516,roll?.14:school?.106:.122,.073,-.155,1.11],
    [.541,roll?.127:.077,.054,-.152,1.04],[.546,roll?.116:.038,.043,-.15,.91]
  ],n,bag,style,roll?.54:commute?.84:school?.726:.653);
  for(const s of sides)straps(m,s,bag,high,fit);
  if(commute||trail)sidePocket(m,bag,high,style);
  const ribbon=(f,from,to,h,color,mat=nylon,lift=.002)=>{
    // Split the tape at every fold in the pocket, also on low detail.
    const [x,y]=from,dx=to[0]-x,dy=to[1]-y;
    const ticks=[0,1];
    for(let j=1-f.columns;j<f.columns;j++){
      const t=(j/f.columns-x)/dx;
      if(t>0&&t<1)ticks.push(t)
    }
    if(dy&&mat!==rubber)for(const [h] of f.rows){
      const t=(h-y)/dy;
      if(t>0&&t<1)ticks.push(t)
    }
    ticks.sort((a,b)=>a-b);
    let a,b;
    for(const t of ticks){
      const u=x+dx*t,v=y+dy*t;
      const c=f(u,v-h/2,lift),d=f(u,v+h/2,lift);
      if(t)m.quad(b,d,c,a,color,mat);
      a=c;b=d
    }
  };
  const zipper=(f,start,end)=>{
    ribbon(f,start,end,.017,trim,nylon,.003);
    if(!high)return;
    ribbon(f,start,end,.0031,0x676761,leather,.0044);
    const [u,y]=start;
    const p=f(u,y,.0048);
    m.box(...p,.013,.014,.008,zip,metal);
    cord(m,[p,f(u+.009,y-.016,.012),f(u+.034,y-.043,.008)],.0037,0x63615d,metal,4)
  };
  if(roll){
    rollTop(m,face,bag,high,style);
    zipper(face,[-.466,.203],[.466,.203])
  }else if(school){
    const pouch=panel(m,[
      [.159,.088,.031,-.263,.62],[.176,.114,.039,-.269,.93],
      [.238,.122,.043,-.273,1.09],[.306,.117,.038,-.266,1.03],
      [.321,.11,.035,-.265,.92],[.334,.068,.028,-.256,1.05]
    ],high?12:8,lit,style+1,.61);
    zipper(pouch,[-.6,.285],[.6,.285]);
    // Stitched leather lash tab with a pair of webbing slots.
    const p=face(0,.415,.003);
    m.quad(face(-.098,.415,.004),face(0,.448,.005),face(.098,.415,.004),face(0,.382,.005),0xaf7955,leather);
    if(high)for(const s of sides)m.box(s*.008,p[1],p[2]-.003,.004,.023,.003,0x4a3631,rubber)
  }else if(commute){
    zipper(face,[-.588,.224],[.56,.414]);
    ribbon(face,[-.366,.409],[-.19,.409],.009,0xb9b9ac,leather,.003)
  }else{
    const lash=panel(m,[
      [.139,.092,.029,-.265,.68],[.156,.117,.036,-.27,.88],
      [.259,.128,.037,-.27,1.12],[.34,.12,.03,-.264,1.06],[.354,.10,.027,-.254,.75]
    ],high?12:8,lit,style+1);
    for(const s of sides)for(let j=0;j<2;j++){
      const y=.177+.077*j,start=[-.536*s,y],end=[.536*s,y+.077];
      if(!high)ribbon(lash,start,end,.007,0x1f2324,rubber,.006);
      else{
        const path=Array.from({length:7},(_,i)=>lash((i/3-1)*s*.536,y+.077*i/6,s>0?.006:.011));
        cord(m,path,.0031,0x23272a,rubber,3);
        m.box(...path[0],.021,.015,.009,trim,nylon);
        if(j)m.box(...path[6],.021,.015,.009,trim,nylon)
      }
    }
    zipper(face,[-.51,.407],[.511,.407])
  }
  if(!high)return;
  if(!roll)for(const s of sides){
    const path=[.158,.231,.367,.471,.516,.541,.546].map(h=>face(s*.75,h,0));
    path.push(face(0,.546));
    cord(m,path,.0051,trim,nylon,4)
  }
  carryLoop(m,roll?.6:.575,trim)
}
function pocket(m,s,coat,high){
  const edge=[[s*.083,.09,.125],[s*.112,.15,.105],[s*.132,.208,.085]];
  cord(m,edge,.008,shade(coat,.7),cloth,4);
  if(high){
    cord(m,edge.map(([x,y,z])=>[x+s*.006,y,z+.002]),.005,shade(coat,1.09),cloth,4);
    m.box(s*.131,.207,.091,.01,.021,.009,zip,metal)
  }
}
// Fit each jacket separately at shoulder, waist and hip. The remaining
// dimensions set the chest depth, back length, sleeve and trouser ease.
// Dressing the rig this way leaves the floor, table and pedal targets fixed.
const fits=[
  [1.051,1.014,1.023,1.039,1.038,1.021,.998],
  [.928,.849,.962,.955,.952,.902,.943],
  [1.064,1.132,1.051,1.096,.987,1.08,1.046],
  [1.078,.984,1.012,1.022,1.029,1.063,1.029],
  [.895,.862,.98,.943,.956,.91,.89],
  [.939,.927,1.032,1.016,1.014,.941,1.007],
  [1.035,.938,.949,.936,1.043,.976,.948],
  [.961,.93,1.052,1.037,.978,.946,.992],
  [1.083,1.092,1.093,1.126,.968,1.091,1.089],
  [1.039,1.056,1.036,1.072,1.041,1.045,.997],
  [.897,.861,.978,.917,.943,.909,.918],
  [.936,.896,.939,.927,1.036,.895,.913],
  [1.061,1.114,1.12,1.109,.989,1.062,1.104],
  [.947,.874,.947,.938,1.042,.904,.961],
  [.982,.959,1.033,.998,1.018,.974,1.021],
  [1.096,1.141,1.071,1.086,1.043,1.113,1.081],
  [.884,.859,.941,.915,.968,.894,.891],
  [.944,.898,1.031,.972,1.02,.943,.969],
  [1.02,.954,.96,.99,1.043,.986,.931],
  [.937,1.006,1.094,1.043,.986,.985,1.035],
  [1.076,.971,1.004,1.049,1.031,1.028,1.011],
  [.941,.892,.954,.931,.988,.93,.937],
  [.927,.879,.983,.944,.947,.894,.924],
  [1.011,1.022,1.049,1.044,.968,1.024,1.02]
];
export const build=style=>fits[style][0];
export const jacketLength=style=>fits[style][4];
export function fitJacket(m,first,style){
  const [shoulders,waist,hips,chest,length]=fits[style];
  for(let i=first*3;i<m.pos.length;i+=3){
    const y=m.pos[i+1],z=m.pos[i+2];
    const low=clamp((.166-y)/.143),high=clamp((y-.19)/.257);
    const breadth=waist+(hips-waist)*low+(shoulders-waist)*high;
    const depth=clamp((y-.073)/.244)*clamp((.632-y)/.102);
    const thickness=1+(chest-1)*depth+(waist-1)*(1-depth)*.56;
    const bend=clamp((y-.227)/.246)*clamp((.642-y)/.19)*clamp(z*11.7);
    m.pos[i]*=breadth;
    m.pos[i+1]*=length;
    m.pos[i+2]=z*thickness+bend*(.009*(.6+Math.cos(style)));
    m.ns[i]/=breadth;m.ns[i+1]/=length;m.ns[i+2]/=thickness
  }
}
export function fitLimb(m,first,style,arm){
  const r=fits[style][arm?5:6];
  for(let i=first*3;i<m.pos.length;i+=3){
    const radius=arm?1+(r-1)*clamp((.31-m.pos[i+1])/.131):r;
    m.pos[i]*=radius;m.pos[i+2]*=radius;
    m.ns[i]/=radius;m.ns[i+2]/=radius
  }
}
// Knitted scarves and folded collars vary the neckline without changing
// the skeleton, so the fabric remains under the chin during a nod.
function neckline(m,coat,style,n,hoodie){
  const scarf=[5,17,21].includes(style);
  const open=[2,10,11,15,22].includes(style);
  if(scarf){
    const yarn=style===17?0x4b3838:style===21?0x9a4852:0x645747;
    sew(m,[[.519,.113,.103,.005,.79],[.541,.133,.119,.006,1.09],
      [.566,.128,.115,.006,.82],[.574,.14,.119,.007,1.034],
      [.597,.133,.121,.01,1.157],[.613,.116,.111,.002,.942],
      [.632,.109,.097,-.005,1.01],[.633,.071,.067,-.002,.673]],n,yarn,knit,style,.007,.84);
    sew(m,[[.281,.042,.009,.137,.83],[.294,.043,.012,.141,1.071],
      [.365,.041,.013,.15,1.057],[.451,.039,.015,.147,1.032],
      [.534,.044,.02,.116,.951],[.593,.037,.016,.108,.806]],n,yarn,knit,style,.006,.74);
  }else if(open){
    const lining=style%2?0x28282a:0xc7bfae;
    sew(m,[[.563,.13,.088,-.006,.78],[.571,.114,.098,-.006,.94],
      [.589,.094,.082,-.002,1.064],[.609,.075,.072,-.002,.96],
      [.609,.062,.06,-.002,.679]],n,lining,knit,style,.002);
    const folds=[[.389,.001,.152,.152],[.423,.017,.153,.152],
      [.464,.036,.154,.15],[.527,.061,.143,.137],[.569,.076,.126,.117],
      [.589,.078,.11,.097],[.604,.072,.091,.076]];
    for(const s of sides){
      const seam=[];
      for(let i=0;i<folds.length;i++){
        const [y,x,z,d]=folds[i];
        const b=[s*x,y,d];
        if(i){
          const [h,,a]=folds[i-1];
          m.quad([0,h,a],seam[i-1],b,[0,y,z],lining,knit,1,1,0,0,[s*.181,.36,1])
        }
        seam.push(b)
      }
      const outside=[s*.119,.548,.117];
      m.tri(seam[2],seam[4],outside,shade(coat,.839),cloth);
      m.quad(outside,seam[4],seam[6],[s*.122,.597,-.016],shade(coat,.968),cloth,1,1,0,0,[s*.36,.49,1]);
      cord(m,seam,.0044,shade(coat,.411),nylon,5)
    }
  }else{
    sew(m,[[.563,.118,.093,-.005,.89],[.586,.112,.102,0,1.07],[.604,.094,.094,.002,.98],
      [.613,.087,.085,-.001,.86],[.611,.064,.064,-.005,.49]],n,shade(coat,.92),hoodie?fleece:knit,4,.005)
  }
  return scarf?.28:open?.393:.609
}
export function jacket(m,coat,bag,style,high,seated=false){
  const n=high?24:12;
  const puff=style%4===0,hoodie=style%4===3||style%5===2;
  const waist=style%3===1?.161:.174;
  const outer=hoodie?fleece:puff?nylon:cloth;
  const yoke=style%6===5?shade(coat,.67):coat;
  const sec=[
    [-.043,.194,.148,-.012,.655],[-.021,.196,.152,-.012,.81],[.006,.193,.15,-.014,.91],
    [.024,.194,.157,-.007,.94],[.052,.195,.151,-.008,.96],[.096,.183,.141,-.007,.89],
    [.117,.181,.146,-.006,1.03],[.158,waist,.131,-.008,.96],[.215,waist+.002,.128,-.007],
    [.263,.172,.131,-.004],[.329,.182,.136,.001,1.02],[.389,.191,.143,.002,1.04],
    [.464,.201,.136,0,.98],[.486,.207,.127,0,.94,yoke],[.527,.211,.125,-.005,1.03,yoke],
    [.556,.189,.116,-.001,1.07,yoke],[.581,.153,.104,.001,1.01,yoke],[.598,.097,.084,-.001,.82,yoke]
  ];
  if(puff){
    for(let i=0;i<5;i++){
      const h=.08+i*.094,r=i<2?.184:.187+.004*i;
      sec.push([h-.013,r,.145,-.004,1],[h,r-.009,.134,-.008,.72],[h+.012,r,.145,-.006,1.03])
    }
    sec.sort((a,b)=>a[0]-b[0]);
    for(let i=sec.length-1;i>0;i--)if(sec[i][0]-sec[i-1][0]<.007)sec.splice(i,1)
  }
  sew(m,sec,n,coat,outer,style,puff?.0052:.0048,.921);
  // A folded hood with a dark lining, a zip placket and slanted pockets.
  sew(m,[[.462,.097,.048,-.128,.64],[.501,.147,.077,-.12,.82],[.566,.163,.087,-.109,.91],
    [.606,.149,.084,-.081],[.622,.115,.067,-.076,1.04],[.625,.096,.058,-.073,.67]],n,coat,outer,style+1,.009);
  const zipEnd=neckline(m,coat,style,n,hoodie);
  if(!hoodie||zipEnd<.6){
    const points=sec.filter(([h])=>h<=zipEnd).map(([h,,d,z])=>[0,h,d+z+.01]);
    cord(m,points,.0055,shade(coat,.46),nylon,4);
    if(high){
      cord(m,points.map(([x,y,z])=>[x+.007,y,z-.002]),.003,shade(coat,1.12),cloth,4);
      const [x,y,z]=points.at(-1);
      cord(m,[[x,y,z],[x,y-.018,z+.004],[x+.005,y-.038,z+.01]],.0042,zip,metal);
    }
    for(const s of sides)pocket(m,s,coat,high)
  }else{
    for(const s of sides){
      const z=s<0?.435:.411;
      cord(m,[[s*.046,.599,.094],[s*.042,.523,.143],[s*.052,z,.157]],.004,0xc6beb0,cloth,5);
      m.cyl(s*.052,z,.157,.005,.025,0x6b675f,5,.005,metal);
      cord(m,[[s*.144,.062,.107],[s*.09,.204,.112],[0,.204,.135]],.004,shade(coat,.79),cloth,4)
    }
  }
  if(style%3===0||style%7===2)m.panel(.074,.424,.146,.042,.041,0xffffff,22);
  if(!seated&&style%7!==0)backpack(m,bag,high,style)
}
export function leg(m,pants,style,side,shin,high){
  const n=high?16:8;
  const sec=shin?[
    [0,.065,.067,0,.9],[.026,.066,.068,0,.81],[.053,.064,.071,.002,1.01],
    [.087,.064,.07,.006,.96],[.143,.064,.072,.009,.97],[.192,.061,.069,.01,1.01],
    [.251,.054,.06,.006,1.02],[.308,.049,.055,.002,1.03],[.342,.051,.058,.001,.93],
    [.367,.048,.054,.001,.84],[.382,.054,.061,.001,1.05],[.403,.052,.059,.002,.89],
    [.423,.055,.061,.002,1.01],[.441,.051,.056,.003,.78],[.45,.05,.055,.003,.79]
  ]:[
    [-.026,.071,.071,0,.55],[.032,.087,.088,.002,.64],[.068,.093,.104,.002,.85],
    [.101,.094,.105,.001,.91],[.157,.09,.097,.002,1.02],[.215,.083,.092,.003,1.04],
    [.276,.078,.087,.001,1.06],[.347,.069,.074,0,1.01],[.382,.068,.072,.001,.95],
    [.403,.067,.071,.001,.82],[.419,.069,.074,0,1.05],[.44,.065,.069,0,.96],[.459,.065,.067,0,.9]
  ];
  if(!high)for(let i=sec.length-2;i>0;i-=3)sec.splice(i,1);
  sew(m,sec,n,pants,denim,style*.43+side,.0047,.952);
  if(high&&shin)sew(m,[[.413,.056,.062,.001,.87],[.423,.057,.063,.001,1.1],[.447,.054,.059,.001,.83]],n,pants,denim,style,.002)
}
export function sleeve(m,coat,style,side,fore,high){
  const n=high?16:8;
  const sec=fore?[
    [0,.061,.063,0,.87],[.018,.058,.064,0,.77],[.041,.064,.067,0,1.06],
    [.063,.059,.063,0,.93],[.104,.063,.064,0,1.01],[.146,.06,.061,0,1.06],
    [.198,.054,.057,0,.92],[.221,.056,.059,0,1.04],[.239,.049,.051,0,.91],
    [.254,.046,.047,0,.78]
  ]:[
    [-.059,.024,.037,0,.9],[-.048,.045,.052,0,1.04],[-.027,.06,.07,0,1.061],
    [-.007,.067,.078,0,1.063],[.017,.071,.081,0,1.056],[.041,.072,.082,0,1.041],
    [.073,.069,.08,0,1.01],[.108,.068,.073],
    [.151,.065,.071],[.192,.062,.069,0,1.03],[.242,.056,.063,0,.94],
    [.263,.063,.069,0,1.02],[.281,.057,.059,0,.82],[.298,.063,.065],[.31,.061,.063,0,.87]
  ];
  const dark=style%6===5?shade(coat,.68):coat;
  if(!fore)for(let i=0;i<4;i++)sec[i][5]=dark;
  if(!high)for(let i=sec.length-2;i>1;i-=4)sec.splice(i,1);
  const fabric=style%4===0?nylon:style%4===3||style%5===2?fleece:cloth;
  sew(m,sec,n,coat,fabric,style+side*1.67,.0034,.932);
  if(fore)sew(m,[[.244,.046,.046,0,.77],[.252,.045,.045],[.277,.042,.042,0,.93],[.283,.041,.041,0,.75]],
      n,shade(coat,.86),knit,0,.0009)
}
export function trainer(m,color,style,high){
  const n=high?18:10;
  const soles=style%3===0?0xbfa482:0xd7d6cd;
  sew(m,[[-.082,.053,.131,.062,.47],[-.076,.059,.142,.066,.88],[-.069,.061,.145,.066,.94]],n,0x434142,rubber,0,0,.739);
  sew(m,[[-.071,.061,.143,.065,.82],[-.065,.062,.145,.066,1.05],[-.046,.061,.144,.065]],n,soles,rubber,0,0,.733);
  sew(m,[[-.048,.061,.144,.065,.78],[-.038,.061,.141,.066,.91],[-.02,.06,.138,.065,1.05],
    [-.004,.056,.124,.053,1.09],[.006,.053,.092,.021],[.021,.054,.075,.006],
    [.039,.051,.061,-.007,.89],[.046,.046,.057,-.008,.72]],n,color,leather,1,.0018,.75);
  if(!high)return;
  const stitch=style%3===1?0x999788:0xf1eee4;
  for(const s of sides){
    cord(m,[[s*.054,-.038,-.035],[s*.059,-.021,.044],[s*.055,.011,.058]],.004,shade(color,1.21),leather,4);
    cord(m,[[s*.053,.008,.06],[s*.053,-.033,.12],[s*.051,-.036,.166]],.004,shade(color,.69),leather,4)
  }
  for(let i=0;i<4;i++){
    const y=.024-i*.0065,z=.069+i*.018;
    cord(m,[[-.028,y,z],[0,y+.004,z+.009],[.028,y-.004,z+.013]],.0037,stitch,cloth,4)
  }
}

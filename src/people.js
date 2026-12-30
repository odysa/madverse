import * as T from 'three';
import {Batch, rgb, shade, unit} from './mesh.js';
import {PI, TAU, clamp, dist, mix, random} from './geo.js';
import {material} from './light.js';
import {Footprints} from './life-shadows.js';
import {gait,placeFoot,support} from './life-walk.js';
import {manner,attend} from './life-attention.js';
import {Promenade,terraceRoute,laneWidth,guests} from './life-promenade.js';
import {bicycle} from './street.js';
import {RidingCourse} from './life-riding.js';
import * as tailor from './life-tailor.js';
import {portrait as faceModel,longHair,faceAnchors} from './life-portrait.js';
import {skinVertex,skinFragment} from './life-surface.js';
import {Visitor,visitorFor,routeWardrobe} from './life-visitor.js';
import {headwear} from './life-hair.js';

// The shared visitor mesh and its optional bag, bicycle or cup follow
// the same world-space contact targets. Retain the procedural fallback
// for tests and data sets without the imported visitor library.
const joints=['base','body','head','lthigh','lshin','lshoe','larm','lfore',
  'rthigh','rshin','rshoe','rarm','rfore','front','rear','pedal','steer'];
const sides=[['l',-1],['r',1]];
// Walking hands can bend at the cuff. Use the two wheel slots that are
// free on these models, keeping the original skinning and draw budget.
const wristKey=side=>side<0?'front':'rear';
// Students wear combinations from distinct palettes. Outer layers, hair,
// complexion and knit caps vary independently of the shape of the face.
const coats=[0xa6232e,0xb69d83,0x395955,0x4c6476,0x902d40,0x9c502b,
  0x303d41,0x707a51,0x8e4932,0xd8cfc1,0x9d2335,0x30465c,
  0x86251e,0xc3985d,0x4b7771,0xc7baa9,0x3a4353,0x9e552f,
  0x943e49,0x847671,0x296367,0x364356,0x7b2829,0x625348];
const denim=[0x3f5067,0x2e3138,0x27272c,0x726555,0x445b75,0x414854];
const faces=[0xcca07d,0xe6b492,0xb57e61,0x9a6248,0xce9072,0xe1af96,
  0xc9916c,0xe9b79a,0x85543c,0xdfac8f,0xe9b798,0xd9a080,
  0xb58062,0xdfb092,0xe7b896,0x764a39,0xb58067,0x955d49,
  0xd69e7c,0xedc4a1,0xc78c66,0xa8674a,0xe6af8d,0xe1ae89];
const hairs=[0x292421,0x7f492e,0x81492d,0x2b2322,0x4a3128,0xbd8e59,
  0x2e211c,0x865337,0x241d1b,0x6c462e,0x845233,0x422e25,
  0x573723,0x271e1c,0x433024,0x2c2421,0x2d231d,0x332824,
  0x523323,0xad804e,0x402d26,0x291f1d,0x69402f,0x4b3127];
const hats=[0xa0192c,0x444753,0xd7cab6,0x373d44,0x913039,0x9c896f,
  0x911c23,0x5a7180,0x763036,0xa91931,0x293844,0x23344d,
  0x4c4941,0x663e30,0x8e1626,0x264749,0xc10521,0xefe9da,
  0x303e4a,0x414036,0x534735,0x7a553e,0x982232,0xd1cabe];
const bags=[0x292d36,0x49533e,0x8b2c2c,0x343e4b,0x343035,0x7e5e40,0x3a474a];
const neutral=0x292825;
const pick=(arr,r)=>arr[Math.floor(r()*arr.length)];

// Contoured rings describe the silhouette, with a separate value for each
// section's depth, offset and fabric shading.
function loft(m,color,sides,sections){
  const start=m.tile.length;
  for(let i=0;i<sections.length;i++){
    const [y,a,b=a,z=0,tone=1,dye=color]=sections[i],p=sections[Math.max(0,i-1)],q=sections[Math.min(i+1,sections.length-1)];
    const inv=1/Math.max(.001,q[0]-p[0]),k=shade(dye,tone);
    for(let j=0;j<=sides;j++){
      const u=j/sides*TAU,c=Math.cos(u),s=Math.sin(u);
      const slope=inv*((p[1]-q[1])*c*c+s*a/b*((p[2]-q[2])*s+(p[3]||0)-(q[3]||0)));
      const normal=unit([c,slope,s*a/b]);
      m.v([a*c,y,b*s+z],normal,k,j/sides,y,0);
      if(i&&j){
        const t=start+i*(sides+1)+j;
        m.idx.push(t-sides-2,t-1,t,t-sides-2,t,t-sides-1)
      }
      if(i===0&&j>1&&j<sides)m.idx.push(start,start+j-1,start+j);
      if(i===sections.length-1&&j>1&&j<sides){
        let a=start+i*(sides+1);m.idx.push(a,a+j,a+j-1)
      }
    }
  }
}
function distantPortrait(m,face,hair,hat,style,ride){
  const n=8;
  const long=longHair(style),covered=ride||[1,2].includes(style%4);
  const beard=!long&&style%5===3;
  const scruff=beard?rgb(face).map((x,i)=>mix(x,rgb(hair)[i],.47)):face;
  m.cyl(0,.019,-.01,.053,.157,shade(face,.84),n,.056);
  tailor.mark(m,-20,()=>loft(m,face,n,[
    [.024,.04,.053,.04,.82,scruff],[.057,.063,.084,.017,.94,scruff],[.1,.079,.099,.006,1.04],
    [.156,.081,.104,.002],[.229,.06,.067,-.007]
  ]));
  if(long){
    m.oval(0,.087,-.073,.089,.152,.068,hair,6,4);
    if(!ride){
      const tied=[4,10,13,16].includes(style),short=style===13||style===16;
      if(short)m.oval(.007,.074,-.131,.044,.044,.043,hair,n,4);
      else loft(m,hair,6,[
        [-.192,tied?.017:.066,.019,-.211,.87],[-.112,tied?.04:.092,.046,-.193],
        [-.024,tied?.045:.099,.053,-.15],[.049,tied?.032:.096,.053,-.104],
        [.11,tied?.038:.084,.038,-.092,.78]
      ]);
      if(!tied&&style!==5)for(const [,s] of sides){
        if(s>0&&(style===17||style===1))continue;
        m.tube([s*.074,.164,.012],[s*.086,.023,.063],.012,.021,hair,3);
        m.tube([s*.086,.023,.063],[s*.113,-.103,.144],.021,.005,hair,3)
      }
    }
  }
  m.oval(0,.151,-.034,.088,.097,.094,hair,n,4);
  if(!covered){
    m.oval(0,.201,-.003,.091,.062,.116,hair,n,4);
  }
  if(ride||style%4===0){
    for(const [,j] of sides){
      m.oval(j*.036,.113,.103,.032,.021,.009,0x283442,8,4);
    }
    m.box(0,.118,.112,.036,.006,.007,neutral)
  }
  if(ride){
    m.oval(0,.214,-.01,.114,.083,.143,hat,12,6);
    m.oval(0,.176,.071,.096,.01,.088,neutral,9,4);
  }else if(style%4===1){
    m.oval(0,.211,-.012,.101,.085,.121,hat,12,7);
    loft(m,hat,n,[[.152,.1,.119,-.009,.86],[.159,.104,.123,-.009,.91],[.189,.104,.123,-.009,1.02],[.194,.099,.119,-.009,.88]]);
  }else if(style%4===2){
    loft(m,hat,n,[[.163,.096,.12,-.01,.81],[.175,.097,.122,-.01],[.226,.092,.114,-.012],[.259,.068,.085,-.012,1.02],[.273,.022,.022,-.008]]);
    m.oval(0,.168,.109,.096,.009,.081,shade(hat,.92),12,4)
  }
}
function distantJacket(m,coat,bag,style,seated){
  const n=8;
  const roomy=style%2===0;
  const sections=[
    [-.043,.194,.148,-.012,.7],[-.021,.196,.152,-.012,.81],[.006,.193,.15,-.014,.91],
    [.158,roomy?.18:.163,.129,-.008,.96],[.387,.192,.143,.002,1.04],
    [.494,.213,.13,.002,1.02],[.547,.195,.115,0,1.07],[.593,.116,.089,0,1.09],
    [.604,.072,.073,0,.94]
  ];
  loft(m,coat,n,sections);
  m.oval(0,.547,-.096,.168,.098,.092,shade(coat,.85),n,5);
  m.cyl(0,.589,0,.103,.078,shade(coat,.95),10,.107);
  if(seated||style%7===0)return;
  // Match the flat bottom, pocket and strap line of the near model.
  // A pair of simple rings keeps the outline stable at mobile distance.
  loft(m,bag,8,[
    [.079,.109,.051,-.174,.56],[.123,.153,.096,-.185,.86],
    [.285,.156,.101,-.183],[.472,.144,.084,-.169,1.04],
    [.54,.082,.061,-.151,1.09]
  ]);
  loft(m,shade(bag,1.2),7,[
    [.109,.091,.034,-.257,.65],[.134,.111,.037,-.264,.94],
    [.214,.122,.042,-.268],[.267,.114,.038,-.264],
    [.294,.064,.029,-.253,1.04]
  ]);
  for(const [,s] of sides){
    const points=[[s*.092,.487,-.165],[s*.128,.583,-.098],[s*.132,.594,.047],
      [s*.121,.445,.134],[s*.132,.271,.102],[s*.183,.183,-.012],[s*.119,.135,-.194]];
    for(let i=1;i<points.length;i++)m.tube(points[i-1],points[i],.024,.024,shade(bag,1.07),4)
  }
}

// The edge of the palm flattens at the knuckles. A single continuous
// surface around the thumb keeps the joint rounded when a hand turns up.
function palm(m,side,skin,high){
  const rings=high?[
    [.263,.017,.027],[.282,.018,.032],[.295,.02,.036],
    [.308,.021,.039],[.32,.017,.039],[.33,.012,.035]
  ]:[[.263,.017,.027],[.294,.021,.036],[.318,.019,.039],[.33,.012,.035]];
  tailor.surface(m,rings.length,high?10:7,(i,u)=>{
    const [y,w,d]=rings[i],s=Math.sin(u),c=Math.cos(u);
    const knuckle=clamp((y-.297)/.027)*Math.max(0,side*s)*Math.cos(12.5*c);
    return {p:[(w+.0015*knuckle)*s,y,.002+d*c],tint:shade(skin,1+.033*knuckle)}
  },tailor.skin);
  const path=[[-.004,.279,-.018,.015],[-.008,.294,-.029,.017],
    [-.014,.306,-.041,.0146],[-.018,.317,-.046,.0124],
    [-.021,.331,-.049,.011],[-.024,.341,-.048,.009],[-.025,.346,-.047,.003]];
  if(!high)path.splice(0,path.length,path[0],path[2],path[5]);
  const rows=path.map(([x,y,z,r],i)=>{
    const a=path[Math.max(i-1,0)],b=path[Math.min(i+1,path.length-1)];
    const axis=new T.Vector3(side*(b[0]-a[0]),b[1]-a[1],b[2]-a[2]).normalize();
    const across=new T.Vector3(0,-axis.z,axis.y).normalize().multiplyScalar(r);
    const normal=new T.Vector3().crossVectors(axis,across);
    return {center:new T.Vector3(side*x,y,z),across,normal}
  });
  tailor.surface(m,rows.length,high?6:4,(i,u)=>{
    const {center,across,normal}=rows[i];
    const p=center.clone().addScaledVector(across,Math.cos(u)).addScaledVector(normal,Math.sin(u));
    return {p:p.toArray(),tint:shade(skin,i===3?.948:1)}
  },tailor.skin)
}
function hand(m,side,skin,detail,ride,cup,seated=false){
  if(ride)return;
  if(!detail){
    m.oval(0,.326,.002,seated?.042:.035,.068,seated?.021:.046,skin,7,4);
    return
  }
  // Rotate the palms onto the tabletop. Fingers taper at the distal
  // joints and curl around a drink for the standing conversation.
  if(seated)m.at(0,0,0,-1.372*side);
  const loose=!seated&&!cup;
  const palmColor=shade(skin,1.018),tint=shade(skin,.947),high=detail===2;
  if(loose)palm(m,side,skin,high);
  else m.oval(0,.302,.003,.024,.051,.041,palmColor,high?10:7,high?6:4);
  for(let j=0;j<4;j++){
    const z=-.029+j*.019,y=.326;
    const length=[.063,.069,.061,.049][j];
    const k=[1,.99,.934,.847][j],r=.0105*k;
    const curl=loose?.006+j*.002:0;
    const a=[.002*side,y,z];
    const b=[-side*(cup?.012:seated?.006:.008),y+length*.492,z*1.036];
    const c=[-side*(cup?.035:seated?.014:.017+curl*.38),y+length*(cup?.72:.835),z*(seated?1.19:1.06)];
    const d=[-side*(cup?.05:seated?.024:.026+curl),y+length*(cup?.788:1)-curl*.54,z*(seated?1.237:1.03)];
    const tip=[d[0]-.003*side,d[1]+.005,d[2]],path=high?[a,b,c,d,tip]:[a,b,d];
    const radii=high?[1.045,.982,.882,.783,.248]:[1.055,.979,.562];
    tailor.surface(m,path.length,high?7:4,(i,u)=>{
      const first=path[Math.max(0,i-1)],last=path[Math.min(path.length-1,i+1)];
      const tx=last[0]-first[0],ty=last[1]-first[1];
      const [x,y,z]=path[i],rad=r*radii[i];
      const turn=rad*Math.sin(u)/Math.hypot(tx,ty);
      return {p:[x+turn*ty,y-turn*tx,z+Math.cos(u)*rad],tint:i===1?palmColor:i===3?tint:skin}
    },tailor.skin);
  }
  if(loose)return;
  m.tube([0,.29,-.021],[-side*.012,.323,-.047],.017,.014,skin,high?7:4);
  const tip=[-side*(cup?.048:.021),.341,-.051];
  m.tube([-side*.012,.323,-.047],tip,.014,.01,skin,high?7:4);
  if(high)m.oval(...tip,.0096,.0098,.01,skin,6,4);
  if(seated)m.at()
}
function silhouette(style,ride,detail,coffee,seated,accessories=false){
  const close=detail>0,high=detail===2;
  const sizes=[],m=new Batch(),r=random(style*571),coat=coats[style%coats.length];
  const hat=hats[style];
  const bag=pick(bags,r),hair=hairs[style],face=faces[style],pants=pick(denim,r);
  const shoes=style%3===1?0xdbd6c7:style%3===2?0x333943:0x74462c;
  const part=key=>sizes.push([joints.indexOf(key),m.tile.length]);
  const n=close?9:6;
  const torso=m.tile.length;
  if(accessories){
    if(accessories.pack){
      part('body');tailor.backpack(m,bag,high,style,accessories.fit)
    }
    if(accessories.helmet){
      part('head');
      const color=[0x515960,0x984239,0xb6b3ae,0x364959,0x303739][style%5];
      headwear(m,color,style,true,close,accessories.helmet)
    }
    if(ride)for(const [s] of sides){
      part(s+'shoe');m.box(0,-.098,.068,.104,.023,.071,0x242225)
    }
  }else{
    part('body');
    m.oval(0,.001,-.018,.172,.133,.118,shade(pants,.77),n,4,close?tailor.denim:0);
    if(close)tailor.jacket(m,coat,bag,style,high,seated);
    else distantJacket(m,coat,bag,style,seated);
    tailor.fitJacket(m,torso,style);
    part('head');
    if(close)faceModel(m,face,hair,hat,style,ride,high);
    else distantPortrait(m,face,hair,hat,style,ride);
    for(const [s,side] of sides){
      const thigh=m.tile.length;
      if(close){
        part(s+'thigh');tailor.leg(m,pants,style,side,false,high);
        part(s+'shin');tailor.leg(m,pants,style,side,true,high);
        tailor.fitLimb(m,thigh,style,false);
        part(s+'shoe');tailor.trainer(m,shoes,style,high);
        if(ride)m.box(0,-.098,.068,.104,.023,.071,0x242225);
        const sleeve=m.tile.length;
        part(s+'arm');tailor.sleeve(m,coat,style,side,false,high);
        part(s+'fore');tailor.sleeve(m,coat,style,side,true,high);
        tailor.fitLimb(m,sleeve,style,true);
        if(!ride&&!seated)part(wristKey(side));
        tailor.mark(m,ride?tailor.leather:tailor.skin,()=>hand(m,side,face,detail,ride,coffee&&s==='l'&&!seated,seated));
        continue
      }
      part(s+'thigh');
      loft(m,pants,n,[
        [-.052,.084,.087,0,.72],[.088,.096,.109,0,.94],[.218,.082,.095,0,1.08],
        [.365,.069,.074,0,.99],[.448,.067,.068,0,.84],[.484,.055,.054,0,.88]
      ]);
      part(s+'shin');
      loft(m,pants,n,[
        [-.03,.061,.065,0,.91],[.059,.067,.071,0,1.03],[.168,.063,.072,.01,.94],
        [.334,.054,.056,0,1.04],[.402,.06,.063,0,.92],[.456,.049,.047,0,.81]
      ]);
      tailor.fitLimb(m,thigh,style,false);
      part(s+'shoe');
      loft(m,shoes,n,[
        [-.063,.057,.137,.06,.81],[-.039,.063,.143,.064],[.004,.058,.131,.056,1.06],
        [.024,.054,.087,.01,1.04],[.046,.054,.055,-.012,.86]
      ]);
      m.oval(0,-.063,.062,.061,.023,.148,0xe7e3d8,n,4);
      if(ride)m.box(0,-.098,.068,.104,.023,.071,0x242225);
      const arm=m.tile.length;
      part(s+'arm');
      const sleeve=style%5===1?shade(coat,.84):coat;
      loft(m,sleeve,n,[
        [-.053,.039,.043,0,1.05],[-.007,.073,.081,0,1.06],[.064,.071,.083],
        [.267,.059,.065,0,.93],[.334,.062,.063,0,.84]
      ]);
      part(s+'fore');
      loft(m,sleeve,n,[
        [-.03,.053,.058],[.058,.062,.067],[.159,.054,.06,0,1.04],[.239,.052,.053,0,.91],
        [.264,.043,.041,0,.76],[.28,.042,.041,0,.83]
      ]);
      tailor.fitLimb(m,arm,style,true);
      if(!ride&&!seated)part(wristKey(side));
      hand(m,side,face,detail,ride,coffee&&s==='l'&&!seated,seated)
    }
  }
  if(coffee){
    // The cup stays upright as the free hand gestures.
    part('pedal');
    tailor.coffeeCup(m,detail)
  }
  if(ride){
    bicycle(m,[0x264152,0xb72a2c,0x37564b,0x303438,0x335675,0xba7554][style%6],close?0:1,part);
    // The hands pivot with the bars. The sleeve reaches each cuff
    // through the same wrist constraint used to pose the elbows.
    part('steer');
    if(!accessories)for(const s of [-1,1]){
      m.oval(s*.239,1.09,.431,.051,.034,.052,0x323234,high?9:6,4,tailor.leather);
      if(!high)continue;
      for(let j=0;j<4;j++){
        const x=s*(.204+.023*j),z=.487-.008*j;
        m.tube([x,1.098,z-.02],[x,1.067,z+.006],.014,.012,0x29292b,5,tailor.leather);
        m.tube([x,1.067,z+.006],[x,1.035,z-.019],.012,.01,0x24262a,5,tailor.leather)
      }
      m.tube([s*.203,1.086,.418],[s*.209,1.032,.441],.019,.014,0x2a2b2c,6,tailor.leather)
    }
  }
  const ids=new Float32Array(m.tile.length);
  sizes.forEach(([id,start],i)=>ids.fill(id,start,sizes[i+1]?.[1]??ids.length));
  const geometry=m.geometry();
  geometry.setAttribute('joint',new T.BufferAttribute(ids,1));
  geometry.boundingSphere=new T.Sphere(new T.Vector3(0,.93,0),1.33);
  return geometry
}

const V=T.Vector3;
const v1=new V(),v2=new V(),v3=new V(),v4=new V(),v5=new V(),v6=new V();
const rotatingWheel=new T.Matrix4(),wristRoll=new T.Matrix4();
function segment(bone,p,q,L){
  const along=v1.subVectors(q,p),axis=v2.set(0,-along.z,along.y).normalize();
  const across=v3.crossVectors(along,axis).normalize();
  bone.makeBasis(across,along.multiplyScalar(1/L),axis).setPosition(p)
}
function flex(first,last,a,b,l0,l1,sign,swivel=0){
  const v=v4.subVectors(b,a),d=v.length();
  const t=clamp((l0*l0-l1*l1+d*d)/(2*d),0,l0);
  const h=Math.sqrt(Math.max(.0003,l0*l0-t*t));
  const joint=v5.set(0,v.z,-v.y).normalize().multiplyScalar(sign*h);
  if(swivel)joint.applyAxisAngle(v1.copy(v).normalize(),swivel);
  joint.addScaledVector(v,t/d).add(a);
  segment(first,a,joint,l0);segment(last,joint,b,l1)
}
// Fit a hand to the webbing above its buckle, then solve the arm toward
// the wrist. An outward elbow keeps the sleeve clear of the jacket.
function holdStrap(actor,side,shoulder,phase,breath,upper,lower,palm){
  const {body}=actor.matrices;
  const breadth=tailor.build(actor.style),length=tailor.jacketLength(actor.style);
  const shift=.005*Math.cos(phase*2)+.003*breath;
  const buckle=actor.visitor?.fit?.buckle;
  const wrist=buckle?new V(side*(buckle[0]+.036),buckle[1]+shift,buckle[2]+.061+.003*breath):
    new V(side*.163*breadth,.39*length+shift,.185+.056*(breadth-1)+.003*breath);
  wrist.applyMatrix4(body);
  const limb=v4.subVectors(wrist,shoulder);
  const t=.5*(1+(.31**2-.279**2)/limb.lengthSq());
  const h=Math.sqrt(Math.max(.001,.31**2-t*t*limb.lengthSq()));
  const elbow=v5.set(side*(.221+.037*Math.sin(phase)),-1,.231);
  elbow.addScaledVector(limb,-elbow.dot(limb)/limb.lengthSq()).setLength(h);
  elbow.addScaledVector(limb,t).add(shoulder);
  segment(upper,shoulder,elbow,.31);segment(lower,elbow,wrist,.279);
  palm.makeRotationFromEuler(actor.euler.set(-.151,-side*1.57,side*.558,'ZXY')).premultiply(body);
  palm.setPosition(v1.setFromMatrixColumn(palm,1).multiplyScalar(-.279).add(wrist))
}
const feet=[new V(),new V()],pivots=[new V(),new V()];
function landmark(actor,side,style,breath){
  const body=actor.matrices.body;
  const rig=actor.visitor;
  const p=rig?(side?rig.shoulder[side<0?0:1]:rig.head).clone():
    side?new V(side*.198*tailor.build(style),.514*tailor.jacketLength(style),0):
      new V(0,.621*tailor.jacketLength(style),.006);
  p.y+=(side?.003:.0034)*breath;
  if(!side&&!actor.seated)p.z+=.0029*breath;
  return p.applyMatrix4(body)
}
// Seated students rest their forearms on the round tabletop. Measure all
// furniture in world units so feet, elbows and cups stay put across sizes.
function sit(actor,t,w){
  const {matrices:m,style,scale,look,depth,x,z}=actor;
  const seat=(actor.seatHeight??.463)/scale,table=(actor.tableHeight??.763)/scale;
  const breathing=actor.u.motion.value.y;
  const turn=.049*Math.sin(.691*t)+look*.332;
  const lean=(style===14?.286:style===10?.254:style%2?.117:.194)+.034*Math.sin(.723*t+style);
  const support=actor.visitor?.seating;
  const hips=new V(0,seat+.102+(support?.lift||0),.005);
  const shoulderRoll=.024*Math.sin(t*.917)-.029*Math.cos(style)-look*.074;
  m.body.makeRotationFromEuler(actor.euler.set(lean,turn,shoulderRoll,'YXZ')).setPosition(hips);
  const neck=landmark(actor,0,style,breathing);
  const talk=actor.u.focus.value.z;
  const nod=.029*Math.sin(1.53*t)+talk*.011+actor.manner.nod+.016*Math.sin(3.12*t+style);
  const aside=Math.abs(actor.u.motion.value.w);
  const glance=look+.061*Math.sin(t*.738)+.031*Math.sin(2.16*t+style)+actor.u.motion.value.w*.237;
  const incline=style===14?.284:style===6?.104:style===3?.016:.074;
  m.head.makeRotationFromEuler(actor.euler.set(incline+nod+.063*aside,glance,.029*breathing+.021*Math.sin(style)+.031*actor.manner.listening,'YXZ')).setPosition(neck);
  for(const [s,side] of sides){
    const pivot=new V(side*.089,hips.y,hips.z);
    const ankle=new V(side*.146,.082,.343+side*(style%2?.061:-.053));
    const X=x+scale*(ankle.x*actor.dz+ankle.z*actor.dx);
    const Z=z+scale*(ankle.z*actor.dz-ankle.x*actor.dx);
    ankle.y+=(w.floor(X,Z)-actor.mesh.position.y)/scale;
    flex(m[s+'thigh'],m[s+'shin'],pivot,ankle,.459,.447,1);
    m[s+'shoe'].makeRotationY(side*.117).setPosition(ankle);
    const shoulder=landmark(actor,side,style,breathing);
    const reach=(depth-.432)/scale;
    const resting=style%2?-.018:.025,drift=.014*Math.sin(.83*t+side);
    const wrist=new V(side*(.093+resting+drift),table+.0415,reach+side*.031+resting);
    if(style%2&&!actor.coffee&&side<0)wrist.set(-.139,hips.y+.121,.154);
    if(actor.coffee&&side<0)wrist.set(-.163,table+.041,reach+.022);
    if(side>0&&actor.manner.paired){
      const gesture=actor.manner.gesture;
      wrist.y+=(style%2?.132:.098)*gesture;
      wrist.x+=.033*gesture;
      wrist.z-=.069*gesture
    }
    const upper=m[s+'arm'],lower=m[s+'fore'];
    if(support){
      const [clearance,swivel,,setback=0]=support.arms[side<0?0:1];
      const lap=style%2&&!actor.coffee&&side<0;
      const gesture=side>0?actor.manner.gesture:0;
      wrist.y=(lap?seat:table)+clearance+(style%2?.132:.098)*gesture;
      wrist.z-=setback;
      if(actor.visitor.cup&&side<0)wrist.set(-.196,table+clearance,(depth-.34)/scale);
      flex(upper,lower,shoulder,wrist,.31,.279,-1,side*swivel);
      lower.multiply(wristRoll.makeRotationY(-.46*gesture));
      continue
    }
    flex(upper,lower,shoulder,wrist,.31,.279,-1);
    // For a relaxed, backward lean the fingertips extend below the wrist.
    // Raise that hand slightly to retain contact with the tabletop.
    const drop=-lower.elements[5]-.043;
    if(drop>0&&wrist.y>=table){
      wrist.y+=actor.coffee&&side<0?Math.min(.008,.078*drop):Math.min(.014,.109*drop);
      flex(upper,lower,shoulder,wrist,.31,.279,-1)
    }
    if(side>0&&actor.manner.gesture>.12){
      // Turn the palm toward the listener once the fingers clear the table.
      const lift=(actor.manner.gesture-.12)/.88;
      lower.multiply(wristRoll.makeRotationY(-.93*lift*lift*(3-2*lift)))
    }
    if(actor.coffee&&side<0&&drop<=0){
      // Fit the underside of the ribbed cuff to the tabletop as a guest
      // leans forward. Project its radius through the forearm rotation.
      const e=lower.elements;
      const hem=e[13]+.283*e[5]-.041*Math.hypot(e[1],e[9]);
      wrist.y+=clamp(table+.00063/scale-hem,-.006,.006);
      flex(upper,lower,shoulder,wrist,.31,.279,-1)
    }
  }
  if(actor.coffee)m.pedal.identity().setPosition(-.18,table+.063,(depth-(support?.222:.252))/scale)
}
function pose(actor,entry,w,time){
  const {travel,grade}=entry;
  const seconds=attend(actor,entry,time),mood=actor.manner;
  const {y:breath,w:aside}=actor.u.motion.value;
  if(actor.seated)return sit(actor,travel,w);
  const {ride,idle,scale,style,matrices:m,walk}=actor;
  const offset=travel/scale;
  if(ride){
    const steering=actor.steering;
    m.steer.makeRotationY(steering).setPosition(-.426*Math.sin(steering),0,.426*(1-Math.cos(steering)))
  }
  const phase=walk?(offset/walk.stride+walk.phase)*TAU:offset*TAU/(1.33+.033*(style%5));
  const drive=offset*1.74;
  const sway=idle?.029*Math.tanh(2.59*Math.sin(.567*offset))+.019*Math.cos(style):ride?.016*Math.sin(drive):-walk.sway*Math.sin(phase-.12);
  const fwd=idle?.038+.023*Math.sin(.613*offset)+.008*breath:ride?.519+.006*breath:walk.lean+.013*Math.cos(phase*2)+.247*grade;
  const turn=idle?.08*Math.sin(.76*offset):ride?.024*Math.cos(drive):-(walk.grip?.064:.108)*Math.cos(phase-.212)+.013*Math.sin(3.1*seconds);
  const hips=v6.set(sway,idle?.976:ride?1.022:.954-.025*Math.cos(phase*2-.167)-.17*Math.max(0,-grade),ride?-.188:0);
  const advance=walk?-walk.lead*Math.cos(phase-.14):0,drop=walk?-.0065*Math.sin(phase):0;
  for(let i=0;i<2;i++){
    const [s,j]=sides[i],ankle=feet[i],shoe=m[s+'shoe'];
    const pivot=pivots[i].set(hips.x+j*.088,j*drop,hips.z+j*advance);
    if(walk){
      const landing=placeFoot(actor,entry,w,lanePoint,j,ankle,shoe);
      hips.y=support(hips.y,pivot,ankle,landing)
    }else{
      if(ride){
        ankle.set(j*.139,.406-j*.165*Math.sin(drive),-.145+j*.165*Math.cos(drive));
        shoe.identity()
      }else{
        ankle.set(j*.138,.083+j*.096*grade,j*.096);
        if(actor.close&&!actor.portrait){
          const {position:p,rotation:r}=actor.mesh;
          const c=scale*Math.cos(r.y),s=scale*Math.sin(r.y);
          const floor=w.floor(p.x+c*ankle.x+s*ankle.z,p.z+c*ankle.z-s*ankle.x);
          ankle.y=.083+clamp((floor-p.y)/scale,-.22,.22)
        }
        hips.y=Math.min(hips.y,ankle.y+Math.sqrt(.903**2-ankle.z**2));
        shoe.makeRotationFromEuler(actor.euler.set(-Math.atan(grade),j*.23,0,'XYZ'))
      }
      shoe.setPosition(ankle)
    }
  }
  const roll=walk?sway*.594-.006*Math.sin(phase-.54)+.008*walk.grip:sway*.4;
  // A cyclist leading a tight bend with the shoulders can keep both
  // hands on the swept bar without stretching the outside forearm.
  const turning=ride&&!!actor.visitor;
  const bearing=turn+(turning ? .69*actor.steering : 0);
  m.body.makeRotationFromEuler(actor.euler.set(fwd,bearing,roll,turning?'XYZ':'YXZ')).setPosition(hips);
  const neck=landmark(actor,0,style,breath);
  let glance=aside*(ride?.109:idle?.19:entry.path.lakeside?.349:.264);
  if(ride)glance+=actor.steering*(turning ? .773 : .31);
  if(walk){
    // Look into the next bend before the shoulders turn. The distance must not
    // matter, or heads would turn when a photo is taken from farther away.
    const p=lanePoint(entry.path,entry.agent,travel+1.26);
    glance+=.191*(p.dx*entry.dz-p.dz*entry.dx)
  }
  const turnHead=glance+(idle?.053:.083)*Math.sin(.63*seconds)+.032*Math.sin(1.71*seconds);
  const attention=idle?(style===4?-.059:.093)+.018*Math.sin(1.61*seconds)+mood.nod+.114*Math.abs(aside)
    :ride?.073+.038*Math.abs(aside):.063+.039*Math.sin(.613*seconds)+.053*Math.abs(aside)-.561*grade;
  const tilt=mood.tilt+(idle?.034*Math.sin(1.117*offset)+.022*mood.listening:.017*Math.cos(phase))+.034*aside;
  m.head.makeRotationFromEuler(actor.euler.set(attention,turnHead,tilt,'YXZ')).setPosition(neck);
  for(let j=0;j<2;j++){
    const [s,side]=sides[j],ankle=feet[j];
    const pivot=pivots[j];pivot.y+=hips.y;
    flex(m[s+'thigh'],m[s+'shin'],pivot,ankle,.459,.447,1);
    const shoulder=landmark(actor,side,style,breath);
    if(ride){
      const wrist=actor.visitor?new V(side*.231,1.102,.396):new V(side*.238,1.098,.409);
      wrist.applyMatrix4(m.steer);
      flex(m[s+'arm'],m[s+'fore'],shoulder,wrist,.31,.279,-1)
    }else if(idle&&actor.coffee&&j===0){
      const height=actor.visitor?1.219:1.17;
      const wrist=new V(-.136,height+.041*Math.sin(1.41*offset),.227);
      flex(m[s+'arm'],m[s+'fore'],shoulder,wrist,.31,.279,-1,actor.visitor?-.165:0);
      const grip=new V(.037,.335,.001).applyMatrix4(m.lfore);
      m.front.copy(m.lfore);
      m.pedal.makeRotationX(.026).setPosition(grip)
    }else if(walk?.grip===side){
      holdStrap(actor,side,shoulder,phase,breath,m[s+'arm'],m[s+'fore'],m[wristKey(side)])
    }else{
      const swing=walk?walk.arm*(1+side*walk.bias)*(walk.grip?.804:1):0;
      const gesture=idle&&j===1?mood.gesture*(actor.coffee?.74:1.21):0;
      const a=idle?-.164+.048*Math.sin(.831*offset)+.17*gesture:
        swing*Math.cos(phase-walk.lag)*side-.135+side*walk.bias+.017*Math.sin(1.72*seconds+side);
      const outward=walk?.elbow??.039+.018*gesture;
      const span=Math.sqrt(.31**2-outward*outward);
      const elbow=new V(side*outward,-span*Math.cos(a),span*Math.sin(a)).add(shoulder);
      const b=idle?a+.371+gesture:a+walk.bend+.134*Math.cos(phase-walk.lag+.47)*side;
      const inward=walk?.013+.037*Math.max(0,Math.sin(b)):.012+.034*gesture;
      const sb=Math.sin(b),cb=Math.cos(b);
      const wrist=new V(-side*inward,-.278*cb,.278*sb).add(elbow);
      if(walk){
        // Let fingers brush the trousers without passing through them.
        // The thigh and hand approach one another during the return swing.
        const leg=m[s+'thigh'].elements;
        const reach=clamp((wrist.y-.086-leg[13])/leg[5],.037,.31);
        const lateral=side*(wrist.x-leg[12]-reach*leg[4])-.036;
        const along=wrist.z+.089*sb-leg[14]-reach*leg[6];
        const gap=Math.hypot(lateral,.863*along);
        wrist.x+=side*clamp((.113-gap)*.783,0,.026)
      }
      const length=Math.sqrt(.278**2-(wrist.x-elbow.x)**2);
      wrist.y=elbow.y-length*cb;
      wrist.z=elbow.z+length*sb;
      segment(m[s+'arm'],shoulder,elbow,.31);
      const lower=m[s+'fore'];
      segment(lower,elbow,wrist,.278);
      const palm=m[wristKey(side)];
      const pronation=idle?-.66*gesture:.108*Math.sin(phase-walk.lag)*side;
      palm.makeRotationY(pronation).premultiply(lower)
    }
  }
  if(ride){
    const hub=new V(0,.343,.524).applyMatrix4(m.steer);
    rotatingWheel.makeRotationX(offset/.344);
    m.front.multiplyMatrices(m.steer,rotatingWheel).setPosition(hub);
    m.rear.makeRotationX(offset/.344).setPosition(0,.343,-.524);
    m.pedal.makeRotationX(drive).setPosition(0,.308,-.077)
  }
}

// OSM paths come as polylines. Cumulative distances preserve pace across
// differently spaced map points. Parallel lanes join in a rounded turn.
function route([code,width,,name,p],seed){
  if(![0,4,8].includes(code))return;
  const shore=name==='Howard Temin Lakeshore Path'&&p[0]>140&&p[0]<150&&p.at(-2)<-24;
  const plaza=dist(p[0],p[1],50.6,33.3)<1&&dist(p.at(-2),p.at(-1),25.6,61.7)<1;
  if(shore)p=terraceRoute(p);
  // The upper route used to follow two building walls and cross the stair
  // flight. A level corridor runs between the two rows of cafe tables.
  if(plaza)p=[11.4,17.68,36,17.69,55.6,17.64,61.9,17.56];
  // The south walk of W Johnson. Both files pass between trunks and shops.
  const johnson=code===0&&p[0]===964.7&&p[1]===118.3;
  if(johnson)p=p.map(v=>v+.093);
  let length=0;
  const line=[];
  for(let i=0;i<p.length;i+=2){
    const x=p[i],z=p[i+1],last=line[line.length-1];
    const d=last?dist(last.x,last.z,x,z):0;
    if(last&&d<.015)continue;
    length+=d;
    line.push({x,z,s:length})
  }
  if(length<27)return;
  const {x,z}=line[0];
  const hill=x>-330&&x<-50&&z>155&&z<250&&length>110;
  const langdon=x>-43&&x<210&&z>110&&z<144&&length>115;
  const breese=x>-1145&&x<-1140&&z>600&&z<850&&length>110;
  const main=hill||langdon||breese||name==='State Street'||name==='East Campus Mall'||name==='Howard Temin Lakeshore Path';
  const rate=shore?29:hill?30:langdon?38:main?51:code===4?68:code===8?185:153;
  const r=random(seed),count=plaza?1:Math.floor(length/rate+r());
  if(!count)return;
  const agents=[];
  const bike=code===4&&length>75;
  for(let i=0;i<count;i++){
    const ride=bike&&(i%3===1||(count===1&&seed%2===0));
    const style=Math.floor(r()*24),scale=.94+r()*.113;
    const speed=ride?4.58:main?1.388:1.23;
    const lane=ride?.324*width:Math.min(plaza?.305:johnson?.28:.51,width*.168);
    const phase=((i+.12+r()*.56)/count)*length;
    let start=phase;
    if(i%2===1)start=2*length+PI*lane-start;
    agents.push({ride,seed:seed+i,style,scale,speed,start,lane,shoreSlot:shore?i:undefined})
  }
  if(!shore&&!plaza)routeWardrobe(agents);
  const path={line,length,agents,shore,plaza,lakeside:name==='Howard Temin Lakeshore Path'};
  for(const a of agents)if(a.ride){
    if(!path.circuit)path.circuit=new RidingCourse(path,a,lanePoint);
    a.begin=path.circuit.startTime(a.start)
  }
  return path
}
export function lanePoint({line,length,shore},{lane:r,ride},s){
  const period=(length+PI*r)*2;
  let t=s%period,d=t,f=1,b=0;
  if(t>length){
    t-=length;
    if(t<PI*r){d=length;f=Math.cos(t/r);b=Math.sin(t/r)}
    else if(t<PI*r+length){d=length+PI*r-t;f=-1}
    else{d=0;f=-Math.cos((t-length-PI*r)/r);b=-Math.sin((t-length-PI*r)/r)}
  }
  let i=0,j=line.length-1;
  while(j-i>1){const k=(i+j)>>1;if(d<line[k].s)j=k;else i=k}
  const A=line[i],B=line[j],span=B.s-A.s;
  let u=(B.x-A.x)/span,v=(B.z-A.z)/span;
  const cx=A.x+u*(d-A.s),cz=A.z+v*(d-A.s);
  // Blend the normal across corners so the parallel lane does not jump
  // sideways when its centerline changes direction.
  const sweep=Math.min(ride?1.012*r+1.24:.83,.5*span);
  const k=d-A.s<sweep&&i>0?i:B.s-d<sweep&&j<line.length-1?j:-1;
  if(k>=0){
    const a=line[k-1],b=line[k],c=line[k+1],before=b.s-a.s,after=c.s-b.s;
    const ux=(b.x-a.x)/before,uz=(b.z-a.z)/before;
    const vx=(c.x-b.x)/after,vz=(c.z-b.z)/after;
    const reach=ride?Math.min(sweep,.5*before,.5*after):sweep;
    const t=clamp(.5+.5*(d-b.s)/reach);
    const tx=mix(ux,vx,t),tz=mix(uz,vz,t);
    const scale=Math.hypot(tx,tz);
    if(scale>.01){u=tx/scale;v=tz/scale}
    if(ride&&Math.abs(d-b.s)<reach){
      // Intersect the two offset tangents and turn gradually. Simply
      // blending the normal can fold the inside lane back over itself.
      const factor=r*f/Math.max(.12,1+ux*vx+uz*vz);
      const mix3=(a,b,c)=>a*(1-t)**2+2*t*(1-t)*b+t*t*c;
      return {x:b.x+mix3(-reach*ux-r*f*uz,-factor*(uz+vz),reach*vx-r*f*vz),
        z:b.z+mix3(-reach*uz+r*f*ux,factor*(ux+vx),reach*vz+r*f*vx),
        dx:u*f,dz:v*f}
    }
  }
  if(shore)r=laneWidth(cx,r);
  const x=cx+r*(-v*f+u*b),z=cz+r*(u*f+v*b);
  const dx=u*f+v*b,dz=v*f-u*b;
  return {x,z,dx,dz}
}
function company(x,z,heading,style,scale,coffee=false){
  return {idle:true,ride:false,style,scale,coffee,start:style,speed:1,x,z,dx:Math.sin(heading),dz:Math.cos(heading)}
}
function yieldSpace(pt,agent,x,z,clearance,dt){
  const {dx,dz}=pt;
  const offset=(pt.z-z)*dx-(pt.x-x)*dz;
  const along=(x-pt.x)*dx+(z-pt.z)*dz;
  const length=agent.ride?5:3.4;
  const t=clamp((length-Math.abs(along))/(length-.69));
  const from=agent.slide||0;
  // Choose a side anew after the pass, and after a photo: in photo mode
  // dt is 0 and you can walk around them.
  if(!dt||Math.hypot(offset,along)>=6)agent.passSide=0;
  else if(!agent.passSide)agent.passSide=offset+from<0?-1:1;
  const delta=agent.passSide*clamp(1.04-agent.passSide*offset,0,1.095)*t*t*(3-2*t);
  let slide=mix(from,delta,clamp(dt*(agent.ride?14:8)));
  // After a photo or Travel you may stand right in front of them. They step
  // aside at a quick walk then, until this pass is over.
  agent.calm=!dt||agent.calm&&Math.abs(delta-from)>.01;
  // Return at a walking pace, even if you left at once.
  const pace=Math.abs(delta)<Math.abs(from)?1.2:agent.calm?2:99;
  slide=from+clamp(slide-from,-pace*dt,pace*dt);
  // Constrain an evasive step as well as normal walking. Never step over
  // a chair or a wall to reach an otherwise clear patch of floor.
  let a=pt.x-dz*slide,b=pt.z+dx*slide;
  while(Math.abs(slide)>.009&&clearance.blocked(a,b,dx,dz,agent)){
    slide*=.49;a=pt.x-dz*slide;b=pt.z+dx*slide
  }
  if(Math.abs(slide)>.009){
    pt.x=a;pt.z=b;
    // Look into the turn when starting or ending the pass.
    const tangent=(slide-from)/Math.max(.01,dt*agent.speed);
    pt.steer=Math.atan(tangent)*.32;
    pt.lateralSpeed=tangent*agent.speed;
    agent.slide=slide
  }else agent.slide=0
}

const forward=new V();
const modelBytes=g=>g.index.array.byteLength+
  Object.values(g.attributes).reduce((bytes,a)=>bytes+a.array.byteLength,0);
export class People{
  constructor(scene,w,light){
    this.light=light;this.w=w;
    this.group=new T.Group();this.group.name='People';scene.add(this.group);
    this.active=new Map();this.geometry=new Map();this.paths=new WeakMap();
    this.geometryBytes=0;this.geometryLimit=12*1024*1024;
    this.clearance=new Promenade(w);
    this.terrace={agents:[
      company(34.7,7.32,1.43,4,.951,true),company(36.1,7.47,-1.61,9,1.019),
      ...guests(w,company)
    ]};
    this.shadows=new Footprints(scene,light);this.lastX=Infinity;this.lastZ=Infinity;
    this.fragment=skinFragment;
  }
  model(actor,detail,accessories=false){
    const {ride,coffee,seated}=actor;
    const style=accessories?(actor.wardrobe??actor.style):actor.style;
    // Only accessory batches and procedural fallback meshes are resident
    // in this cache. Imported bodies and both index buffers stay shared.
    const batch=accessories?(actor.recumbent?2304:actor.visitor.pack?768:1536):0;
    const variant=(style*2+Number(ride))*3+detail+(coffee?192:0)+(seated?384:0)+batch;
    // Webbing is fitted to the individual coat, including the shore cast.
    const key=accessories?actor.source.id+'-'+variant:variant;
    let model=this.geometry.get(key);
    if(model)this.geometry.delete(key); // Refresh its position in LRU order.
    else{
      model=silhouette(style,ride,detail,coffee,seated,accessories&&actor.visitor);
      this.geometryBytes+=modelBytes(model)
    }
    this.geometry.set(key,model);
    this.trimModels(model);
    return model
  }
  trimModels(fresh){
    if(this.geometryBytes<=this.geometryLimit)return;
    // The current detail change is still being assigned. Also pin every
    // actor in the grace period, even invisible instances sharing a model.
    const pinned=new Set([fresh]);
    for(const actor of this.active.values()){
      pinned.add(actor.mesh.geometry);
      if(actor.props)pinned.add(actor.props.geometry)
    }
    for(const child of this.group.children){
      pinned.add(child.geometry);
      for(const extra of child.children)pinned.add(extra.geometry)
    }
    for(const [key,g] of this.geometry){
      if(pinned.has(g))continue;
      this.geometry.delete(key);
      this.geometryBytes-=modelBytes(g);
      g.dispose();
      if(this.geometryBytes<=this.geometryLimit)break
    }
  }
  outfit(agent,detail){
    const matrices=Object.fromEntries(joints.map(j=>[j,new T.Matrix4()]));
    const focus=new T.Vector4(0,0,0,agent.ride?.316:agent.style%4===2?1:0);
    const u={...this.light.u,pose:{value:Object.values(matrices)},alpha:{value:1},
      expression:{value:new T.Vector2()},focus:{value:focus},
      anchors:{value:new T.Vector4(...faceAnchors(agent.style))},
      motion:{value:new T.Vector4(agent.style,0,0,0)}};
    const shader=material(u,skinVertex,this.fragment);
    const source=visitorFor(this.light,agent);
    const mesh=new T.Mesh(source?.geometry||this.model(agent,detail),shader);
    mesh.scale.setScalar(agent.scale);
    mesh.name=agent.ride?'Cyclist':agent.seated?'Seated student':'Walker';this.group.add(mesh);
    const walk=agent.ride||agent.idle?null:gait(agent);
    const actor={...agent,mesh,matrices,walk,manner:manner(agent),u,euler:new T.Euler(),close:detail>0,detail,
      source,shader};
    if(source)this.dress(actor,detail);
    return actor
  }
  dress(actor,detail){
    const {mesh,source,shader}=actor;
    actor.close=detail>0;actor.detail=detail;
    if(!source){
      mesh.geometry=this.model(actor,detail);
      mesh.material=shader;
      if(actor.props)actor.props.visible=false;
      return
    }
    actor.visitor??=new Visitor(source,actor);
    mesh.geometry=detail?source.geometry:source.distant||source.geometry;
    mesh.material=actor.visitor.shader;
    if(actor.visitor.pack||actor.coffee||actor.ride||actor.recumbent){
      const extras=this.model(actor,detail,true);
      if(!actor.props){
        actor.props=new T.Mesh(extras,shader);
        actor.props.name='Student accessories';mesh.add(actor.props)
      }
      actor.props.geometry=extras;
      actor.props.visible=true
    }
  }
  update(camera,time,dt,quality){
    const {x,z}=camera.position,w=this.w;
    camera.getWorldDirection(forward);
    if(dist(x,z,this.lastX,this.lastZ)>18){
      this.lastX=x;this.lastZ=z;this.routes=[];
      if(dist(x,z,37,9)<134)this.routes.push(this.terrace);
      for(const road of w.street.near(x,z,122)){
        if(w.overhead?.has(road[4]))continue;
        if(!this.paths.has(road)){
          const p=road[4];
          this.paths.set(road,route(road,Math.floor(p[0]*2301+p[1]*14509+p.length*809)))
        }
        const path=this.paths.get(road);
        if(path)this.routes.push(path)
      }
    }
    const range=[67,96,108][quality]||96,max=[9,15,21][quality]||15;
    const visible=[];
    const width=Math.atan(Math.tan(camera.fov*PI/360)*camera.aspect);
    const facing=Math.cos(width+.51);
    const {u,v,late}=this.shadows;
    for(const path of this.routes)for(const agent of path.agents){
      const rider=agent.ride&&path.circuit.at(time+agent.begin);
      const travel=rider?rider.travel:agent.start+agent.speed*time;
      const pt=rider||(agent.idle?{x:agent.x,z:agent.z,dx:agent.dx,dz:agent.dz}:lanePoint(path,agent,travel));
      let d=dist(x,z,pt.x,pt.z);
      const reach=agent.seated?Math.min(range,quality===0?32:44):range;
      if(d>reach)continue;
      if((d<6||agent.slide)&&!agent.idle){
        yieldSpace(pt,agent,x,z,this.clearance,dt);
        d=dist(x,z,pt.x,pt.z)
      }else agent.slide=agent.passSide=0;
      if(d<.64)continue;
      const X=pt.x,Z=pt.z;
      const ahead=((X-x)*forward.x+(Z-z)*forward.z)/d;
      if(d>7&&ahead<facing){
        // A nearby student may remain just outside the field of view
        // while their long afternoon shadow is still on the path.
        if(!late||d>18)continue;
        const a=pt.x-x+u*1.8*late,b=pt.z-z+v*1.8*late;
        if(a*forward.x+b*forward.z<Math.hypot(a,b)*facing)continue
      }
      if(this.clearance.blocked(X,Z,pt.dx,pt.dz,agent))continue;
      const y=w.floor(X,Z);
      if(Math.abs(y-camera.position.y)>Math.max(4,d*.55))continue;
      if(!agent.idle&&!rider){
        const next=lanePoint(path,agent,travel+.33);
        const prev=lanePoint(path,agent,travel-.33);
        const len=dist(prev.x,prev.z,next.x,next.z);
        if(len>.09){
          pt.dx=(next.x-prev.x)/len;pt.dz=(next.z-prev.z)/len
        }
      }
      const {dx,dz}=pt;
      const grade=(w.floor(X+.48*dx,Z+.48*dz)-w.floor(X-.48*dx,Z-.48*dz))/.96;
      if(Math.abs(grade)>.43)continue;
      const fade=clamp((reach-d)*.083)*clamp((d-.64)*2.91);
      // Walkers, riders and seated visitors share one record shape. Keep
      // the optional turns and the lateral speed during a pass.
      visible.push({agent,path,travel,x:X,z:Z,dx,dz,ride:agent.ride,d,y,grade,fade,
        speed:pt.speed,steer:pt.steer,lateralSpeed:pt.lateralSpeed,steering:pt.steering,lean:pt.lean})
    }
    visible.sort((a,b)=>a.d-b.d);
    const current=[];let fine=0;
    // A long photo lens can enlarge a distant person enough to see
    // their face. Reserve up to two close meshes for in-frame portraits.
    const focal=camera.projectionMatrix.elements[5];
    let portraits=focal>3.35&&this.light.visitors?.size?(quality===0?1:2):0;
    for(const entry of visible){
      if(current.length>=max)break;
      const {agent,x:X,z:Z,y,d,dx,dz,grade,fade}=entry;
      if(current.some(p=>{
        const lateral=Math.abs((Z-p.z)*dx-(X-p.x)*dz);
        return lateral<.56&&dist(X,Z,p.x,p.z)<(agent.ride||p.ride?1.24:.54)
      }))continue;
      let actor=this.active.get(agent);
      // An optically close actor remains distant for contact and
      // approach hysteresis, even after the user switches back to 1x.
      const nearby=d<(quality===0?9:16)+(actor?.close&&!actor.portrait?2:0);
      let close=nearby;
      if(!close&&portraits&&d*1.52<focal*((quality===0?5.61:7.92)+(actor?.portrait ? .36 : 0))){
        v1.set(X,y+.99,Z).project(camera);
        if(Math.abs(v1.x)<1.09&&Math.abs(v1.y)<1.34&&v1.z<1){
          close=true;portraits--
        }
      }
      const high=close&&fine<(quality===0?1:2)&&d<(quality===0?4.8:7)+(actor?.detail===2?1:0);
      const detail=high?2:close?1:0;
      if(high)fine++;
      if(!actor){
        actor=this.outfit(agent,detail);
        this.active.set(agent,actor)
      }else if(actor.detail!==detail){
        this.dress(actor,detail)
      }
      actor.portrait=close&&!nearby;
      const mesh=actor.mesh;
      mesh.visible=true;mesh.position.set(X,y,Z);
      let side=entry.steer||0;
      if(actor.walk&&(side||actor.walk.bearing)){
        // Ease the upper body into a pass while the new foot lands.
        const turn=clamp(side*1.73,-.344,.344),prev=actor.walk.bearing;
        const angle=mix(prev,turn,clamp(dt*11));
        actor.walk.bearing=side=Math.abs(angle)<.001?0:angle
      }else if(agent.ride){
        // Cyclists turn as gradually, and not at all while time stands still.
        actor.veer=side=mix(actor.veer||0,side,clamp(dt*11))
      }
      actor.steering=agent.ride?entry.steering-side*.447:0;
      mesh.rotation.set(agent.ride?-Math.atan(grade):0,Math.atan2(dx,dz)-side,
        agent.ride?-entry.lean+side*.124:0,'YXZ');
      actor.u.alpha.value=fade;
      pose(actor,entry,w,time);
      actor.visitor?.update(actor,grade);
      this.shadows.place(w,entry,actor);
      actor.lastSeen=time;actor.seen=true;current.push(entry)
    }
    for(const [agent,actor] of this.active){
      if(!actor.seen){
        actor.mesh.visible=false;
        if(Math.abs(time-actor.lastSeen)>1.9){
          this.group.remove(actor.mesh);
          actor.shader.dispose();actor.visitor?.shader.dispose();
          this.active.delete(agent);agent.slide=0
        }
      }
      actor.seen=false
    }
    // A transient excess is allowed only while every model is in use.
    this.trimModels();
    this.shadows.flush()
  }
}



// The same arm reach, gait and body proportions animate remote students.
export {pose as animateStudent,flex as reachTarget,landmark as shoulderPoint};

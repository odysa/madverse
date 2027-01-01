import * as T from 'three';
import {clamp} from './geo.js';
import {baseCharacter} from './characters.js';
import {build,jacketLength} from './life-tailor.js';
import {visitorMaterial} from './life-visitor-material.js';

// The asset's right arm is on the negative X side in the exported frame.
// The procedural solver uses an older convention named for the side seen
// by a viewer facing the character. Keep its routes and hand targets.
const V=T.Vector3,M=T.Matrix4;
const cast=[
  'm06','f14','m04','f09','f14','m20','f07','m11',
  'm06','m04','m17','m09','m20','f09','m09','f07',
  'm07','f05','m17','f04','m11','m16','f09','m07'
];
// Keep the person seated by the lower pier distinct from the recurring
// walker who passes directly beside their chair with the same style.
// Opposing walkers meet at different points on the shore loop. Keep
// lookalikes from passing one another next to the Terrace tables. Slots
// are fixed for each trip so a visitor remains recognizable after a turn.
const shoreline=[
  'f09','f05','f09','f05','m11','m06','m11','m07','m06','m07','m20','m16','m20'
];
const guests={3:'f04',6:'f07',10:'m17',12:'m20',14:'m09',17:'f05'};
// These hairstyles fit under the foam liner without intersecting it.
const regular={width:.966,height:-.016,depth:.98,ear:.089,chin:-.03};
const helmets={m07:regular,m11:regular,m16:regular,m20:regular,
  f09:{width:.932,height:-.025,depth:.96,ear:.081,chin:-.029}};
// Alternative thread colours for duplicate outfits. Each row of these
// small transforms sums close to one so cream screen prints, topstitching
// and hardware keep their value. The skin mask is applied separately.
const indigo=[.013,.741,.197,.223,.716,.061,.479,.071,.45];
const wine=[0.,.26,.832,.893,.107,0.,.73,.061,.202];
const russet=[.063,.336,.694,.831,.141,.041,.898,.07,.042];
const dyes={
  0:indigo,1:[.621,.743,.874],2:[1.169,.987,.816],5:wine,
  11:[.831,1.141,1.184],13:russet,15:[.667,.811,1.194],
  16:indigo,18:[.839,.919,1.024],19:[.771,.874,.934],
  20:[0.,1.174,0.,.924,.033,0.,.764,0.,.126]
};
// Shoreline visitors are selected by route slot independently of style.
// Keep the two walkers at opposite ends in different colourways.
const shoreDyes={2:russet,3:indigo,6:dyes[20],7:indigo,8:indigo,12:wine};
// Give passing students distinct outfits along a path. This runs once
// when the route is built, before any meshes exist. Leave the original
// style, seed and motion alone so changing clothes cannot change a walk.
const carriesPack=style=>!!(style%7&&![3,11,13,16,22].includes(style));
export function routeWardrobe(agents){
  if(agents.length<2)return;
  const walkers=new Map(),riders=new Map(),queue=[];
  for(const a of agents){
    const id=cast[a.style];
    if(walkers.has(id)||riders.has(id))queue.push(a);
    else (a.ride?riders:walkers).set(id,a)
  }
  function place(a,seen,share){
    const own=a.ride?riders:walkers,other=a.ride?walkers:riders;
    // Keep helmets on compatible heads and keep the existing straps.
    // Try an unused look first. A second pass can move a previous
    // assignment to make room for someone with fewer options.
    // A stride of 19 visits each of the 24 styles once, starting at a
    // stable offset. The same set of neighbours always gets the same cast.
    const first=Math.abs(a.seed??a.style);
    for(let move=0;move<2;move++)for(let j=0;j<cast.length;j++){
      const i=(first+j*19)%cast.length,id=cast[i];
      if(seen.has(id)||carriesPack(i)!==carriesPack(a.style))continue;
      if(a.ride&&!!helmets[id]!==!!helmets[cast[a.style]])continue;
      if(!a.ride&&!!(i%7)!==!!(a.style%7))continue;
      const same=own.get(id),cross=other.get(id);
      if(cross){
        if(!share&&same)continue;
        if(share&&dyes[i]===dyes[cross.wardrobe??cross.style])continue
      }
      const prior=same||(!share&&cross);
      if(!move&&prior)continue;
      seen.add(id);
      if(prior&&!place(prior,seen,share))continue;
      if(!share&&cross)other.delete(id);
      own.set(id,a);a.wardrobe=i;return true
    }
    return false
  }
  // If there are more people than faces, a rider and walker can use one
  // model in different colours. Two walkers keep distinct faces.
  for(const a of queue)if(!place(a,new Set(),false))place(a,new Set(),true)
}

function palette(asset,actor){
  const style=actor.wardrobe??actor.style;
  const dye=actor.shoreSlot!=null?shoreDyes[actor.shoreSlot]:
    cast[style]===asset.id?dyes[style]:null;
  const matrix=new T.Matrix3();
  if(actor.character||asset.base||!dye)return matrix;
  if(dye.length===3)return matrix.set(dye[0],0,0,0,dye[1],0,0,0,dye[2]);
  return matrix.set(...dye)
}
// When synthesized variant atlases are loaded in the browser, mix diverse
// East/South/Southeast Asian students naturally across campus walkways and
// the Memorial Union shoreline without perturbing raw 13-model unit tests.
const crowdVariants={4:'f21',8:'m21',14:'f22',18:'m22'};
const shoreVariants={2:'f21',6:'m21',9:'f22',12:'m22'};
const variantAliases=new WeakMap();
function resolveCharacter(visitors,id){
  if(!visitors)return undefined;
  const direct=visitors.get(id);
  if(direct)return direct;
  const baseId=baseCharacter(id);
  const base=baseId!==id?visitors.get(baseId):null;
  if(!base)return undefined;
  let cache=variantAliases.get(visitors);
  if(!cache)variantAliases.set(visitors,cache=new Map());
  if(!cache.has(id))cache.set(id,{...base,id,base:baseId});
  return cache.get(id)
}
export function visitorFor(light,agent){
  if(agent.character)return resolveCharacter(light.visitors,agent.character);
  const style=agent.wardrobe??agent.style;
  const shoreAlt=agent.shoreSlot!=null&&shoreVariants[agent.shoreSlot];
  if(shoreAlt&&light.visitors?.has(shoreAlt))return light.visitors.get(shoreAlt);
  const crowdAlt=!agent.seated&&crowdVariants[style];
  if(crowdAlt&&light.visitors?.has(crowdAlt))return light.visitors.get(crowdAlt);
  const id=(agent.seated&&!agent.remoteChair&&guests[agent.style])||shoreline[agent.shoreSlot]||cast[style];
  return light.visitors?.get(id)
}

// Bind space to solver space for a limb. The solver's second column points
// from the proximal joint to the distal joint. Its length is already the
// ratio of the measured reach to the nominal reach for this phase of gait.
const Y=new V(0,1,0);
function link(a,b,length,width,roll){
  const axis=b.clone().sub(a),span=axis.length();
  axis.normalize();
  const z=roll??new V(0,-axis.z,axis.y),x=new V().crossVectors(axis,z).normalize();
  z.crossVectors(x,axis).normalize();
  const inverse=new M().makeBasis(x,axis,z).setPosition(a).invert();
  return inverse.premultiply(new M().makeScale(width,length/span,width))
}

const lasts=new WeakMap();
const rollAngles=Array.from({length:41},(_,j)=>{
  const a=(j-20)*.05;
  return {c:Math.cos(a),s:Math.sin(a),z:a<0?-.069:.193}
});
function shoe(asset,joint,foot,toe){
  // Fit the actual sole of each style to the heel/toe roll used by the
  // gait solver. Exported boots, sneakers and flats have different lasts.
  let feet=lasts.get(asset);
  if(!feet)lasts.set(asset,feet={});
  if(feet[joint])return feet[joint];
  const {position,jointIds}=asset.geometry.attributes;
  const forward=toe.clone().sub(foot);forward.y=0;forward.normalize();
  const across=new V().crossVectors(Y,forward);
  const frame=new M().makeBasis(across,Y,forward).invert();
  const point=new V(),box=new T.Box3(),sole=[];
  for(let i=0;i<position.count;i++){
    if(jointIds.getX(i)===joint&&position.getY(i)<.052){
      sole.push(i);
      box.expandByPoint(point.fromBufferAttribute(position,i).applyMatrix4(frame))
    }
  }
  const c=box.getCenter(new V()),k=.262/(box.max.z-box.min.z);
  frame.premultiply(new M().makeScale(.978,.945,k))
    .setPosition(-.978*c.x,-.082-.945*box.min.y,.062-k*c.z);
  // A rounded toe rises sooner than the rectangular contact assumed by
  // the stride solver. Tabulate that offset in metres by pitch so even a
  // lifted heel keeps its toe on the path. Shared by all users of a shoe.
  const profile=new Float32Array(rollAngles.length).fill(Infinity);
  for(const i of sole){
    point.fromBufferAttribute(position,i).applyMatrix4(frame);
    for(let j=0;j<profile.length;j++){
      const {c,s,z}=rollAngles[j];
      const h=c*(point.y+.082)-s*(point.z-z);
      profile[j]=Math.min(profile[j],h)
    }
  }
  return feet[joint]={frame,profile,foot}
}

// A padded strap lies against the jacket instead of following a fixed
// torso outline. Measure the garment once per size, from the centre of
// the chest over the shoulder and around the side under the arm.
const fitted=new WeakMap();
function harness(asset,style,inverse){
  let cache=fitted.get(asset);
  if(!cache)fitted.set(asset,cache=new Map());
  if(cache.has(style))return cache.get(style);
  const {position,region,mimic}=asset.geometry.attributes;
  const index=asset.geometry.index.array;
  const positions=new Array(position.count),surface=[];
  for(let i=0;i<position.count;i++){
    // Fit the strap to the jacket. A loose hood, slider or cord should
    // settle over the webbing, rather than pulling it away from the body.
    if(region.getX(i)>.5||mimic.getW(i)>.5)continue;
    // Only a strip of the coat can cross a strap. Reject the feet,
    // trousers and sleeves before transforming individual vertices.
    const x=position.getX(i),y=position.getY(i);
    if(x<-.08||x>.35||y<.78||y>1.67)continue;
    const p=new V(x,y,position.getZ(i)).applyMatrix4(inverse);
    if(p.x>-.062&&p.x<.31&&p.y>.04&&p.y<.78)positions[i]=p
  }
  for(let k=0;k<index.length;k+=3){
    const a=positions[index[k]],b=positions[index[k+1]],c=positions[index[k+2]];
    if(a&&b&&c)surface.push({a,b,c,
      x0:Math.min(a.x,b.x,c.x),x1:Math.max(a.x,b.x,c.x),
      y0:Math.min(a.y,b.y,c.y),y1:Math.max(a.y,b.y,c.y)})
  }
  const ray=new T.Ray(),hit=new V(),path=[];
  const place=(a,b,c,x,y,z,r,min)=>{
    ray.origin.set(a,b,c);ray.direction.set(x,y,z).normalize();
    let d=min;
    for(const tri of surface){
      // Each probe lies either on a shoulder's X plane or on the waist's
      // Y plane. A cheap interval test removes nearly all triangles.
      if(x===0?a<tri.x0||a>tri.x1:b<tri.y0||b>tri.y1)continue;
      if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit))
        d=Math.max(d,hit.distanceTo(ray.origin))
    }
    const p=ray.at(d+.011,hit);
    path.push([p.x,p.y,p.z,r,x||.257,y,z]);
  };
  const baseId=baseCharacter(asset.id);
  const narrow=baseId[0]==='f',mid=narrow?.314:.35,depth=narrow?-.049:-.017;
  for(const [x,angle,r] of [[.106,-.815,.02],[.109,-.485,.025],[.112,-.187,.026],[.117,.097,.026],
    [.117,.363,.025],[.111,.638,.025],[.108,1.098,.024],[.116,1.58,.021]])
  {
    // Over a loose hood, route the upper webbing outside its folded
    // edge. Return to the measured chest line before the hand grip.
    const wide=baseId==='m04'?.048:baseId==='m20'?.028:baseId==='m17'?.019:
      baseId==='f04'?.014:0;
    const ease=1-Math.min(1,Math.abs(angle+.013)/.975)**2;
    place(x+wide*ease,mid,depth,0,Math.cos(angle),Math.sin(angle),r,.117)
  }
  for(const [y,angle] of [[.27,.517],[.24,.864],[.211,1.39],[.188,1.954],[.164,2.492],[.138,2.968]])
    place(.072,y,-.013,Math.sin(angle),0,Math.cos(angle),.014,.061);
  if(baseId==='m04'){
    // One probe also catches the standing edge of the hood. Constrain
    // this point to the padded shoulder just under the folded edge.
    path[3][1]=Math.min(path[3][1],.5*(path[2][1]+path[4][1])+.033)
  }
  path[0][2]=Math.min(-.147,path[0][2]);path[13][2]=-.148;
  const low=path[7],high=path[6];
  const buckle=[(low[0]+high[0])*.5,(low[1]+high[1])*.5,(low[2]+high[2])*.5+.006];
  // Roll the palm onto the padding at the height of the curled fingers.
  // The angle follows the front slope of the fitted strap. Three hand shapes
  // need a small extra correction for the length of the fingers.
  const bias=baseId==='m09'?.061:baseId==='f14'?-.036:baseId==='f09'?-.014:0;
  const palmRoll=.117+4.5*(high[2]-low[2])+bias;
  const fit={path,buckle,palmRoll};
  cache.set(style,fit);return fit
}

// Seat compression and relaxed arm supports at the actual Terrace tables.
// Each arm is [wrist clearance, elbow swivel, finger slope, setback]. A
// thick sweatshirt needs more clearance than a bare forearm. Setbacks keep
// the inside elbow on the near side of the round edge as the torso leans.
const seating={
  // A friend's avatar keeps its outfit and identity when seated.
  // The three odd-numbered outfits rest the left hand on a knee.
  f09:{lift:.005,arms:[[.187,.25,-.107],[.041,.44,.039]]},
  m11:{lift:0,arms:[[.187,.25,-.107],[.048,.51,.033]]},
  m07:{lift:0,arms:[[.062,1.07,-.096],[.062,1.07,-.096]]},
  m16:{lift:0,arms:[[.187,.25,-.107],[.048,.51,.033]]},
  f04:{lift:.011,arms:[[.187,.25,-.107],[.043,.41,.039]]},
  f05:{lift:.003,arms:[[.044,.37,.021],[.043,.388,.029]]},
  f07:{lift:0,arms:[[.043,.366,.039],[.043,.41,.039]]},
  m09:{lift:0,arms:[[.047,.358,.024],[.059,.331,-.074,.064]]},
  m17:{lift:0,arms:[[.063,.72,0],[.065,.701,-.134,.034]]},
  m20:{lift:-.01,arms:[[.049,.302,-.002],[.049,.37,-.002]]}
};

const p=new V(),aim=new V(),z=new V(),x=new V(),origin=new V();
const roll=new M(),hand=new M(),shin=new M(),forearm=new M();
function plantFoot(solver,index,bind,pose,sole,slope){
  const {frame,profile,foot}=sole;
  const ankle=pose[index];
  ankle.multiplyMatrices(solver[index],frame);
  if(slope!==null){
    const m=solver[index].elements;
    const f=clamp(20+20*(Math.atan2(m[6],m[5])+slope),0,39.999);
    const i=Math.floor(f);
    ankle.elements[13]-=profile[i]+(f-i)*(profile[i+1]-profile[i])
  }
  // Each boot has a different sole thickness. Finish the shin at the
  // corresponding exported ankle rather than stretching the sock seam.
  origin.setFromMatrixPosition(solver[index-1]);
  aim.copy(foot).applyMatrix4(ankle).sub(origin);
  z.set(0,-aim.z,aim.y).normalize();x.crossVectors(aim,z).normalize();
  shin.makeBasis(x,aim.multiplyScalar(1/.447),z).setPosition(origin);
  pose[index-1].multiplyMatrices(shin,bind[index-1])
}
function placeHand(actor,key,side,fore,out,inverse){
  const m=actor.matrices;
  // A free elbow softens while listening, and the open palm turns up
  // during speech. Only the unoccupied hand of a standing pair moves.
  // The cup, handlebars, counter, seat and remote emotes have their
  // own solved wrists. Do not mutate their shared pose matrices.
  const mood=actor.manner;
  const relaxing=actor.idle&&mood.paired&&!actor.seated&&!actor.counter&&
    !actor.ride&&!actor.wave&&!(side<0&&actor.coffee);
  if(relaxing){
    const {rest,gesture,listening}=mood;
    const breath=actor.u.motion.value.y;
    const free=side<0?1.:1.-gesture;
    const bend=free*(.043+.111*rest+.076*listening+.061*breath*rest);
    fore=forearm.multiplyMatrices(fore,roll.makeRotationX(-bend));
    const index=side<0?7:12;
    const v=actor.visitor;
    v.pose[index].multiplyMatrices(fore,v.bind[index]);
    v.shader.uniforms.grasp.value[side<0?'x':'y']=.25+.119*rest+.032*breath-
        (side>0?.143*gesture:0)
  }
  p.set(0,.279,0).applyMatrix4(fore);
  if(actor.piloting)hand.copy(fore);
  else if(side<0&&actor.visitor.cup){
    // Keep a paper cup upright as the elbow moves. Set the cup axis
    // from the measured radius of the grip, level with the knuckles.
    hand.makeRotationY(actor.seated?.163:.235).multiply(roll.makeRotationX(Math.PI/2)).setPosition(p);
    const center=actor.visitor.cup;
    if(actor.seated)center.set(.073,.039,0);
    else center.set(.069,.045,0);
    center.applyMatrix4(hand);
    m.pedal.identity().setPosition(center)
  }else if(actor.wave&&side>0){
    // The waving wrist follows the raised forearm, including the turn
    // into the gesture while the other hand stays on the handlebar.
    hand.copy(fore).multiply(roll.makeRotationY(actor.wave*.53))
  }else if(actor.ride){
    // The grip sweeps back 43 mm over its 125 mm span. Align the
    // knuckles along its axis and curl the fingers down over the bar.
    z.set(side*.125,0,-.043).normalize();
    aim.set(side*.043,-.012,.125).normalize();
    x.crossVectors(aim,z).normalize();
    hand.makeBasis(x,aim,z).premultiply(m.steer)
  }else if(actor.seated||actor.counter){
    // Lay the palm on the table, independently of the elbow angle.
    const gesture=side>0?(actor.counter?actor.offer||0:actor.manner.gesture):0;
    const support=actor.visitor.seating?.arms[side<0?0:1];
    aim.setFromMatrixColumn(fore,1);
    aim.y=actor.counter?.012+.168*gesture:support?support[2]+.071*gesture:clamp(aim.y,-.093,.13);
    aim.normalize();
    z.set(0,-aim.z,aim.y).normalize();x.crossVectors(aim,z).normalize();
    hand.makeBasis(x,aim,z).multiply(roll.makeRotationY(side*(1.37-.98*gesture)));
  }else if(relaxing){
    const turn=side>0?-.732*mood.gesture-.059*mood.rest:.098*mood.rest;
    hand.copy(fore).multiply(roll.makeRotationY(turn))
  }else{
    hand.copy(m[key]);
    if(actor.walk?.grip===side){
      // holdStrap moves the wrist forward 3 mm on an inhale. Tip the
      // knuckles slightly back so the fingers keep hold of the strap.
      const angle=actor.visitor.fit.palmRoll-.029*actor.u.motion.value.y;
      hand.multiply(roll.makeRotationZ(.01-side*angle))
    }
  }
  out.multiplyMatrices(hand.setPosition(p),inverse)
}

// Stretch a solved bone between two joints. `across` is the wearer's +X.
export function placeLimb(target,bind,a,b,length,across){
  aim.subVectors(b,a);
  z.crossVectors(across,aim).normalize();
  x.crossVectors(aim,z).normalize();
  roll.makeBasis(x,aim.multiplyScalar(1/length),z).setPosition(a);
  target.multiplyMatrices(roll,bind)
}

export class Visitor{
  constructor(asset,actor){
    this.asset=asset;
    const baseId=baseCharacter(asset.id);
    if(actor.ride||actor.recumbent)this.helmet=helmets[baseId];
    if(actor.seated)this.seating=seating[baseId];
    if(actor.coffee&&(!actor.seated||baseId==='m17'))this.cup=new V();
    const style=actor.wardrobe??actor.style;
    const inv=this.bind=[],pose=this.pose=Array.from({length:15},()=>new M());
    const read=name=>new V(...asset.joints[name]);
    const pelvis=read('Pelvis'),neck=read('Head');
    const length=clamp(.632/(neck.y-pelvis.y),.939,1.054)*(.72+.28*jacketLength(style));
    const breadth=clamp(.19/read('L UpperArm').x,.934,1.095)*(.65+.35*build(style));
    const scale=new V(breadth,length,.989);
    inv[0]=new M().makeScale(breadth,.971,.989).setPosition(pelvis.clone().multiplyScalar(-.971));
    inv[1]=new M().makeScale(...scale.toArray()).setPosition(pelvis.clone().multiply(scale).negate());
    inv[2]=new M().makeTranslation(-neck.x,-neck.y,-neck.z);
    this.head=neck.clone().sub(pelvis).multiply(scale);
    this.shoulder=[];
    this.soles=[];
    for(let i=0;i<2;i++){
      const j=i*5+3,get=name=>read((i?'L ':'R ')+name);
      const hip=get('Thigh'),knee=get('Calf'),foot=get('Foot');
      const shoulder=get('UpperArm'),elbow=get('Forearm'),wrist=get('Hand');
      this.shoulder.push(shoulder.clone().sub(pelvis).multiply(scale));
      inv[j]=link(hip,knee,.459,1);
      inv[j+1]=link(knee,foot,.447,.991);
      const sole=shoe(asset,j+2,foot,get('Toe0'));
      this.soles.push(sole);inv[j+2]=sole.frame;
      inv[j+3]=link(shoulder,elbow,.31,1);
      inv[j+4]=link(elbow,wrist,.279,.981);
      inv[13+i]=link(wrist,get('Finger2'),.084,.923,get('Finger4').sub(get('Finger1')));
    }
    this.pack=!actor.idle&&!!(actor.walk?.grip||carriesPack(style));
    if(this.pack)this.fit=harness(asset,style,inv[1]);
    this.shader=visitorMaterial(asset,pose,actor,palette(asset,actor),this)
  }
  update(actor,grade=0){
    const m=actor.matrices,b=this.bind,o=this.pose;
    const left=m.lthigh.elements,right=m.rthigh.elements;
    const yaw=-.43*Math.atan2(right[14]-left[14],right[12]-left[12]);
    const shift=Math.atan2(right[13]-left[13],right[12]-left[12]);
    o[0].makeRotationFromEuler(actor.euler.set(actor.seated?.102:actor.ride?.211:actor.recumbent?-.332:actor.paddling?.108:.024,yaw,shift,'YXZ'))
      .setPosition(origin.setFromMatrixPosition(m.body)).multiply(b[0]);
    o[1].multiplyMatrices(m.body,b[1]);o[2].multiplyMatrices(m.head,b[2]);
    const links=actor.u.pose.value;
    const slope=actor.walk||actor.striding?Math.atan(grade):null;
    for(let i=0;i<2;i++){
      const j=3+5*i;
      o[j].multiplyMatrices(links[j],b[j]);
      plantFoot(links,j+2,b,o,this.soles[i],slope);
      o[j+3].multiplyMatrices(links[j+3],b[j+3]);
      o[j+4].multiplyMatrices(links[j+4],b[j+4])
    }
    placeHand(actor,'front',-1,m.lfore,o[13],b[13]);
    placeHand(actor,'rear',1,m.rfore,o[14],b[14]);
  }
}

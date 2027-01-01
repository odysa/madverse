// A serving is local to the existing visitor. The same item can be shared
// by many hands without loading the first-person rig, its maps or its sounds.
import {Vector3 as V,Matrix4 as M,Quaternion as Q,Euler,Mesh} from 'three';
import {baseCharacter} from './characters.js';
import {clamp} from './geo.js';
import {portion,snackFinish} from './room-snack-art.js';

// Top edge or first bite in the model's local frame, in metres. Round
// drinks tip around that edge; the burger and slice rest on an open palm.
const kinds={
  beer:{y:.081,z:-.042,tilt:-.79,sip:true},
  coffee:{y:.078,z:-.033,tilt:-.62,sip:true},
  cold:{y:.12,z:-.039,tilt:-.18,sip:true},
  cone:{y:.105,z:-.032,tilt:-.48,narrow:true},
  corn:{y:.096,z:-.025,tilt:-.53,narrow:true},
  tender:{y:.094,z:-.014,tilt:-.51,narrow:true},
  brat:{y:.102,z:.003,tilt:-.54},
  burger:{y:.006,z:-.068,tilt:.117,flat:true},
  pizza:{y:.006,z:-.134,tilt:.136,flat:true,narrow:true},
  cream:{tool:'spoon',y:.104},
  bowl:{tool:'spoon',y:.076},
  basket:{tool:'fry',y:.082}
};
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const envelope=(t,a,b)=>smooth((t-a)/(b-a))*smooth((1-t-a)/(b-a));
const euler=new Euler(0,0,0,'YXZ'),turn=new Q(),rotation=new Q(),head=new Q();
const wrist=new V(),delta=new V(),lip=new V(),neck=new V(),tip=new V();
const bind=new M(),palm=new M().makeRotationX(Math.PI/2);

const lips=new WeakMap();
function mouth(actor){
  const v=actor.visitor,j=v?.asset.joints;
  if(!j?.MBottomLip)return new V(0,.021,.117);
  if(!lips.has(v.asset)){
    const p=new V(...j.MBottomLip).lerp(new V(...j.MUpperLip),.45);
    // The joint is inside a beard and a few millimetres in front of
    // some slimmer faces. Measure each exported lip surface once.
    const {position,region}=v.asset.geometry.attributes;
    let z=p.z-.008;
    for(let i=0;i<position.count;i++){
      if(region.getX(i)===1&&Math.abs(position.getX(i))<.017&&Math.abs(position.getY(i)-p.y)<.01)
        z=Math.max(z,position.getZ(i))
    }
    p.z=Math.min(z,p.z+.011)-.001;
    lips.set(v.asset,p.applyMatrix4(v.bind[2]))
  }
  return lips.get(v.asset)
}

function attend(actor,state,amount,t,drink){
  const m=actor.matrices.head;
  neck.setFromMatrixPosition(m);
  if(!amount)return;
  // Look down at the order, then lift the chin for a sip. Follow the
  // animated mouth pivot even when sitting sideways or in mid-stride.
  const pitch=drink?.156-.341*smooth((t-.21)/.37):.127;
  const yaw=(state.spec.tool?.087:-.151)+.177*(actor.look||0);
  head.setFromRotationMatrix(m).slerp(turn.setFromEuler(euler.set(pitch,yaw,-.026)),amount);
  m.makeRotationFromQuaternion(head).setPosition(neck);
  const {focus,expression}=actor.u;
  focus.value.x*=1-.86*amount;
  focus.value.y-=amount*(drink?.068:.137);
  focus.value.z=amount*(drink?.363:.581+.359*Math.cos(t*27));
  expression.value.y*=1-.61*amount;
  lip.copy(state.mouth).applyMatrix4(m)
}

// The two bind hand sizes have different distances from the wrist to
// the thumb. Fit the measured finger pads around the taper or wrapper.
function serve(actor,state,hand,lift,time,t){
  const {mesh,spec}=state,{position:p,quaternion:q}=mesh;
  const {tool,sip,flat,narrow}=spec;
  const sway=actor.u.motion.value.y,seat=actor.seated;
  const body=actor.matrices.body,be=body.elements;
  // Extract torso heading (yaw) and forward lean so held items track the
  // shoulder & chest naturally during walks, sprints and turns, while drinks
  // remain gimbal-leveled upright so they never tilt or spill.
  const bodyYaw=Math.atan2(be[8],be[10]);
  const carryYaw=bodyYaw*(1-lift)*.65;
  const cy=Math.cos(carryYaw),sy=Math.sin(carryYaw);
  const striding=actor.striding?1:0;
  const high=seat?Math.max(neck.y-.25,actor.tableHeight+.167):neck.y-.324;
  const wave=.009*Math.sin(time*2.58+actor.style);
  const localX=-.149+wave;
  const localZ=(seat?.328:.345)+wave;
  p.set(
    neck.x*.34+localX*cy+localZ*sy,
    high+.009*sway-.008*striding*(1-lift),
    neck.z-localX*sy+localZ*cy
  );
  const pitch=sip?spec.tilt*(.51+.49*smooth((t-.29)/.319)):spec.tilt??-.029;
  const rest=flat?.213:tool||sip?-.01:-.144;
  const yaw=.099-.241*lift+(flat?.252*(1-lift):0)+carryYaw*(sip?.35:.65);
  const rollCarry=flat?-.081*(1-lift):sip?wave*.35:wave;
  q.setFromEuler(euler.set(rest+(pitch-rest)*lift,yaw,rollCarry));
  if(tool){
    p.y+=.078*lift;
    p.x+=.034*lift
  }else if(lift){
    tip.set(0,spec.y,spec.z).applyQuaternion(q);
    const arc=Math.sin(Math.PI*lift);
    p.lerp(delta.subVectors(lip,tip),lift);
    p.z+=.064*arc;p.x-=.041*arc
  }

  rotation.copy(q);
  const tumbler=sip&&state.kind!=='cold';
  const support=flat?1.536:tumbler?.752:1.095;
  rotation.multiply(turn.setFromEuler(euler.set(-.163*lift,.427+(support-.427)*lift,flat?Math.PI/2:0)));
  const large=actor.character[0]==='m';
  const across=narrow?(large?.066:.061):large?.08:baseCharacter(actor.character)==='f07'?.074:.07;
  const back=narrow?(large?-.036:-.044):-.042;
  const adjust=state.kind==='pizza'?(large?.007:.013-.006*lift):flat?.01*lift:0;
  wrist.set(-across,flat?0:-.012-.009*lift,back+adjust).applyQuaternion(rotation).add(p);
  if(state.kind==='pizza'){
    // Rest the crust across two fingers instead of balancing on a fist.
    wrist.add(delta.set(-.004*lift,(large?.015:.011)+.003*lift,-.018+.014*lift).applyQuaternion(q))
  }
  hand(actor,-1,wrist,-.697+(tumbler?.244:-.17)*lift);
  // Turn the forearm with a palm-up serving. Leaving the full rotation
  // at a single joint pinches the skin between the cuff and the hand.
  if(flat)actor.matrices.lfore.multiply(bind.makeRotationY(1.17+1.31*lift));
  state.palm.makeRotationFromQuaternion(rotation).multiply(palm).setPosition(wrist);
  // The procedural visitor fallback has its wrist 279 mm along the bone.
  if(!actor.visitor){
    delta.setFromMatrixColumn(state.palm,1).multiplyScalar(-.279).add(wrist);
    actor.matrices.front.copy(state.palm).setPosition(delta)
  }
}

// One arm holds the vessel. The other reaches into it and lifts a spoon
// or a single fry. Only show that extra prop while it is in the hand.
function scoop(actor,state,hand,t,lift,tray){
  const grab=state.grab=envelope(t,0,.212);
  const visible=grab>.95;
  if(state.tool)state.tool.visible=visible;
  if(!grab)return;
  const {spec,mesh}=state;
  const spoon=spec.tool==='spoon';
  tip.set(spoon?.025:.016,spec.y,.009).applyQuaternion(mesh.quaternion).add(mesh.position);
  tip.lerp(lip,lift);
  tip.z+=.069*Math.sin(Math.PI*lift);
  rotation.setFromEuler(euler.set(0,-.119,.342*(1-lift)));
  if(visible){
    if(!state.tool)state.tool=tray.make(actor,spec.tool);
    state.tool.position.copy(tip);
    state.tool.quaternion.copy(rotation)
  }
  delta.set(spoon?.106:.071,.008,spoon?.054:.035).applyQuaternion(rotation).add(tip);
  rotation.setFromEuler(euler.set(-.058-.88*lift,-.6-.387*lift,0));
  delta.add(wrist.set(.052,0,-.052).applyQuaternion(rotation));
  wrist.set(0,.279,0).applyMatrix4(actor.matrices.rfore).lerp(delta,grab);
  wrist.y+=.038*Math.sin(Math.PI*grab);
  hand(actor,1,wrist,grab*.716);
  state.other.makeRotationFromQuaternion(rotation).multiply(palm).setPosition(wrist)
}

// Visitor.update first solves feet, torso and sleeves. Override only the
// occupied palm(s), after the usual seated and waving wrist adjustments.
export function finishSnack({actor,snack}){
  const v=actor.visitor,grip=v.shader.uniforms.grasp.value;
  grip.x=snack.kind==='pizza'?.709:snack.spec.narrow?1.091:actor.character[0]==='m'?.901:.935;
  v.pose[13].multiplyMatrices(snack.palm,v.bind[13]);
  if(!snack.grab)return;
  const a=snack.grab;
  grip.y+=(1.207-grip.y)*a;
  if(a<1){
    // Match the open hand before it closes around the utensil. Blending
    // the matrices themselves can flatten fingers halfway through a turn.
    bind.multiplyMatrices(v.pose[14],snack.rest);
    rotation.setFromRotationMatrix(bind).slerp(turn.setFromRotationMatrix(snack.other),a);
    wrist.setFromMatrixPosition(snack.other);
    snack.other.makeRotationFromQuaternion(rotation).setPosition(wrist)
  }
  v.pose[14].multiplyMatrices(snack.other,v.bind[14])
}

export function dropSnack(r){
  r.snack.mesh.removeFromParent();
  r.snack.tool?.removeFromParent();
  r.snack=null
}

export class SharedSnacks{
  constructor(game){
    this.paint=snackFinish(game);
    this.models=new Map()
  }
  make(actor,kind){
    if(!this.models.has(kind))this.models.set(kind,portion(kind));
    const mesh=new Mesh(this.models.get(kind),this.paint);
    mesh.name='Held '+kind;
    actor.mesh.add(mesh);
    return mesh
  }
  hold(r,{kind,bite},time,hand){
    const {actor}=r;
    if(r.snack&&r.snack.kind!==kind)dropSnack(r);
    if(!Object.hasOwn(kinds,kind))return;
    const spec=kinds[kind];
    // An already nonzero counter is just the baseline when first seen,
    // after a seat/outfit change or when re-entering the visible range.
    const state=r.snack??={kind,bite,spec,start:-Infinity,mouth:mouth(actor),
      mesh:this.make(actor,kind),palm:new M(),other:spec.tool?new M():null,
      rest:spec.tool?actor.visitor?.bind[14].clone().invert():null};
    if(state.bite!==bite){
      state.bite=bite;
      state.waiting=!!(bite&&spec.tool&&actor.wave);
      state.start=bite?time:-Infinity
    }
    if(spec.tool&&actor.wave)state.start=-Infinity;
    else if(state.waiting){state.start=time;state.waiting=false}
    const duration=spec.sip?1.67:spec.tool?1.898:1.374;
    const t=(time-state.start)/duration;
    const lift=envelope(t,0,.378);
    attend(actor,state,envelope(t,0,.293),t,spec.sip);
    serve(actor,state,hand,lift,time,t);
    if(spec.tool)scoop(actor,state,hand,t,envelope(t,.207,.452),this)
  }
  dispose(){
    for(const geometry of this.models.values())geometry.dispose();
    this.models.clear();this.paint.dispose()
  }
}

// Original eight-count gestures. Time starts on receipt in this browser.
// The same standing rig is used by the local view and nearby players.
import {Matrix4,Quaternion,Vector3} from 'three';
import {danceMs as DANCE_MS} from './presence.js';
import {clamp,mix} from './geo.js';
import {reachTarget,shoulderPoint} from './people.js';
import {orient,swing} from './room-pose.js';

export const DANCES=[
  {kind:'step',name:'Side step'},
  {kind:'twist',name:'Twist'},
  {kind:'groove',name:'Hands up'}
];
export {DANCE_MS};

// One token per gesture. Ignore any last interpolated walking samples
// from before its arrival (FriendMotion buffers up to 310 ms). Once the
// dance starts, interrupting it must not replay it when the visitor stops.
const playing=new WeakMap();
export function danceBeat(dance,standing,moving,now=performance.now(),software=false){
  const elapsed=now-dance.started;
  if(!(elapsed>=0&&elapsed<DANCE_MS)||playing.get(dance)===false||
      !DANCES.some(d=>d.kind===dance.kind))return 0;
  if(!standing||moving){
    if(!standing||elapsed>320||playing.has(dance))playing.set(dance,false);
    return 0
  }
  if(elapsed>0)playing.set(dance,true);
  // A software renderer may show just one frame of the whole gesture.
  const beat=elapsed*(8/DANCE_MS);
  return software?Math.max(1.14,beat):beat
}

const {cos,sin,PI}=Math;
const ease=t=>{t=clamp(t);return t*t*(3-2*t)};
const sides=[['l',-1],['r',1]];
const ankles=[new Vector3(),new Vector3()],hips=[new Vector3(),new Vector3()];
const targets=[new Vector3(),new Vector3()];
const center=new Vector3(),elbow=new Vector3();
const dirV=new Vector3(),axisX=new Vector3(),axisZ=new Vector3(),refZ=new Vector3(0,0,-1);
const turn=new Matrix4(),wrist=new Matrix4(),basis=new Matrix4();
const qCur=new Quaternion(),qGoal=new Quaternion();

// Raise an arm through the coronal/scapular plane while keeping its local +Z
// aligned backward with the torso bind frame. This avoids the ~160 deg axial
// flip of pitch-only swing() that collapses linear-blend shoulder sleeves.
function liftLimb(bone,p,dx,dy,dz,amount,frame){
  qCur.setFromRotationMatrix(bone);
  dirV.set(dx,dy,dz).normalize();
  axisX.crossVectors(dirV,refZ);
  if(axisX.lengthSq()<1e-5)axisX.set(1,0,0);else axisX.normalize();
  axisZ.crossVectors(axisX,dirV).normalize();
  basis.makeBasis(axisX,dirV,axisZ).premultiply(frame);
  qGoal.setFromRotationMatrix(basis);
  qCur.slerp(qGoal,amount);
  bone.makeRotationFromQuaternion(qCur).setPosition(p)
}

// Zero-allocation Cubic Hermite evaluator for closed 8-beat keyframe tracks.
// Each keyframe is [beat, value] or [beat, value, slope] sorted ascending by beat.
// Auto-tangents use smooth Catmull-Rom slopes when explicit slope is omitted.
export function sampleClip(keys,beat){
  const n=keys.length;
  const b=((beat%8)+8)%8;
  if(b<=keys[0][0])return keys[0][1];
  if(b>=keys[n-1][0])return keys[n-1][1];
  let i=0;
  while(i<n-2&&keys[i+1][0]<=b)i++;
  const k0=keys[i],k1=keys[i+1];
  const dt=k1[0]-k0[0];
  if(dt<=1e-6)return k0[1];
  const u=(b-k0[0])/dt,u2=u*u,u3=u2*u;
  const m0=k0.length>2?k0[2]:(i>0?(k1[1]-keys[i-1][1])/(k1[0]-keys[i-1][0]):0);
  const m1=k1.length>2?k1[2]:(i+2<n?(keys[i+2][1]-k0[1])/(keys[i+2][0]-k0[0]):0);
  return (2*u3-3*u2+1)*k0[1]+(u3-2*u2+u)*dt*m0+(-2*u3+3*u2)*k1[1]+(u3-u2)*dt*m1
}

// Expressive 8-beat keyframe tracks (beat 0 === beat 8 for seamless phrasing).
// Every clip uses anticipation dips, crisp on-beat accents, and asymmetric follow-through.
export const DANCE_CLIPS={
  step:{
    // Rhythmic downbeat bounce with crisp anticipation before each touch-step
    dip:[[0,0,0],[.5,.95,0],[1.0,.18,0],[1.5,.88,0],[2.0,.12,0],[2.5,1.0,0],[3.0,.2,0],[3.5,.82,0],
         [4.0,.08,0],[4.5,.95,0],[5.0,.18,0],[5.5,.88,0],[6.0,.12,0],[6.5,1.0,0],[7.0,.2,0],[7.5,.75,0],[8,0,0]],
    // Counter-rotated chest snap & hip swagger across the two-step phrase
    chestYaw:[[0,0,0],[.9,.26,0],[2.0,.32,0],[3.0,-.14,0],[4.0,0,0],[4.9,-.26,0],[6.0,-.32,0],[7.0,.14,0],[8,0,0]],
    pelvisYaw:[[0,0,0],[.8,-.22,0],[1.9,-.26,0],[3.1,.12,0],[4.0,0,0],[4.8,.22,0],[5.9,.26,0],[7.1,-.12,0],[8,0,0]],
    shoulderRoll:[[0,0,0],[1.0,.11,0],[2.0,.13,0],[3.1,-.07,0],[4.0,0,0],[5.0,-.11,0],[6.0,-.13,0],[7.1,.07,0],[8,0,0]],
    // Expressive arm groove: alternating snap-drive and counter-balance
    armDrive:[[0,0,0],[.85,1.05,0],[1.95,.65,0],[2.95,-.95,0],[4.0,0,0],[4.85,-1.05,0],[5.95,-.65,0],[6.95,.95,0],[8,0,0]],
    clapPulse:[[0,0,0],[1.0,.15,0],[1.85,1.0,0],[2.35,.2,0],[4.0,0,0],[5.0,.15,0],[5.85,1.0,0],[6.35,.2,0],[8,0,0]],
    headNod:[[0,0,0],[.5,.11,0],[1.0,-.04,0],[1.85,.13,0],[2.5,-.03,0],[3.5,.09,0],[4.0,-.02,0],
             [4.5,.11,0],[5.0,-.04,0],[5.85,.13,0],[6.5,-.03,0],[7.4,.07,0],[8,0,0]]
  },
  twist:{
    // Snappy accent-and-hold hip/chest counter-twist on every beat
    turn:[[0,0,0],[.75,1.0,0],[1.15,.92,0],[1.8,-1.0,0],[2.15,-.92,0],[2.8,1.05,0],[3.15,.95,0],
          [3.8,-1.05,0],[4.15,-.95,0],[4.8,1.0,0],[5.15,.92,0],[5.8,-1.0,0],[6.15,-.92,0],
          [6.8,.95,0],[7.3,-.55,0],[8,0,0]],
    // Dynamic level changes: drop deeper into the knees mid-phrase, rise on beat 4 & 7
    drop:[[0,0,0],[.8,.35,0],[1.8,.85,0],[2.6,1.0,0],[3.7,.28,0],[4.6,.72,0],[5.6,1.0,0],[6.6,.55,0],[7.5,.18,0],[8,0,0]],
    bounce:[[0,0,0],[.45,.85,0],[1.0,.15,0],[1.45,.9,0],[2.0,.2,0],[2.45,.95,0],[3.0,.2,0],[3.45,.8,0],
            [4.0,.1,0],[4.45,.9,0],[5.0,.2,0],[5.45,.95,0],[6.0,.2,0],[6.45,.85,0],[7.0,.15,0],[7.5,.5,0],[8,0,0]],
    headNod:[[0,0,0],[.8,.08,0],[1.8,-.03,0],[2.8,.09,0],[3.8,-.04,0],[4.8,.08,0],[5.8,-.03,0],[6.8,.07,0],[8,0,0]]
  },
  groove:{
    // Deep rhythmic pocket knee-bounce on every downbeat
    dip:[[0,0,0],[.5,.92,0],[1.0,.12,0],[1.5,.95,0],[2.0,.15,0],[2.5,1.0,0],[3.0,.12,0],[3.5,.95,0],
         [4.0,.1,0],[4.5,.98,0],[5.0,.14,0],[5.5,.95,0],[6.0,.16,0],[6.5,.92,0],[7.0,.18,0],[7.5,.6,0],[8,0,0]],
    // Soulful lateral hip/chest groove wave
    sway:[[0,0,0],[1.0,.95,0],[2.1,.45,0],[3.0,-1.0,0],[4.1,-.45,0],[5.0,1.0,0],[6.1,.4,0],[7.0,-.85,0],[8,0,0]],
    // Asymmetric alternating overhead roof-pump (left vs right beat accents, never a stiff rectangle!)
    liftL:[[0,0,0],[.85,.92,0],[1.45,.68,0],[2.15,1.04,0],[2.95,.62,0],[3.85,.98,0],[4.65,.66,0],[5.45,1.05,0],[6.35,.72,0],[7.2,.42,0],[8,0,0]],
    liftR:[[0,0,0],[.85,.66,0],[1.55,1.04,0],[2.35,.64,0],[3.15,1.02,0],[3.95,.64,0],[4.85,1.05,0],[5.65,.68,0],[6.55,.92,0],[7.3,.38,0],[8,0,0]],
    // Delayed wrist wave & elbow pump follow-through
    waveL:[[0,0,0],[1.1,.85,0],[1.8,-.35,0],[2.5,.95,0],[3.3,-.4,0],[4.2,.9,0],[5.0,-.35,0],[5.8,.95,0],[6.7,-.25,0],[8,0,0]],
    waveR:[[0,0,0],[1.2,-.35,0],[1.9,.95,0],[2.7,-.4,0],[3.5,.9,0],[4.3,-.35,0],[5.2,.95,0],[6.0,-.3,0],[6.8,.8,0],[8,0,0]],
    headNod:[[0,0,0],[.5,.09,0],[1.1,-.07,0],[1.6,.08,0],[2.2,-.08,0],[2.8,.09,0],[3.5,-.07,0],
             [4.1,.09,0],[4.8,-.08,0],[5.5,.09,0],[6.2,-.07,0],[7.0,.06,0],[8,0,0]]
  }
};

function stepSpace(dir,e,w){
  // A ledge under either landing turns this count into a tap in place.
  // Do not stretch a shoe over a stair edge or through the top of a pier.
  for(let i=0;i<2;i++){
    const foot=ankles[i],side=sides[i][1];
    const x=foot.x+dir*(side===dir?.219:.212),z=foot.z-side*.047;
    const y=w.floor(e.x+x*e.dz+z*e.dx,e.z-x*e.dx+z*e.dz)-e.y+.083;
    if(!(Math.abs(y-foot.y)<.079))return false;
    targets[i].set(x,y,z)
  }
  return true
}

function step(foot,target,first,t){
  // Step out, touch with the other foot, step back and close. Only one
  // shoe moves at a time. Plant both through the weight transfer.
  const start=first?0:1;
  const out=ease((t-start-.14)/.72),back=ease((t-3+start-.14)/.72);
  const travel=out-back;
  if(!travel)return;
  const lift=sin(travel*PI)**2;
  if(target){
    foot.lerp(target,travel);
    foot.z+=lift*.026
  }
  foot.y+=lift*(first?.073:.054)
}

function heel(actor,i,shoe,foot,angle){
  // Rotate about the planted toe. Round soles contact slightly behind
  // the toe cap, as measured for each outfit by the visitor gait solver.
  const profile=actor.visitor?.soles[i].profile;
  const index=20*angle+20,j=Math.floor(index);
  const round=profile?mix(profile[j],profile[j+1],index-j):0;
  const a=1-cos(angle),b=sin(angle);
  foot.set(0,.193*b-.082*a-round,.193*a+.082*b).applyMatrix4(shoe);
  shoe.multiply(turn.makeRotationX(angle))
}

export function dancePose(actor,entry,floor,kind,beat,reduce){
  const {matrices:m,style,euler}=actor,breath=actor.u.motion.value.y;
  const duration=reduce?1.46:.74;
  const amount=ease(beat/duration)*ease((8-beat)/duration);
  const stepping=kind==='step',twist=kind==='twist',groove=kind==='groove';
  // Reduced motion holds one distinctive pose with a slow entry and exit.
  const b=reduce?(stepping?.51:twist?1.15:2.2):beat;
  const dir=b<4?1:-1,t=b%4;
  ankles[0].setFromMatrixPosition(m.lshoe);ankles[1].setFromMatrixPosition(m.rshoe);
  const space=stepping&&!reduce&&stepSpace(dir,entry,floor);
  const pace=reduce?.14:1;

  // Evaluate multi-channel keyframed motion clip for the active dance
  let dip=0,sway=0,pelvis=0,roll=0,yaw=0,lean=0,look=0,nod=0;
  let twistDrive=0,armDrive=0,clap=0,grooveSway=0,liftL=0,liftR=0,waveL=0,waveR=0;
  const weight=ease((t-.48)/1.06)*ease((3.52-t)/1.06);
  if(stepping){
    const clip=DANCE_CLIPS.step;
    dip=sampleClip(clip.dip,b);
    sway=dir*((space?.244:.062)*weight-.065*(sin(PI*clamp(t))**2+sin(PI*clamp(t-3))**2));
    pelvis=pace*amount*sampleClip(clip.pelvisYaw,b);
    roll=pace*amount*sampleClip(clip.shoulderRoll,b);
    yaw=sampleClip(clip.chestYaw,b);
    lean=-.115*dir*weight-.035*sampleClip(clip.shoulderRoll,b);
    armDrive=sampleClip(clip.armDrive,b);
    clap=sampleClip(clip.clapPulse,b);
    look=.22*dir*sin(t*PI/2)-.12*yaw;
    nod=sampleClip(clip.headNod,b)
  }else if(twist){
    const clip=DANCE_CLIPS.twist;
    twistDrive=sampleClip(clip.turn,b);
    const level=sampleClip(clip.drop,b);
    dip=.55*sampleClip(clip.bounce,b)+.65*level;
    sway=.064*twistDrive;
    pelvis=pace*amount*(-.36*twistDrive);
    roll=pace*amount*(.085*twistDrive);
    yaw=.50*twistDrive;
    lean=.085*twistDrive;
    look=-.16*twistDrive;
    nod=sampleClip(clip.headNod,b)
  }else{
    const clip=DANCE_CLIPS.groove;
    dip=sampleClip(clip.dip,b);
    grooveSway=sampleClip(clip.sway,b);
    liftL=sampleClip(clip.liftL,b);
    liftR=sampleClip(clip.liftR,b);
    waveL=sampleClip(clip.waveL,b);
    waveR=sampleClip(clip.waveR,b);
    sway=.068*grooveSway;
    pelvis=pace*amount*(.16*grooveSway);
    roll=pace*amount*(.078*grooveSway);
    yaw=.22*grooveSway;
    lean=-.105*grooveSway;
    look=-.24*grooveSway;
    nod=sampleClip(clip.headNod,b)
  }

  center.setFromMatrixPosition(m.body);
  center.x=mix(center.x,sway*pace,amount);
  center.y-=amount*(.012+pace*(.052*dip+(twist?.022:0)));
  center.z-=pace*amount*(.016+.021*dip);

  for(let i=0;i<2;i++){
    const [s,side]=sides[i],shoe=m[s+'shoe'];
    const ankle=ankles[i];
    if(!reduce){
      if(stepping)step(ankle,space&&targets[i],side===dir,t);
      else{
        const lift=twist?.215*Math.max(0,side*twistDrive)**2:.155*Math.max(0,side*grooveSway)**2;
        heel(actor,i,shoe,ankle,lift*amount)
      }
      shoe.setPosition(ankle)
    }
    const h=side*.088;
    const hip=hips[i].set(center.x+h*cos(pelvis),h*sin(roll),center.z-h*sin(pelvis));
    // Lower the pelvis on a cross-slope instead of stretching the far leg.
    const reach=.904**2-(hip.x-ankle.x)**2-(hip.z-ankle.z)**2;
    center.y=Math.min(center.y,ankle.y+Math.sqrt(Math.max(0,reach))-hip.y)
  }
  orient(m.body,euler,center,.058+pace*(.036*dip-(groove?.068:0)),yaw,lean*pace,amount);
  const neck=shoulderPoint(actor,0,style,breath);
  orient(m.head,euler,neck,(groove?-.072:.038)+pace*nod,look,.52*lean,amount*.88);
  turn.makeRotationY(yaw*amount);
  for(let i=0;i<2;i++){
    const [s,side]=sides[i],hip=hips[i];hip.y+=center.y;
    const swivel=-amount*pace*(side*.195+(twist?.44*twistDrive:stepping?.28*armDrive:.16*grooveSway));
    reachTarget(m[s+'thigh'],m[s+'shin'],hip,ankles[i],.459,.447,1,swivel);
    const arm=m[s+'arm'],fore=m[s+'fore'],hand=m[side<0?'front':'rear'];
    const shoulder=shoulderPoint(actor,side,style,breath);
    let up,out,bend,across,palm;
    if(stepping){
      const drive=-side*armDrive;
      up=.22+.46*drive+.26*clap;
      out=.26-.07*drive-.08*clap;
      bend=1.52+.68*drive+.34*clap;
      across=-.26+.18*side*dir*sin(t*PI/2)-.14*clap;
      palm=.24+.22*drive+.28*clap;
      swing(arm,shoulder,up,side*(out+.33*(1-amount)),amount,turn);
      swing(fore,elbow.set(0,.31,0).applyMatrix4(arm),bend,side*across,amount,turn)
    }else if(twist){
      const drive=side*twistDrive;
      up=.16+.31*drive;
      out=.31+.07*drive;
      bend=1.88+.48*drive;
      across=-.36+.22*drive;
      palm=.44+.26*drive;
      swing(arm,shoulder,up,side*(out+.33*(1-amount)),amount,turn);
      swing(fore,elbow.set(0,.31,0).applyMatrix4(arm),bend,side*across,amount,turn)
    }else{
      // Asymmetric overhead groove in the natural scapular abduction plane:
      // keeps upper-arm rotation within ~95 deg of the A-pose shoulder socket
      // while reaching cleanly overhead with alternating roof-pump & wrist arcs.
      const lift=side<0?liftL:liftR;
      const wave=side<0?waveL:waveR;
      const gate=ease((b-.08)/.85)*ease((7.96-b)/1.05);
      const active=gate*lift;
      const armX=side*(.68+.06*active+.06*wave*gate);
      const armY=-.52+1.26*active+.06*wave*gate;
      const armZ=.24+.12*active;
      liftLimb(arm,shoulder,armX,armY,armZ,amount,turn);
      const foreX=side*(.10+.18*wave*gate-.14*active+.07*side*grooveSway);
      const foreY=.32+.84*active-.06*wave*gate;
      const foreZ=.52-.28*active+.05*wave*gate;
      liftLimb(fore,elbow.set(0,.31,0).applyMatrix4(arm),foreX,foreY,foreZ,amount,turn);
      palm=.22+.36*active+.18*wave*gate
    }
    hand.copy(fore).multiply(wrist.makeRotationY(side*palm*amount))
  }
  return mix(.237,groove?.069:twist?.459:.366,amount)
}

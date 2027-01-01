// Walking, running and jumping on real visitor skins, with an artificial
// clock and simple ground. No renderer is needed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {CHARACTERS,baseCharacter} from '../src/characters.js';
import {People} from '../src/people.js';
import {Company} from '../src/room-avatars.js';
import {decodeVisitors} from '../src/visitor-library.js';
import {parts,position} from './visitor-skin.mjs';

const raw=gunzipSync(readFileSync(new URL('../public/world/visitors.gz',import.meta.url)));
const visitors=decodeVisitors(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
const scene=new T.Scene(),light={solid:new T.ShaderMaterial(),u:{},sun:new T.Vector3(.61,.64,.48),visitors};
const world={floor:()=>0,walls:[]};
const game={scene,light,world,settings:{},life:{people:new People(scene,world,light)}};
const company=new Company(game,1),peer={id:'friend',name:'Visitor',seat:3};
const FRAME=1/60,WALK=2.23,RUN=4.54,LAUNCH=4.95,sides=['l','r'];
let now=0,at;
// Far from the campus bridges. Facing +Z makes the rig's axes the world's.
const place=()=>{at={x:3000,z:3000,y:world.floor(3000,3000)};company.remove(peer.id)};
const draw=(forward=0,side=0,extra={})=>{
  now+=FRAME;at.z+=forward*FRAME;at.x-=side*FRAME;
  if(extra.airborne===undefined&&extra.y===undefined)at.y=world.floor(at.x,at.z);
  company.begin();
  company.draw(peer,{mode:'walk',x:at.x,z:at.z,y:at.y,yaw:180,forward,side,interior:0,...extra},Infinity,now,FRAME,3,2);
  company.end();
  const {actor}=company.records.get(peer.id);
  actor.mesh.updateMatrix();
  assert((actor.visitor?.pose??actor.u.pose.value).every(m=>m.elements.every(Number.isFinite)));
  return actor
};
const go=(seconds,forward,side,each=()=>{})=>{
  let actor;
  for(let t=0;t<seconds;t+=FRAME){actor=draw(forward,side);each(actor,t)}
  return actor
};
const point=(bone,length=0)=>new T.Vector3(0,length,0).applyMatrix4(bone);
const shape=actor=>{
  const m=actor.matrices;
  return {hip:point(m.body),feet:sides.map(s=>point(m[s+'shoe'])),knees:sides.map(s=>point(m[s+'shin'])),
    hands:sides.map(s=>point(m[s+'fore'],.279)),shoulders:sides.map(s=>point(m[s+'arm'])),head:point(m.head,.1)}
};
function joined(actor,name){
  const m=actor.matrices,p=shape(actor);
  for(const [i,s] of sides.entries()){
    assert(Math.abs(p.knees[i].distanceTo(p.feet[i])-.447)<.005,name+' lower leg stretched');
    assert(point(m[s+'thigh'],.459).distanceTo(p.knees[i])<.002,name+' knee apart');
    assert(p.hands[i].distanceTo(p.head)>.2,name+' hand through the face')
  }
}
const stats={skate:0,low:1,high:-1,handSpeed:0,steps:{}};

for(const {id} of CHARACTERS)for(const [name,forward,side] of [['walk',WALK,0],['run',RUN,0],['back',-1.6,0],['left',0,-WALK],['right',0,WALK]]){
  peer.character=id;place();
  const asset=visitors.get(id)||visitors.get(baseCharacter(id));
  const soles=parts(go(1,forward,side),5,10).filter(i=>asset.geometry.attributes.position.getY(i)<.053);
  const foot=soles.map(i=>asset.geometry.attributes.jointIds.getX(i)===5?0:1);
  let last,steps=0,down=[true,true],spread=0;
  go(1.5,forward,side,actor=>{
    const label=`${id} ${name}`;joined(actor,label);
    const p=shape(actor),low=[Infinity,Infinity],spot=[];
    soles.forEach((v,i)=>{
      const q=position(actor,v,true),j=foot[i];
      if(q.y<low[j]){low[j]=q.y;spot[j]=v}
    });
    stats.low=Math.min(stats.low,...low);stats.high=Math.max(stats.high,Math.min(...low));
    assert(Math.min(...low)>-.013,label+' sole underground '+Math.min(...low));
    if(name!=='run')assert(Math.min(...low)<.02,label+' floats '+Math.min(...low));
    spread=Math.max(spread,p.feet[0].distanceTo(p.feet[1]));
    const {phase,g}=company.records.get(peer.id).stride,held=[0,.5].map(o=>(phase+o)%1<g.duty);
    for(const j of [0,1]){
      if(held[j]&&last?.held[j]){
        // The lowest point of a planted shoe stays where it landed.
        const slip=Math.hypot(...['x','z'].map(k=>last.world[j][k]-position(actor,last.spot[j],true)[k]))/FRAME;
        stats.skate=Math.max(stats.skate,slip);
        assert(slip<.55,label+' skates '+slip)
      }
      if(held[j]&&!down[j])steps++;down[j]=held[j]
    }
    if(last)stats.handSpeed=Math.max(stats.handSpeed,...p.hands.map((h,j)=>h.distanceTo(last.hands[j])/FRAME));
    last={held,spot,hands:p.hands,world:spot.map(v=>position(actor,v,true).clone())}
  });
  stats.steps[name]=steps/1.5;
  assert(steps/1.5>1.8&&steps/1.5<3.8,`${id} ${name} takes ${steps/1.5} steps a second`);
  assert(spread>.5,`${id} ${name} shuffles ${spread}`)
}
assert(stats.handSpeed<9,'arms snap '+stats.handSpeed);

peer.character=CHARACTERS[0].id;
// A fixed camera can look along +Z while the body faces the walk or run.
for(const [forward,side] of [[0,WALK],[0,-WALK],[RUN,RUN],[WALK,-WALK],[-WALK,0]]){
  place();draw();
  let previous=0;
  const actor=go(.7,forward,side,actor=>{
    const yaw=actor.mesh.rotation.y;
    assert(Math.abs(yaw-previous)<=10*FRAME+.0001,'body snaps during turn');
    previous=yaw
  });
  const expected=side?Math.atan2(-side,forward):0;
  assert(Math.abs(actor.mesh.rotation.y-expected)<.002,'body faces travel or backs up');
  assert(Math.abs(company.records.get(peer.id).stride.yaw)<.01,'legs align with torso');
  assert(Math.abs(go(1,0,0).mesh.rotation.y)<.002,'idle faces camera heading')
}
// Arms oppose the legs. A run bends the elbows and folds the back leg.
const measure=speed=>{
  place();go(1,speed,0);
  let bend=0,heel=0,opposed=0,n=0;
  go(1,speed,0,actor=>{
    const p=shape(actor),m=actor.matrices;
    bend=Math.max(bend,new T.Vector3().setFromMatrixColumn(m.rarm,1).angleTo(new T.Vector3().setFromMatrixColumn(m.rfore,1)));
    heel=Math.max(heel,p.feet[0].y);
    opposed+=(p.feet[0].z-p.feet[1].z)*(p.hands[0].z-p.hands[1].z);n++
  });
  assert(opposed/n<-.02,'arms swing with the legs');
  return {bend,heel}
};
const walk=measure(WALK),run=measure(RUN);
assert(run.bend>1.4&&walk.bend<1&&run.heel>walk.heel+.12,JSON.stringify({walk,run}));

// Stopping returns to the standing pose without a jerk.
place();
const rest=shape(draw());
go(1,WALK,0);
let before=null;
go(1,0,0,actor=>{
  const p=shape(actor);
  if(before)assert(p.feet.every((f,i)=>f.distanceTo(before.feet[i])/FRAME<6),'feet snap to rest');
  before=p
});
// Standing visitors sway a little, so only the feet and the height match.
assert(before.feet.every((f,i)=>f.distanceTo(rest.feet[i])<.002)&&Math.abs(before.hip.y-rest.hip.y)<.002);

// One jump. A friend's height is all that arrives, so both must work.
function jump(local,forward=0,height=LAUNCH){
  place();go(1,forward,0);
  const seen={arms:-1,tuck:0,dip:1,split:0};
  let vy=height,y=0,landed=0,last;
  for(let t=0;t<1.9;t+=FRAME){
    vy-=9.81*FRAME;y=Math.max(0,y+vy*FRAME);at.y=y;
    const air=y>0,actor=draw(forward,0,{y,...local&&{airborne:air,perched:air}}),p=shape(actor);
    joined(actor,'jump');
    if(air){
      seen.arms=Math.max(seen.arms,p.hands[0].y-p.shoulders[0].y);
      seen.tuck=Math.max(seen.tuck,Math.min(p.feet[0].y,p.feet[1].y));
      seen.split=Math.max(seen.split,Math.abs(p.feet[0].z-p.feet[1].z))
    }else{landed+=FRAME;if(landed<.4)seen.dip=Math.min(seen.dip,p.hip.y)}
    if(last)assert(p.hip.distanceTo(last.hip)/FRAME<4.5,'hips snap');
    last=p
  }
  return {...seen,last}
}
for(const local of [true,false]){
  const up=jump(local);
  assert(up.arms>0&&up.tuck>.25&&up.dip<rest.hip.y-.12,'jump on the spot '+JSON.stringify({...up,last:0}));
  assert(Math.abs(up.last.hip.y-rest.hip.y)<.01,'stands again');
  const leap=jump(local,RUN);
  assert(leap.split>.75,'running leap '+leap.split)
}
assert(jump(true,0,2.5).tuck<jump(true).tuck,'a hop is smaller than a jump');

// The shadow stays on the ground below.
place();draw();
at.y=1;draw(0,0,{y:1,airborne:true,perched:true});
const ground=company.shadows.mesh.geometry.attributes.position;
assert(ground.getY(0)<.05,'shadow left the ground '+ground.getY(0));

// Hills keep both soles on the ground.
for(const slope of [-.2,.2]){
  world.floor=(x,z)=>(z-3000)*slope+20;place();
  const soles=parts(go(1,WALK,0),5,10);
  go(1,WALK,0,actor=>{
    let low=1;
    for(const v of soles){const p=position(actor,v,true);low=Math.min(low,p.y-world.floor(p.x,p.z))}
    assert(low>-.035&&low<.035,'hill '+slope+' contact '+low)
  })
}
world.floor=()=>0;
light.visitors=null;place();
assert(go(.5,RUN,0).u.pose.value.every(m=>m.elements.every(Number.isFinite)),'fallback outfit');
company.dispose();
console.log('Walks, runs, sidesteps, jumps, landings and hills passed',stats);

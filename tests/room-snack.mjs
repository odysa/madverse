// Check remote food without a server or a GL context. Use the real rigs,
// movement solver and finger deformation, including a chair at a table.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {decodeVisitors} from '../src/visitor-library.js';
import {People} from '../src/people.js';
import {Company} from '../src/room-avatars.js';
import {CHARACTERS} from '../src/characters.js';
import {PRODUCTS} from '../src/dining.js';
import {classify,surfaceWGSL} from '../src/native-surface.js';
import {snackFinish} from '../src/room-snack-art.js';
import {snackFor} from '../src/snack-menu.js';
import {Snack} from '../src/snack.js';
import {parts,position} from './visitor-skin.mjs';

const bytes=gunzipSync(readFileSync(new URL('../public/world/visitors.gz',import.meta.url)));
const visitors=decodeVisitors(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
const world={walls:[],street:{near:()=>[]},collide:()=>false,floor:()=>0,terraceSeats:[]};
const scene=new T.Scene(),light={solid:new T.ShaderMaterial(),u:{},sun:new T.Vector3(.654,.602,.458),visitors};
const chair={x:0,z:0,y:.46,yaw:180,foot:0,tableX:0,tableZ:.82,tableY:.757,depth:.82};
const seats={id:0,grid:{get:()=>[chair]},floorAt:world.floor};
const game={world,scene,light,life:{people:new People(scene,world,light)},outdoorChairs:seats};
const team=new Company(game,4),peer={id:1,name:'Guest',seat:1};
const at={x:0,y:0,z:1,mode:'walk',interior:0,yaw:180,forward:0,side:0};
const menu=new Set([...PRODUCTS.keys()].map(key=>snackFor(key)?.kind).filter(Boolean));
function draw(time,d=2,since=Infinity,q=2){
  team.begin();team.draw(peer,at,since,time,1/60,d,q);team.end();
  return team.records.get(1)
}
const V=T.Vector3,p=new V(),elbow=new V(),wrist=new V(),inv=new T.Matrix4();
const spoon=new T.Line3(new V(),new V(.139,.012,.072)),fry=new T.Line3(new V(),new V(.096,.006,.048));
const rotation=m=>new T.Quaternion().setFromRotationMatrix(inv.extractRotation(m)).normalize();
let minClearance=Infinity,maxGap=0,minPads=Infinity,poses=0,maxTurn=0;
function check(r,ids,tasting,other){
  const {actor:a,snack:s}=r,{visitor:v}=a;
  assert.equal(s.mesh.parent,a.mesh);
  const tip=s.tool?.visible?s.tool:s.mesh;
  const lip=new V(...v.asset.joints.MBottomLip).applyMatrix4(v.pose[2]);
  tip.updateMatrix();
  const vertices=tip.geometry.attributes.position;
  let nearest=Infinity;
  for(let i=0;i<vertices.count;i++){
    p.fromBufferAttribute(vertices,i).applyMatrix4(tip.matrix);
    if(r.chair)minClearance=Math.min(minClearance,p.y-chair.tableY);
    nearest=Math.min(nearest,lip.distanceTo(p))
  }
  if(tasting)maxGap=Math.max(maxGap,nearest);
  else assert(nearest>.095,s.kind+' replays an old gesture');
  const fore=a.matrices.lfore;
  elbow.setFromMatrixPosition(fore);
  wrist.set(0,.279,0).applyMatrix4(fore);
  assert(Math.abs(elbow.distanceTo(wrist)-.279)<1e-5);
  assert(wrist.distanceTo(p.fromArray(v.asset.joints['R Hand']).applyMatrix4(v.pose[13]))<.0001);
  // Palm-up orders must turn with the forearm. A half-turn between
  // adjacent joints squashes an evenly weighted cuff to zero width.
  const turn=(parent,hand)=>rotation(v.pose[parent]).angleTo(rotation(v.pose[hand]));
  maxTurn=Math.max(maxTurn,turn(7,13),s.tool?.visible?turn(12,14):0);
  if(ids.length&&(s.kind==='beer'||s.kind==='cone')){
    const cone=s.kind==='cone';
    let near=0;
    s.mesh.updateMatrix();
    inv.copy(s.mesh.matrix).invert();
    for(const i of ids){
      const {x,y,z}=position(a,i).applyMatrix4(inv);
      const gap=Math.hypot(x,z)-(cone?.021255+.241*y:.03614+.079*y);
      assert(gap>-.009,s.kind+' through the palm '+gap);
      if(Math.abs(gap)<.005)near++
    }
    minPads=Math.min(minPads,near)
  }
  if(other&&s.tool?.visible){
    // The other wrist should lift a utensil or one fry from its tray.
    const line=s.kind==='basket'?fry:spoon;
    inv.copy(s.tool.matrix).invert();
    let near=0;
    for(const i of other){
      const q=position(a,i).applyMatrix4(inv);
      if(line.closestPointToPoint(q,true,p).distanceTo(q)<.01)near++;
    }
    assert(near>4,s.kind+' not gripped')
  }
  poses++
}

draw(0);
assert(!team.snacks);
peer.snack={kind:'beer',bite:7};
assert(!draw(.1,24).snack&&!team.snacks);
team.begin();
team.close=12;
team.draw(peer,at,Infinity,.2,1/60,8,2);
team.end();
assert(!team.snacks);
let time=1;
for(const {id} of CHARACTERS){
  peer.character=id;
  const {actor}=draw(time);
  const pads=bone=>parts(actor,bone).filter(i=>actor.mesh.geometry.attributes.weights.getX(i)>.95);
  const hand=pads(13),other=pads(14);
  for(const kind of menu)for(const mode of ['stationary','walking','seated']){
    at.z=mode==='seated'?0:1;at.forward=mode==='walking'?1.25:0;
    peer.snack={kind,bite:255};
    team.hide(1);
    check(draw(time),hand,false);
    peer.snack.bite=1;
    draw(time+.05);
    if(at.forward)at.z+=.35;
    check(draw(time+.92),hand,true,other);
    check(draw(time+2.4),hand,false);
    time+=2.5
  }
}

// A wave leaves the occupied hand alone. A spoon waits for the other
// hand to be free. Never replay a sip after a hidden or rebuilt pose.
peer.snack={kind:'bowl',bite:0};
draw(time);
peer.snack.bite=1;
let r=draw(time+.1,2,.77);
assert(r.actor.wave>.9&&!r.snack.tool);
draw(time+.4);
assert(draw(time+1.31).snack.tool.visible);
peer.snack={kind:'beer',bite:6};
draw(time+=3);
peer.snack.bite=7;
draw(time+.1);
r=draw(time+.97,2,.72);
assert(r.actor.wave>.9&&r.actor.visitor.shader.uniforms.grasp.value.y===0);
const old=r.snack.mesh;
at.z=1;draw(time+1);
assert(!old.parent);
check(draw(time+1.84),[],false);
const shared=draw(time+2).snack.mesh.geometry;
team.hide(1);peer.snack.bite=8;
draw(time+2.1);
check(draw(time+2.98),[],false);
assert.equal(draw(time+3).snack.mesh.geometry,shared);
peer.snack.bite=0;
check(draw(time+3),[],false);
check(draw(time+3.84),[],false);
time+=4;
assert(!draw(time,13,Infinity,0).snack);
peer.snack.bite=9;
draw(time+.1,2,Infinity,0);
check(draw(time+.98),[],false);
peer.snack.bite=10;
draw(time+1);
check(draw(time+1.84),[],true);
check(draw(time+3),[],false);
at.piloting={x:3,y:5,z:6};
assert(!draw(time+4).snack);
delete at.piloting;
assert(!draw(time+5).controller.mesh.visible);
at.mode='bike';
assert(!draw(time+6).snack);
at.mode='walk';delete peer.snack;
assert(!draw(time+7).snack);
const {models,paint}=team.snacks;
let released=0,total=0;
for(const g of models.values()){
  assert(g.index.count/3<=1600);
  total+=g.index.array.byteLength+Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0);
  g.addEventListener('dispose',()=>released++)
}
assert(total<530000);
const count=models.size;
assert.equal(count,menu.size+2); // one geometry per order, one spoon, one fry
paint.addEventListener('dispose',()=>released++);
team.dispose();
assert.equal(released,count+1);

// A direct interior start has no outdoor shadow map yet. Two guests can
// hold identical drinks and taste independently, with one shared model.
const interior={...seats,id:1,scene:new T.Scene(),floor:0};
const guests=new Company({...game,interior},4);
function visit(t,bite){
  guests.begin();
  for(const id of [1,2]){
    const snack={kind:'beer',bite:id===1?bite:0};
    guests.draw({...peer,id,snack},{...at,x:id,z:1,interior:1},Infinity,t,1/60,2,1)
  }
  guests.end()
}
visit(0,0);visit(.1,1);visit(.97,1);
const first=guests.records.get(1),second=guests.records.get(2);
assert.equal(first.snack.mesh.geometry,second.snack.mesh.geometry);
assert.equal(first.snack.mesh.material,second.snack.mesh.material);
assert(first.snack.mesh.material.defines.ROOM_SERVICE);
check(first,[],true);check(second,[],false);
guests.remove(1);
check(second,[],false);
guests.dispose();
assert(!interior.scene.children.length);
assert(maxTurn<2.25,'pinched wrist '+maxTurn);
assert(maxGap<.019&&minClearance>.063&&minPads>4,JSON.stringify({maxGap,minClearance,minPads}));

// Native WebGPU classification & shader dispatch for held room snacks (indoor & outdoor).
{
  const outMat=snackFinish(game),inMat=snackFinish({...game,interior});
  const dummy=new T.Mesh(new T.BoxGeometry(),outMat);
  const outClass=classify(outMat,dummy.geometry,dummy),inClass=classify(inMat,dummy.geometry,dummy);
  assert.equal(outClass.kind,68,'outdoor room snack classified as kind 68');
  assert.equal(outClass.extra[0],0,'outdoor room snack extra[0] === 0');
  assert.equal(inClass.kind,68,'indoor room snack classified as kind 68');
  assert.equal(inClass.extra[0],1,'indoor room snack extra[0] === 1');
  assert(surfaceWGSL.includes('fn roomSnackFinish('),'native WGSL includes roomSnackFinish');
  outMat.dispose();inMat.dispose();dummy.geometry.dispose()
}

// Third-person hidden first-person snack overlay must still tick rig so bites complete.
{
  let ticks=0;
  const snack=new Snack(game);
  snack.model={dispose(){}};
  snack.scene={clear(){}};
  snack.paint={forget(){}};
  snack.rig={
    busy:true,
    tick(){ticks++;if(ticks>=4)this.busy=false;return true}
  };
  for(let i=0;i<5;i++)snack.render(null,null,.05,{visible:false});
  assert.equal(ticks,5,'third-person Snack.render ticks hidden rig');
  assert(!snack.busy,'third-person snack gesture finishes without locking busy')
}

console.log({orders:menu.size,characters:CHARACTERS.length,poses,minPads,minClearance,maxGap,maxTurn,total});

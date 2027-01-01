// Every character needs a portrait, and clothes must stay closed at the cuffs
// and joints.
import {strict as assert} from 'node:assert';
import {readdirSync,readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {CHARACTERS,CHARACTER_VARIANTS,baseCharacter,defaultCharacter,isCharacter} from '../src/characters.js';
import {limbGeometry} from '../src/character-limbs.js';
import {SailingBoat} from '../src/sailing-boat.js';
import {decodeVisitors} from '../src/visitor-library.js';

assert(!isCharacter('nobody')&&!isCharacter(undefined));
for(const id of ['f21','m21','f22','m22']){
  assert(isCharacter(id),`${id} is selectable`);
  assert(CHARACTER_VARIANTS[id]&&isCharacter(baseCharacter(id)),`${id} maps to valid base character`)
}
assert.equal(new Set([0,1,2,3].map(defaultCharacter)).size,4,'four friends start out different');
const portraits=readdirSync('public/art/characters').map(f=>f.replace('.webp','')).sort();
assert.deepEqual(portraits,CHARACTERS.map(c=>c.id).sort(),'one portrait each');
console.log(`${CHARACTERS.length} characters have a portrait`);

const packed=gunzipSync(readFileSync(new URL('../public/world/visitors.gz',import.meta.url)));
const visitors=decodeVisitors(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.byteLength));

// Count the edges that belong to one triangle only, near a point.
function openEdges({index,attributes:{position}},centre,radius){
  const p=new T.Vector3(),edges=new Map();
  const key=k=>[0,1,2].map(j=>Math.round(position.getComponent(k,j)*1e5)).join();
  for(let i=0;i<index.count;i+=3)for(let j=0;j<3;j++){
    const a=index.getX(i+j),b=index.getX(i+(j+1)%3),back=key(b)+'|'+key(a);
    if(!edges.delete(back))edges.set(key(a)+'|'+key(b),a)
  }
  return [...edges.values()].filter(a=>p.fromBufferAttribute(position,a).distanceTo(centre)<radius).length
}
for(const {id} of CHARACTERS){
  const asset=visitors.get(id)||visitors.get(baseCharacter(id)),full=asset.geometry.index.count;
  assert(asset,`${id} has a model`);
  for(const part of ['arms','legs']){
    const geometry=limbGeometry(asset,part),{index,attributes}=geometry;
    assert(index.count>300&&index.count<full,`${id} ${part}`);
    assert(index.array.every(i=>i<attributes.position.count));
    for(const a of Object.values(attributes))assert(a.array.every(Number.isFinite),`${id} ${part}`);
    assert.equal(limbGeometry(asset,part),geometry,'cut once')
  }
  for(const side of ['L','R'])
    assert.equal(openEdges(limbGeometry(asset,'arms'),new T.Vector3(...asset.joints[side+' UpperArm']),.07),0,`${id} has a hole at the ${side} shoulder`)
}
console.log('Own sleeves and trousers: every character, closed at the shoulders');

// A sailor who flies the drone lets go of the boat, then takes it back.
{
  const light={u:{},visitors,world:{depth:()=>3,floor:()=>-3}};
  const boat=new SailingBoat(new T.Scene(),light,{visitor:'m16'});
  const sync=options=>boat.sync({x:0,z:0,yaw:30,speed:0},{boom:.4,crew:.5,heel:.1,load:.3,rudder:0,board:.5},0,{air:{speed:3,trueAngle:1,angle:1},...options});
  const hands=()=>[13,14].map(j=>boat.crew.visitor.pose[j].clone().multiply(boat.crew.visitor.bind[j].clone().invert()))
    .map(m=>new T.Vector3().setFromMatrixPosition(m));
  sync();assert(!boat.crew.controller);
  sync({piloting:{drone:{x:30,y:20,z:-10},time:1}});
  const {controller}=boat.crew;
  assert(controller.visible);
  for(const hand of hands())assert(hand.distanceTo(controller.position)<.17,'both hands reach the controller');
  sync();assert(!controller.visible);
  assert(hands().some(hand=>hand.distanceTo(controller.position)>.2),'a hand is back on the boat');
  boat.dispose()
}
console.log('A sailor holds the drone controller while flying');

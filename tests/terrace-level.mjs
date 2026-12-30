// Guard against vertical breaks at both sides of the Terrace, the stage,
// the sidewalk to Alumni Park and the western return stairs. Use the same
// furniture, input integration and solid grid as the playable scene.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {Campus} from '../src/geo.js';
import {Player} from '../src/player.js';
import {Terrace} from '../src/terrace.js';
import {west,deckLevel,pierEnd,stepRun,topOfStairs,waterline,lowerStart,lowerFlight} from '../src/waterfront.js';
const data=id=>gunzipSync(readFileSync(new URL('../public/world/'+id+'.gz',import.meta.url)));
const h=data('height');
const world=new Campus(JSON.parse(data('campus')),new Int16Array(h.buffer,h.byteOffset,h.length/2));
const scene=new T.Scene();
new Terrace(scene,world,{solid:new T.ShaderMaterial(),u:{}});
const state={mode:'walk'},player=new Player(world,state,{step(){},ring(){}},()=>{});
const near=(a,b)=>assert(Math.abs(a-b)<.0003,a+' vs '+b);
function walk(label,x,z,yaw,length,min,max){
  player.relocate({x,z,yaw,pitch:-14});
  player.keys.add('KeyW');
  let last=state.foot,peak=0,lifts=0,eye=player.eye,jolt=0,d=0;
  for(let i=0;i<Math.ceil(length*90/2.23);i++){
    d+=player.tick(1/90);
    peak=Math.max(peak,Math.abs(state.foot-last));
    jolt=Math.max(jolt,Math.abs(player.eye-eye));
    if(Math.abs(state.foot-last)>.09)lifts++;
    last=state.foot;eye=player.eye
  }
  player.stop();
  assert(d>min,label+' was blocked after '+d+' m');
  assert(peak<=max,label+' foot change '+peak);
  assert(jolt<.045,label+' eye change '+jolt);
  console.log(label,d.toFixed(2)+'m',lifts+' risers',peak.toFixed(4)+' m max');
  return lifts
}
for(const x of [-21,-14]){
  assert.equal(walk('West ascent',x,-7.3,180,14,13,.165),west.n*2);
  near(state.foot,west.top);
  assert.equal(walk('West descent',x,6.4,0,14,13,.165),west.n*2);
  near(state.foot,deckLevel)
}
// Approach the west cedar dock on its axis and close to either edge.
// This pier stays in place when the seasonal swimming pier is removed.
for(const summer of [true,false]){
  world.setPiers(summer);
  for(const offset of [-.55,0,.55])for(const inland of [true,false]){
    const t=inland?-4:4;
    const x=-24.3-.2082*t+.978*offset,z=-11.4+.978*t+.2082*offset;
    walk('West pier '+(inland?'in':'out'),x,z,inland?192:12,8,7.6,.053);
    assert.equal(!!world.deck(state.x,state.z),!inland);
    assert(Math.abs((state.x+24.3)*.978+(state.z+11.4)*.2082-offset)<.02,'slid around a post')
  }
  assert.equal(world.collide(west.pierEdge,-10.54,.219),'wall')
}
const railsMesh=scene.getObjectByName('West landing and cross stair rails');
const {attributes:{position:rails,normal},index}=railsMesh.geometry;
assert(rails.count<=5292&&index.count<=4536*3,'west rails exceeded the original geometry budget');
for(let i=0;i<rails.count;i++){
  near(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i)),1);
  if(rails.getZ(i)<-9)assert(!world.deck(rails.getX(i),rails.getZ(i)),'rail cuts through the pier')
}
// No doubled posts on the landings, even when a second span starts there.
const faces=new Set();
for(let i=0;i<index.count;i+=3){
  const face=[0,1,2].map(k=>{
    const v=index.getX(i+k);
    return [rails.getX(v),rails.getY(v),rails.getZ(v)].join(',')
  }).sort().join('|');
  assert(!faces.has(face),'duplicate face in a handrail or base');
  faces.add(face)
}
// Trace down onto both curved returns. The old flat cap gave the same
// height at the post centre as on the long horizontal grip.
const guard=west.pierEdge-.092;
const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
function railHeight(z){
  ray.ray.origin.set(guard,deckLevel+1.2,z);
  return ray.intersectObject(railsMesh)[0].point.y-deckLevel
}
for(const [z,s] of [[pierEnd(guard)+.105,1],[waterline(guard)+3*stepRun-.06,-1]]){
  const end=railHeight(z),bend=railHeight(z+s*.04),top=railHeight(z+s*.14);
  assert(end>.91&&end+.02<bend&&bend+.004<top&&top>.99&&top<=1,'rail return or height');
  assert.equal(world.collide(guard,z,.04,deckLevel),'wall');
  assert(!world.collide(guard,z,.04,deckLevel+1))
}
assert.equal(walk('Cross stair',-4.7,8.2,270,8,7,.167),west.sideCount);
near(state.foot,west.top);
assert.equal(walk('Back to plaza',-12.8,8.2,90,8,7,.167),west.sideCount);
near(state.foot,topOfStairs);
walk('West seam',6,4,90,10,9,.001);
// Stops at the handrail between the lower stairs, which is solid from end
// to end like the other four. All five are low enough to jump over.
walk('Bandstand',17.3,6.56,90,4,1.2,.161);
assert(state.x<18.84);
for(const x of [10.2,18.84,34.09,46.54,56.25])
  for(let z=lowerStart(x)-.24;z<lowerStart(x)+lowerFlight.n*lowerFlight.run+.24;z+=.03){
    assert.equal(world.collide(x,z,.05),'railing');
    assert(!world.collide(x,z,.05,world.floor(x,z)+1.2),'no jump over the handrail at '+[x,z])
  }
// Walk the centre and run near both rails. Check the top tread and
// the deck separately, then turn around and descend without a jump.
const stage=(x,z)=>[26.54+x*Math.cos(.129)-z*Math.sin(.129),10.483+x*Math.sin(.129)+z*Math.cos(.129)];
for(const [s,yaw] of [[-1,97.4],[1,277.4]]){
  const along=()=>s*((state.x-26.54)*Math.cos(.129)+(state.z-10.483)*Math.sin(.129));
  for(const v of [.54,1.32,2.1]){
    const [x,z]=stage(s*7,v);
    player.relocate({x,z,yaw,pitch:-14});
    for(const inward of [true,false]){
      if(!inward)state.yaw=(yaw+180)%360;
      player.keys.add('KeyW');
      let tread=inward?3:0;
      for(let i=0;i<126;i++){
        const eye=player.eye;
        player.tick(1/90,v!==1.32);
        assert(!player.airborne&&Math.abs(player.eye-eye)<.045,'missed a stage step');
        const u=along();
        if(tread>=0&&tread<4&&Math.abs(u-(5.15+.301*tread))<.03){
          assert(Math.abs(state.foot-topOfStairs-(4-tread)*.148)<.04,'stage tread '+tread);
          tread+=inward?-1:1
        }
        if(inward?u<4.4:u>6.6)break
      }
      player.stop();
      assert.equal(tread,inward?-1:4,'cross all four treads');
      assert(inward?along()<4.4&&player.perched:along()>6.6&&!player.perched);
      near(state.foot,topOfStairs+(inward?.6:0))
    }
  }
  for(let x=5;x<6.23;x+=.03)for(const v of [.135,2.49])assert.equal(world.collide(...stage(s*x,v),.05,3),'wall')
}
walk('East path',66.45,16.1,270,5,4,.012);
walk('Lower walk',63,7.67,90,27,24,.001);
walk('Temin approach',-29,-9.64,103,16,14,.01);
walk('Main flights',40.37,40,0,25,23,.151);
walk('Lake steps',40.37,16,0,18,15,.236);
walk('Goodspeed',145.08,7.8,1,18,16,.026);
let count=0;
function seam(x,z,X,Z){
  if(world.collide(x,z,.219)||world.collide(X,Z,.219))return;
  if(world.deck(x,z)||world.deck(X,Z))return;
  const diff=Math.abs(world.floor(x,z)-world.floor(X,Z));
  assert(diff<=.239,`Unexpected ${diff} m break at ${x},${z}`);
  count++
}
for(const x of [-24,-12,-6,8,19.5,33.5,64])for(let j=-1300;j<=4500;j++){
  const z=j*.01;
  if(z>waterline(x)+.02)seam(x-.014,z,x+.014,z)
}
for(const z of [6,16,40,60])for(let j=-2700;j<9900;j++){
  const x=j*.01;
  seam(x,z-.014,x,z+.014)
}
assert(count>39000);
console.log(count+' walkable seam pairs')

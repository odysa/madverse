// node tests/hilldale.mjs — University Avenue and Hilldale, west of the campus survey.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {horizonGeometry} from '../src/horizon.js';
import {Campus,bbox,closest} from '../src/geo.js';
import {crossingTreatment} from '../src/crossings.js';
import {oneWay} from '../src/oneway.js';
import {WorldStream} from '../src/stream.js';
import {districtSeed,openDistrict} from '../src/district-packets.js';
import {Drone} from '../src/drone.js';
import {limitHilldale,reachesWest,roomState} from '../src/hilldale.js';
import {resolveDestination} from '../src/destinations.js';
import {sample,validSample} from '../src/room-wire.js';

const read=name=>gunzipSync(readFileSync(new URL('../public/world/'+name+'.gz',import.meta.url)));
const patch=JSON.parse(read('hilldale'));
const build=west=>{
  const h=read('height');
  return new Campus(JSON.parse(read('campus')),new Int16Array(h.buffer,h.byteOffset,h.byteLength/2),new Uint8Array(read('backdrop')),west)
};
const before=build(null),world=build(patch);
const [west,north,east,south]=patch.bounds;

// The campus itself does not change.
assert.equal(before.west,undefined);
assert.equal(before.collide(-3500,186),'boundary');
for(const key of ['roads','areas','props'])
{
  const added=new Set(patch[key]);
  const list=world[key].filter(o=>!added.has(o));
  assert(list.length===before[key].length&&list.every((o,i)=>JSON.stringify(o)===JSON.stringify(before[key][i])),key+' keep their order')
}
for(let i=0;i<before.trees.length;i++)
  assert(world.trees[i][0]===before.trees[i][0]&&world.trees[i][1]===before.trees[i][1],'canopy seed '+i);

// Ground: one surface at the seam, also in the worker's copy, and no steps along the avenue.
for(let z=north;z<=south;z++)
  assert(Math.abs(world.altitude(east-.001,z)-world.survey(east,z))<.01,'seam at '+z);
const worker=openDistrict(structuredClone(districtSeed({...world,treesGrid:null})));
const avenue=world.roads.filter(r=>r[3]==='University Avenue'&&r[0]===1);
const onAvenue=(x,from)=>avenue.reduce((best,r)=>{const c=closest(r[4],x,from);return c.dist<best.dist?c:best},{dist:Infinity});
// It turns northwest near the end and leaves the district at the north limit.
let last,side=205;
for(let x=-3400;x>=world.west.west;x--){
  const {z,dist}=onAvenue(x,side);
  if(z<world.west.north+2){assert(x<-5300,'avenue ends at '+x);break}
  side=z;
  assert(dist<20,'no avenue at '+x);
  assert(world.roadway(x,z),'no pavement at '+[x,z]);
  assert.equal(world.collide(x,z),null,'blocked avenue at '+[x,z]);
  const y=world.floor(x,z);
  assert(last===undefined||Math.abs(y-last)<.35,'step at '+[x,z]);
  assert.equal(worker.altitude(x,z),world.altitude(x,z));
  last=y
}

// The streets of the mall are open from end to end.
for(const name of ['North Midvale Boulevard','Price Place','Hilldale Boulevard','The Plaza','Frey Street','Kelab Drive','Heather Crest','Sheboygan Avenue','North Eau Claire Avenue']){
  let steps=0;
  for(const r of patch.roads)if(r[3]===name)for(let i=2;i<r[4].length;i+=2){
    const [x,z,X,Z]=r[4].slice(i-2,i+2),long=Math.hypot(X-x,Z-z);
    for(let d=0;d<=long;d+=.5){
      const u=x+(X-x)*d/long,v=z+(Z-z)*d/long;
      if(u<world.west.west||v>world.west.south||u>-3584)continue;
      assert.equal(world.collide(u,v,.3),null,name+' blocked at '+[u,v]);steps++
    }
  }
  assert(steps>100,name+' '+steps)
}

// Near the camera no part of the distant relief or its bank covers the ground.
{
  const g=horizonGeometry(world),{position:p,normal:f,tile}=g.attributes,index=g.index.array;
  const inside=(x,z)=>x>west&&x<east&&z>north&&z<south;
  let covered=0;
  // Buildings of the campus survey overhang its edge.
  for(let i=0;i<p.count;i++)if(tile.getX(i)>1.5&&p.getX(i)<east-80)
    assert(!inside(p.getX(i),p.getZ(i)),'distant tree or block in the district at '+[p.getX(i),p.getZ(i)]);
  for(let t=0;t<index.length;t+=3){
    const v=[0,1,2].map(k=>index[t+k]);
    if(tile.getX(v[0])>1.5)continue;
    const [a,b,c]=v.map(i=>[p.getX(i),tile.getX(i)<.5&&f.getX(i)>0?f.getX(i):p.getY(i),p.getZ(i)]);
    const area=(b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2]);
    if(Math.abs(area)<1)continue;
    const xs=[a[0],b[0],c[0]],zs=[a[2],b[2],c[2]];
    for(let x=Math.max(west+4,Math.ceil(Math.min(...xs)/16)*16);x<=Math.min(east-4,Math.max(...xs));x+=16)
      for(let z=Math.max(north+4,Math.ceil(Math.min(...zs)/16)*16);z<=Math.min(south-4,Math.max(...zs));z+=16){
        const u=((x-a[0])*(c[2]-a[2])-(c[0]-a[0])*(z-a[2]))/area,q=((b[0]-a[0])*(z-a[2])-(x-a[0])*(b[2]-a[2]))/area;
        if(u<0||q<0||u+q>1)continue;
        const y=a[1]+u*(b[1]-a[1])+q*(c[1]-a[1]);
        assert(y<world.altitude(x,z)-.05,'relief over the ground at '+[x,z,y.toFixed(1)]);covered++
      }
  }
  assert(covered>3000,'relief samples '+covered)
}

// Travel ends well before the data does, and only the corridor is open.
const {west:w,north:n,south:s}=world.west;
for(const [x,z] of [[w-1,190],[-3700,n-1],[-3700,s+1],[-3480,n-20],[-3480,s+20]])
  assert.equal(world.collide(x,z,.3),'boundary','open at '+[x,z]);
assert(w-west>=100&&n-north>=80&&south-s>=100);
world.west.open=false;
assert.equal(world.collide(-3500,186),'boundary','closed district');
world.west.open=true;
// Rooms cannot describe a place west of the campus. Nobody walks out of one, and
// someone who joins from there appears at the edge instead of losing the connection.
const player={x:-3700,z:190,forward:0,side:0};
assert(validSample(sample(1,roomState(world,{x:-3700,z:190,foot:9,yaw:270,mode:'walk'}),player,0,0,false,false)));
limitHilldale(world,{x:-3400},true);assert.equal(world.collide(-3500,186),'boundary','out of a room');
limitHilldale(world,{x:-3700},true);assert.equal(world.collide(-3700,193),null,'stuck after joining');
limitHilldale(world,{x:-3400},false);assert.equal(world.collide(-3500,186),null);
const drone=Object.assign(Object.create(Drone.prototype),{world});
assert(drone.inside(-3700,190)&&!drone.inside(w-5,190)&&!drone.inside(-3700,n-5));

// Ground tiles exist under everything a visitor can stand on.
const stream=new WorldStream(new T.Scene(),world,{solid:new T.ShaderMaterial(),sun:new T.Vector3(.68,.6,.46),u:{}});
const tiles=new Set();
for(const [x,z] of [[w,190],...Array.from({length:6},(_,i)=>w+i*(-3700-w)/5).flatMap(x=>[[x,n],[x,s]])]){
  stream.schedule(x,z);
  for(const j of stream.jobs)if(j.kind==='g'){
    tiles.add(j.x+','+j.z);
    assert(j.x>=west&&(j.x>=east||j.z>=north&&j.z<south),'ground without data at '+[j.x,j.z])
  }
}
for(let x=west;x<east;x+=128)for(let z=north;z<south;z+=128)
  assert(tiles.has(x+','+z),'missing ground at '+[x,z]);

// Buildings: one per footprint, on the ground, with the surveyed heights.
for(const b of patch.buildings){
  assert.equal(world.buildings.filter(q=>q[0]===b[0]).length,patch.buildings.filter(q=>q[0]===b[0]).length,'copies of '+b[0]);
  const p=b[6][0];
  let low=Infinity,high=-Infinity;
  for(let i=0;i<p.length;i+=2)if(p[i]>west&&p[i]<east+10&&p[i+1]>north&&p[i+1]<south){
    const y=world.altitude(p[i],p[i+1]);low=Math.min(low,y);high=Math.max(high,y)
  }
  const [x,z,X,Z]=bbox(p);
  if(x>west&&X<east&&z>north&&Z<south)assert(b[3]>low-.6&&b[3]<high+.6,'base of '+b[0]+' '+[b[3],low,high]);
}
const enson=world.buildings.find(b=>b[1]==='Enson Market');
assert(enson[4]<12,'the store is one tall floor, not four');
for(const b of world.buildings){
  const [x,z,X,Z]=bbox(b[6][0]);
  if(X<=east&&x>=west&&z>=north&&Z<=south)assert(patch.buildings.some(q=>q[0]===b[0]),'stale '+b[0])
}

// The mall steps down from the department store to the shops. Each front lies on a wall.
const mall=patch.buildings.filter(b=>b[0]===37570557).map(b=>b[4]);
assert(mall.length===5&&Math.max(...mall)>9.5&&Math.min(...mall)<6,'one roof over the mall: '+mall);
assert(patch.shops.length>110&&new Set(patch.shops.map(s=>s[1])).size>38);
for(const [id,name,,x,z,X,Z] of patch.shops){
  assert(patch.buildings.some(b=>b[0]===id&&[[x,z],[X,Z]].every(([u,v])=>{
    const p=b[6][0],{x:a,z:c}=closest([...p,p[0],p[1]],u,v);
    return Math.hypot(a-u,c-v)<.15
  })),'front off the wall: '+name);
  const long=Math.hypot(X-x,Z-z),u=(x+X)/2+(Z-z)/long,v=(z+Z)/2-(X-x)/long;
  assert.notEqual(world.collide(u,v,.1),'building','front against a wall: '+[name,u,v])
}

// The stop on the map is on open ground and faces a shop. A room closes it.
const stop=resolveDestination('hilldale');
assert.equal(world.collide(stop.x,stop.z,.5),null,'the map stop is blocked');
assert(patch.shops.some(([,,,x,z,X,Z])=>Math.hypot((x+X)/2-stop.x,(z+Z)/2-stop.z)<stop.radius));
assert(reachesWest(world,stop.x,stop.z));
limitHilldale(world,{x:-3400},true);assert(!reachesWest(world,stop.x,stop.z));
limitHilldale(world,{x:-3400},false);

// Paint and traffic direction come with the data.
for(const [i,style] of patch.crossings)assert.equal(crossingTreatment(patch.roads[i][4]),style);
for(const [i,way] of patch.oneway)assert.equal(oneWay(patch.roads[i]),way);
// West of this it is a single road across the railroad, then divided again. That
// part has both kinds and is left out.
const main=patch.roads.filter(r=>r[3]==='University Avenue'&&r[0]===1&&Math.min(...r[4].filter((_,i)=>i%2===0))>-5026);
assert(main.length&&main.every(r=>oneWay(r)),'both carriageways are one-way');
console.log('Hilldale',{buildings:patch.buildings.length,shops:patch.shops.length,trees:patch.trees.length,travel:Math.round(-3474-w)+' m farther'});

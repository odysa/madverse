// node tests/lawn-ground.mjs. No browser, canvas or generated fixtures.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {Campus,random,closest,contains} from '../src/geo.js';
import {PLACES} from '../src/places.js';
import {meadow} from '../src/meadow.js';
import {terrainGeo} from '../src/ground.js';
import {LawnGround} from '../src/lawn-ground.js';
import {Landscape} from '../src/landscape.js';
const load=name=>gunzipSync(readFileSync(new URL('../public/world/'+name+'.gz',import.meta.url)));
const h=load('height');
const w=new Campus(JSON.parse(load('campus')),new Int16Array(h.buffer,h.byteOffset,h.byteLength/2),load('backdrop'));
w.texturedShore=true;
const material=new T.MeshBasicMaterial(),grade=new LawnGround();
const mat=new T.Matrix4(),a=new T.Vector3(),b=new T.Vector3();
const make=(x,z,q)=>meadow(w,material,x,z,4,q,random(6719*x+15373*z+1544));
const get=id=>PLACES.find(p=>p.id===id);

// Read the actual packed vertex texture. The comparison source is the
// independent campus survey interpolation (including negative coordinates).
function sample(x,z){
  const u=(x-grade.corner.x)*.5,v=(z-grade.corner.y)*.5;
  const i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j;
  assert(i>=0&&j>=0&&i<24&&j<24);
  const y=grade.heights.image.data,n=4*(i+24*j);
  return f+g<=1?(1-f-g)*y[n]+f*y[n+1]+g*y[n+2]:
    (1-g)*y[n+1]+(1-f)*y[n+2]+(f+g-1)*y[n+3]
}
function drawn(x,z){
  // The expanded marina grade also supplies the 2 m root grid. Include
  // an extra cell on each side for samples just outside the custom grade.
  if(x< -122||x>146||z< -42||z>62)return w.altitude(x,z);
  const a=Math.floor(x/2)*2,b=Math.floor(z/2)*2,f=(x-a)*.5,g=(z-b)*.5;
  return f+g<=1?w.altitude(a,b)*(1-f-g)+w.altitude(a+2,b)*f+w.altitude(a,b+2)*g:
    w.altitude(a+2,b+2)*(f+g-1)+w.altitude(a+2,b)*(1-g)+w.altitude(a,b+2)*(1-f)
}
assert.equal(grade.heights.image.data.byteLength,9216);
grade.update(w,-697,-100.7);
const v=grade.heights.version;
grade.update(w,-697.1,-100.8);
assert.equal(grade.heights.version,v);
grade.update(w,-711,-99);
assert.equal(grade.heights.version,v+1);
const rootStats={tested:0,worst:-Infinity,roads:0,areas:0};
function check(field,x,z,details){
  const {position:p,tile:t}=field.geometry.attributes;
  const roads=Array.from(w.street.near(x+2,z+2,4));
  const gardens=w.gardensGrid.get(x,z);
  assert(field.isInstancedMesh&&!Array.isArray(field.material));
  const cards=[];
  for(let j=0;j<p.count;j++)if(t.getX(j)>0&&p.getY(j)<0){cards.push(j);j+=3}
  for(let i=0;i<field.count;i++){
    field.getMatrixAt(i,mat);
    const e=mat.elements,X=e[12],Z=e[14];
    assert(w.onLawn(X,Z));
    const radius=field.geometry.userData.radius*Math.hypot(e[0],e[2]);
    // Worst-case motion of a tip is 22 mm, including its wind offset.
    for(const [kind,width,m,name,line] of roads){
      const offset=(kind===1||kind===2)&&m!==4?.275:
        m===4&&name==='Howard Temin Lakeshore Path'?.0975:0;
      const free=closest(line,X,Z).dist-width*.5-offset;
      assert(free>=radius+.022,'grass reaches roadway '+[name,kind,X,Z]);
      if(free<.9)rootStats.roads++
    }
    for(const p of gardens){
      const free=closest(p,X,Z,true).dist;
      assert(!contains(p,X,Z)&&free>=radius,'grass overlaps a planted bed');
      if(free<.9)rootStats.areas++
    }
    if(!details)continue;
    for(const j of cards){
      a.fromBufferAttribute(p,j).applyMatrix4(mat);
      b.fromBufferAttribute(p,j+1).applyMatrix4(mat);
      const y=sample(a.x,a.z),Y=sample(b.x,b.z);
      assert(y>.105&&Y>.105,'root reaches the water');
      assert(Math.abs(y-drawn(a.x,a.z))<.00001);
      assert(Math.abs(Y-drawn(b.x,b.z))<.00001);
      for(const f of [.125,.25,.5,.75,.875]){
        const ground=drawn(a.x+f*(b.x-a.x),a.z+f*(b.z-a.z));
        const lift=y+f*(Y-y)+p.getY(j)-ground;
        rootStats.worst=Math.max(rootStats.worst,lift);
        rootStats.tested++;
        assert(lift<.00004,'root is floating '+[a.x,a.z,lift])
      }
    }
  }
  return field.count*cards.length
}
function area(id,q,details=true){
  const {x:cx,z:cz}=get(id);
  grade.update(w,cx,cz);
  const r=[8.6,10,11.7][q];
  let calls=0,triangles=0,strips=0;
  for(let x=Math.floor((cx-r)/4)*4;x<cx+r;x+=4)for(let z=Math.floor((cz-r)/4)*4;z<cz+r;z+=4){
    if(Math.hypot(Math.max(0,Math.abs(x+2-cx)-2),Math.max(0,Math.abs(z+2-cz)-2))>r)continue;
    const m=make(x,z,q);
    if(!m)continue;
    strips+=check(m,x,z,details);
    triangles+=m.count*m.geometry.index.count/3;
    calls++;m.dispose()
  }
  return {id,q,calls,triangles,strips}
}
// Before the change, measured at the same stationary pins with the same
// cell footprints. Increase optical coverage within those submission caps.
for(const [id,limits] of [
  ['lakeshore',[[23,38150,6540],[30,162435,22491],[40,366947,45353]]],
  ['bascom',[[25,70875,12150],[25,234000,32400],[45,784980,97020]]]
]){
  for(let q=0;q<3;q++){
    const [calls,triangles,strips]=limits[q];
    const stats=area(id,q);
    assert(stats.calls<=calls&&stats.triangles<triangles);
    assert(stats.strips>strips*1.1);
    console.log(stats)
  }
}
for(const p of PLACES)if(!['lakeshore','bascom'].includes(p.id))area(p.id,0,['garden','picnic','carillon'].includes(p.id));
// Traverse the changing grades and bends along Temin, including samples
// near the creek. This also exercises negative cell indices on both axes.
const trail=new Set();
for(const [,,,name,line] of w.roads){
  if(name!=='Howard Temin Lakeshore Path')continue;
  for(let i=0;i<line.length;i+=8){
    const x=Math.floor(line[i]/4)*4,z=Math.floor(line[i+1]/4)*4;
    for(let u=x-4;u<=x+4;u+=4)for(let v=z-4;v<=z+4;v+=4)trail.add(u+','+v)
  }
}
assert(trail.size>400);
for(const key of trail){
  const [x,z]=key.split(',').map(Number),field=make(x,z,0);
  if(!field)continue;
  grade.update(w,x+2,z+2);
  check(field,x,z,true);
  field.dispose()
}
// Grass must remain rooted where the actual marina mesh leaves that grid.
// Probe the apron and the tapered end of the retaining wall at all qualities.
const bank=new T.Mesh(terrainGeo(w,-128,-128,2,8),material);
const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
for(const [x,z] of [[-96,-24],[-72,-16],[-76,-16],[-100,-4]])for(const q of [0,1,2]){
  const field=make(x,z,q);
  if(x===-76||x===-100)assert(field?.count,'Missing plants beside the wall');
  if(!field)continue;
  grade.update(w,x+2,z+2);
  const {position:p,tile:t}=field.geometry.attributes;
  for(let i=0;i<field.count;i++){
    field.getMatrixAt(i,mat);
    for(let j=0;j<p.count;j++)if(t.getX(j)>0&&p.getY(j)<0){
      a.fromBufferAttribute(p,j).applyMatrix4(mat);
      ray.ray.origin.set(a.x,10,a.z);
      const hit=ray.intersectObject(bank,false)[0];
      assert(hit&&sample(a.x,a.z)+p.getY(j)<=hit.point.y+.00004,'Floating marina grass')
    }
  }
  field.dispose()
}
bank.geometry.dispose();
// Check the actual planted borders and each of the five custom raised
// beds at the residence. These lie outside the map pin's inner radius.
for(const [x,z] of [[-244,164],[-248,160],[-240,164],[-720,40],[-716,44],[-112,148],[-248,224]]){
  const field=make(x,z,1);
  if(field){check(field,x,z,false);field.dispose()}
}
for(const [x,z] of [[-1080.25,16.5],[-1074.425,13.073],[-1098.198,17.046],[-1094.946,4.897],[-1080.12,30.066]]){
  const field=make(Math.floor(x/4)*4,Math.floor(z/4)*4,2);
  if(!field)continue;
  for(let i=0;i<field.count;i++){
    field.getMatrixAt(i,mat);
    assert(Math.hypot(x-mat.elements[12],z-mat.elements[14])>1.53)
  }
  field.dispose()
}
console.log(rootStats);
assert(rootStats.tested>1e6&&rootStats.roads>300&&rootStats.areas>12);

// A repeat visit reuses swatch geometry and restores both placement and
// colour. Crossing the fine streaming boundary keeps all non-grass layers.
const m=make(-700,-100,1),n=make(-700,-100,1);
assert(m&&m.count>0);
assert.equal(m.geometry,n.geometry);
assert.deepEqual(m.instanceMatrix.array,n.instanceMatrix.array);
assert.deepEqual(m.instanceColor.array,n.instanceColor.array);
m.dispose();n.dispose();
const landscape=Object.assign(Object.create(Landscape.prototype),{
  cells:new Map(),turf:material,scene:new T.Scene(),w,grade,light:{},q:1,
  px:-697,pz:-100.7,plantX:-697,plantZ:-100.7
});
landscape.cells.set('1-1-0_0',null);
landscape.update(-698,-100.7,1);
assert(landscape.cells.has('1-1-0_0'));
assert(landscape.scene.children.length>20);
const keys=[...landscape.cells.keys()];
landscape.update(-698.1,-100.7,1);
assert.deepEqual([...landscape.cells.keys()],keys);
landscape.update(-699,-100.7,1);
assert.notDeepEqual([...landscape.cells.keys()],keys);
assert(landscape.cells.has('1-1-0_0'));
console.log('Lawn coverage, contact and streaming passed.');

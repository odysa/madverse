import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {Campus} from '../src/geo.js';
import {buildGround,terrainGeo} from '../src/ground.js';
import {release} from '../src/mesh.js';

const asset=name=>gunzipSync(readFileSync(new URL('../public/world/'+name+'.gz',import.meta.url)));
const h=asset('height');
const w=new Campus(JSON.parse(asset('campus')),new Int16Array(h.buffer,h.byteOffset,h.length/2));

// Compare the raster shortcut with the actual height function. Include
// open water, shoreline, the Terrace, Bascom, the survey edge and Henry.
const survey={altitude:(x,z)=>w.altitude(x,z)};
const tiles=[[-640,0],[-256,256],[0,-1024],[-128,-128],[0,0],[128,0],[-384,128],[-3584,0],[768,128]];
let checks=0;
for(const [x,z] of tiles)for(const [step,scale] of [[2,8],[4,2],[8,.5],[16,.25]]){
  const expected=terrainGeo(survey,x,z,step,scale),g=terrainGeo(w,x,z,step,scale);
  assert.equal(!!g,!!expected);
  if(!g)continue;
  for(const key of ['position','normal','uv'])
    assert.deepEqual(g.attributes[key].array,expected.attributes[key].array,[x,z,step,key].join(' '));
  assert.deepEqual(g.index.array,expected.index.array);
  expected.dispose();g.dispose();checks++
}
assert(checks>0);
assert(w.regularTerrainTile(-640,0,2));
for(const [x,z] of [[-639,0],[0,0],[-384,128],[-3584,0],[768,128]])
  assert(!w.regularTerrainTile(x,z,2));

// A canvas can belong to only one live material, even across back-to-back
// changes in detail. Disposal must detach it from the old texture first.
const pen=new Proxy({},{get:()=>()=>({addColorStop(){}})});
globalThis.document={createElement:()=>({getContext(type,options){
  if([1028,260,68,36].includes(this.width)){
    assert.equal(type,'2d');
    assert.equal(!!options?.willReadFrequently,this.width===36||this.width===68)
  }
  return pen
}})};
const build=lod=>buildGround(w,{u:{}},-640,0,lod);
const texture=mesh=>mesh.material.uniforms.groundMap.value;
const a=build(1),b=build(1);
const spare=texture(a).image;
assert.notEqual(spare,texture(b).image);
release(a);release(a);
assert.equal(texture(a).image,null);
const c=build(1),d=build(1),e=build(2);
assert.equal(texture(c).image,spare);
assert.equal(new Set([b,c,d,e].map(m=>texture(m).image)).size,4);
const f=build(3);
const distant=[texture(e).image,texture(f).image];
for(const m of [b,c,d,e,f,build(0)])release(m);
for(const lod of [3,2]){
  const tile=build(lod);
  assert.equal(texture(tile).image,distant[lod-2]);
  release(tile)
}
console.log(checks,'terrain grids matched, retired masks stayed exclusive');

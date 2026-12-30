// Exercise furniture detail changes and GPU disposal without a WebGL context.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {Campus} from '../src/geo.js';
import {Terrace} from '../src/terrace.js';
import {table} from '../src/terrace-seats.js';
import {Batch} from '../src/mesh.js';

const data=id=>gunzipSync(readFileSync(new URL('../public/world/'+id+'.gz',import.meta.url)));
const raw=data('height');
const w=new Campus(JSON.parse(data('campus')),new Int16Array(raw.buffer,raw.byteOffset,raw.byteLength/2));
const light={solid:new T.ShaderMaterial(),u:{}};
const terrace=new Terrace(new T.Scene(),w,light);
const {root,groups,paint,depth}=terrace;
const baseline=root.children.length;
const disposed=new WeakSet(),seen=new WeakSet(),sizes=new Map();
let built=0,freed=0,peak=0;
for(const material of [paint,depth])material.addEventListener('dispose',()=>assert.fail('Shared material disposed'));

function move(x,z){
  terrace.update(x,z);
  let total=0,hidden=0,visible=0;
  for(const [id,cell] of groups){
    for(const [lod,node] of cell.cache.entries()){
      if(!node)continue;
      const g=node.geometry;
      assert(!disposed.has(g));
      assert.equal(node.parent,root);
      assert.equal(node.material,paint);
      assert.equal(node.userData.depth,depth);
      assert.equal(node.visible,lod===cell.lod);
      assert.equal(terrace.inactive.has(node),!node.visible);
      const key=id+'/'+lod;
      if(!seen.has(g)){
        const n=Object.values(g.attributes).reduce((s,a)=>s+a.array.byteLength,g.index.array.byteLength);
        if(sizes.has(key))assert.equal(n,sizes.get(key));
        sizes.set(key,n);
        seen.add(g);built++;
        g.addEventListener('dispose',()=>{
          assert(!disposed.has(g));
          assert.equal(node.parent,null);
          assert.equal(node.visible,false);
          disposed.add(g);freed++
        })
      }
      total+=sizes.get(key);
      if(node.visible)visible++;
      else hidden+=sizes.get(key)
    }
  }
  assert.equal(visible,root.visible?groups.size:0);
  assert.equal(root.children.length-baseline,built-freed);
  assert.equal(root.children.length-baseline,visible+terrace.inactive.size);
  assert(hidden<=2*1024*1024);
  peak=Math.max(peak,total);
  return total
}

// Sub-metre reversals retain the finer geometry. Larger reversals can
// switch detail twice without regenerating either side of the boundary.
const cell=[...groups.values()].find(c=>c.x===38.5&&c.z===24.5)??groups.values().next().value;
for(const software of [false,true]){
  light.software=software;
  for(const [lod,d] of (software?[6.8,18]:[10.9,29]).entries()){
    const step=s=>move(cell.x+d+s,cell.z);
    step(-.1);
    const fine=cell.cache[lod];
    for(const s of [.1,-.1,.15,-.15]){step(s);assert(fine.visible)}
    step(1);
    const coarse=cell.cache[lod+1];
    assert(coarse.visible);
    step(-.1);assert(fine.visible);
    step(1);assert(coarse.visible)
  }
}
light.software=false;
for(let row=0;row<9;row++)for(let j=0;j<29;j++)move(4+(row%2?28-j:j)*2.4,1+row*7);
const all=[...sizes.values()].reduce((a,b)=>a+b,0);
assert.equal(sizes.size,groups.size*3);
assert(peak<all*.5);
move(169,27);
const count=built;
move(171,27);move(169,27);
assert.equal(built,count);
assert.equal(move(-600,-118),0);
assert.equal(built,freed);
const restored=move(41.15,30.75);
assert(restored>0);
const MiB=bytes=>+(bytes/1048576).toFixed(2);
console.log({allMiB:MiB(all),peakMiB:MiB(peak),restoredMiB:MiB(restored),freed});

// The sunburst cutout and its shadow use the same UVs at every distance.
// The steel around it leans with the back. Its normals must stay perpendicular
// to the curved rim or the enamel highlight slides away from the dish.
for(const lod of [0,1,2]){
  const batch=new Batch();
  table(batch,w,{x:2,y:0,z:0,co:0xffba06,seats:[[0,0,0,0xffba06]]},lod);
  let edge=0,left=0,right=0;
  for(let i=0;i<batch.tile.length;i++){
    const [x,y]=batch.pos.slice(3*i,3*i+2),[nx,ny,nz]=batch.ns.slice(3*i,3*i+3);
    if(!lod&&batch.tile[i]===0&&y>.86){
      assert(Math.abs(-nx*(y-.776)+x*(ny-.192*nz))<1e-6);
      edge++
    }
    if(batch.tile[i]===30){
      const u=batch.uv[2*i];
      if(u<.1&&nx>.2)left++;
      if(u>.9&&nx<-.2)right++
    }
  }
  assert(left&&right,'Curved back on both sides of the sunburst');
  if(!lod)assert(edge,'Rolled metal rim')
}

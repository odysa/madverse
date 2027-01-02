// node tests/sheboygan-avenue.mjs — the buildings along Sheboygan Avenue and Segoe Road.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {Campus} from '../src/geo.js';
import {Batch} from '../src/mesh.js';
import {building} from '../src/architecture.js';
import {survey} from '../src/street-kit.js';
import {sheboyganModels} from '../src/sheboygan-avenue.js';

const read=name=>gunzipSync(readFileSync(new URL('../public/world/'+name+'.gz',import.meta.url)));
const h=read('height'),patch=JSON.parse(read('hilldale'));
const world=new Campus(JSON.parse(read('campus')),new Int16Array(h.buffer,h.byteOffset,h.byteLength/2),null,patch);
const found=world.buildings.filter(b=>sheboyganModels.has(b[0]));
assert.equal(found.length,sheboyganModels.size,'every model has one footprint');

// A ray straight at a wall has to meet it, at eye height and below the roof.
function meets({pos:p,idx},x,y,z,dx,dz,reach){
  for(let k=0;k<idx.length;k+=3){
    const a=idx[k]*3,b=idx[k+1]*3,c=idx[k+2]*3;
    const e=[p[b]-p[a],p[b+1]-p[a+1],p[b+2]-p[a+2]],f=[p[c]-p[a],p[c+1]-p[a+1],p[c+2]-p[a+2]];
    const q=[-dz*f[1],dz*f[0]-dx*f[2],dx*f[1]],det=e[0]*q[0]+e[1]*q[1]+e[2]*q[2];
    if(det<1e-9)continue;
    const t=[x-p[a],y-p[a+1],z-p[a+2]],u=(t[0]*q[0]+t[1]*q[1]+t[2]*q[2])/det;
    if(u<0||u>1)continue;
    const r=[t[1]*e[2]-t[2]*e[1],t[2]*e[0]-t[0]*e[2],t[0]*e[1]-t[1]*e[0]],v=(dx*r[0]+dz*r[2])/det;
    if(v<0||u+v>1)continue;
    const d=(f[0]*r[0]+f[1]*r[1]+f[2]*r[2])/det;
    if(d>0&&d<reach)return true
  }
  return false
}
const totals=[0,0,0];let doors=0;
for(const b of found){
  const counts=[];let wide;
  for(let lod=0;lod<3;lod++){
    const m=new Batch();m.doors=[];
    building(m,b,world,lod);
    const n=m.tile.length,label=`${b[0]}, LOD ${lod}`;
    assert(n>0&&m.idx.length%3===0&&m.idx.every(i=>Number.isInteger(i)&&i>=0&&i<n),'bad mesh for '+label);
    for(const list of [m.pos,m.ns,m.col,m.uv,m.tile])assert(list.every(Number.isFinite),'bad number in '+label);
    for(const e of survey(b,world).walls)for(let u=.31;u<e.len-.1;u+=lod?1.37:.61){
      const x=e.x+e.dx*u+e.nx*2.4,z=e.z+e.dz*u+e.nz*2.4;
      if(world.collide(x,z,.05)==='building')continue;
      for(const y of [Math.max(world.altitude(x,z),b[3])+1.7,b[3]+b[4]*.713])
        assert(meets(m,x,y,z,-e.nx,-e.nz,3.6),`hole in wall ${e.index} of ${label} at ${u.toFixed(2)}, ${(y-b[3]).toFixed(1)} m`)
    }
    const box=[Infinity,-Infinity,Infinity,-Infinity];let high=-Infinity;
    for(let i=0;i<n;i++){
      const x=m.pos[i*3],z=m.pos[i*3+2];high=Math.max(high,m.pos[i*3+1]);
      box[0]=Math.min(box[0],x);box[1]=Math.max(box[1],x);box[2]=Math.min(box[2],z);box[3]=Math.max(box[3],z)
    }
    wide??=box;
    assert(box.every((v,i)=>Math.abs(v-wide[i])<2),'outline changes in '+label);
    const p=b[6][0];
    for(let i=0;i<4;i++)assert(Math.abs(box[i]-(i%2?Math.max:Math.min)(...p.filter((_,k)=>k%2===(i>1?1:0))))<2.3,'reaches past its footprint: '+label);
    assert(high>b[3]+b[4]-1.5&&high<b[3]+b[4]+5,`roof of ${label} is ${(high-b[3]-b[4]).toFixed(1)} m off`);
    counts.push(m.idx.length/3);totals[lod]+=counts[lod];
    if(!lod)for(const d of m.doors){
      doors++;
      const x=d.x+d.facing[0]*1.6,z=d.z+d.facing[1]*1.6;
      assert.notEqual(world.collide(x,z,.28),'building','door against a wall: '+b[0]);
      const ground=world.floor(x,z),drop=d.y-ground;
      assert(Math.abs(drop)<1.5,`door of ${b[0]} is ${drop.toFixed(2)} m off the ground`);
      // A door above the lawn has steps that come all the way down to it.
      if(drop>.5)assert(meets(m,d.x+d.facing[0]*4,ground+.1,d.z+d.facing[1]*4,-d.facing[0],-d.facing[1],3.2),'no steps to the door of '+b[0])
    }
  }
  assert(counts[0]>=counts[1]&&counts[1]>=counts[2],'more triangles far away: '+[b[0],...counts]);
  assert(counts[0]<14000&&counts[2]<1200,'too many triangles: '+[b[0],...counts])
}
assert(doors>=7,'doors '+doors);
console.log('Sheboygan Avenue',{buildings:found.length,doors,triangles:totals});

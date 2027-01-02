// node tests/hilldale-mall.mjs — the shops of Hilldale, Target, the ramps and the hotel.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {Campus} from '../src/geo.js';
import {Batch} from '../src/mesh.js';
import {building} from '../src/architecture.js';
import {survey} from '../src/street-kit.js';
import {hilldaleModels} from '../src/hilldale-mall.js';
import {APPLE_DEPTH} from '../src/hilldale-stores.js';
import {LETTERS} from '../src/landmark-surfaces.js';

const read=name=>gunzipSync(readFileSync(new URL('../public/world/'+name+'.gz',import.meta.url)));
const h=read('height'),patch=JSON.parse(read('hilldale'));
const world=new Campus(JSON.parse(read('campus')),new Int16Array(h.buffer,h.byteOffset,h.byteLength/2),null,patch);
const ids=new Set(patch.buildings.map(b=>b[0]));
for(const id of hilldaleModels.keys())assert(ids.has(id),'no surveyed footprint for '+id);

// A ray from the sidewalk at eye height has to meet every wall.
function meets(m,x,y,z,dx,dz,reach){
  const {pos:p,idx}=m;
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
function checkWalls(m,b,label){
  // Behind clear glass the ray has to reach the back of the room.
  const rooms=m.uaveMetrics.filter(r=>r.kind==='room');
  for(const e of survey(b,world).walls)for(let u=.23;u<e.len-.1;u+=.07){
    const x=e.x+e.dx*u+e.nx*1.2,z=e.z+e.dz*u+e.nz*1.2;
    if(world.collide(x,z,.05)==='building')continue;
    const y=Math.max(world.altitude(x,z),world.floor(x,z))+1.7;
    if(y<b[3]+b[4]-.2)assert(meets(m,x,y,z,-e.nx,-e.nz,Math.max(3.2,...rooms.filter(r=>r.wall===e.index).map(r=>r.depth+1.5))),`hole in wall ${e.index} of ${label} at ${u.toFixed(2)} m`)
  }
}

const totals=[0,0,0],signs=new Set(),doors=new Map();
let covers=0,letters=0;
const rooms=[];
for(const b of world.buildings){
  if(!hilldaleModels.has(b[0]))continue;
  const counts=[];
  let wide;
  for(let lod=0;lod<3;lod++){
    const m=new Batch();
    m.doors=[];m.uaveMetrics=[];
    building(m,b,world,lod);
    const n=m.tile.length,label=`${b[0]} at ${b[4]} m, LOD ${lod}`;
    assert(n>0,'empty mesh for '+label);
    assert(m.idx.length%3===0&&m.idx.every(i=>Number.isInteger(i)&&i>=0&&i<n),'bad index in '+label);
    for(const list of [m.pos,m.ns,m.col,m.uv,m.tile])assert(list.every(Number.isFinite),'bad number in '+label);
    checkWalls(m,b,label);
    counts.push(m.idx.length/3);totals[lod]+=m.idx.length/3;
    // All three levels have the same outline, so no wall moves at a change.
    const box=[Infinity,-Infinity,Infinity,-Infinity];
    for(let i=0;i<n;i++){
      const x=m.pos[i*3],z=m.pos[i*3+2];
      box[0]=Math.min(box[0],x);box[1]=Math.max(box[1],x);box[2]=Math.min(box[2],z);box[3]=Math.max(box[3],z)
    }
    wide??=box;
    assert(box.every((v,i)=>Math.abs(v-wide[i])<2),'outline changes in '+label);
    if(lod)continue;
    letters+=m.tile.filter(t=>t===LETTERS).length;
    for(const r of m.uaveMetrics){
      if(r.kind==='room'){rooms.push(r.depth);continue}
      if(r.kind==='sign'){signs.add(r.text);assert(r.signTop-r.signBot>.4,'thin sign '+r.text);continue}
      covers++;
      assert(r.bottom-r.gMax>=2.65-1e-6,`low ${r.kind} at ${r.shop}`);
      assert(r.signBot-r.top>=.05-1e-6,`${r.kind} covers the sign of ${r.shop}`)
    }
    for(const d of m.doors){
      if(!d.name)continue;
      doors.set(d.name,(doors.get(d.name)||0)+1);
      const x=d.x+d.facing[0]*1.6,z=d.z+d.facing[1]*1.6;
      assert.notEqual(world.collide(x,z,.28),'building','door against a wall: '+d.name);
      assert(Math.abs(world.floor(x,z)-d.y)<.75,`door of ${d.name} is ${(d.y-world.floor(x,z)).toFixed(2)} m off the ground`)
    }
  }
  assert(counts[0]>=counts[1]&&counts[1]>=counts[2],'more triangles far away: '+[b[0],...counts]);
  assert(counts[0]<9000&&counts[2]<900,'too many triangles: '+[b[0],...counts])
}
// Every named tenant has a door and a name.
const tenants=new Set(patch.shops.map(s=>s[1]).filter(Boolean));
assert(signs.size>=tenants.size,'signs '+signs.size+' for '+tenants.size+' tenants');
for(const name of ["MACY'S",'SEPHORA','SWEETGREEN','GORJANA','[SOLIDCORE]','SHAKE SHACK','APPLE','LULULEMON','SUR LA TABLE',"METCALFE'S MARKET"])
  assert(signs.has(name)||doors.has("Macy's")&&name==="MACY'S",'no sign for '+name);
assert(doors.size>=tenants.size,'doors '+doors.size+' for '+tenants.size+' tenants');
// The room of the Apple Store, and the windows of lululemon beside its door.
assert(rooms.length>=5&&Math.max(...rooms)===APPLE_DEPTH,'rooms '+rooms);
assert(covers>50&&letters>3000);
assert(totals[0]<50000&&totals[1]<18000&&totals[2]<9000,'triangles '+totals);
console.log('Hilldale shops',{tenants:tenants.size,signs:signs.size,doors:doors.size,triangles:totals});

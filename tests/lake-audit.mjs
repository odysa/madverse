import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Campus} from '../src/geo.js';
import {Lake} from '../src/lake.js';
import {swim} from '../src/waterfront.js';

const w=new Campus(JSON.parse(gunzipSync(readFileSync('public/world/campus.gz'))),new Int16Array(gunzipSync(readFileSync('public/world/height.gz')).buffer));
const scene=new T.Scene(),light={solid:new T.ShaderMaterial(),plants:new T.ShaderMaterial(),u:{}};
light.solid.addEventListener('dispose',()=>assert.fail('shared light material disposed'));
light.plants.addEventListener('dispose',()=>assert.fail('shared sky material disposed'));

function walk(x,z,y){
  assert.equal(w.deck(x,z),y,'missing deck at '+x+', '+z);
  assert.equal(w.collide(x,z,.36),null,'blocked walk at '+x+', '+z)
}
function checkFittings(lake,summer){
  const decks=lake.pierModels.filter(o=>o.name==='Cedar landing'||o.name==='Tong Family Marina dock');
  const hardware=lake.pierModels.filter(o=>o.name==='Pier hardware');
  const parts=[...decks,...hardware,lake.group.getObjectByName('Goodspeed rails and safety equipment')];
  const vertices=parts.reduce((n,o)=>n+o.geometry.attributes.position.count,0);
  const triangles=meshes=>meshes.reduce((n,o)=>n+o.geometry.index.count/3,0);
  assert.equal(parts.length,65,'new draw for dock hardware');
  assert(vertices<=(summer?85000:78000),'pier fittings exceeded their vertex budget');
  assert(triangles(decks)<=21942,'extra triangles in the distant pier pass');
  assert(triangles(parts)<=(summer?88964:81448),'pier detail exceeded the original triangle count');
  // The short west dock has a crowned guide next to an open two-leg cleat.
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
  // A former guide on the end face poked through the granite landing.
  ray.ray.origin.set(-23.74218,1.3,-11.24121);
  assert.equal(ray.intersectObjects(decks,false).length,0,'guide in the granite landing');
  // The boards on the long walk and the attached finger have the same
  // finish. The short dock on the east end is still cedar.
  for(const [x,z,tile] of [[-45,-18,-6],[-72.4,-50,-6],[-24,-13,-9]]){
    ray.ray.origin.set(x,1.3,z);
    const hit=ray.intersectObjects(decks,false)[0];
    assert(hit,'missing landing at '+[x,z]);
    assert.equal(hit.object.geometry.attributes.tile.getX(hit.face.a),tile,'dock finish at '+[x,z])
  }
  const above=(parts,x,z)=>{
    ray.ray.origin.set(x,1.3,z);
    return ray.intersectObjects(parts,false)[0].point.y
  };
  const X=-25.0361,Z=-12.53336;
  const top=above(decks,X,Z),rim=above(decks,X+.073,Z);
  assert(Math.abs(top-1.157)<.001&&top>rim+.006,'missing crown on guide cap');
  const x=-24.76267,z=-12.94853,u=-.20819,v=.97809;
  const base=above(decks,x,z);
  assert(Math.abs(base-.8652)<.001);
  assert(above(hardware,x,z)-base>.085,'gap between the cleat horns');
  ray.ray.direction.set(-v,0,u).normalize();
  ray.far=.11;
  for(const d of [-.044,0,.044]){
    ray.ray.origin.set(x+d*u+.055*v,base+.044,z+d*v-.055*u);
    assert.equal(ray.intersectObjects(hardware,false).length>0,d!==0,'cleat legs or opening')
  }
}
function checkAccess(lake,summer){
  walk(147.8,-36.8,.86);
  for(let i=0;i<79;i++)walk(144.53+i*.0134,-.91-i*.5,.86);
  const station=lake.group.getObjectByName('Terrace swim stations');
  assert.equal(!!station,summer);
  if(summer){
    // Sample just off the center of each handrail on the west ladder.
    // Stop above the tube axis so a gap at the bend cannot hit the far wall.
    for(const s of [-1,1]){
      const [x,z]=swim.point(-swim.half-.043,30.38+s*.297+.004);
      const ray=new T.Raycaster(new T.Vector3(x,swim.level+.95,z),new T.Vector3(0,-1,0),0,.07);
      assert.ok(ray.intersectObject(station,false).length,'gap in swim ladder bend')
    }
    for(let i=0;i<82;i++)walk(...swim.point(0,.15+i*.5),swim.level);
    for(let i=1;i<=25;i++)walk(...swim.point(i*.5,39),swim.level);
    assert.equal(w.collide(...swim.point(2.14,36.94),.25),'swimObject');
    for(let i=0;i<62;i++)walk(150+i,-39.16+i*.027,.86)
  }else{
    assert.equal(w.deck(...swim.point(0,21)),0);
    assert.equal(w.deck(158,-39),0)
  }
}
function checkRoutes(lake){
  const camera=new T.PerspectiveCamera(),tracks=[];
  const [ox,oz]=swim.point(0,0),[ex,ez]=swim.point(1,0);
  for(const obj of [...lake.fleet,...lake.moored]){
    const {L,x,z,a,open,boat}=obj;
    camera.position.set(x,2,z);
    const track=[];
    const n=open?96:1;
    for(let i=0;i<n;i++){
      if(open)lake.update(2*Math.PI*i/(obj.rate*n),camera);
      const {x:cx,z:cz}=boat?.position||obj,angle=boat?.rotation.y??a;
      const c=Math.cos(angle),s=Math.sin(angle);
      if(open){
        assert.ok(obj.speed>.61&&obj.speed<3,'implausible sailing speed');
        const prev=track.at(-1);
        if(prev)assert.ok(c*(cx-prev.x)-s*(cz-prev.z)>0,'sailboat moving backwards');
      }
      track.push({x:cx,z:cz});
      for(let j=-4;j<=4;j++)for(const side of [-1,0,1]){
        const u=j*L/8,v=.164*L*side;
        const X=cx+u*c+v*s,Z=cz-u*s+v*c;
        assert.ok(w.floor(X,Z)<=.08,'grounded vessel at '+X+', '+Z);
        const du=(X-ox)*(ex-ox)+(Z-oz)*(ez-oz);
        const dv=(X-ox)*(ez-oz)-(Z-oz)*(ex-ox);
        assert.ok(du<=-20||du>=33||dv<=18||dv>=70,'boat in swim area')
      }
    }
    for(const other of tracks){
      if(!open&&!other.open)continue;
      // Compare any combination of phases, including the gap between samples.
      const d=.55*(L+other.L)+2.8;
      for(const p of track)for(const q of other.track){
        assert.ok((p.x-q.x)**2+(p.z-q.z)**2>d*d,'intersecting sailing tracks')
      }
    }
    tracks.push({L,track,open});
  }
}

for(const summer of [false,true,false]){
  w.setPiers(summer);
  const start=performance.now(),lake=new Lake(scene,w,light),ms=performance.now()-start;
  const stats={},objects=new Set();
  checkAccess(lake,summer);
  checkFittings(lake,summer);
  checkRoutes(lake);
  const camera=new T.PerspectiveCamera();
  camera.position.set(147.8,2.5,-36.8);
  for(const t of [0,3.7,12,73,108,542])lake.update(t,camera);
  scene.traverse(o=>{
    if(!o.geometry)return;
    for(const attr of Object.values(o.geometry.attributes)){
      assert.ok(attr.array.every(Number.isFinite),'invalid vertex data on '+o.name)
    }
    objects.add(o.geometry);
    if(o.material!==light.solid)objects.add(o.material);
    const key=o.name||'shore';
    stats[key]=(stats[key]||0)+o.geometry.index.count/3
  });
  for(const item of objects)item.addEventListener('dispose',()=>objects.delete(item));
  console.log(summer?'summer':'autumn',Math.round(ms)+'ms',lake.moored.length,'moored',lake.fleet.length,'sailboats');
  console.log(stats);
  lake.dispose();
  assert.equal(scene.children.length,0);
  assert.equal(objects.size,0,'resources retained after season switch')
}
console.log('Paths, vessel routes, geometry, and seasonal disposal passed.');


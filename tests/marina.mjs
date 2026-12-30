// West from the Union along the actual surveyed path. Exercise movement
// with all the same railings and street furniture as the playable scene.
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {Campus} from '../src/geo.js';
import {Player} from '../src/player.js';
import {Street} from '../src/street.js';
import {Terrace} from '../src/terrace.js';
import {terrainGeo} from '../src/ground.js';
import {marinaEdge,pathLevel,wallZ,point,patio,crossings,dockRun,dockLip,runs,pitch} from '../src/marina-grade.js';
const data=id=>gunzipSync(readFileSync(new URL('../public/world/'+id+'.gz',import.meta.url)));
const h=data('height'),w=new Campus(JSON.parse(data('campus')),new Int16Array(h.buffer,h.byteOffset,h.length/2));
const scene=new T.Scene(),solid=new T.ShaderMaterial({side:T.DoubleSide});
new Terrace(scene,w,{solid,u:{}});
const mesh=scene.getObjectByName('Tong Family Marina landings');
const furniture=new Street(scene,w,{solid,u:{}});
const props=[...furniture.tiles.cells.values()].flat();
const state={mode:'walk'},player=new Player(w,state,{step(){},ring(){}},()=>{});
const close=(a,b,tol=.002)=>assert(Math.abs(a-b)<=tol,a+' vs '+b);
const walk=w.roads.find(([,,,name,p])=>name==='Howard Temin Lakeshore Path'&&p.includes(-24.8))[4];
const line=[];
for(let i=walk.indexOf(-24.8);walk[i]>=-108.6;i+=2)line.push([walk[i],walk[i+1]]);
assert(line.length>6);
let trips=0,maxChange=0;
function travel(points,mode,max){
  state.mode=mode;
  const [x,z]=points[0];
  player.relocate({x,z,yaw:0,pitch:0});close(x,state.x);close(z,state.z);
  player.keys.add('KeyW');
  let peak=0,steps=0;
  for(const [u,v] of points.slice(1)){
    let budget=1300;
    while(Math.hypot(u-state.x,v-state.z)>.09){
      assert(--budget>0,'Blocked on '+mode+' at '+[state.x,state.z]+' heading for '+[u,v]);
      state.yaw=Math.atan2(u-state.x,state.z-v)*180/Math.PI;
      const foot=state.foot;
      player.tick(1/90);
      const d=Math.abs(state.foot-foot);
      if(d>.085)steps++;
      peak=Math.max(peak,d)
    }
  }
  player.stop();trips++;
  assert(peak<=max,mode+' step of '+peak+' m on '+JSON.stringify(points));
  if(max<.05)maxChange=Math.max(peak,maxChange);
  return steps
}
for(const summer of [false,true]){
  w.setPiers(summer);
  for(const mode of ['walk','bike','recumbent'])for(const offset of [-.74,0,.74]){
    const pts=line.map(([x,z])=>[x,z+offset]);
    travel(pts,mode,.012);travel(pts.reverse(),mode,.012)
  }
  for(const [a,b] of crossings){
    const x=(a+b)/2,z=marinaEdge(x);
    for(const d of [a,b]){
      const at=marinaEdge(d);
      assert.equal(w.collide(d,at-dockRun*.96,.219),'wall');
      assert.equal(w.collide(d,at-dockRun*1.9,.219),'wall')
    }
    const route=[[x,z+.82],[x,z-1.56]];
    assert.equal(travel(route,'walk',.176),4);
    close(state.foot,.86);
    assert.equal(travel(route.reverse(),'walk',.176),4);
    close(state.foot,pathLevel(x))
  }
}
const mid=patio.width+patio.stair/2,flight=[point(mid,-1.42),point(mid,7.42)];
assert.equal(travel(flight,'walk',.161),19);
assert.equal(travel(flight.reverse(),'walk',.161),19);
const tables=props.filter(o=>o.kind==='picnic_table'&&o.x>=-68&&o.x<=-57&&o.z< -8);
assert.equal(tables.length,4);
for(const {x,z,y} of tables){
  close(y,4.6);
  for(const d of [-.55,.55])close(w.floor(x+d,z),y)
}
assert.equal(w.collide(-45,-17.75,.33),null);
assert.equal(w.collide(-44,marinaEdge(-44),.219),'wall');
for(const [x,z] of w.trees)if(x>=-55&&x< -34&&z<=0)
  assert(Math.abs(z-wallZ(x))>.65,'Tree crosses the wall');

// Probe the rendered triangles, including an upper walkway where
// interpolating survey points through the old wall produced a trough.
const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
let samples=0;
function surface(obj,x,z,max,diff=.003){
  const expected=w.floor(x,z);
  ray.ray.origin.set(x,max,z);
  const hit=ray.intersectObject(obj,false)[0];
  assert(hit,'Missing pavement at '+[x,z]);samples++;
  close(hit.point.y,expected,diff)
}
for(const {v,n} of runs)for(let k=0;k<n;k++){
  const start=v+k*pitch,end=Math.min(patio.depth,start+pitch);
  surface(mesh,...point(mid,(start+end)*.5),6)
}
for(const [a,b] of crossings){
  const x=a*.4+b*.6,z=marinaEdge(x)-dockLip;
  // Check contact just before every drop, including the lip at the top.
  for(let n=0;n<=3;n++)surface(mesh,x,z-n*dockRun+dockLip/2,2);
  for(let n=0;n<3;n++)surface(mesh,x,z-(n+.5)*dockRun,2)
}
for(const step of [2,4,8,16]){
  const ground=new T.Mesh(terrainGeo(w,-128,-128,step,16/step),solid);
  for(let x=-114.15;x< -24;x+=.79){
    for(const d of [.34,1.45,2.54])surface(ground,x,marinaEdge(x)+d,6);
    if(x>=-53.7&&x<=-34.2)surface(ground,x,wallZ(x)+2,6)
  }
  ground.geometry.dispose()
}
console.log(trips,'marina trips,',samples,'mesh probes,',maxChange.toFixed(4),'m peak change on path')

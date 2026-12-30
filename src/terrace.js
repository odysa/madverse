import {alumniSteps} from './terrace-steps.js';
import {overlook} from './progress-overlook.js';
import {terraceBadger} from './terrace-badger.js';
import {sculptureMaterial} from './terrace-bronze.js';
import {finish} from './scenery-build.js';
import {gardenSteps} from './terrace-garden.js';
import {terraceWells} from './terrace-wells.js';
import {terraceMenus} from './terrace-menus.js';
import {table} from './terrace-seats.js';
import {pavilion} from './bandstand.js';
import {waterline,stepRun,onTread} from './waterfront.js';
import {furniture,contacts} from './enamel.js';
import {shorePaving} from './quay.js';
import * as T from 'three';
import {Batch,release} from './mesh.js';
import {DistrictBatch} from './district-batch.js';
import {dist,random,TAU} from './geo.js';

const shades=[0xffba06,0xf4590b,0x15905b];
const spareBytes=2*1024*1024;
function makeSeats(w){
  const list=[],rng=random(35),color=()=>shades[Math.floor(rng()*3)];
  function setup(x,z,n=4){
    const y=w.altitude(x,z);
    const deck=waterline(x);
    const coastal=z-deck<6.5;
    const safe=(u,v,margin)=>{
      if(u<8||u>64||onTread(u,v)||Math.abs(w.altitude(u,v)-y)>.055)return false;
      if(u>38.25&&u<41.95&&v<39.8)return false;
      if(v-waterline(u)<stepRun*3+margin)return false;
      if(v>=38.8&&v<42.1&&u>39)return false;
      if(u>36&&Math.abs(v-(17.7-(u-40)*.031))<.48+margin)return false;
      for(let q of [[-margin,0],[margin,0],[0,margin],[0,-margin]]){
        if(Math.abs(w.altitude(u+q[0],v+q[1])-y)>.048)return false
      }
      return true
    };
    if(y<.54||w.collide(x,z,.42)||!safe(x,z,.52))return;
    const seats=[],ang=rng()*TAU;
    for(let j=0;j<n;j++){
      let a=ang+j*TAU/n+(rng()-.5)*.51,r=.782+rng()*.195;
      const u=x+Math.sin(a)*r,v=z-Math.cos(a)*r;
      if(!safe(u,v,.354)||w.collide(u,v,.188))continue;
      seats.push([u,v,a+.337*(rng()-.5),coastal&&j%2===0?0x343533:color()])
    }
    if(!seats.length)return;
    const co=coastal?0x404443:color();
    // Reserve the flat approach to the Brat Stand's east service window.
    // Consume its layout sample so all other chairs stay in place.
    if(x<10.6&&z>19&&z<20.3)return;
    w.circle(x,z,.783,'table',{height:.77});
    list.push({x,y,z,co,seats})
  }
  // The first row follows the shoreline just south of the swim pier.
  const edge=w.props.filter(([kind,x,z])=>kind==='picnic_table'&&z<7&&x>-1&&x<68).sort((a,b)=>a[1]-b[1]);
  edge.forEach(([,x,z],i)=>{if(i%2===0&&Math.abs(x-49)>2.5)setup(x,waterline(x)+4.13,3)});
  for(const [z,xs] of [
    [12.62,[10,14,18,35.6,39.4,43.95,48,55]],
    [15.41,[12.3,16.64,21,30.55,36.3,43.7,48.8,55,61]],
    [19.72,[10.2,14.2,18.6,23.8,28.56,34.7,39.4,46.4,51.7,57.6,62.7]],
    [25.18,[7.9,12.12,16.25,20.6,24.21,29.2,36.75,43.8,48.5,53.13,58.52,63.16]],
    [27.15,[5.6,10,15,18.6,27.4,32,39.6,47.1,56.38,61.88]],
    [32,[2,12.23,17.32,22.25,26.1,32.1,36.31,42.27,47.4,55.5,59.6,64.15]],
    [34.82,[5.64,15.2,19.66,24.1,29.05,39.3,44.35,50.65,54.92,61.41]],
    [39.074,[2.3,7.65,12.6,24.7,33,44.33,50,55.11,60.33]],
    [43.7,[-4.5,0,6.22,15.75,20.87,24.2]],
    [49.12,[-6.02,-1.72,7.5,14.4,18.7,24]],
    [53.44,[-1.62,2.7,6.18,13.7,18.23,23.77]]
  ])for(const x of xs)setup(x+(rng()-.5)*.44,z+(rng()-.5)*.49,rng()>.32?4:3);
  return list
}
// A single small bound lets the eye, mirror and shadow cameras cull the
// sculpture independently of the stage and seat walls. Keep it visible
// in the scene graph for rays from windows behind the visitor.
function parkSculpture(w,light){
  const b=new Batch();
  const center=terraceBadger(b,w);
  const mesh=b.mesh(sculptureMaterial(light));
  mesh.name='Alumni Park sculpture';
  // Centre the bound at the widest part of the seated pose. The default
  // box centre overestimates the radius because of the broad plinth.
  const {boundingSphere:sphere,attributes:{position}}=mesh.geometry;
  sphere.center.set(...center);
  const p=new T.Vector3();
  let max=0;
  for(let i=0;i<position.count;i++){
    max=Math.max(max,p.fromBufferAttribute(position,i).distanceToSquared(sphere.center))
  }
  sphere.radius=Math.sqrt(max);
  return mesh
}
export class Terrace{
  constructor(scene,w,light){finish(this.assemble(scene,w,light))}
  *assemble(scene,w,light){
    this.scene=scene;this.w=w;this.light=light;
    this.root=new T.Group();this.groups=new Map();this.inactive=new Map();
    Object.assign(this,furniture(light));
    const b=new Batch();
    pavilion(b,w);
    overlook(b);
    alumniSteps(b);
    terraceMenus(this.root,light);
    const settings=makeSeats(w);
    w.terraceSeats=settings;
    yield;
    this.root.add(parkSculpture(w,light));
    yield;
    this.gardenUpdate=yield* gardenSteps(this.root,w,light,b);
    yield;
    terraceWells(this.root,w,light,b);
    this.root.add(contacts(settings));
    for(let set of settings){
      const a=Math.floor(set.x/7),z=Math.floor(set.z/7),key=z*48+a;
      if(!this.groups.has(key))this.groups.set(key,{x:a*7+3.5,z:z*7+3.5,sets:[],cache:[]});
      this.groups.get(key).sets.push(set)
    }
    this.root.add(b.mesh(light.solid));scene.add(this.root);
    yield;
    shorePaving(scene,w,light);
  }
  // Keep a small set of recently hidden meshes for turns and backtracking.
  // Each mesh owns its buffers. Paint and shadow materials are shared.
  park(cell){
    const {lod}=cell;
    if(lod==null)return;
    const node=cell.cache[lod],g=node.geometry;
    let bytes=g.index.array.byteLength;
    for(const a of Object.values(g.attributes))bytes+=a.array.byteLength;
    node.visible=false;
    this.inactive.set(node,{cell,lod,bytes});
    cell.lod=undefined
  }
  trim(limit){
    let total=0;
    for(const entry of this.inactive.values())total+=entry.bytes;
    for(const [node,{cell,lod,bytes}] of this.inactive){
      if(total<=limit)break;
      this.inactive.delete(node);
      cell.cache[lod]=null;
      release(node);
      total-=bytes
    }
  }
  update(x,z){
    const distance=dist(x,z,25,27);
    if(distance>=145){
      if(this.root.visible){
        this.root.visible=false;
        for(const cell of this.groups.values())this.park(cell);
        this.trim(spareBytes)
      }
      if(distance>165&&this.inactive.size)this.trim(0);
      return false
    }
    this.root.visible=true;
    this.gardenUpdate(x,z);
    let redraw=false;
    for(const cell of this.groups.values()){
      // Keep the finer mesh slightly longer when leaving its range to
      // avoid flipping detail and redrawing shadows on every small step.
      const d=dist(x,z,cell.x,cell.z);
      const near=(this.light.software?6.8:10.9)+(cell.lod===0?.5:0);
      const medium=(this.light.software?18:29)+(cell.lod===1?.8:0);
      const lod=d<near?0:d<medium?1:2;
      if(cell.lod===lod)continue;
      this.park(cell);
      if(!cell.cache[lod]){
        const m=new DistrictBatch();
        for(const s of cell.sets)table(m,this.w,s,lod);
        const node=m.mesh(this.paint,lod<2);node.userData.depth=this.depth;
        cell.cache[lod]=node;this.root.add(node)
      }
      this.inactive.delete(cell.cache[lod]);
      cell.cache[lod].visible=true;cell.lod=lod;redraw=true;
    }
    // Only evict after all cells have reclaimed their visible meshes.
    if(redraw)this.trim(spareBytes);
    return redraw
  }
}


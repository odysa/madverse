import * as T from 'three';
import {profiling} from '../devtool/perf/enabled.js';
import {Grid,dist} from './geo.js';
import {buildingRadius,blockRanges,blocksFor,visitCells,detailLevel} from './arrival-blocks.js';
import {release} from './mesh.js';
import {buildGround} from './ground.js';
import {WalkField} from './walk-surface.js';
import {terrain} from './henry.js';
import {visitWindows} from './shop-windows.js';
import {cityBlock} from './architecture.js';
import {bindArmoryDepth} from './armory-shadow.js';
import {updateCanopy} from './near-canopy.js';
import {stand} from './foliage.js';
import {subdivide} from './partitions.js';
import {drawDistrict,standGroups,groupStands} from './district-packets.js';

// The software renderer's distance switch runs after Three has selected
// the material for this draw. Seed the first draw from the new eye, even
// for partitions last seen at a different stop or behind the camera.
function placeFacades(node,eye){
  node?.traverse(m=>{
    const pair=m.userData.facades;
    if(!pair||!m.geometry)return;
    if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();
    m.material=m.geometry.boundingBox.distanceToPoint(eye)>58?pair.far:pair.close
  })
}

/** Ground, buildings and trees have independent chunk sizes. The nearest
 * detail is always built first. Subsequent changes are spread over frames. */
export class WorldStream{
  constructor(scene,w,light,q=1,queue=null){
    this.queue=queue;
    this.scene=scene;this.w=w;this.light=light;this.quality=q;
    this.active=new Map();this.jobs=[];this.reach=1;
    this.walk=new WalkField();
    this.forests=new Map();this.dirtyForests=new Set();
    const {blocks,permanent}=blocksFor(w);
    this.blocks=blocks;this.stands=new Grid(48);
    for(const b of permanent){
      // Across the water even the distant white dome remains visible.
      const dome=cityBlock([b],w,light,2);
      dome.traverse(m=>{
        if(!m.isMesh||!m.material.uniforms?.haze)return;
        const original=m.material;
        const replacement=new T.ShaderMaterial({
          vertexShader:original.vertexShader,fragmentShader:original.fragmentShader,
          uniforms:{...original.uniforms,haze:{value:.000145}},side:original.side
        });
        m.material=replacement
      });
      scene.add(dome)
    }
    for(const t of w.trees)this.stands.insert(t,t[0],t[1]);
    this.lastX=Infinity;this.lastZ=Infinity;
  }
  // From the air, distant ground and trees are no longer hidden behind
  // nearer ones, so load farther out.
  setReach(reach){
    if(this.reach===reach)return;
    this.reach=reach;this.lastX=Infinity;this.queued=false
  }
  schedule(px,pz,camera=null,arriving=false){
    this.walk.update(this.w,px,pz);
    // The nearest shop using each texture slot can change halfway
    // through a block. Check before a full 15 m geometry refresh.
    if(arriving||this.shopX===undefined||dist(px,pz,this.shopX,this.shopZ)>1.5){
      visitWindows(this.light,px,pz);
      this.shopX=px;this.shopZ=pz
    }
    // A long lens resolves foliage, paths and buildings far outside the
    // walker's normal detail rings. Grow those rings only inside a cone
    // around the lens. Reuse this selection for small changes in aim.
    const level=!camera||camera.fov>=36?0:camera.fov<13?3:camera.fov<21?2:1;
    const forward=level?camera.getWorldDirection(new T.Vector3()):null;
    // Travel can cross a detail boundary even on a hop between neighbors.
    if(!arriving&&dist(px,pz,this.lastX,this.lastZ)<(level?6:15)&&level===(this.level||0)&&
      (!level||(this.lensDir.dot(forward)>.9978&&this.lensShape===camera.aspect)))return;
    this.level=level;this.lensDir=forward;this.lensShape=camera?.aspect;
    const cone=level?new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)):null;
    const center=new T.Vector3();
    this.lastX=px;this.lastZ=pz;
    const w=this.w,q=this.quality;
    const [minX,minZ,maxX,maxZ]=w.bounds;
    const waiting=new Map(this.jobs.map(job=>[job.id,job]));
    this.jobs=[];const needed=new Set();
    const scan=(kind,size,walkingMax,ranges,grid)=>{
      // On Performance, keep the walking radius during drone flight. Loading
      // the full aerial rings at takeoff can cause a WebGL context loss.
      const normalMax=q===0?walkingMax:walkingMax*this.reach;
      const max=!level?normalMax:Math.max(normalMax,kind==='b'?730+level*269:kind==='t'?507+level*133:581+level*128);
      const extra=kind==='b'?[156+level*26,425+level*134]:kind==='t'?
        [q===0?26:33+level*7,104+level*(q===0?60:87)]:[97,313+level*42,571+level*68];
      visitCells(px,pz,size,max,grid,(i,j,x,z,d,items)=>{
        if(kind==='g'){
          if(x<minX||z<minZ||z>=maxZ)return;
          if(x>=maxX&&(!w.east||x>=terrain.east||z<terrain.north||z>=terrain.south))return;
        }
        let close=false;
        if(cone){
          center.set(x+.5*size,kind==='b'?28:12,z+.5*size);
          const radius=size*.736+(kind==='t'?10:35)+d*.085;
          close=cone.planes[0].distanceToPoint(center)>-radius&&cone.planes[1].distanceToPoint(center)>-radius;
          // Preserve the atlas for dense forest interiors behind distant
          // crowns. Individual campus trees still get their full branches.
          if(kind==='t'&&items.length>14&&d>157)close=false
        }
        if(!close&&d>normalMax)return;
        const id=kind+i+'_'+j,old=this.active.get(id);
        const lod=detailLevel(d,close?extra:ranges);
        needed.add(id);
        if(arriving&&kind==='b'&&old?.lod===0&&this.light.software&&camera)
          placeFacades(old.node,camera.position);
        if(!old||lod!==old.lod){
          const prior=waiting.get(id);
          if(prior&&prior.lod===lod){prior.d=d;this.jobs.push(prior)}
          else this.jobs.push({id,kind,items,x,z,d,lod})
        }
      })
    };
    scan('g',128,q===0?520:q===1?815:1090,[q===0?36:72,238,505]);
    scan('b',this.blocks.step,buildingRadius(q),blockRanges,this.blocks);
    scan('t',this.stands.step,q===0?413:q===1?690:925,[q===0?23:36,q===0?70:118],this.stands);
    this.jobs.sort((a,b)=>a.d-b.d);
    for(const [id,entry] of this.active){
      if(!needed.has(id))this.drop(id,entry)
    }
    this.queued=false
  }
  // Merge distant canopy sprites into 144 m cells. Small 48 m cells
  // remain the unit of streaming so walking between the two levels of
  // detail replaces exactly the same trees in a single frame.
  drop(id,entry){
    if(entry.node)release(entry.node);
    if(entry.forest){
      entry.forest.tiles.delete(id);
      this.dirtyForests.add(entry.forest)
    }
    this.active.delete(id)
  }
  queueCanopy(x,z,id,items){
    const key=Math.floor(x/144)+Math.floor(z/144)*65536;
    let forest=this.forests.get(key);
    if(!forest){
      forest={key,tiles:new Map(),node:null};
      this.forests.set(key,forest)
    }
    forest.tiles.set(id,items);
    this.dirtyForests.add(forest);
    this.active.set(id,{forest,lod:2,node:null})
  }
  flushCanopy(){
    for(const forest of this.dirtyForests){
      if(forest.node)release(forest.node);
      if(!forest.tiles.size){this.forests.delete(forest.key);continue}
      const trees=[];
      for(const tile of forest.tiles.values())trees.push(...tile);
      const g=forest.node=stand(trees,this.w,this.light,2);
      g.name='Tree line '+forest.key;
      this.scene.add(g)
    }
    this.dirtyForests.clear()
  }
  build(job){
    const {kind,id,x,z,lod,items}=job;
    const prev=this.active.get(id);
    if(prev)this.drop(id,prev);
    if(kind==='t'&&lod===2)return this.queueCanopy(x,z,id,items);
    const w=this.w,l=this.light;
    let node;
    if(kind==='g')node=buildGround(w,l,x,z,lod,this.walk);
    else if('packet' in job)node=drawDistrict(job,job.packet,w,l);
    else if(kind==='b'){
      const block=cityBlock(items,w,l,lod);
      node=lod===0?subdivide(block,26):block
    }else{
      const chunks=standGroups(items,lod);
      node=chunks?groupStands(Array.from(chunks,list=>stand(list,w,l,lod))):stand(items,w,l,lod)
    }
    if(kind==='b'&&lod===0&&node){
      bindArmoryDepth(node,items,l);
      if(l.software&&this.eye)placeFacades(node,this.eye)
    }
    if(node){node.name=id;this.scene.add(node)}
    this.active.set(id,{node,lod});
  }
  // Before handing control back, have a building mesh on every bearing.
  // Large footprints can span several blocks. View tests on the block
  // centre leave holes in the skyline after a quick turn. A district with
  // an existing mesh can still change detail in the background.
  async prime(x,z,cam,progress){
    this.eye=cam?.position;
    this.schedule(x,z,cam,true);
    const view=new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
    );
    const center=new T.Vector3();
    const initial=[],later=[];
    for(const j of this.jobs){
      if(j.kind==='b'&&!this.active.has(j.id)){
        initial.push(j);
        continue
      }
      // Only horizontal limits are needed for the first view and mirror.
      const h=j.kind==='t'?24:64;
      center.set(j.x+h,22,j.z+h);
      const r=j.kind==='t'?68:j.kind==='g'?118:172;
      const visible=j.d<158||(
        view.planes[0].distanceToPoint(center)>-r&&
        view.planes[1].distanceToPoint(center)>-r
      );
      (visible?initial:later).push(j)
    }
    this.jobs=later;
    let start=performance.now();
    this.queue?.plan(initial,this.quality);
    const total=initial.length;
    while(initial.length){
      const job=this.queue?this.queue.take(initial):initial.shift();
      if(!job){await this.queue.completion;continue}
      this.build(job);
      if(performance.now()-start>=18){
        progress?.(1-initial.length/total);
        if(globalThis.scheduler?.yield)await globalThis.scheduler.yield();
        else await new Promise(resolve=>setTimeout(resolve,0));
        start=performance.now()
      }
    }
    this.flushCanopy();
    this.cx=Infinity;this.queued=false;
    progress?.(1)
  }
  step(x,z,sync=false,cam=null){
    this.eye=cam?.position;
    this.schedule(x,z,cam);
    if(this.queue&&(!this.queued||sync)){
      this.queue.plan(sync?[]:this.jobs,this.quality);
      this.queued=true
    }
    const start=performance.now();
    let near=false;
    while(this.jobs.length&&(sync||performance.now()-start<4)){
      const job=this.queue&&!sync?this.queue.take(this.jobs):this.jobs.shift();
      if(!job)break;
      if(job.kind!=='g'&&job.d<99)near=true;
      this.build(job);
      if(profiling)this.lastBuilt?.push(`${job.id} L${job.lod}`)
    }
    this.flushCanopy();
    const reorient=cam&&(!this.rotation||Math.abs(this.rotation.dot(cam.quaternion))<.99935||
      Math.abs(this.fov-cam.fov)>2.||this.aspect!==cam.aspect||Math.abs(this.cy-cam.position.y)>.6);
    if(sync||near||this.cx===undefined||dist(this.cx,this.cz,x,z)>1.43||reorient){
      updateCanopy(this.active,x,z,this.quality,cam);
      if(cam){
        if(!this.rotation)this.rotation=new T.Quaternion();
        this.rotation.copy(cam.quaternion);
        this.cy=cam.position.y;this.fov=cam.fov;this.aspect=cam.aspect
      }
      this.cx=x;this.cz=z
    }
    return near
  }
  setQuality(q){
    if(this.quality===q)return;
    // A title-screen quality change adjusts the rings, but the worker's
    // building packets are identical at a given LOD. Keep them until the
    // first schedule. Once streaming, clear the live ground and tree meshes.
    if(this.lastX!==Infinity)this.clear();
    this.quality=q
  }
  clear(){
    for(const {node} of this.active.values())if(node)release(node);
    for(const {node} of this.forests.values())if(node)release(node);
    this.forests.clear();this.dirtyForests.clear();
    this.active.clear();this.jobs=[];this.lastX=Infinity;
    this.queue?.plan([],this.quality);this.queued=false
  }
}


import {arrivalBlocks} from './arrival-blocks.js';
import {openModule} from './module-worker.js';
import {districtSeed,lakeSeed,unpackLake} from './district-packets.js';

// Leave room for the next transfer. A block's exact size is only known
// once its facade and window buffers have been packed in the worker.
const MiB=1024*1024,arrivalLimit=24*MiB;

// One producer leaves CPU time for physics, audio and optional ray tracing.
// Bound unconsumed buffers, including when the tab goes into the background.
// A job remains in the ordinary ordered list until it can replace the live
// geometry. There is no interval with an empty building lot or missing tree.
export class DistrictQueue {
  constructor(world,source){
    this.todo=new Set();this.ready=new Map();this.finished=0;this.discarded=0;
    this.arrival=null;this.prepared=0;
    try{
      const {worker,url}=typeof source==='string'?openModule(source,'Campus geometry'):source;
      this.worker=worker;this.url=url;
      worker.onmessage=e=>this.receive(e.data);
      worker.onerror=e=>{e.preventDefault?.();this.fallback()};
      worker.onmessageerror=()=>this.fallback();
      worker.postMessage({seed:districtSeed(world)})
    }catch{this.fallback()}
  }
  // Run once before the first streaming plan. Errors take the normal
  // synchronous path and the live scene still gets all three textures.
  prepareLake(world,compact,arrival,quality){
    if(!this.worker||this.busy||this.lake||this.arrival||this.todo.size)return;
    if(arrival&&!compact){
      this.arrival=new Map();
      for(const job of arrivalBlocks(world,arrival,quality)){
        this.arrival.set(job.id,job);
        this.todo.add(job)
      }
    }
    // An immediate start can reach take() while the lake is still cooking.
    const pending=this.completion=new Promise(resolve=>this.lake=resolve);
    this.timeout=setTimeout(()=>this.fallback(),15000);
    try{this.worker.postMessage({lake:lakeSeed(world,compact)})}
    catch{this.fallback()}
    return pending
  }
  plan(jobs,quality){
    const arrival=this.arrival;
    this.arrival=null;this.prepared=0;
    this.quality=quality;
    this.todo.clear();
    if(!this.worker)return;
    for(const j of jobs){
      if((j.kind!=='t'&&j.kind!=='b')||'packet' in j)continue;
      const predicted=arrival?.get(j.id);
      if(predicted&&predicted.lod===j.lod&&predicted.items===j.items){
        if(this.ready.has(predicted)){
          j.packet=this.ready.get(predicted);
          continue
        }
        // A player can press Play while their own block is in flight.
        // Hand off that exact reply, even if the starting point shifted.
        if(this.busy===predicted)this.busy=j
      }
      // Reuse even the in-flight skyline block, but never start a new
      // distant block on the worker while nearby districts are waiting.
      if(j.lod<2||this.busy===j)this.todo.add(j)
    }
    for(const j of this.ready.keys())if(!this.todo.has(j))this.ready.delete(j);
    this.pump()
  }
  pump(){
    if(!this.worker||this.busy||this.lake)return;
    if(this.arrival?this.prepared>=arrivalLimit-MiB:this.ready.size>=3)return;
    for(const j of this.todo){
      if(this.ready.has(j))continue;
      this.busy=j;
      this.completion=new Promise(resolve=>this.resolve=resolve);
      try{
        this.worker.postMessage({kind:j.kind,lod:j.lod,items:j.items,quality:this.quality});
        this.timeout=setTimeout(()=>this.fallback(),15000)
      }catch{this.fallback()}
      return
    }
  }
  receive(data){
    const {packet,lake,bytes}=data??{};
    if(this.lake){
      if(!lake)return this.fallback();
      clearTimeout(this.timeout);
      try{this.lake(unpackLake(lake))}
      catch{return this.fallback()}
      this.lake=this.completion=null;this.pump();return
    }
    if(!this.worker||!this.busy)return;
    // Empty building lots are represented by null. A forest always has
    // a section list, even if the contents have been culled.
    if(packet===undefined||(packet===null&&this.busy.kind!=='b'))return this.fallback();
    clearTimeout(this.timeout);
    // Never retain an oversized guess on the title screen. A block that
    // became a live request in transit is still accepted at any size.
    if(this.arrival&&(!Number.isSafeInteger(bytes)||bytes<0||this.prepared+bytes>arrivalLimit))
      this.todo.clear();
    if(this.todo.has(this.busy)){
      if(this.arrival)this.prepared+=bytes;
      this.ready.set(this.busy,packet);this.finished++
    }else this.discarded++;
    this.busy=null;
    this.resolve();this.resolve=null;this.pump()
  }
  take(jobs){
    let i=0;
    while(i<jobs.length&&this.todo.has(jobs[i])&&!this.ready.has(jobs[i]))i++;
    if(i===jobs.length)return null;
    const [job]=jobs.splice(i,1);
    if(this.todo.delete(job)){
      job.packet=this.ready.get(job);
      this.ready.delete(job);
      this.pump()
    }
    return job
  }
  fallback(){
    clearTimeout(this.timeout);
    this.worker?.terminate();this.worker=null;
    if(this.url){URL.revokeObjectURL(this.url);this.url=null}
    this.todo.clear();this.ready.clear();this.busy=this.arrival=null;this.prepared=0;
    this.lake?.();this.lake=null;
    this.resolve?.();this.resolve=this.completion=null
  }
}

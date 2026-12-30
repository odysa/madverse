// Arrival can change while the title is visible. Exercise the same
// worker transport and mesh import as the running game with no graphics.
import {Worker,isMainThread,parentPort} from 'node:worker_threads';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {strict as assert} from 'node:assert';
import * as T from 'three';
import {Campus} from '../src/geo.js';
import {DistrictQueue} from '../src/district-client.js';
import {WorldStream} from '../src/stream.js';
import {arrivalBlocks} from '../src/arrival-blocks.js';
import {resolveDestination} from '../src/destinations.js';
import {Batch,cross,unit} from '../src/mesh.js';

if(!isMainThread){
  globalThis.self={postMessage:(msg,buf)=>parentPort.postMessage(msg,buf)};
  await import('../src/district-worker.js');
  parentPort.on('message',data=>self.onmessage({data}))
}else await test();

// Batch subclasses can add attributes per vertex. The compact quad path must
// produce the same data as sending four vertices to that hook individually.
function testFaces(){
  class PerVertex extends Batch{
    v(...args){this.count++;super.v(...args)}
  }
  const batch=new Batch(),reference=new PerVertex();
  reference.count=0;
  for(const m of [batch,reference]){
    m.at(17.1,.2,-4,.63);
    m.box(-2,.15,3,2.3,4,5.2,0xc56562,4,.9);
    m.quad([1,0,0],[1,2,0],[1,2,4],[1,0,4],[1,.35,.78],8,.11,.6,.1,.3,[1,0,0]);
    m.at().quad([0,0,0],[1,0,0],[1,0,0],[0,0,0]);
  }
  const origin=[0,0,0],axes=[[2.12,0,0],[0,3.6,0],[0,0,-5],[1.1,2.2,3.5]];
  for(const b of axes)for(const d of axes){
    const c=b.map((x,i)=>x+d[i]);
    batch.quad(origin,b,c,d);
    reference.quad(origin,b,c,d,0xffffff,0,1,1,0,0,unit(cross(b,d)))
  }
  assert.equal(reference.count,batch.tile.length);
  for(const key of ['pos','ns','uv','tile','col','idx'])assert.deepEqual(batch[key],reference[key])
}

// Assert the two cutoffs independently of the shared streaming code.
function testRings(){
  const world={buildings:[{0:1,x:139,z:10},{0:2,x:393,z:10},{0:26720999,x:42,z:10}]};
  const plan=x=>arrivalBlocks(world,{x,z:64}).map(b=>[b.id,b.lod]);
  assert.deepEqual(plan(13),[['b1_0',1]]);
  assert.deepEqual(plan(13.001),[['b1_0',0]]);
  assert.deepEqual(plan(56),[['b1_0',0]]);
  assert.deepEqual(plan(56.001),[['b1_0',0],['b3_0',1]])
}

// Drive the transport by hand to exercise exact handoff and byte boundaries
// without timers, scheduling races or allocating large test buffers.
async function testHandoff(w,start){
  const MiB=1024*1024;
  const sends=[];
  const adapter={postMessage(msg){if(msg.kind==='b')sends.push(msg.items)},terminate(){}};
  const q=new DistrictQueue(w,{worker:adapter});
  const reply=data=>adapter.onmessage({data});
  const jobs=()=>arrivalBlocks(w,start).slice(0,2);
  const lake=()=>reply({lake:{waves:1,bed:1,focus:1}});
  try{
    let list=jobs();
    const pending=q.prepareLake(w,false,start);
    q.plan(list,2);
    assert.equal(q.take(list),null);
    assert.equal(q.completion,pending);
    assert.equal(sends.length,0);
    lake();await pending;
    reply({packet:null,bytes:0}); // an empty lot is a valid reply
    reply({packet:2,bytes:17});
    assert.equal(q.take(list).packet,null);
    assert.equal(q.take(list).packet,2);
    assert.equal(sends.length,2);

    list=jobs();sends.length=0;
    q.prepareLake(w,false,start);lake();
    reply({packet:1,bytes:23*MiB});
    assert(!q.busy&&q.ready.size===1);
    q.plan(list,2);q.plan(list,2);
    assert.equal(q.prepared,0);
    assert.equal(q.take(list).packet,1);
    reply({packet:2,bytes:25*MiB}); // an active request has no guess limit
    assert.equal(q.take(list).packet,2);
    assert.equal(sends.length,2);

    list=jobs();sends.length=0;
    q.prepareLake(w,false,start);lake();
    reply({packet:1,bytes:22*MiB});reply({packet:2,bytes:3*MiB});
    assert(!q.busy&&q.ready.size===1&&q.prepared===22*MiB);
    assert.equal(q.discarded,1);
    q.plan(list,2);
    assert.equal(q.take(list).packet,1);
    assert.equal(q.busy,list[0]);
    reply({packet:3,bytes:3*MiB});
    assert.equal(q.take(list).packet,3);
    assert.equal(sends.length,3);

    // The title worker reached the skyline. Press Play while a distant
    // block is in flight and keep the unstarted skyline on the main thread.
    q.prepareLake(w,false,start,1);lake();
    while(q.busy.lod<2)reply({packet:1,bytes:10});
    list=arrivalBlocks(w,start,0).filter(j=>j.lod===2).slice(0,2);
    const [busy,local]=list;
    q.plan(list,0);
    assert.equal(q.busy,busy);
    assert.equal(q.take(list),local);
    assert(!('packet' in local));
    assert.equal(q.take(list),null);
    reply({packet:3,bytes:10});
    assert.equal(q.take(list).packet,3);

    list=jobs();sends.length=0;
    q.prepareLake(w,false,start);lake();
    reply({packet:1,bytes:10});
    list[0].items=list[0].items.slice();
    list[1].lod=1-list[1].lod;
    q.plan(list,2);
    assert.equal(q.take(list),null);
    reply({packet:2,bytes:10}); // obsolete reply must never fill the new lot
    assert.equal(q.take(list),null);
    assert.equal(q.busy,list[0]);
    const waiting=q.completion;
    reply({});await waiting;
    assert(!q.worker&&!q.busy&&!q.arrival&&q.ready.size===0);
    assert(!('packet' in q.take(list))) // ordinary synchronous generation
  }finally{q.fallback()}
}

async function test(){
  const read=n=>gunzipSync(readFileSync(new URL('../public/world/'+n+'.gz',import.meta.url)));
  const h=read('height'),w=new Campus(JSON.parse(read('campus')),new Int16Array(h.buffer,h.byteOffset,h.length/2));
  const light={solid:new T.ShaderMaterial(),plants:new T.ShaderMaterial(),u:{highQuality:{value:2}}};
  const start=resolveDestination('terrace'),mall=resolveDestination('library');
  testFaces();testRings();
  await testHandoff(w,start);
  const worker=new Worker(new URL(import.meta.url));
  const sends=[];
  const adapter={postMessage(data){
    if(data.kind==='b')sends.push([data.items[0].x,data.items[0].z,data.lod].join('/'));
    worker.postMessage(data)
  },terminate:()=>worker.terminate()};
  worker.on('message',data=>adapter.onmessage({data}));
  const q=new DistrictQueue(w,{worker:adapter});
  const direct=new WorldStream(new T.Scene(),w,light,2);
  const active=new WorldStream(new T.Scene(),w,light,2,q);
  let vertices=0,blocks=0,bytes=0;
  function check(a,b){
    assert.equal(a.children.length,b.children.length);
    if(a.isMesh){
      const x=a.geometry,y=b.geometry;
      const same=(A,B)=>assert.equal(Buffer.compare(
        Buffer.from(A.buffer,A.byteOffset,A.byteLength),Buffer.from(B.buffer,B.byteOffset,B.byteLength)),0);
      same(x.index.array,y.index.array);
      for(const [k,v] of Object.entries(y.attributes))same(x.attributes[k].array,v.array);
      vertices+=y.index.count;
      assert.deepEqual(x.boundingSphere,y.boundingSphere)
    }
    for(let i=0;i<a.children.length;i++)check(a.children[i],b.children[i])
  }
  try{
    for(const p of [start,mall,resolveDestination('uw-521'),resolveDestination('uw-376')]){
      active.schedule(p.x,p.z);
      const wanted=active.jobs.filter(j=>j.kind==='b'&&j.lod<2);
      const shadow=arrivalBlocks(w,p);
      assert.deepEqual(wanted.map(j=>j.id),shadow.map(j=>j.id));
      for(let i=0;i<wanted.length;i++){
        assert.equal(wanted[i].items,shadow[i].items);
        assert.equal(wanted[i].lod,shadow[i].lod)
      }
      active.clear()
    }
    for(const [pos,count] of [[start,0],[start,2],[start,999],[mall,3]]){
      sends.length=0;
      const lake=await q.prepareLake(w,false,start,1);
      assert(lake?.waves&&q.busy);
      while(q.busy&&q.ready.size<count)await q.completion;
      const inFlight=q.busy;
      const predicted=q.ready.size;
      if(count===999){
        assert(predicted>arrivalBlocks(w,start).length);
        assert(q.prepared<=24*1024*1024);
        active.setQuality(0);
        assert.equal(q.ready.size,predicted);
        active.setQuality(2);
        bytes=q.prepared
      }
      active.schedule(pos.x,pos.z);
      const jobs=active.jobs.filter(j=>j.kind==='b'&&(j.lod<2||q.ready.has(q.arrival.get(j.id))));
      const needed=jobs.length;
      q.plan(jobs,2);
      assert(!q.arrival);
      if(pos===start){
        assert.equal(q.ready.size,0);
        assert.equal(q.todo.size,needed-predicted);
        if(inFlight)assert.equal(q.busy,jobs.find(j=>j.id===inFlight.id))
      }
      while(jobs.length){
        const j=q.take(jobs);
        if(!j){await q.completion;continue}
        assert('packet'in j);
        const {packet,...copy}=j;
        active.build(j);direct.build(copy);
        check(active.active.get(j.id).node,direct.active.get(j.id).node);
        blocks++
      }
      assert.equal(q.ready.size,0);
      assert.equal(q.todo.size,0);
      assert.equal(new Set(sends).size,sends.length,'same lot built twice');
      if(pos===start)assert.equal(sends.length,needed);
      direct.clear();
      active.setQuality(1);
      assert(!active.active.size&&!active.jobs.length);
      active.setQuality(2)
    }
    assert((await q.prepareLake(w,true,start))?.bed);
    assert(!q.busy&&!q.arrival&&q.ready.size===0);
    assert((await q.prepareLake(w,false,start))?.waves);
    const waiting=q.completion;
    q.fallback();
    await waiting;
    assert(!q.worker&&!q.arrival&&!q.ready.size&&!q.busy);
    console.log({blocks,triangles:vertices/3,bytes})
  }finally{q.fallback()}
}

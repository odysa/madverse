import {nativeKernels} from './walk-bridge.js';
import {meshKernel,instanceKernel} from './mesh-kernel.js';
import {DataUtils} from 'three';
import {districtStream} from './shadow-proxy.js';

// Keep positions and repeating world-space UVs at full precision. Hinge,
// normal, tint and texture layer occupy three aligned half4 attributes.
export const vertexBuffers=[
  {arrayStride:44,attributes:[
    {shaderLocation:0,offset:0,format:'float32x3'},
    {shaderLocation:1,offset:12,format:'float32x2'},
    ...[0,1,2].map(i=>({shaderLocation:i+2,offset:20+8*i,format:'float16x4'}))
  ]},
  {arrayStride:80,stepMode:'instance',attributes:Array.from({length:5},(_,i)=>({
    shaderLocation:5+i,offset:i*16,format:'float32x4'
  }))}
];
const half=DataUtils.toHalfFloat;
const layer=(a,i)=>a.tile?.getX(i)??a.source?.getX(i)??a.region?.getX(i)??a.coat?.getW(i)??a.footprint?.getW(i)??a.actor?.getX(i)??a.who?.getX(i)??0;
// Off-screen cutouts keep only position, UV and the packed layer code.
// The eye pass may promote this to a full mesh later in the same encoder.
function packCutout(g){
  const a=g.attributes,p=a.position,u=a.uv;
  const data=new Float32Array(p.count*5),bits=new Uint16Array(data.buffer);
  for(let i=0,j=0;i<p.count;i++,j+=5){
    data[j]=p.getX(i);data[j+1]=p.getY(i);data[j+2]=p.getZ(i);
    bits[2*j+6]=half(u?.getX(i)??0);bits[2*j+7]=half(u?.getY(i)??0);
    bits[2*j+8]=half(layer(a,i))
  }
  return data
}
function pack(g){
  const a=g.attributes,p=a.position,n=a.normal,u=a.spot||a.uv,t=a.tint||a.color||a.coat||a.footprint;
  const wake=a.flow||a.trail||a.spray;
  const h=a.hinge||a.wallDelta||a.heightDelta||a.lever;
  const data=new Float32Array(p.count*11),bits=new Uint16Array(data.buffer);
  for(let i=0,j=0;i<p.count;i++,j+=11){
    data[j]=p.getX(i);data[j+1]=p.getY(i);data[j+2]=p.getZ(i);
    data[j+3]=u?.getX(i)??0;data[j+4]=u?.getY(i)??0;
    const k=2*j+10;
    bits[k]=half(n?.getX(i)??0);bits[k+1]=half(n?.getY(i)??1);bits[k+2]=half(n?.getZ(i)??0);
    bits[k+4]=half(t?.getX(i)??1);bits[k+5]=half(t?.getY(i)??1);bits[k+6]=half(t?.getZ(i)??1);
    bits[k+7]=half(layer(a,i));
    // Use spare half components. Keep the original byte so the clustered
    // window light and the visible pane share exactly the same schedule.
    if(a.enclosure){
      // Keep the integer portion gate separate. Beyond 2048 a half
      // cannot distinguish consecutive ingredient indices in one tray.
      const tile=a.tile.getX(i);
      bits[k+3]=half(a.enclosure.getX(i));
      bits[k+7]=half(tile%512);
      bits[k+11]=half(Math.floor(tile/512))
    }else if(a.opening){
      bits[k+3]=half(a.opening.array[4*i+2]);
      bits[k+11]=half(a.opening.array[4*i+3]*(a.opening.array[4*i+1]?1:-1))
    }
    if(a.signSide&&a.before&&a.after){
      // The line consists of pairs of coincident vertices. Keep its
      // view-space tangent at full precision, even at long cast ranges.
      const {before,after}=a,az=Math.max(.02,-before.getZ(i)),bz=Math.max(.02,-after.getZ(i));
      data[j+3]=after.getX(i)/bz-before.getX(i)/az;
      data[j+4]=after.getY(i)/bz-before.getY(i)/az;
      bits[k+3]=half(a.signSide.getX(i))
    }else if(wake){
      if(a.slot)bits[k+3]=half(a.slot.getX(i));
      bits[k+8]=half(wake.getX(i));bits[k+9]=half(wake.getY(i));
      bits[k+10]=half(wake.getZ(i));bits[k+11]=half(wake.getW(i))
    }else if(a.sampleAt){bits[k+8]=half(a.sampleAt.getX(i));bits[k+9]=half(a.sampleAt.getY(i))}
    else if((a.jointIds&&a.weights)||(a.skinIndex&&a.skinWeight)){
      // No new vertex stream for skinning. Joint IDs index up to 16 bones,
      // so two fit exactly in each half. Reuse vertex tint for weights.
      const ids=a.jointIds||a.skinIndex,w=a.weights||a.skinWeight;
      bits[k+4]=half(w.getX(i));bits[k+5]=half(w.getY(i));bits[k+6]=half(w.getZ(i));
      bits[k+8]=half(ids.getX(i)+16*ids.getY(i));bits[k+9]=half(ids.getZ(i)+16*ids.getW(i));
      bits[k+10]=half(w.getW(i));
      // Two spare half components each store a pair of five-bit weights
      // exactly. Preserve the original eight-bit fabric ID separately.
      const face=a.mimic;
      if(face){
        const pair=(x,y)=>half(Math.round(x*31)+32*Math.round(y*31));
        bits[k+3]=pair(face.getX(i),face.getY(i));
        bits[k+11]=pair(face.getZ(i),face.getW(i));
        if(a.region.getX(i)===0&&face.getW(i)>.5)bits[k+7]=half(128-Math.round(face.getW(i)*255))
      }
    }else if(a.axis?.itemSize===2){
      // Opal fixtures use the same position for all four corners.
      bits[k+8]=half(a.axis.getX(i));bits[k+9]=half(a.axis.getY(i))
    }else if(a.axis){
      // Split high door codes from the local pivot for half precision.
      const axis=a.axis.getX(i),tag=Math.round(axis/100)*100;
      bits[k+8]=half(axis-tag);bits[k+9]=half(tag)
    }else if(a.joint){bits[k+8]=half(a.joint.getX(i))}
    else if(a.spot){bits[k+8]=half(a.spot.getZ(i));bits[k+9]=half(a.spot.getW(i))}
    else if(h){
      bits[k+8]=half(h.getX(i));bits[k+9]=half(h.itemSize>1?h.getY(i):0);
      bits[k+10]=half(h.itemSize>2?h.getZ(i):0)
    }
  }
  return data
}
// Consume the result before calling another kernel on this thread.
export function packVertices(g,cut=false,wasm=nativeKernels('mesh')){
  return (wasm&&meshKernel(wasm,g.attributes,cut))||(cut?packCutout(g):pack(g))
}
export function packInstances(o,wasm=nativeKernels('instances')){
  const m=o.instanceMatrix,motion=o.geometry?.attributes?.motion,t=motion||o.instanceColor;
  const packed=wasm&&instanceKernel(wasm,o,t,motion?4:t?3:0);
  if(packed)return packed;
  const data=new Float32Array(o.count*20);
  for(let i=0,j=0;i<o.count;i++,j+=20){
    for(let k=0;k<16;k++)data[j+k]=m.array[i*16+k];
    data[j+16]=t?.getX(i)??1;data[j+17]=t?.getY(i)??1;data[j+18]=t?.getZ(i)??1;data[j+19]=motion?.getW(i)??1
  }
  return data
}
const revision=a=>a.isInterleavedBufferAttribute?a.data.version:a.version;
export class MeshCache{
  constructor(device){
    this.device=device;this.bytes=0;this.cache=new Map();this.clock=0;this.retire=[];this.recording=false;
    const identity=new Float32Array(20);
    for(const k of [0,5,10,15,16,17,18,19])identity[k]=1;
    this.turf=new Float32Array(4096*20);
    this.lawnBuffer=null;
    this.identity=this.upload(null,identity)
  }
  discard(buffer){
    if(this.recording)this.retire.push(buffer);
    else{this.bytes-=buffer.size;buffer.destroy()}
  }
  upload(buffer,data,usage=GPUBufferUsage.VERTEX,replace=false,capacity=0){
    const size=Math.ceil(data.byteLength/4)*4;
    if(!buffer||replace||buffer.size<size){
      if(buffer)this.discard(buffer);
      const allocation=Math.max(capacity,size);
      this.bytes+=allocation;
      buffer=this.device.createBuffer({size:allocation,usage:usage|GPUBufferUsage.COPY_DST})
    }
    if(size===data.byteLength)this.device.queue.writeBuffer(buffer,0,data);
    else{
      const padded=new Uint8Array(size);
      padded.set(new Uint8Array(data.buffer,data.byteOffset,data.byteLength));
      this.device.queue.writeBuffer(buffer,0,padded)
    }
    return buffer
  }
  entry(key){
    let r=this.cache.get(key);
    if(!r){
      const drop=()=>{
        if(r.users)return;
        if(r.shared&&--r.shared.users===0)r.shared.drop();
        for(const b of [r.vertex,r.index,r.instances,r.depth])if(b)this.discard(b);
        r.vertex=r.index=r.instances=r.depth=null;
        this.cache.delete(key);key.removeEventListener('dispose',drop)
      };
      this.cache.set(key,r={drop});key.addEventListener('dispose',drop)
    }
    r.frame=r.used;
    r.used=this.clock;
    return r
  }
  indices(g,r){
    if(g.index&&(r.ref!==g.index||r.rev!==g.index.version||r.filled<g.index.count)){
      // Live tree cells can grow into spare capacity without replacing
      // the index attribute. Its existing prefix never changes.
      const prefix=g.userData.treeCapacity;
      const a=prefix?g.index.array.subarray(0,g.index.count):g.index.array;
      r.filled=a.length;
      r.ref=g.index;r.rev=g.index.version;
      r.format=a.BYTES_PER_ELEMENT===4?'uint32':'uint16';
      r.index=this.upload(r.index,a.BYTES_PER_ELEMENT===1?new Uint16Array(a):a,GPUBufferUsage.INDEX,r.frame===this.clock,prefix?g.index.array.byteLength:0)
    }
  }
  mesh(g,depthOnly=false,cut=false){
    const r=this.entry(g),stream=districtStream(g,depthOnly,cut);
    if(stream){
      // Mixed ivy and opaque partitions share the full layout. Avoid
      // alternating between two lean layouts within one shadow encoder.
      const shared=this.mesh(stream,depthOnly&&!cut,cut);
      if(!r.shared){r.shared=shared;shared.users=(shared.users||0)+1}
      this.indices(g,r);
      return {vertex:shared.vertex,depth:shared.depth,index:r.index,format:r.format}
    }
    const positions=g.attributes.position,reserve=(g.userData.treeCapacity||0)*4;
    const lean=depthOnly&&!r.vertex&&!positions.isInterleavedBufferAttribute&&
      positions.itemSize===3&&positions.array instanceof Float32Array;
    if(r.checked===this.clock&&(r.vertex||lean&&r.cut===cut))return r;
    r.checked=this.clock;
    // A resident fine tile receives a height target when leaving its
    // ring. It was not part of the original attribute revision list.
    let dirty=r.vertex?r.heightDelta!==g.attributes.heightDelta:!lean||!r.depth||r.cut!==cut;
    if(!dirty&&r.shared&&r.vertex&&Object.keys(g.attributes).length!==r.attrs.length)dirty=true;
    if(!dirty)for(const a of r.attrs)if(g.attributes[a.key]!==a.ref||revision(a.ref)!==a.rev){dirty=true;break}
    if(lean){
      if(dirty){
        if(r.depth&&cut!==r.cut){this.retire.push(r.depth);r.depth=null}
        const data=cut?packVertices(g,true):reserve?positions.array.subarray(0,positions.count*3):positions.array;
        r.depth=this.upload(r.depth,data,GPUBufferUsage.VERTEX,r.frame===this.clock,reserve*(cut?20:12));
        r.cut=cut;
        r.attrs=Object.entries(cut?g.attributes:{position:positions}).map(([key,ref])=>({key,ref,rev:revision(ref)}))
      }
    }else if(dirty){
      if(r.depth){
        // A caster can enter the eye pass later in this same encoder.
        this.retire.push(r.depth);r.depth=null
      }
      r.attrs=Object.entries(g.attributes).map(([key,ref])=>({key,ref,rev:revision(ref)}));
      r.heightDelta=g.attributes.heightDelta;
      r.vertex=this.upload(r.vertex,packVertices(g),GPUBufferUsage.VERTEX,r.frame===this.clock,reserve*44)
    }
    this.indices(g,r);
    return r
  }
  instance(o){
    if(!o.isInstancedMesh)return this.identity;
    const r=this.entry(o),m=o.instanceMatrix,motion=o.geometry?.attributes?.motion,t=motion||o.instanceColor;
    if(r.matrix!==m||r.mv!==m.version||r.tint!==t||r.tv!==t?.version||o.count>r.count){
      const data=packInstances(o);
      const usage=GPUBufferUsage.VERTEX|(this.computeLawn&&o.name==='Lawn'?GPUBufferUsage.STORAGE:0);
      r.instances=this.upload(r.instances,data,usage,r.frame===this.clock);
      r.mv=m.version;r.matrix=m;r.tint=t;r.tv=t?.version;r.count=o.count
    }
    return r.instances
  }
  flush(){
    for(const b of this.retire){this.bytes-=b.size;b.destroy()}
    this.retire.length=0;
    this.recording=false
  }
  uploadLawn(){
    if(this.turfUsed)this.device.queue.writeBuffer(this.lawnBuffer,0,this.turf,0,this.turfUsed)
  }
  begin(recording=false){
    this.turfUsed=0;
    const pressure=this.bytes>144*1024*1024;
    if(++this.clock%30===0||pressure){
      // Streamed cells have dispose events. Also evict long-hidden LODs.
      for(const r of this.cache.values())if(this.clock-r.used>(pressure?8:180))r.drop()
    }
    this.recording=recording
  }
  destroy(){
    for(const r of this.cache.values())r.drop();
    this.flush();
    this.lawnBuffer?.destroy();this.identity.destroy()
  }
}

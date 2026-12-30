import * as T from 'three';
import {asset,inflate,imageFromBlob} from './game-assets.js';

export const packedVisitors='world/visitors-v1.gz';

// Adjacent triangles generally reuse nearby vertices. The hosted copy
// stores separate low/high byte differences so gzip can compress the
// long runs of equal high bytes. Restore each index in the original
// buffer before exposing it to Three. Vertex data passes through as-is.
function restoreIndices(index){
  const {array}=index,n=array.length;
  const deltas=new Uint8Array(array.buffer,array.byteOffset,n*2).slice();
  let lo=0,hi=0;
  for(let i=0;i<n;i++){
    lo=(lo+deltas[i])&255;
    hi=(hi+deltas[n+i])&255;
    array[i]=lo|(hi<<8)
  }
}

// Aligned streams are kept in one immutable array buffer. Per-visitor
// pose palettes live on the actor. This prevents a tessellated head or
// jacket from being duplicated for every instance of the same model.
export function decodeVisitors(bytes,packed=false){
  const view=new DataView(bytes);
  let header=view.getUint32(0,true);
  if(packed){
    if(!(header&0x80000000))throw Error('Unexpected visitor encoding');
    header&=0x7fffffff;
    view.setUint32(0,header,true)
  }
  const list=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,header)));
  const models=new Map();
  let offset=4+header;
  const stream=(type,n,size,normalized=false)=>{
    const array=new type(bytes,offset,n*size);
    offset=(offset+array.byteLength+3)&~3;
    const attr=new T.BufferAttribute(array,size,normalized);
    if(packed&&type===Uint16Array)restoreIndices(attr);
    return attr
  };
  for(const {id,joints,vertices:n,indices,opacity} of list){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',stream(Float32Array,n,3));
    geometry.setAttribute('normal',stream(Int8Array,n,3,true));
    geometry.setAttribute('uv',stream(Float32Array,n,2));
    geometry.setAttribute('region',stream(Uint8Array,n,1));
    geometry.setAttribute('jointIds',stream(Uint8Array,n,4));
    geometry.setAttribute('weights',stream(Uint8Array,n,4,true));
    geometry.setAttribute('mimic',stream(Uint8Array,n,4,true));
    geometry.setIndex(stream(Uint16Array,indices,1));
    geometry.boundingSphere=new T.Sphere(new T.Vector3(0,.94,0),1.43);
    geometry.name='Campus visitor '+id;
    models.set(id,{id,geometry,joints,opacity})
  }
  // Far and near refer to exactly the same vertices, UV seams and joint
  // influences. Upload only a second element buffer for the distant mesh.
  for(const {id,farIndices} of list)if(farIndices){
    const model=models.get(id),{geometry}=model;
    const distant=new T.BufferGeometry();
    for(const [name,attr] of Object.entries(geometry.attributes))distant.setAttribute(name,attr);
    distant.setIndex(stream(Uint16Array,farIndices,1));
    distant.boundingSphere=geometry.boundingSphere;
    distant.name=geometry.name+' distant';
    model.distant=distant
  }
  if(offset!==bytes.byteLength)throw new Error('Unexpected character library length');
  return models
}

function paint(image,compact){
  const map=new T.Texture(image);
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.anisotropy=compact?1:2;
  map.needsUpdate=true;
  return map
}
// Each WebP atlas is shared by all matching visitors. In UV coordinates
// the upper two thirds hold the body. The bottom row contains head and
// opacity, in that order. Detail maps include a corresponding roughness.
function textureIndex(text){
  const index=JSON.parse(text),keys=new Set();
  for(const [key,size] of index){
    if(keys.has(key)||!Number.isSafeInteger(size)||size<12)throw Error('Invalid visitor texture index');
    keys.add(key)
  }
  return index
}
export function visitorTextures(buffer){
  const length=new DataView(buffer).getUint32(0,true);
  const index=textureIndex(new TextDecoder().decode(new Uint8Array(buffer,4,length)));
  const files=new Map();
  let start=4+length;
  for(const [key,size] of index){
    const data=new Uint8Array(buffer,start,size);
    files.set(key,new Blob([data],{type:'image/webp'}));
    start+=size
  }
  if(start!==buffer.byteLength)throw Error('Unexpected visitor texture length');
  return files
}

// Hand each WebP to the decoder as soon as its last byte arrives. A
// network chunk can straddle the header or contain several whole images.
async function* textureBlobs(response,reader){
  if(!reader){
    yield* visitorTextures(await response.arrayBuffer());
    return
  }
  let chunk;
  async function available(){
    while(!chunk?.length){
      const {done,value}=await reader.read();
      if(done)return false;
      chunk=value
    }
    return true
  }
  async function take(size,type){
    const parts=[];
    while(size){
      if(!await available())throw Error('Incomplete visitor texture pack');
      const part=chunk.subarray(0,size);
      parts.push(part);
      chunk=chunk.subarray(part.length);
      size-=part.length
    }
    return new Blob(parts,{type})
  }
  try{
    const header=await take(4);
    const length=new DataView(await header.arrayBuffer()).getUint32(0,true);
    const index=await take(length);
    for(const [key,size] of textureIndex(await index.text()))yield [key,await take(size,'image/webp')];
    if(await available())throw Error('Unexpected visitor texture length')
  }finally{
    reader.cancel().catch(()=>{});
    reader.releaseLock()
  }
}
// A partial transfer can still have HTTP status 200. Decode each stream
// inside its own retry boundary. Keep a successfully loaded rig or set of
// images while the other download recovers.
async function maps(response){
  const images=new Map(),pending=[];
  const reader=response.body?.getReader?.();
  let failure;
  for await(const [id,blob] of textureBlobs(response,reader)){
    if(failure)throw failure;
    // Wake a blocked read on decode failure. A stalled tail must not
    // prevent a fresh request for this pack.
    pending.push(imageFromBlob(blob).then(image=>{
      if(!failure)images.set(id,image)
    },error=>{
      failure=error||Error('Invalid visitor image');
      reader?.cancel().catch(()=>{})
    }))
  }
  await Promise.all(pending);
  if(failure)throw failure;
  return images
}

async function loadModels(revision,retry){
  if(!globalThis.MENDOTA_FILES&&globalThis.MENDOTA_ASSETS?.[packedVisitors]){
    try{return await asset(packedVisitors+revision,async r=>decodeVisitors(await inflate(r),true),retry)}
    catch{/* The previous host may still serve just the original mesh. */}
  }
  return asset('world/visitors.gz'+revision,async r=>decodeVisitors(await inflate(r)),retry)
}
export async function loadVisitors(compact=false,retry=false){
  // Change both hosted cache keys together when garment masks or UVs change.
  const revision='?v=fall2';
  const path=(compact?'art/compact/':'art/')+'visitors.bin';
  const [models,files]=await Promise.all([
    loadModels(revision,retry),
    asset(path+revision,maps,retry)
  ]);
  for(const [id,actor] of models){
    const color=files.get(id),surface=files.get(id+'-surface');
    if(!color||!surface){
      // Across a deploy, either valid response may have an old roster.
      if(!retry&&!globalThis.MENDOTA_FILES&&globalThis.MENDOTA_ASSETS?.[path])
        return loadVisitors(compact,true);
      throw Error('Missing textures for '+id)
    }
    actor.map=paint(color,compact);
    actor.detail=paint(surface,compact)
  }
  return models
}

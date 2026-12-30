// Recover only the damaged visitor stream, even after an HTTP 200.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {visitorPack} from '../scripts/visitor-packs.mjs';
import {visitorAsset} from '../scripts/startup-assets.mjs';
import {decodeVisitors,loadVisitors,packedVisitors} from '../src/visitor-library.js';

const rig=readFileSync(new URL('../public/world/visitors.gz',import.meta.url));
const raw=gunzipSync(rig);
const alternate=visitorAsset();
const restored=Uint8Array.from(gunzipSync(alternate));
assert.throws(()=>decodeVisitors(restored.buffer));
decodeVisitors(restored.buffer,true);
assert.ok(Buffer.from(restored).equals(raw));
assert.ok(alternate.length<rig.length);
console.log('All near and far visitor streams match,',rig.length,'to',alternate.length,'bytes');
const real=globalThis.fetch;
const Image=globalThis.Image;
const rigPath='world/visitors.gz';
let rejectImage=false,started=0;
class Picture{
  async decode(){
    started++;
    if(rejectImage){rejectImage=false;throw Error('WebP decode failed')}
    const image=await real(this.src);
    const b=Buffer.from(await image.arrayBuffer());
    assert.equal(b.toString('ascii',8,12),'WEBP');
    this.width=b.length;
    this.bytes=b
  }
}
// Hold back the tail until the reader asks for it. The four-byte prefix,
// JSON and second WebP all cross chunk boundaries.
function partial(art,progress,stall=false){
  const end=4+art.readUInt32LE(0);
  const first=end+JSON.parse(art.toString('utf8',4,end))[0][1];
  const cuts=[0,2,12,first+7,art.length],before=started;
  let i=0;
  return new Response(new ReadableStream({
    pull(stream){
      if(stall&&i===3)return;
      if(i===3)progress.push(started-before);
      stream.enqueue(art.subarray(cuts[i],cuts[i+1]));
      i++;
      if(i===4)stream.close()
    },
    cancel(){if(stall)progress.push('cancelled')}
  },{highWaterMark:0}))
}
try{
  globalThis.Image=Picture;
  for(const missing of [false,true]){
    const art=visitorPack(true),seen=[];
    globalThis.MENDOTA_ASSETS={[packedVisitors]:'test'};
    globalThis.fetch=async url=>{
      const path=url.split('?')[0].slice(2);
      seen.push(path);
      if(path===packedVisitors)return missing?new Response('',{status:404}):new Response(alternate);
      if(path===rigPath)return new Response(rig);
      assert.equal(path,'art/compact/visitors.bin');
      return new Response(art)
    };
    const actors=await loadVisitors(true);
    assert.equal(actors.size,13);
    assert.deepEqual(seen.filter(k=>k!==packedVisitors),missing?['art/compact/visitors.bin',rigPath]:['art/compact/visitors.bin']);
    delete globalThis.MENDOTA_ASSETS
  }
  // Both responses can be well formed but belong to different releases.
  // Change an ID without changing the size or bytes of any image.
  const path='art/compact/visitors.bin',art=visitorPack(true),stale=Buffer.from(art);
  const id=JSON.parse(art.toString('utf8',4,4+art.readUInt32LE(0)))[0][0];
  stale.write('x',art.indexOf(id,4));
  globalThis.MENDOTA_ASSETS={[packedVisitors]:'rig',[path]:'maps'};
  for(const permanent of [false,true]){
    const calls=[];
    globalThis.fetch=async(url,{cache})=>{
      calls.push(cache);
      if(url.startsWith('./'+packedVisitors))return new Response(alternate);
      assert(url.startsWith('./'+path));
      return new Response(permanent||cache==='force-cache'?stale:art)
    };
    if(permanent)await assert.rejects(loadVisitors(true),/Missing textures/);
    else assert.equal((await loadVisitors(true)).size,13);
    assert.deepEqual(calls,['force-cache','force-cache','reload','reload'])
  }
  delete globalThis.MENDOTA_ASSETS;
  for(const [compact,damaged] of [[false,'gzip'],[true,'mesh'],[false,'index'],[true,'decode'],[true,'legacy'],[false,'offline']]){
    const artPath='art/'+(compact?'compact/':'')+'visitors.bin';
    const art=visitorPack(compact);
    const offline=damaged==='offline';
    const badRig=damaged==='gzip'||damaged==='mesh';
    const urls=[],counts=[0,0],keys=new Set(),progress=[];
    const local={
      [rigPath]:'data:application/octet-stream,local-models',
      [artPath]:'data:application/octet-stream,local-maps'
    };
    if(offline)globalThis.MENDOTA_FILES=local;
    rejectImage=damaged==='decode';
    globalThis.fetch=async (url,options)=>{
      const path=offline?Object.keys(local).find(key=>local[key]===url):url.split('?')[0].slice(2);
      if(!offline)keys.add(new URL(url,'https://example.org/game/').searchParams.get('v'));
      assert(path===rigPath||path===artPath,url);
      urls.push(url);
      const i=path===rigPath?0:1;
      const attempt=counts[i]++;
      if(attempt)assert.equal(options.cache,'reload');
      if(!attempt){
        if(!i&&damaged==='gzip')return new Response(rig.subarray(0,1024));
        if(!i&&damaged==='mesh')return new Response(raw.subarray(0,raw.length-8));
        if(i&&damaged==='decode')return partial(art,progress,true);
        if(i&&damaged==='index')return new Response(art.subarray(0,art.length-9))
      }
      if(!i)return new Response(damaged==='mesh'?raw:rig);
      if(damaged==='legacy')return {ok:true,arrayBuffer:()=>art.buffer.slice(art.byteOffset,art.byteOffset+art.length)};
      return partial(art,progress)
    };
    const people=await loadVisitors(compact);
    assert.equal(people.size,13);
    for(const person of people.values()){
      assert(person.map.image.width>1024&&person.detail.image.width>1024);
      assert.equal(person.map.anisotropy,compact?1:2);
      for(const [texture,suffix] of [[person.map,''],[person.detail,'-surface']]){
        const path='../art-source/'+(compact?'compact/':'')+'visitors/'+person.id+suffix+'.webp';
        assert(texture.image.bytes.equals(readFileSync(new URL(path,import.meta.url))),path)
      }
    }
    assert.deepEqual(counts,[badRig?2:1,damaged==='index'||damaged==='decode'?2:1]);
    if(damaged==='decode')assert.equal(progress[0],'cancelled');
    if(damaged!=='legacy')assert.equal(progress.at(-1),1,'First WebP should start decoding before the tail is read');
    if(offline)assert.deepEqual(urls,Object.values(local));
    else{
      assert.equal(keys.size,1);
      assert([...keys][0],'Both streams need a shared release key')
    }
  }
}finally{
  globalThis.fetch=real;
  if(Image)globalThis.Image=Image;
  else delete globalThis.Image;
  delete globalThis.MENDOTA_FILES;
  delete globalThis.MENDOTA_ASSETS
}
console.log('Visitor rig and texture downloads recovered separately, offline paths unchanged');

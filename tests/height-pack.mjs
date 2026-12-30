// The optimized download is optional. Both representations must restore
// every original sample, including negative heights and signed overflow.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {heightAsset} from '../scripts/startup-assets.mjs';
import {packHeight,unpackHeight} from '../src/height-pack.js';
import {readCampus} from '../src/geo.js';

const read=name=>readFileSync(new URL('../public/world/'+name+'.gz',import.meta.url));
const sample=Int16Array.of(-32768,32767,-128,-127,0,127,128,32767,-32768,128,127,1,0,-128);
const packed=packHeight(sample,7).slice().buffer;
assert.deepEqual(unpackHeight(packed),{cols:7,words:sample});
assert.throws(()=>unpackHeight(packed.slice(0,-1)));
assert.throws(()=>unpackHeight(new Uint8Array(32).buffer));
assert.throws(()=>packHeight(sample,6));

const grid=read('height'),smaller=heightAsset(),original=gunzipSync(grid);
const restored=unpackHeight(Uint8Array.from(gunzipSync(smaller)).buffer);
assert(Buffer.from(restored.words.buffer).equals(original));
assert(smaller.length<grid.length);
console.log('All',restored.words.length,'terrain samples match,',grid.length,'to',smaller.length,'bytes');

const fetch=globalThis.fetch;
try{
  globalThis.MENDOTA_ASSETS={'world/height-v1.gz':'test'};
  let reference;
  for(const broken of [false,true]){
    const requests=[];
    globalThis.fetch=async path=>{
      const name=path.split('/').pop().split('.')[0];
      requests.push(name);
      if(name==='height-v1')return broken?new Response('Gone',{status:404}):new Response(smaller);
      return new Response(read(name))
    };
    const campus=await readCampus();
    assert.equal(requests.filter(x=>x==='height').length,Number(broken));
    assert.equal(requests.filter(x=>x==='campus').length,1);
    assert.equal(requests.filter(x=>x==='backdrop').length,1);
    if(!broken)reference=campus.elevation;
    else assert.deepEqual(campus.elevation,reference)
  }
  const requests=[];
  globalThis.fetch=async path=>{
    const name=path.split('/').pop().split('.')[0];
    requests.push(name);
    if(name==='campus')return new Response('Gone',{status:404});
    return new Response(name==='height-v1'?smaller:read(name))
  };
  await assert.rejects(readCampus(),/campus.gz \(404\)/);
  assert.deepEqual(requests.sort(),['backdrop','campus','height-v1'])
}finally{
  delete globalThis.MENDOTA_ASSETS;
  globalThis.fetch=fetch
}

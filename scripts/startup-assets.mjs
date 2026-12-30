import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {decodeVisitors,packedVisitors} from '../src/visitor-library.js';
import {sheets} from '../src/atlas-pixels.js';
import {packedHeight,packHeight} from '../src/height-pack.js';

const read=path=>readFileSync(new URL('../public/'+path,import.meta.url));
export function heightAsset(){
  const {bounds:[x,z,X,Z]}=JSON.parse(gunzipSync(read('world/campus.gz')));
  const raw=gunzipSync(read('world/height.gz')),cols=(X-x)/2+1;
  if(raw.length!==cols*((Z-z)/2+1)*2)throw Error('Height grid and survey extents differ');
  const words=new Int16Array(raw.buffer,raw.byteOffset,raw.length/2);
  return gzipSync(packHeight(words,cols))
}

export function visitorAsset(){
  const raw=gunzipSync(read('world/visitors.gz'));
  const bytes=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
  for(const model of decodeVisitors(bytes).values()){
    for(const mesh of [model.geometry,model.distant]){
      if(!mesh)continue;
      const {array,count:n}=mesh.index;
      const indices=array.slice(),out=new Uint8Array(bytes,array.byteOffset,n*2);
      let prev=0;
      for(let i=0;i<n;i++){
        const next=indices[i];
        out[i]=next-prev;
        out[i+n]=(next>>8)-(prev>>8);
        prev=next
      }
    }
  }
  const view=new DataView(bytes);
  view.setUint32(0,view.getUint32(0,true)|0x80000000,true);
  return gzipSync(new Uint8Array(bytes))
}

// Keep the originals available to older tabs and offline copies.
export function startupAssets(){
  return {
    name:'campus-startup',
    apply:'build',
    generateBundle(){
      this.emitFile({type:'asset',fileName:packedHeight,source:heightAsset()});
      this.emitFile({type:'asset',fileName:packedVisitors,source:visitorAsset()})
    },
    transformIndexHtml(html,{bundle}){
      // Version each startup file independently. The title and entry
      // module share the keys without another network round trip.
      const versions={};
      function stamp(path){
        const data=bundle[path]?.source??read(path);
        versions[path]=createHash('sha256').update(data).digest('hex').slice(0,16)
      }
      for(const name of ['campus','height','backdrop','light','afternoon','visitors'])
        stamp('world/'+name+'.gz');
      stamp(packedHeight);stamp(packedVisitors);
      stamp('art/woodland.gz');
      for(const folder of ['art/','art/compact/']){
        stamp(folder+'visitors.bin');
        for(const name of [...sheets,'daylight','afternoon','treeline','treeline-late','woods','woodland'])
          stamp(folder+name+'.webp')
      }
      return [{tag:'script',injectTo:'head',children:'globalThis.MENDOTA_ASSETS='+JSON.stringify(versions)}]
    }
  }
}

import assert from 'node:assert/strict';
import {atlasAlpha,atlasKernel,atlasTiles} from '../src/atlas-kernel.js';
const scalar=atlasKernel('scalar');
assert.notEqual(scalar,atlasKernel());
for(const kernel of [atlasKernel(),scalar]){
  assert(kernel);
  const src=new Uint8ClampedArray(256*256*4+12);
  for(let i=0;i<src.length;i+=4){
    const c=i>>2&255;
    src.set([c,255-c,c*13&255,i>>10&255],i)
  }
  const ref=src.slice();
  atlasAlpha(ref,null);
  let pages=0;
  for(const api of [kernel,{page:kernel.page,api:{atlas_alpha(n){
    if(++pages>1)throw Error('second page failed');
    kernel.api.atlas_alpha(n)
  }}}]){
    const actual=src.slice();
    atlasAlpha(actual,api);
    assert.deepEqual(actual,ref)
  }
  assert.equal(pages,2);
  console.log('Exact alpha for 65,536 byte pairs, a short tail and mid-layer fallback');

  for(const [size,cols,base,count,color,woodland] of [[256,4,0,16,true,true],[512,4,0,16,true,true],[256,4,32,20,true],[512,4,52,20,true],[256,2,72,4,true],[1024,4,0,8,false]]){
    const bytes=4*size*size,src=new Uint8ClampedArray(bytes*count),line=size*4;
    for(let i=0;i<src.length;i++)src[i]=(i*137+(i>>7)+(i>>17))&255;
    const ref=new Uint8Array((base+count)*bytes).fill(111),out=ref.slice();
    for(let j=0;j<count;j++){
      const layer=base+j,first=layer*bytes;
      let start=(woodland?cols*Math.floor(j/cols):count-cols*(1+Math.floor(j/cols)))*bytes+j%cols*line;
      for(let y=0;y<size;y++,start+=cols*line)ref.set(src.subarray(start,start+line),first+y*line);
      if(woodland?j%2===0:color&&(layer>=48||layer>=32&&layer<=35||layer>=40&&layer<=43))
        atlasAlpha(new Uint8ClampedArray(ref.buffer,first,bytes),null)
    }
    assert(atlasTiles(src,out,size,cols,base,count,color,kernel,woodland));
    assert(Buffer.from(out.buffer).equals(Buffer.from(ref.buffer)));
    let calls=0;
    const broken={page:kernel.page,api:{atlas_tiles(...args){
      if(++calls===2)throw Error('stop');
      return kernel.api.atlas_tiles(...args)
    }}};
    assert.equal(atlasTiles(src,out,size,cols,base,count,color,broken,woodland),false);
    assert.equal(calls,2)
  }
  console.log('Exact atlas layer order, flipped rows, alpha and margins at all three sizes');
}

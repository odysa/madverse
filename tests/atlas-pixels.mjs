import assert from 'node:assert/strict';
import {packSheets} from '../src/atlas-pixels.js';
// Set every color and alpha pair in one tile, with a different channel
// pattern per tile. Canvas readback has already flipped the full sheet.
const side=256,width=side*2,height=side*2,data=new Uint8ClampedArray(width*height*4);
const ctx={clearRect(){},setTransform(){},drawImage(){},getImageData:()=>({data})};
const atlas=packSheets(side,{getContext:()=>ctx},'colors');
data.fill(255);
atlas.copy({width,height},5);
for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const k=4*(y*width+x);
  data[k]=x&255;
  data[k+1]=255-(x&255);
  data[k+2]=(13*x+97*(x>>8)+37*(y>>8))&255;
  data[k+3]=y&255
}
atlas.copy({width,height},5);
for(let layer=0;layer<4;layer++)for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const k=4*((y+(1-(layer>>1))*side)*width+x+(layer%2)*side);
  const dest=4*((layer+72)*side*side+y*side+x),alpha=data[k+3];
  for(let c=0;c<3;c++)assert.equal(atlas.data.pixels[dest+c],Math.round(data[k+c]*alpha/255));
  assert.equal(atlas.data.pixels[dest+3],alpha)
}
console.log('Verified exact alpha rounding for every byte pair, all four perennial layers and repeated sheet copy.');

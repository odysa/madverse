import {atlasKernel,atlasAlpha,atlasTiles} from './atlas-kernel.js';
// Convert each source sheet to contiguous, vertically flipped array
// layers. Single-source for OffscreenCanvas and the main-thread fallback.
// Each full sheet is read once. Process each in turn to keep memory bounded.
export const sheets=['materials','objects','plants','natural','canopy','perennials','relief','close-maps','close'];
const layout=[[0,16],[16,8],[24,8],[32,20],[52,20],[72,4],[0,16],[16,8],[0,8]];
// Distant views through indoor windows only use the colour layers.
// Keep the original indices in both stages, including on fallback.
export function sheetIds(part){
  const ids=sheets.map((_,i)=>i);
  if(part==='withoutClose')return ids.slice(0,8);
  if(part==='close')return [8];
  return part==='colors'?ids.slice(0,6):part==='details'?ids.slice(6):ids
}
export function packSheets(side,canvas,part,wasm=true){
  const kernel=wasm?atlasKernel(wasm):null;
  const data={};
  if(part!=='details'&&part!=='close')data.pixels=new Uint8Array(76*side*side*4);
  if(part!=='colors'&&part!=='close')data.relief=new Uint8Array(24*side*side*4);
  if(part!=='colors'&&part!=='withoutClose')data.close=new Uint8Array(8*side*side*16);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('Texture conversion unavailable');
  function copy(image,index){
    const [base,count]=layout[index];
    const size=index===8?2*side:side,cols=index===5?2:4;
    const width=cols*size,height=count/cols*size;
    if(width!==image.width||height!==image.height)throw Error('Unexpected sheet dimensions for '+sheets[index]);
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width;canvas.height=height
    }else ctx.clearRect(0,0,width,height);
    ctx.setTransform(1,0,0,-1,0,height);
    ctx.drawImage(image,0,0);
    const src=ctx.getImageData(0,0,width,height).data;
    const target=index===8?data.close:index<6?data.pixels:data.relief;
    if(atlasTiles(src,target,size,cols,base,count,index<6,kernel))return;
    const line=size*4;
    for(let j=0;j<count;j++){
      const layer=base+j;
      let read=((height-size*(1+Math.floor(j/cols)))*width+j%cols*size)*4;
      const first=layer*size*line;
      for(let row=0;row<size;row++){
        target.set(src.subarray(read,read+line),first+row*line);
        read+=width*4
      }
      // Preserve fall color where mip footprints span leaf and sky.
      if(index<6&&(layer>=48||layer>=32&&layer<=35||layer>=40&&layer<=43)){
        atlasAlpha(new Uint8ClampedArray(target.buffer,first,size*line),kernel)
      }
    }
  }
  return {copy,data}
}

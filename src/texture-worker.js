import {packSheets,sheetIds,sheets} from './atlas-pixels.js';
import {shootPixels} from './tree-field.js';
import {tissuePixels} from './leaf-optics.js';

// Start decoding the first WebP while slower ones are still in flight.
// Limit the number of simultaneously decoded 2K/4K images on small GPUs.
let atlas,limit,count,side,leaves=0,decoding=0,completed=0;
const queue=[];
async function work(){
  if(!queue.length||decoding>=limit)return;
  decoding++;
  const {index,blob}=queue.shift();
  try{
    const image=await createImageBitmap(blob);
    try{atlas.copy(image,index)}finally{image.close()}
    // All 13 leaf specimens live on the natural and canopy sheets.
    // Prepare both optical maps while later sheets are still in flight.
    // Indoor links defer this work until their first exit.
    if(side&&(sheets[index]==='natural'||sheets[index]==='canopy')&&++leaves===2){
      const {data}=atlas;
      data.shoots=shootPixels(data.pixels,side);
      data.tissue=tissuePixels(data.pixels,side)
    }
    if(++completed===count){
      self.postMessage(atlas.data,Object.values(atlas.data).map(v=>v.buffer))
    }
  }catch(error){self.postMessage({error:error.message})}
  finally{decoding--;work()}
}
self.onmessage=({data})=>{
  if(data.side){
    count=sheetIds(data.part).length;
    if(data.part==='all')side=data.side;
    atlas=packSheets(data.side,new OffscreenCanvas(1,1),data.part);
    limit=data.limit;return
  }
  queue.push(data);work()
}

// Convert each source sheet to contiguous, vertically flipped array
// layers. Single-source for OffscreenCanvas and the main-thread fallback.
// Each full sheet is read once. Process each in turn to keep memory bounded.
export const sheets=['materials','objects','plants','natural','canopy','perennials','relief','close-maps','close'];
const layout=[[0,16],[16,8],[24,8],[32,20],[52,20],[72,4],[0,16],[16,8],[0,8]];
// Distant views through indoor windows only use the colour layers.
// Keep the original indices in both stages, including on fallback.
export function sheetIds(part){
  const ids=sheets.map((_,i)=>i);
  return part==='colors'?ids.slice(0,6):part==='details'?ids.slice(6):ids
}
export function packSheets(side,canvas,part){
  const data={};
  if(part!=='details')data.pixels=new Uint8Array(76*side*side*4);
  if(part!=='colors'){
    data.relief=new Uint8Array(24*side*side*4);
    data.close=new Uint8Array(8*side*side*16)
  }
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
    const line=size*4;
    for(let j=0;j<count;j++){
      const layer=base+j;
      let read=((height-size*(1+Math.floor(j/cols)))*width+j%cols*size)*4;
      const first=layer*size*line;
      // Preserve fall color where mip footprints span leaf and sky.
      if(index<6&&(layer>=48||layer>=32&&layer<=35||layer>=40&&layer<=43)){
        copyCutout(src,target,read,first,size,width*4);
        continue
      }
      for(let row=0;row<size;row++){
        target.set(src.subarray(read,read+line),first+row*line);
        read+=width*4
      }
    }
  }
  return {copy,data}
}

// Combine copying and alpha premultiplication in one pass. The integer
// expression gives exact round(channel * alpha / 255) for every byte pair.
function copyCutout(src,target,read,dest,size,stride){
  for(let row=0;row<size;row++){
    const end=read+size*4;
    for(let k=read;k<end;k+=4){
      const a=src[k+3];
      target[dest++]=((src[k]*a+128)*257)>>>16;
      target[dest++]=((src[k+1]*a+128)*257)>>>16;
      target[dest++]=((src[k+2]*a+128)*257)>>>16;
      target[dest++]=a
    }
    read+=stride
  }
}

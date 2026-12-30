// public/world/height.gz already stores signed 16-bit row differences.
// The hosted pack also predicts each difference from the previous row.
// Small residuals fit in one byte. An escape points at the next signed
// 16-bit residual after the byte plane. No height is quantized again.
export const packedHeight='world/height-v1.gz';
const magic=0x4d564831; // MVH1
export function packHeight(words,cols){
  const count=words.length;
  if(!cols||!count||count%cols)throw Error('Invalid survey dimensions');
  const bytes=new Uint8Array(12+count*3),head=new DataView(bytes.buffer);
  head.setUint32(0,magic);
  head.setUint32(4,cols,true);
  head.setUint32(8,count,true);
  let end=12+count;
  for(let i=0;i<count;i++){
    const d=words[i]-(i<cols?0:words[i-cols]);
    if(d>=-127&&d<=127)bytes[12+i]=d;
    else{
      bytes[12+i]=128;
      head.setInt16(end,d,true);
      end+=2
    }
  }
  return bytes.subarray(0,end)
}

export function unpackHeight(buffer){
  const head=new DataView(buffer),cols=head.getUint32(4,true),count=head.getUint32(8,true);
  if(head.getUint32(0)!==magic||!cols||!count||count%cols||count>buffer.byteLength-12)
    throw Error('Invalid packed height field');
  const codes=new Int8Array(buffer,12,count),words=new Int16Array(count);
  let end=12+count;
  for(let i=0;i<count;i++){
    let d=codes[i];
    if(d===-128){
      d=head.getInt16(end,true);
      end+=2
    }
    words[i]=d+(i<cols?0:words[i-cols])
  }
  if(end!==buffer.byteLength)throw Error('Unexpected height data');
  return {words,cols}
}

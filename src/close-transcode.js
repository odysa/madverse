// Classic worker. The Basis Universal wrapper is prepended by close-ktx.js.
self.onmessage=async({data:{source,wasm,codec}})=>{
  const basis=await BASIS({wasmBinary:wasm});
  basis.initializeBasis();
  const file=new basis.KTX2File(new Uint8Array(source));
  try{
    if(!file.isValid()||file.getWidth()!==1024||file.getHeight()!==1024||
       file.getLayers()!==8||file.getLevels()!==11||file.getFaces()!==1||
       !file.getHasAlpha()||!file.startTranscoding())throw Error('Unexpected close texture array');
    const levels=[];
    for(let mip=0;mip<11;mip++){
      const bytes=Math.max(1,256>>mip)**2*16;
      const data=new Uint8Array(bytes*8);
      for(let layer=0;layer<8;layer++){
        const target=data.subarray(layer*bytes,(layer+1)*bytes);
        if(file.getImageTranscodedSizeInBytes(mip,layer,0,codec)!==bytes||
           !file.transcodeImage(target,mip,layer,0,codec,0,-1,-1))throw Error('Invalid Basis mip')
      }
      levels.push(data)
    }
    self.postMessage({levels},levels.map(level=>level.buffer))
  }finally{file.close();file.delete()}
};
self.onunhandledrejection=e=>self.postMessage({error:String(e.reason)});

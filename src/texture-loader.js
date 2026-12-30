import {sheets,sheetIds,packSheets} from './atlas-pixels.js';
import {openModule} from './module-worker.js';
import {asset,imageFromBlob} from './game-assets.js';

async function threaded(source,side,downloads,part){
  const {worker,url}=openModule(source,'Campus textures');
  let timer,running=true;
  try{
    return await new Promise((resolve,reject)=>{
      worker.onerror=e=>{e.preventDefault?.();reject(Error(e.message))};
      worker.onmessageerror=()=>reject(Error('Unable to transfer textures'));
      worker.onmessage=({data})=>{
        if('error' in data)reject(Error(data.error||'Texture worker failed'));
        else resolve(data)
      };
      worker.postMessage({side,part,limit:navigator.hardwareConcurrency>=4?3:2});
      let sent=0;
      // Dispatch each sheet as it becomes available. Start the timeout
      // only when the last network request has actually completed.
      for(const [index,request] of downloads){
        request.then(blob=>{
          if(!running)return;
          worker.postMessage({index,blob});
          if(++sent===downloads.length)
            timer=setTimeout(()=>reject(Error('Texture worker timed out')),30000)
        }).catch(reject)
      }
    })
  }finally{
    running=false;
    clearTimeout(timer);
    worker.terminate();
    if(url)URL.revokeObjectURL(url)
  }
}

export async function loadSheets(compact,source=null,part='all'){
  const side=compact?256:512;
  const folder=compact?'art/compact/':'art/';
  const path=i=>folder+sheets[i]+'.webp';
  let failed;
  const downloads=sheetIds(part).map(i=>{
    const request=asset(path(i),r=>r.blob());
    request.catch(error=>{failed=error});
    return [i,request]
  });
  if(source&&typeof Worker==='function'&&typeof OffscreenCanvas==='function'&&typeof createImageBitmap==='function'){
    try{
      const data=await threaded(source,side,downloads,part);
      return {...data,threaded:true}
    }catch{
      // Fallback can recover a worker failure, but a failed download
      // would reject again after allocating another full atlas.
      if(failed)throw failed
    }
  }
  let atlas=packSheets(side,document.createElement('canvas'),part);
  // Decode as sheets arrive, even without a worker. One chain keeps
  // at most one decoded sheet and one shared canvas in flight.
  let next=Promise.resolve();
  try{
    await Promise.all(downloads.map(async ([index,request])=>{
      const blob=await request;
      if(!atlas)return;
      next=next.then(async()=>{
        if(!atlas)return;
        const copy=async bytes=>{
          const image=await imageFromBlob(bytes);
          atlas?.copy(image,index)
        };
        try{await copy(blob)}
        catch(error){
          // A cached 200 can still be truncated or have the wrong size.
          // Only fetch this one sheet again, validating inside the retry.
          if(!atlas||globalThis.MENDOTA_FILES)throw error;
          await asset(path(index),async r=>copy(await r.blob()),true)
        }
      });
      return next
    }));
    return {...atlas.data,threaded:false}
  }finally{
    // A late response after another request failed must not retain or
    // keep filling a discarded atlas while an indoor exit is retried.
    atlas=null
  }
}

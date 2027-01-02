import basis from 'three/examples/jsm/libs/basis/basis_transcoder.js?raw';
import binary from 'three/examples/jsm/libs/basis/basis_transcoder.wasm?url';
import worker from './close-transcode.js?raw';
import {asset} from './game-assets.js';

export async function closeBlocks({format,codec}){
  const path=globalThis.MENDOTA_FILES?'assets/'+binary.split('/').pop():binary;
  const [source,wasm]=await Promise.all([asset('art/close.ktx2'),
    globalThis.MENDOTA_FILES?asset(path):fetch(binary).then(r=>{
      if(!r.ok)throw Error('Missing Basis transcoder');
      return r.arrayBuffer()
    })]);
  const url=URL.createObjectURL(new Blob([basis,'\n',worker],{type:'text/javascript'}));
  let task,timer;
  try{
    task=new Worker(url,{name:'Close surface transcode'});
    return await new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('Basis timeout')),30000);
      task.onerror=e=>{e.preventDefault();reject(Error(e.message))};
      task.onmessageerror=()=>reject(Error('Basis transfer failed'));
      task.onmessage=({data})=>data.error?reject(Error(data.error)):resolve({format,levels:data.levels});
      task.postMessage({source,wasm,codec},[source,wasm])
    })
  }finally{
    clearTimeout(timer);task?.terminate();URL.revokeObjectURL(url)
  }
}

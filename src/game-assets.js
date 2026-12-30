// Idempotent, local art and map downloads only. Never repeat a room
// request, user action or external link on a transient failure.
export async function file(path){
  // Offline bundles store one copy of each file, without the hosted cache key.
  return globalThis.MENDOTA_FILES?.[path.split('?')[0]]||'./'+path
}

export async function asset(path,read=reply=>reply.arrayBuffer(),retrying=false){
  let url=await file(path);
  const key=!url.startsWith('data:')&&globalThis.MENDOTA_ASSETS?.[path.split('?')[0]];
  if(key)url+=(path.includes('?')?'&':'?')+'mv='+key;
  const pending=key&&globalThis.MENDOTA_MAP?.[url];
  if(pending)delete globalThis.MENDOTA_MAP[url];
  const attempts=url.startsWith('data:')?1:3;
  for(let i=retrying&&attempts>1?1:0;i<attempts;i++){
    let retry=true;
    try{
      const response=await (i?fetch(url,{cache:'reload'}):
        pending||fetch(url,key?{cache:'force-cache'}:undefined));
      if(!response.ok){
        // A cached negative response from a rollout must not outlive it.
        retry=(!i&&key&&(response.status===404||response.status===410))||
          response.status===408||response.status===429||response.status>=500;
        throw Error('Cannot load '+path+' ('+response.status+')')
      }
      // Hosts can answer a missing binary with their HTML fallback (200).
      if(key&&/^text\/html\b/i.test(response.headers?.get('content-type')))
        throw Error('Expected binary data for '+path);
      return await read(response)
    }catch(e){
      if(!retry||i+1===attempts||e.name==='AbortError')throw e;
      await new Promise(resolve=>setTimeout(resolve,180*3**i))
    }
  }
}

export async function inflate(response){
  const buf=await response.arrayBuffer();
  if(new Uint8Array(buf)[0]!==31)return buf;
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

export async function imageFromBlob(blob){
  const url=URL.createObjectURL(blob);
  try{
    const image=new Image();
    image.decoding='async';
    image.src=url;
    await image.decode();
    return image
  }finally{URL.revokeObjectURL(url)}
}

export const webp=path=>asset(path,async reply=>imageFromBlob(await reply.blob()));

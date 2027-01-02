/** Assemble the Vite production output into a single, offline file:// page. */
import {readFileSync,readdirSync,writeFileSync,mkdirSync,renameSync,rmSync} from 'node:fs';
import {rolldown} from 'rolldown';
import {basename,extname,dirname,join,posix,resolve,relative} from 'node:path';
import {fileURLToPath} from 'node:url';

export const root=fileURLToPath(new URL('../',import.meta.url));
const mime={
  '.gz':'application/gzip','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav',
  '.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg',
  '.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.avif':'image/avif',
  '.json':'application/json','.txt':'text/plain;charset=utf-8','.bin':'application/octet-stream',
  '.ktx2':'image/ktx2','.wasm':'application/wasm',
  '.glb':'model/gltf-binary'
};

export function publish(output,bytes){
  mkdirSync(dirname(output),{recursive:true});
  const tmp=output+'.'+process.pid+'.tmp';
  try{
    writeFileSync(tmp,bytes);
    renameSync(tmp,output)
  }finally{rmSync(tmp,{force:true})}
  console.log(output+'  '+(Buffer.byteLength(bytes)/1048576).toFixed(2)+' MiB')
}

function assetPath(parent,ref){
  const name=decodeURIComponent(ref.split(/[?#]/,1)[0]);
  if(/^([a-z]+:|\/)/i.test(name)||name.includes('\\'))throw Error('Expected a relative Vite URL, got '+ref);
  const path=posix.join(posix.dirname(parent),name);
  if(path==='..'||path.startsWith('../'))throw Error('Outside build directory: '+ref);
  return path
}

// Verify all game code is available offline and preserve each worker
// URL so openModule can still find the original packed worker.
async function flatten(dist,entry,consumed){
  const build=await rolldown({input:resolve(dist,entry),treeshake:false});
  try{
    const {output}=await build.generate({format:'es',codeSplitting:false,
      minify:{compress:false,mangle:false,codegen:true}});
    const chunk=output[0];
    if(output.length!==1||chunk.type!=='chunk'||chunk.imports.length||chunk.dynamicImports.length)
      throw Error('A game module still requires a network request.');
    for(const path of chunk.moduleIds){
      if(path.startsWith('\0'))continue;
      const name=relative(dist,path).replaceAll('\\','/');
      if(!/^assets\/[\w-]+\.js$/.test(name))throw Error('Unexpected game module '+name);
      consumed.add(name)
    }
    return chunk.code
  }finally{await build.close()}
}

// Explicit opt-in for a private offline copy. Do not copy personal music
// into public/, dist/ or the source archive.
export function radioScript(radio){
  if(!radio)return '';
  const media={'.mp3':'mpeg','.m4a':'mp4','.ogg':'ogg','.wav':'wav','.flac':'flac'};
  // The CLI accepts a folder. Local builds can also pass an ordered list
  // with display titles and playback trims, without re-encoding the files.
  const tracks=Array.isArray(radio)?radio:readdirSync(radio,{withFileTypes:true})
    .filter(t=>t.isFile()&&!t.name.startsWith('.')&&media[extname(t.name).toLowerCase()])
    .sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}))
    .map(t=>({path:join(radio,t.name)}));
  if(!tracks.length)throw Error('No radio tracks found in the selected folder.');
  const playlist=tracks.map(({path,title=basename(path,extname(path)),trimDb=0})=>{
    const type=media[extname(path).toLowerCase()];
    if(!type||!Number.isFinite(trimDb)||trimDb>0)throw Error('Invalid radio track or playback trim.');
    const src='data:audio/'+type+';base64,'+readFileSync(path).toString('base64');
    return {title,src,gain:10**(trimDb/20)}
  });
  return 'globalThis.MENDOTA_RADIO='+JSON.stringify(playlist).replaceAll('<','\\u003c')+';\n'
}

export async function standalone(dist=join(root,'dist'),radio){
  const read=name=>readFileSync(join(dist,name));
  const consumed=new Set(['index.html','credits.txt']);
  const inline=name=>{
    const worker=/^assets\/(?:ray|district|texture)-worker-[\w-]+\.js$/.test(name);
    const type=worker?'text/javascript':mime[extname(name).toLowerCase()];
    if(!type)throw Error('Add the MIME type for '+name+' to scripts/standalone.mjs');
    consumed.add(name);
    return 'data:'+type+';base64,'+read(name).toString('base64')
  };
  let html=read('index.html').toString();
  const script=html.match(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/);
  const css=html.match(/<link rel="stylesheet" [^>]*href="([^"]+)"[^>]*>/);
  if(!script||!css)throw Error('Build with npm run build before packaging.');
  const entry=assetPath('index.html',script[1]),style=assetPath('index.html',css[1]);
  consumed.add(entry);consumed.add(style);
  const js=(await flatten(dist,entry,consumed)).replace(/<\/script/gi,'<\\/script');
  const sheet=read(style).toString().replace(/url\((["']?)([^"')]+)\1\)/g,(m,quote,url)=>{
    if(url.startsWith('data:')||url.startsWith('#'))return m;
    return 'url("'+inline(assetPath(style,url))+'")'
  });
  html=html.replace(script[0],'')
    .replace(css[0],()=>'<style>'+sheet+'</style>')
    .replace(/<link rel="preload" as="image"[^>]*>/g,'')
    .replace(/<link rel="modulepreload"[^>]*>/g,'')
    .replace(/\b(src|href)="(\.\/[^"]+)"/g,(_,attr,url)=>attr+'="'+inline(assetPath('index.html',url))+'"');
  if(/<(?:script|img|link)\b[^>]*\b(?:src|href)="(?!data:)/i.test(html))
    throw Error('Discovered a non-inline resource in index.html.');

  // Refuse unaccounted scripts or styles, even when no indoor location
  // was selected during the smoke test.
  const files={};
  function visit(folder){
    for(const item of readdirSync(join(dist,folder),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
      const path=posix.join(folder,item.name);
      if(item.isDirectory())visit(path);
      else if(item.isFile()&&!consumed.has(path))files[path]=inline(path)
    }
  }
  visit('');
  const notices=readFileSync(join(root,'public/credits.txt'),'utf8');
  if(/<\/script/i.test(notices))throw Error('Unsafe inline notice text');
  return html.replace('</body>',()=>`<script id="credits" type="text/plain">`+notices+`</script>
<script>
`+radioScript(radio)+`globalThis.MENDOTA_FILES=`+JSON.stringify(files).replaceAll('<','\\u003c')+`;
globalThis.MENDOTA_FILES["credits.txt"]="data:text/plain;charset=utf-8,"+encodeURIComponent(document.getElementById("credits").textContent);
</script>
<script type="module">
`+js+`
</script>
</body>`)
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const radio=process.argv[3]==='--radio'?process.argv[4]:undefined;
  if(process.argv[3]&&!radio)throw Error('Usage: node scripts/standalone.mjs output.html [--radio folder]');
  publish(resolve(process.argv[2]||join(root,'../Madverse.html')),await standalone(undefined,radio))
}

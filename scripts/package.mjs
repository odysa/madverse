/** Create the playable HTML and matching source archive from a finished build.
 * Usage: npm run package [-- output-directory] */
import {readFileSync,readdirSync} from 'node:fs';
import {join,posix,resolve} from 'node:path';
import {crc32,deflateRawSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {root,publish,standalone} from './standalone.mjs';

export const title='Madverse';
export function sourceManifest(){
  const files=['README.md','CONTRIBUTING.md','index.html','survey.html','package.json','package-lock.json','tsconfig.contracts.json','vite.config.js','vite.rooms.config.js'];
  function collect(dir,allow){
    for(const item of readdirSync(join(root,dir),{withFileTypes:true})){
      if(/^(?:\.|__pycache__$|node_modules$|dist$|tmp[-_.])/i.test(item.name))continue;
      const path=posix.join(dir,item.name);
      if(path==='devtool/wasm/results')continue;
      if(item.isDirectory())collect(path,allow);
      else if(item.isFile()&&allow.test(item.name))files.push(path)
    }
  }
  collect('public',/\.(?:ktx2|gz|webp|png|jpe?g|avif|svg|woff2?|mp3|ogg|wav|txt|json|bin|glb)$/i);
  collect('docs',/\.(?:jpe?g|md|html|js|css|vtt|mp4)$/i);
  collect('art-source',/\.(?:png|webp|svg)$/i);
  collect('src',/\.(?:m?js|css|glsl|json)$/i);
  collect('devtool',/\.(?:m?js|css|md|html|json|rs)$/i);
  collect('scripts',/\.(?:m?js|py|json)$/i);
  collect('server',/\.(?:m?js|go)$|^go\.(?:mod|sum)$|^Dockerfile$/i);
  files.push('server/go/.dockerignore');
  collect('drizzle',/\.sql$/i);
  collect('tests',/\.(?:mjs|md)$/i);
  return files.sort()
}

// Single-disk ZIP32 with UTF-8 names, fixed dates and no platform metadata.
// No external zip utility or packaging dependencies are required.
export function sourceZip(files){
  const records=[],directory=[];
  let offset=0;
  for(const path of files){
    const name=Buffer.from(title+'/'+path);
    const bytes=readFileSync(join(root,path));
    const store=/\.(?:gz|webp|png|jpe?g|woff2?|mp3|ogg|avif|mp4)$/i.test(path);
    const payload=store?bytes:deflateRawSync(bytes,{level:9});
    const header=Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50,0);
    header.writeUInt16LE(20,4);             // ZIP 2.0
    header.writeUInt16LE(0x0800,6);         // UTF-8
    header.writeUInt16LE(store?0:8,8);      // Stored or DEFLATE
    header.writeUInt16LE(0x21,12);          // 1980-01-01
    header.writeUInt32LE(crc32(bytes),14);
    header.writeUInt32LE(payload.length,18);
    header.writeUInt32LE(bytes.length,22);
    header.writeUInt16LE(name.length,26);
    const index=Buffer.alloc(46);
    index.writeUInt32LE(0x02014b50,0);
    index.writeUInt16LE(20,4);
    header.copy(index,6,4,30);
    index.writeUInt32LE(offset,42);
    records.push(header,name,payload);directory.push(index,name);
    offset+=header.length+name.length+payload.length
  }
  const end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(files.length,8);
  end.writeUInt16LE(files.length,10);
  end.writeUInt32LE(directory.reduce((n,buf)=>n+buf.length,0),12);
  end.writeUInt32LE(offset,16);
  return Buffer.concat([...records,...directory,end])
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const out=resolve(process.argv[2]||join(root,'..'));
  const files=sourceManifest();
  const html=await standalone(),zip=sourceZip(files);
  publish(join(out,title+'.html'),html);
  publish(join(out,title+'-source.zip'),zip);
  console.log(files.length+' source files, including the processed campus database.')
}

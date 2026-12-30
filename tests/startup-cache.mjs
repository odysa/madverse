// Run after npm run build. Use a real, expiring HTTP cache. Playwright
// request interception would bypass the very cache we want to measure.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {packedVisitors} from '../src/visitor-library.js';
import {packedHeight} from '../src/height-pack.js';

const read=path=>readFileSync(new URL('../dist/'+path,import.meta.url));
const source=read('index.html').toString();
const keys=JSON.parse(source.match(/<script>globalThis\.MENDOTA_ASSETS=(.*?)<\/script>/)[1]);
const hash=file=>createHash('sha256').update(file).digest('hex').slice(0,16);
for(const [path,key] of Object.entries(keys))assert.equal(key,hash(read(path)),path);
// Exercise title and loader without starting WebGL or contacting any services.
const pageHTML=source.replace(/<script type="module"[^>]*><\/script>/g,'')
  .replace(/<(link|img)\b[^>]*>/g,'');
const loader=readFileSync(new URL('../src/game-assets.js',import.meta.url));
const changed='art/daylight.webp',other=read('art/afternoon.webp');
const hits=[];
const server=createServer((req,res)=>{
  const {pathname,search}=new URL(req.url,'http://localhost');
  const path=pathname.slice('/game/'.length);
  const reply=(body,type='application/octet-stream',cache='public,max-age=0')=>
    res.writeHead(200,{'Content-Type':type,'Cache-Control':cache,'Content-Length':Buffer.byteLength(body)}).end(body);
  if(path==='')return reply(search==='?updated'?pageHTML.replace(keys[changed],hash(other)):pageHTML,'text/html','no-store');
  if(path==='loader.js')return reply(loader,'text/javascript','no-store');
  if(!Object.hasOwn(keys,path))return res.writeHead(404).end();
  const bytes=path===changed&&search.includes(hash(other))?other:read(path);
  hits.push({path,size:bytes.length});
  reply(bytes)
});
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-gpu']});
try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port+'/game/';
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  for(const phase of ['cold','warm','early','updated']){
    hits.length=0;
    await page.goto(origin+'?'+phase);
    const paths=Object.keys(keys).filter(p=>!p.includes('compact/')&&!p.includes('afternoon')&&
      !p.includes('-late')&&p!=='world/height.gz'&&p!=='world/visitors.gz');
    const sizes=await page.evaluate(async({paths,phase})=>{
      const title=document.getElementById('title');
      const play=document.getElementById('play');
      const {asset}=await import('./loader.js');
      if(phase==='early'||phase==='cold')play.click();
      title.dispatchEvent(new Event('title-ready'));
      title.dispatchEvent(new Event('campus-loading'));
      const result=await Promise.all(paths.map(async p=>(await asset(p.includes('visitors')?p+'?v=fall2':p)).byteLength));
      play.click();
      if(Object.keys(window.MENDOTA_MAP||{}).length)throw Error('Unused map downloads');
      return result
    },{paths,phase});
    assert.deepEqual(sizes,paths.map(p=>phase==='updated'&&p===changed?other.length:read(p).length));
    assert.deepEqual(hits.map(h=>h.path).sort(),phase==='cold'?paths.sort():phase==='updated'?[changed]:[]);
    console.log(phase,hits.length,'requests,',hits.reduce((n,h)=>n+h.size,0),'bytes')
  }
  assert.ok(keys[packedHeight]&&keys[packedVisitors]);
  assert.deepEqual(errors,[])
}finally{await browser.close();server.close()}

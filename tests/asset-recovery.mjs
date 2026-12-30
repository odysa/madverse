// URL points at a running dev:rooms or preview server, with the normal game enabled.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import {asset} from '../src/game-assets.js';
import {readCampus} from '../src/geo.js';
import {readLighting} from '../src/irradiance.js';
import {readWoodland} from '../src/woodland.js';
import {indoorTexture} from '../src/indoor-texture.js';
import {loadSheets} from '../src/texture-loader.js';

const real=globalThis.fetch;
try{
  for(const status of [404,503,0]){
    let tried=0;
    globalThis.fetch=async(url,opts)=>{
      assert.equal(url,'./art/visitors.bin');
      if(tried++)assert.equal(opts.cache,'reload');
      if(status===0)throw TypeError('Connection lost');
      return new Response('',{status})
    };
    await assert.rejects(()=>asset('art/visitors.bin'),status===0?/Connection lost/:new RegExp(String(status)));
    assert.equal(tried,status===404?1:3)
  }
  // The production build versions only common startup data. Preserve the
  // visitor rig/texture revision and bypass stale negative responses on retry.
  globalThis.MENDOTA_ASSETS={'world/campus.gz':'one','art/visitors.bin':'two'};
  const seen=[];
  globalThis.fetch=async(url,opts)=>{
    seen.push([url,opts?.cache]);
    if(seen.length===1)return new Response('',{status:404});
    if(seen.length===3)return new Response('',{headers:{'content-type':'text/html'}});
    return new Response('')
  };
  await asset('world/campus.gz');
  await asset('art/visitors.bin?v=fall2');
  await asset('sound/lake.mp3');
  globalThis.MENDOTA_FILES={'world/campus.gz':'data:application/gzip,local'};
  await asset('world/campus.gz');
  delete globalThis.MENDOTA_FILES;
  delete globalThis.MENDOTA_ASSETS;
  assert.deepEqual(seen,[
    ['./world/campus.gz?mv=one','force-cache'],['./world/campus.gz?mv=one','reload'],
    ['./art/visitors.bin?v=fall2&mv=two','force-cache'],
    ['./art/visitors.bin?v=fall2&mv=two','reload'],['./sound/lake.mp3',undefined],
    ['data:application/gzip,local',undefined]
  ]);
  // Even an HTTP success can be stale. Exercise both a title prefetch
  // and regular cache hits. Healthy downloads must not start over.
  const read=name=>readFileSync(new URL('../public/'+name,import.meta.url));
  const expected={
    'world/campus.gz':['force-cache'],
    'world/height.gz':['force-cache'],
    'world/backdrop.gz':['reload'],
    'world/light.gz':['force-cache','reload'],
    'world/afternoon.gz':['force-cache','reload'],
    'art/woodland.gz':['force-cache','reload']
  };
  const files=Object.keys(expected);
  const attempts=Object.fromEntries(files.map(name=>[name,[]]));
  globalThis.MENDOTA_ASSETS=Object.fromEntries(files.map(name=>[name,'test']));
  globalThis.MENDOTA_MAP={'./world/backdrop.gz?mv=test':Promise.resolve(new Response(gzipSync('old raster')))};
  globalThis.fetch=async(url,{cache})=>{
    const name=url.slice(2).split('?')[0];
    attempts[name].push(cache);
    if(cache==='force-cache'){
      if(name==='world/light.gz')return new Response(null,{status:204});
      if(name==='world/afternoon.gz')return new Response('Not available');
      if(name==='art/woodland.gz')return new Response(gzipSync('[]'))
    }
    return new Response(read(name))
  };
  const world=readCampus();
  const [campus,light,groves]=await Promise.all([world,readLighting(world,false),readWoodland()]);
  const late=await readLighting(campus,true);
  assert.deepEqual(Buffer.from(campus.backdrop),gunzipSync(read('world/backdrop.gz')));
  assert.deepEqual(Buffer.from(light),gunzipSync(read('world/light.gz')));
  assert.deepEqual(Buffer.from(late),gunzipSync(read('world/afternoon.gz')));
  assert.deepEqual(groves,JSON.parse(gunzipSync(read('art/woodland.gz'))));
  assert.deepEqual(attempts,expected);
  assert.deepEqual(globalThis.MENDOTA_MAP,{});
  delete globalThis.MENDOTA_MAP;
  delete globalThis.MENDOTA_ASSETS;

  let native=0,requests=0,decoded=0,blob;
  const path='inside/rath-probes.webp';
  const loader={async loadAsync(url){
    if(url.startsWith('blob:')){
      blob=url;
      const value=await (await real(url)).text();
      decoded++;return value
    }
    native++;throw new Event('error')
  }};
  globalThis.fetch=async(url,opts)=>{
    assert.equal(url,'./'+path);
    assert.equal(opts.cache,'reload');
    requests++;
    return requests===1?new Response('',{status:503}):new Response('decoded sheet')
  };
  assert.equal(await indoorTexture(loader,path),'decoded sheet');
  assert.deepEqual([native,requests,decoded],[1,2,1]);
  await assert.rejects(real(blob),'Blob URL leaked');
  globalThis.fetch=async()=>{requests++;return new Response('',{status:404})};
  await assert.rejects(indoorTexture(loader,path),/404/);
  assert.equal(requests,3,'A missing asset should stop after its status is known');
  globalThis.MENDOTA_FILES={[path]:'data:image/webp,test'};
  await assert.rejects(indoorTexture(loader,path),e=>e.type==='error');
  assert.equal(requests,3,'Bundled images must never contact a host');
  delete globalThis.MENDOTA_FILES
}finally{globalThis.fetch=real}
// Detect a second atlas before allocating it. A failed download cannot
// be rescued by decoding the same failed request on the main thread.
let canvases=0,workers=0,missing=true;
try{
  globalThis.document={createElement(){canvases++;throw Error('Fallback canvas')}};
  globalThis.OffscreenCanvas=class {};
  globalThis.createImageBitmap=()=>{};
  globalThis.Worker=class {
    constructor(){workers++}
    postMessage({index}){
      if(!missing&&index!==undefined)this.onmessage({data:{error:''}})
    }
    terminate(){workers--}
  };
  globalThis.fetch=async url=>new Response('',{status:missing&&url.endsWith('/close.webp')?404:200});
  await assert.rejects(loadSheets(false,'worker'),/close.webp \(404\)/);
  assert.equal(canvases,0);
  missing=false;
  await assert.rejects(loadSheets(true,'worker','details'),/Fallback canvas/);
  assert.equal(canvases,1,'A worker failure with an empty message still needs the fallback');
  assert.equal(workers,0)
}finally{
  globalThis.fetch=real;
  delete globalThis.document;delete globalThis.Worker;
  delete globalThis.OffscreenCanvas;delete globalThis.createImageBitmap
}
if(process.argv.includes('--node'))process.exit(0);
const url=new URL(process.env.URL||'http://127.0.0.1:5174/');
url.searchParams.set('quality','performance');
url.searchParams.set('rt','off');
url.searchParams.set('start','rathskeller');
url.searchParams.set('mode','walk');
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
  for(const compact of [true,false]){
    const page=await browser.newPage({viewport:compact?{width:390,height:820}:{width:870,height:526},
      hasTouch:compact,isMobile:compact,deviceScaleFactor:1});
    await page.routeWebSocket(u=>u.protocol==='ws:',()=>{});
    const routes=[
      /\/art\/(?:compact\/)?visitors\.bin(?:\?.*)?$/,
      /\/world\/campus\.gz(?:\?.*)?$/,
      /\/art\/(?:compact\/)?daylight\.webp(?:\?.*)?$/,
      /\/art\/(?:compact\/)?natural\.webp(?:\?.*)?$/,
      /\/inside\/rath-probes\.webp$/
    ];
    const requested=new Map(),counts=[0,0,0,0,0],errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    let inside=false;
    page.on('request',r=>{
      const path=new URL(r.url()).pathname;
      if(!inside&&path.includes('/inside/'))errors.push('Premature room request '+path);
      if(path.includes('/visitors/'))errors.push('Unexpected individual texture '+path);
      if(/\/(art|world)\//.test(path))requested.set(path,1+(requested.get(path)||0))
    });
    for(const [i,re] of routes.entries())await page.route(re,route=>{
      if(++counts[i]>1)return route.continue();
      return i===2?route.abort('connectionreset'):route.fulfill({status:503,body:'Unavailable'})
    });
    page.setDefaultTimeout(105000);
    await page.goto(url.href);
    const t=Date.now();
    await page.click('#play');
    await page.waitForSelector('#hud:not(.inside) #door:visible');
    assert.deepEqual(counts,[2,2,2,2,0]);
    assert([...requested.keys()].some(p=>p.endsWith(compact?'/art/compact/visitors.bin':'/art/visitors.bin')));
    const n=[...requested].filter(([path])=>path.endsWith('/visitors.bin')).length;
    assert.equal(n,1);
    const elapsed=Date.now()-t;
    inside=true;
    await page.click('#door');
    await page.waitForSelector('#hud.inside #door:visible');
    assert.deepEqual(counts,[2,2,2,2,2]);
    await page.keyboard.press('o');
    await page.waitForSelector('#market:visible');
    await page.keyboard.press('Escape');
    await page.click('#door');
    await page.waitForSelector('#hud:not(.inside) #door:visible');
    assert.deepEqual(errors,[]);
    console.log(compact?'phone':'desktop',{elapsed,uniqueRequests:requested.size,recovered:counts.length,visitors:n});
    await page.close()
  }
}finally{await browser.close()}

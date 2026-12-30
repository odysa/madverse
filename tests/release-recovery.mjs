// Run after npm run build. Exercise the production entry on both deployment
// paths. Intercept all traffic, including requests to the two real hostnames.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const dir=new URL('../dist/',import.meta.url);
const read=name=>readFileSync(new URL(name,dir));
const source=read('index.html').toString();
const scripts=readdirSync(new URL('assets/',dir)).filter(f=>f.endsWith('.js')&&!f.includes('-worker-'));
assert.equal(scripts.length,1,'An open tab must have all its room and serving code');
const js='assets/'+scripts[0],css=source.match(/href="\.\/(assets\/style-[\w-]+\.css)"/)[1];
const files=new Map([[js,read(js)],[css,read(css)]]);
const pages='https://odysa.github.io/madverse/';
const site='https://autumn-in-madison.sapphirewombat7.chatgpt.site/';
const route='?inside=college&start=open-book&mode=walk&label=Great%20Hall#invitation';
const clock=Date.UTC(2026,9,10,12);
const lost={status:404,body:'Missing'};
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--disable-gpu','--disable-webgl']});

async function newTab(){
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.clock.install({time:new Date(clock-60000)});
  await page.clock.pauseAt(new Date(clock));
  // Keep the real title UI. Never initialize a 3D scene or depend on storage.
  await page.addInitScript(()=>{
    window.requestIdleCallback=()=>1;
    Object.defineProperty(window,'sessionStorage',{get(){throw Error('Storage unavailable')}})
  });
  return page
}
async function visit(name,{url='https://test.invalid/campus/'+route,loss=[],initial=source,
  fresh=source,check=()=>null,loseAgain=false}={},inspect){
  const page=await newTab(),base=new URL('./',url).href;
  const docs=[],probes=[],warmed=[],outside=[],errors=[];
  const tab={page,docs,probes,warmed,outside};
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url()),kind=req.resourceType();
    if(!u.href.startsWith(base)){
      outside.push(req);
      return r.fulfill(req.isNavigationRequest()?{contentType:'text/html',body:'Mirror'}:lost)
    }
    if(req.isNavigationRequest()){
      docs.push(u);
      return r.fulfill({contentType:'text/html',body:docs.length===1?initial:source})
    }
    if(kind==='fetch'&&u.pathname===new URL(url).pathname){
      probes.push(u);
      return r.fulfill({contentType:'text/html',body:fresh})
    }
    const file=u.pathname.slice(new URL(base).pathname.length);
    if(!files.has(file))return r.fulfill(lost); // Include unrelated image failures.
    const contentType=file===js?'text/javascript':'text/css';
    if(kind==='fetch'){
      warmed.push(file);
      const response=await check(file,tab);
      return r.fulfill(response||{contentType,body:files.get(file)})
    }
    if(loss.includes(kind)&&!u.search&&(docs.length===1||loseAgain))return r.fulfill(lost);
    return r.fulfill({contentType,body:files.get(file)})
  });
  try{
    await page.goto(url);
    await inspect(tab);
    assert.deepEqual(errors,[],name);
    assert([...docs,...probes].every(u=>!u.hash),'A room code stays in the browser');
    assert(docs.length<=2,'At most one automatic navigation');
    console.log(name,docs.length,'page loads,',probes.length,'checks')
  }finally{await page.close()}
}

async function ready(page,url){
  assert.equal(page.url(),url,'Preserve route and fragment, remove retry marker');
  assert.equal(await page.locator('#startup-failed').count(),0);
  assert(await page.locator('#where svg').count());
  assert(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--wine')))
}
async function title({page,docs,probes},url,count){
  await ready(page,url);
  assert.equal(docs.length,count);
  if(count===2)assert(docs[1].searchParams.has('refreshCampus'));
  const n=probes.length;
  await page.clock.fastForward(120000);
  assert.equal(probes.length,n,'Stop checking after recovery')
}
async function nextPage({page},act=()=>page.clock.fastForward(500)){
  await Promise.all([page.waitForEvent('load'),act()])
}
async function rejected({page},ms,last){
  const response=page.waitForResponse(r=>r.request().resourceType()==='fetch'&&r.url().endsWith(last));
  await page.clock.fastForward(ms);
  await response;
  await page.evaluate(()=>0) // drain completion handlers before advancing virtual time
}

// Playwright routing disables Chromium's HTTP cache. Use loopback to reproduce
// the case where fresh HTML still loads a cached 404 for an unchanged URL.
async function cachedMiss(){
  const page=await newTab();
  const misses=[],hits=[];
  let published=false;
  const server=createServer((req,res)=>{
    const u=new URL(req.url,'http://localhost'),name=u.pathname.slice(1);
    res.setHeader('Cache-Control','public, max-age=3600');
    if(!name){
      published=u.searchParams.has('refreshCampus');
      return res.writeHead(200,{'Content-Type':'text/html'}).end(source)
    }
    if(!files.has(name))return res.writeHead(404).end();
    if(!published){
      misses.push(name);
      return res.writeHead(404,{'Content-Type':'text/html'}).end('Missing')
    }
    hits.push(name);
    res.writeHead(200,{'Content-Type':name===js?'text/javascript':'text/css'}).end(files.get(name))
  });
  try{
    await new Promise(done=>server.listen(0,'127.0.0.1',done));
    const original='http://127.0.0.1:'+server.address().port+'/'+route;
    await page.goto(original);
    await nextPage({page});
    await ready(page,original);
    assert.deepEqual(misses.sort(),[js,css]);
    assert.deepEqual(hits.sort(),[js,css],'Replace each stale 404 with one complete response');
    console.log('Cached 404s replaced, both files downloaded once')
  }finally{await page.close();server.close()}
}

try{
  await cachedMiss();
  for(const [base,kind] of [['/campus/','script'],['/','stylesheet'],['/','image']]){
    const url='https://test.invalid'+base+route;
    await visit(kind,{url,loss:[kind]},async t=>{
      if(kind!=='image'){
        await nextPage(t);
        assert.deepEqual(t.warmed,kind==='script'?[js]:[css])
      }
      await title(t,url,kind==='image'?1:2);
      assert.deepEqual(t.outside,[])
    })
  }
  const early=source.replace('</body>',`<script>
    document.querySelector('#welcome [data-do=bike]').click();
    document.querySelector('#where').click()
  </script></body>`);
  await visit('title input before game script',{initial:early},async({page})=>{
    assert.equal(await page.locator('#welcome [data-do=bike]').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#where').getAttribute('aria-busy'),null);
    assert.equal(await page.locator('#panel[open] [data-start=bascom]').count(),1)
  });
  await visit('stylesheet lost with pending input',{initial:early,loss:['stylesheet']},async({page})=>{
    assert.equal(await page.locator('#startup-failed[open]').count(),1);
    assert.equal(await page.locator('#where').getAttribute('aria-busy'),null);
    assert.equal(await page.locator('#panel[open]').count(),0)
  });
  // An older client may already have done a blind refresh with its numeric marker.
  const retired=source.replace(js,'assets/index-old.js').replace(css,'assets/style-old.css');
  const start=pages+'?start=bascom&mode=bike&light=afternoon&piers=summer';
  const invite='#room=23456789ABCDEFGH';
  for(const [name,url,shown] of [
    ['new visitor',pages,true],
    ['new visitor with October invite',pages+'?piers=fall'+invite,false]
  ]){
    await visit(name,{url},async({page})=>{
      const state=await page.evaluate(()=>{
        document.querySelector('#tools [data-do=options]').click();
        const checked=()=>document.querySelector('[data-do=piers]').getAttribute('aria-checked');
        const saved=()=>JSON.parse(localStorage.getItem('mendota.v1')).summerPiers;
        document.querySelector('[data-do=motion]').click();
        const before=[checked(),saved()];
        document.querySelector('[data-do=piers]').click();
        return [...before,checked(),saved()]
      });
      assert.deepEqual(state,[String(shown),true,String(!shown),!shown])
    })
  }
  await visit('invitation defaults',{url:start+invite},async({page})=>{
    await page.evaluate(()=>localStorage.setItem('mendota.v1',JSON.stringify({
      origin:'library',mode:'walk',afternoon:false,summerPiers:false,sound:false
    })));
    await page.reload();
    const result=await page.evaluate(()=>{
      const click=q=>document.querySelector(q).click();
      const read=()=>{
        const {origin,mode,afternoon,summerPiers}=JSON.parse(localStorage.getItem('mendota.v1'));
        return [origin,mode,afternoon,summerPiers]
      };
      click('#tools [data-do=options]');
      const light=document.querySelector('#sunlight');
      const actual=[light.value,document.querySelector('[data-do=piers]').getAttribute('aria-checked')];
      click('[data-do=motion]');
      const before=read();
      click('[data-do=piers]');click('[data-do=piers]');
      for(const value of ['morning','afternoon']){
        light.value=value;light.dispatchEvent(new Event('change',{bubbles:true}))
      }
      click('#panel [data-do=close]');
      click('#welcome [data-do=walk]');click('#welcome [data-do=bike]');
      click('#where');click('[data-start=bascom]');
      return [actual,before,read()]
    });
    assert.deepEqual(result,[['afternoon','true'],['library','walk',false,false],['bascom','bike',true,true]])
  });
  await visit('old page, new assets',{url:start+'&refreshCampus=123&%72efreshCampus=7'+invite,initial:retired},async t=>{
    assert.equal(await t.page.locator('#startup-failed[open]').count(),1);
    await nextPage(t);
    assert.deepEqual(t.warmed,[js,css]);
    await title(t,start+invite,2)
  });
  const both=['script','stylesheet'];
  await visit('new page, 30 s rollout',{url:site+route,loss:both,
    check:(file,t)=>file===css&&t.probes.length<=6?lost:null},async t=>{
    for(const ms of [500,1500,3000,5000,8000,8000]){
      await rejected(t,ms,css);
      assert.equal(t.docs.length,1,'Do not reload while one file is unavailable')
    }
    await nextPage(t,()=>t.page.clock.fastForward(8000));
    assert.equal(t.probes.length,7);
    assert.equal(t.warmed.filter(f=>f===js).length,1,'Never redownload a working bundle while waiting for CSS');
    await title(t,site+route,2)
  });
  await visit('persistent outage',{loss:both,check:()=>lost},async t=>{
    for(const ms of [500,1500,3000,5000,8000,8000,8000,8000])await rejected(t,ms,js);
    await t.page.clock.fastForward(120000);
    assert.equal(t.probes.length,8);
    assert.equal(t.docs.length,1);
    assert.equal(await t.page.locator('#startup-failed[open] button').count(),1);
    assert.equal(await t.page.locator('#startup-failed a').count(),0,'No external link on private copies');
    await nextPage(t,()=>t.page.locator('#startup-failed button').click());
    await title(t,'https://test.invalid/campus/'+route,2)
  });
  await visit('lost again after successful probes',{loss:both,loseAgain:true},async t=>{
    await nextPage(t);
    await t.page.clock.fastForward(500);
    await t.page.clock.fastForward(180000);
    assert.equal(t.docs.length,2);
    assert.equal(t.probes.length,1);
    assert.equal(await t.page.locator('#startup-failed[open] button').count(),1)
  });
  await visit('reject HTML returned as JavaScript',{loss:['script'],check:()=>({contentType:'text/html',body:source})},async t=>{
    await rejected(t,500,js);
    assert.equal(t.docs.length,1);
    assert.equal(await t.page.locator('#startup-failed[open]').count(),1)
  });
  await visit('entry restored in place',{loss:['stylesheet']},async t=>{
    await t.page.evaluate(()=>{document.querySelector('link[rel=stylesheet]').href+='?restored'});
    await t.page.waitForSelector('#startup-failed',{state:'detached'});
    await title(t,'https://test.invalid/campus/'+route,1);
    assert.equal(t.probes.length,0)
  });
  await visit('ignore unrelated CDN failures',{initial:source.replaceAll('"./assets/','"https://cdn.invalid/assets/')},async t=>{
    await t.page.clock.fastForward(120000);
    assert.equal(t.outside.length,2);
    assert.equal(t.probes.length,0);
    assert.equal(await t.page.locator('#startup-failed').count(),0)
  });
  await visit('background tab resumed after expiry',{loss:both},async t=>{
    await t.page.clock.fastForward(70000);
    assert.equal(t.probes.length,0);
    assert.equal(await t.page.locator('#startup-failed[open] button').count(),1)
  });
  await visit('playing',{initial:source.replace('<body>','<body class="playing">'),loss:both},async t=>{
    await t.page.clock.fastForward(120000);
    assert.equal(t.probes.length,0);
    assert.equal(await t.page.locator('#startup-failed').count(),0)
  });
  await visit('interacted before failure',{initial:source.replace('<body>','<body><script>document.body.click()</script>'),loss:both},async t=>{
    await t.page.clock.fastForward(500);
    assert.match(await t.page.locator('#startup-status').textContent(),/try loading/);
    assert.equal(t.probes.length,0);
    assert.equal(await t.page.locator('#startup-failed[open] button').count(),1)
  });
  await visit('closed dialog',{loss:both},async t=>{
    await t.page.keyboard.press('Escape');
    await t.page.clock.fastForward(120000);
    assert.equal(t.probes.length,0);
    assert.equal(await t.page.locator('#startup-failed[open]').count(),0)
  });
  await visit('game began during check',{loss:both,check:async(file,t)=>{
    if(file===css)await t.page.evaluate(()=>document.body.classList.add('playing'))
  }},async t=>{
    await t.page.clock.fastForward(500);
    await t.page.waitForSelector('#startup-failed',{state:'detached'});
    assert.equal(t.docs.length,1)
  });
  // Only a player click can leave this origin. Never forward an arbitrary query,
  // referrer, second fragment field or malformed invitation to the other copy.
  for(const [from,to,hash] of [[pages,site,invite],[site,pages,'#room=not-a-room']]){
    const query='?start=bascom&mode=bike&light=afternoon';
    await visit('mirror '+from,{url:from+query+'&piers=fall&private=secret'+hash+'&token=secret',loss:both},async t=>{
      const link=t.page.locator('#startup-failed a');
      const publicURL=to+query+(hash===invite?'&piers=fall':'');
      const target=publicURL+(hash===invite?hash:'');
      assert.equal(await link.getAttribute('href'),target);
      assert.equal(t.outside.length,0);
      await nextPage(t,()=>link.click());
      assert.equal(t.page.url(),target);
      assert.equal(t.outside[0].headers().referer,undefined);
      assert.equal(t.outside[0].url(),publicURL)
    })
  }
  await visit('ambiguous invitation',{url:site+'?piers=summer'+invite+'&%72oom=other',loss:both},async({page})=>{
    assert.equal(await page.locator('#startup-failed a').getAttribute('href'),pages)
  });
  // Optional full single-file smoke test without starting WebGL.
  if(process.env.OFFLINE){
    const page=await browser.newPage({offline:true});
    await page.addInitScript(()=>{window.requestIdleCallback=()=>1});
    let url=pathToFileURL(process.env.OFFLINE).href+'?refreshCampus=123'+invite;
    const requests=[];
    page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.isNavigationRequest())requests.push(r.url())});
    try{await page.goto(url,{timeout:90000})}
    catch(e){
      if(!e.message.includes('ERR_BLOCKED_BY_ADMINISTRATOR'))throw e;
      // Same managed-browser fallback as portable.mjs. Feed the exact bytes
      // to an offline, intercepted document in chunks below the protocol limit.
      console.log('Local files disabled. Checking the standalone HTML in an offline document.');
      const html=readFileSync(process.env.OFFLINE,'utf8'),chunk=4*1024*1024;
      url='http://127.0.0.1:3000/standalone.html'+invite;
      await page.route('**/standalone.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
      await page.goto(url);
      await page.evaluate(()=>document.open());
      for(let i=0;i<html.length;i+=chunk)await page.evaluate(text=>document.write(text),html.slice(i,i+chunk));
      await page.evaluate(()=>document.close())
    }
    await page.waitForSelector('#where svg',{state:'attached'});
    assert.equal(page.url(),url);
    assert(await page.locator('#where svg').count());
    assert.equal(await page.locator('#startup-failed').count(),0);
    assert.deepEqual(requests,[]);
    console.log('Offline title, no network requests')
  }
}finally{await browser.close()}

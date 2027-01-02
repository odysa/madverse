// Compare the actual worker, the no-worker path and a failed worker.
// The WebGL canvas isn't needed. Every layer will be compared byte for byte.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--disable-gpu','--disable-dev-shm-usage']});
try{
  for(const compact of [true,false]){
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/src/main.js*',r=>r.fulfill({contentType:'text/javascript',body:''}));
    await page.routeWebSocket(()=>true,()=>{});
    await page.goto(process.env.URL||'http://127.0.0.1:5174/');
    await page.evaluate(async()=>{
      const url=await import('/src/texture-worker.js?worker&url');
      window.workerPath=url.default;
      window.lights=await import('/src/light.js');
    });
    const steps=compact?['worker','sync','error','staged','local','retry']:['sync','worker','staged','badKtx'];
    await page.route('**/art/close.ktx2',r=>r.fulfill({status:404,body:''}));
    const sample=async mode=>page.evaluate(async({compact,mode})=>{
      const light=window.lights;
      const t=performance.now(),delays=[];
      let last=t;
      const interval=setInterval(()=>{
        const now=performance.now();delays.push(now-last);last=now
      },10);
      let failed;
      if(mode==='error'||mode==='retry'){
        failed=URL.createObjectURL(new Blob(['self.onmessage=()=>self.postMessage({error:"test"})'],{type:'text/javascript'}))
      }
      const staged=['staged','local','retry'].includes(mode);
      const source=mode==='worker'||mode==='staged'||mode==='badKtx'?workerPath:failed;
      const p=await light.loadPalette(compact,compact,source,staged,
        mode==='badKtx'?{format:'bc7-rgba-unorm',codec:7}:null);
      if(staged){
        if(p.userData.closeTex||p.userData.reliefMap)throw Error('Unexpected full surface texture');
        const details=await light.loadDetails(compact,source);
        Object.assign(p.userData,details)
      }
      const done=performance.now();
      await new Promise(resolve=>setTimeout(resolve,25));
      clearInterval(interval);
      if(failed)URL.revokeObjectURL(failed);
      const {reliefMap,closeTex,threaded}=p.userData;
      const layers=[p,reliefMap,closeTex].map(o=>o.image);
      const digest=[];
      for(const {data} of layers){
        const h=await crypto.subtle.digest('SHA-256',data);
        digest.push(Array.from(new Uint8Array(h),k=>k.toString(16).padStart(2,'0')).join(''))
      }
      return {ms:Math.round(done-t),worst:Math.round(Math.max(0,...delays)),
        dims:layers.map(o=>[o.width,o.height,o.depth]),threaded:!!threaded,digest}
    },{mode,compact});
    const samples=[];
    for(const mode of steps){
      const result=await sample(mode);
      console.log({compact,mode,ms:result.ms,worst:result.worst,fingerprints:result.digest.map(d=>d.slice(0,10))});
      const size=compact?256:512;
      assert.deepEqual(result.dims,[[size,size,76],[size,size,24],[size*2,size*2,8]]);
      assert.equal(result.threaded,mode==='worker'||mode==='staged'||mode==='badKtx');
      if(samples.length)assert.deepEqual(result.digest,samples[0].digest);
      samples.push(result)
    }
    if(!compact){
      // Trigger a photo during the background upgrade. Both callers should
      // share the request, and only the old sheets should be disposed.
      const result=await page.evaluate(async()=>{
        const {Runtime}=await import('/src/runtime.js');
        const {Light}=window.lights;
        let loads=0,disposed=0;
        const sheets=()=>({reliefMap:{dispose(){disposed++}},closeTex:{dispose(){disposed++}}});
        const light=Object.assign(Object.create(Light.prototype),{
          u:{palette:{value:{userData:{}}},reliefMap:{},closeTex:{}}
        });
        light.surfaces(sheets());
        const game=Object.assign(Object.create(Runtime.prototype),{light,_needsFullDetails:true,_detailRetries:0});
        const full=sheets();
        const loader=async compact=>{
          if(compact)throw Error('Expected full details');
          loads++;
          return full
        };
        game.scheduleFullDetails(loader);
        const a=game.ensureFullDetails(loader),b=game.ensureFullDetails(loader);
        const ready=await a;
        const installed=light.u.reliefMap.value===full.reliefMap&&light.u.closeTex.value===full.closeTex&&
          light.u.palette.value.userData.closeTex===full.closeTex;
        return {shared:a===b,ready,loads,installed,disposed,pending:!!game._detailTimer||game._needsFullDetails}
      });
      assert.deepEqual(result,{shared:true,ready:true,loads:1,installed:true,disposed:2,pending:false})
    }
    assert.deepEqual(errors,[]);
    await page.close()
  }
}finally{await browser.close()}

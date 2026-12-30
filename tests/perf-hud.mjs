/** Verify the developer performance HUD, hotkey, map heatmap, and probe API.
 * Usage: URL=http://127.0.0.1:5173/ [CHROME=/path/to/chrome] node tests/perf-hud.mjs */
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';

const url=process.env.URL||'http://localhost:5173/';
const chrome=process.env.CHROME||[
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
].find(p=>existsSync(p));

const browser=await chromium.launch({
  executablePath:chrome,
  headless:true,
  args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--disable-dev-shm-usage'],
});
try{
  const page=await browser.newPage({viewport:{width:960,height:622}});
  page.setDefaultTimeout(90000);
  const errors=[],writes=[];
  page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/__madverse_perf/'))writes.push(r.url())});
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});

  const target=new URL(url);
  target.searchParams.set('start','terrace');
  target.searchParams.set('mode','walk');
  target.searchParams.set('quality','performance');
  target.searchParams.set('rt','off');
  await page.goto(target.href,{waitUntil:'domcontentloaded'});
  await page.locator('#play').click();
  await page.waitForSelector('#hud:visible',{timeout:180000});
  await page.waitForFunction(()=>!!window.__madversePerf);
  const state=()=>page.evaluate(()=>{
    const probe=window.__madversePerf._probe;
    return [probe.active,probe.autoLog,probe.gl.bufferData===WebGL2RenderingContext.prototype.bufferData];
  });
  assert.deepEqual(await state(),[false,false,true]);

  // 1. Hidden by default
  assert.equal(await page.locator('#perf-hud').count(),0,'HUD should not be mounted while off');
  assert.equal(await page.evaluate(()=>window.__madversePerf.mode),'off');

  // 2. Shift+P cycles Off -> Full -> Compact -> Off without triggering Photo Mode
  await page.keyboard.press('Shift+KeyP');
  await page.waitForSelector('#perf-hud:visible');
  assert.deepEqual(await state(),[true,false,false]);
  assert.equal(await page.evaluate(()=>window.__madversePerf.mode),'full');
  assert.equal(await page.locator('#perf-hud').isVisible(),true);
  assert.equal(await page.locator('#photo').isHidden(),true,'Shift+P must not open Photo Mode');

  // Inspect view & Details drawers
  await page.locator('#perf-hud [data-act="inspect"]').click();
  const inspectText=await page.locator('#perf-hud [data-k="inspect"]').innerText();
  assert.match(inspectText,/Heaviest in current view/i);
  await page.locator('#perf-hud [data-act="details"]').click();
  assert.equal(await page.locator('#perf-hud [data-k="details"]').isVisible(),true);

  // Keep the outdoor atlas ready across a room visit, even on software WebGL.
  const rayStates=await page.evaluate(()=>{
    const api=window.__madversePerf,probe=api._probe,game=probe.runtime;
    const rays={enabled:true,active:true,stats:{triangles:42}};
    function read(interior){
      probe.runtime={...game,rays,interior};
      probe.hud.updateText(performance.now());
      const {environment,rayBvh}=api.snapshot(),{meta,bvh}=probe.hud.els;
      return [meta.textContent.includes('Ray Tracing On'),bvh.textContent==='Off',
        environment.raysActive,rayBvh?.active??null,api.sessionLog().settings.raysActive];
    }
    try{return [read(null),read({id:1}),read(null)]}
    finally{probe.runtime=game;probe.hud.updateText(performance.now())}
  });
  const outside=[true,false,true,true,true];
  assert.deepEqual(rayStates,[outside,[false,true,false,null,false],outside]);

  // 3. Map heatmap legend appears when HUD is on, hides when HUD is off
  await page.keyboard.press('KeyM');
  await page.waitForSelector('#perf-map-legend:visible');
  assert.equal(await page.locator('#perf-map-legend').isVisible(),true,'Heatmap legend should show when HUD is on');
  await page.locator('#perf-map-legend [data-act="toggle"]').click();
  assert.equal(await page.locator('#perf-map-legend [data-act="toggle"]').innerText(),'Show');
  await page.locator('#perf-map-legend [data-act="toggle"]').click();
  assert.equal(await page.locator('#perf-map-legend [data-act="toggle"]').innerText(),'Hide');

  // Cycle Full -> Compact -> Off while map is open
  await page.keyboard.press('Shift+KeyP');
  assert.equal(await page.evaluate(()=>window.__madversePerf.mode),'compact');
  await page.keyboard.press('Shift+KeyP');
  assert.equal(await page.evaluate(()=>window.__madversePerf.mode),'off');
  assert.equal(await page.locator('#perf-map-legend').isHidden(),true,'Heatmap legend must hide when HUD is off');

  // Close map and verify plain P still opens Photo Mode
  await page.keyboard.press('KeyM');
  await page.waitForSelector('#hud:visible');
  assert.deepEqual(await state(),[false,false,true]);
  await page.keyboard.press('KeyP');
  await page.waitForSelector('#photo:visible');
  assert.equal(await page.locator('#photo').isVisible(),true,'Plain P should still open Photo Mode');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#hud:visible');

  // 4. Headless agent capture API works even when HUD is off
  await page.evaluate(()=>window.__madversePerf.startCapture('test-terrace'));
  await page.waitForFunction(()=>window.__madversePerf._probe.capture.frames.length>=6,null,{timeout:150000});
  const cap=await page.evaluate(()=>window.__madversePerf.stopCapture({inspect:true}));
  assert.ok(cap&&cap.frameCount>5,'Capture should record frames');
  assert.ok(Number.isFinite(cap.fps)&&cap.fps>0,'Capture FPS should be positive');
  assert.ok(cap.inspectView&&cap.inspectView.top.length>0,'Capture should include inspectView chunks');
  assert.ok(Array.isArray(cap.findings)&&cap.findings.length>0,'Capture should include findings');

  // Verify PII-free session log payload
  const log=await page.evaluate(()=>window.__madversePerf.sessionLog());
  assert.equal(log.schemaVersion,1);
  assert.equal('branch' in log.game,false,'Session log must not include local branch names');
  assert.equal('nickname' in log.settings,false,'Session log must not include nicknames');

  assert.deepEqual(await state(),[false,false,true]);
  assert.deepEqual(writes,[]);
  assert.deepEqual(errors,[],'Expected zero console/page errors');
  console.log(`perf-hud test passed (${cap.frameCount} frames, ${cap.fps} FPS, ${cap.inspectView.top.length} chunks).`);
}finally{
  await browser.close();
}

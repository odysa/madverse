// Opt-in reproduction for #340, based on Eclipsemos' #341.
// Start Vite with npm run dev -- --port 5174. Set CHROME to the local
// Chrome executable, then run node tests/arrival-arc.mjs --arc on the Intel
// machine. Keep Chrome in front and report the driver alongside the output.
// Omit --arc for a headless smoke check. Pass on or off to isolate one case.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const args=process.argv.slice(2),arc=args.includes('--arc');
const modes=args.filter(a=>a!=='--arc');
const width=Number(process.env.WIDTH||(arc?1280:360)),height=Math.round(width*9/16);
const timeout=Number(process.env.TIMEOUT||(arc?180000:1200000));
async function run(rt){
  assert(['on','off'].includes(rt));
  const url=new URL(process.env.URL||'http://127.0.0.1:5174/');
  url.search=new URLSearchParams({start:'terrace',mode:'walk',quality:'balanced',rt});
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
    headless:!arc,args:arc?[]:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width,height}});
    page.setDefaultTimeout(timeout);
    await page.routeWebSocket(u=>u.protocol==='ws:'&&u.host===url.host,()=>{});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      // Keep losses recorded even if the browser restores this context.
      document.addEventListener('webglcontextlost',e=>{
        if(e.target.id==='game')window.lostAt=window.tour?.game.frame??0
      },true)
    });
    await page.goto(url.href);
    await page.waitForFunction(()=>!!window.tour||window.lostAt!==undefined,null,{timeout:180000});
    const renderer=await page.evaluate(()=>{
      if(window.lostAt!==undefined)throw Error('WebGL context lost before Play');
      const gl=tour.game.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
      return gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)
    });
    console.log({rt,chrome:browser.version(),renderer,width,height});
    if(arc)assert.match(renderer,/Intel.*Arc/i,'Check the Chrome GPU and driver before retesting');
    await page.locator('#play').click();
    for(const flying of [false,true]){
      if(flying)await page.keyboard.press('u');
      // Count actual outdoor renders after each transition. Ray history
      // resets on camera cuts and never advances when tracing is off.
      const state=await page.waitForFunction(({flying,rt})=>{
        const {game:g,view}=tour,gl=g.renderer.getContext();
        if(window.lostAt!==undefined||gl.isContextLost())throw Error('WebGL context lost at frame '+(window.lostAt??g.frame));
        if(view()==='loading')return;
        if(view()!=='game')throw Error('Returned to '+view()+' at frame '+g.frame);
        if(g.drone.flying!==flying)throw Error('Unexpected drone state');
        if(g.q!==1||g.settings.rays!==rt)throw Error('Unexpected graphics settings');
        if(g.rays.failed)throw Error('Ray worker failed');
        const jobs=g.stream.jobs.length;
        if(window.phase?.flying!==flying)window.phase={flying,start:g.frame,backlog:jobs};
        const frames=g.frame-window.phase.start;
        if(jobs||g.roads.jobs.length||g.life.street.todo.length||g.drone.takeoff||frames<12)return;
        if(rt==='on'&&(!g.rays.active||!g.optics.u.rayStrength.value))return;
        const masks={36:0,68:0};
        for(const {node} of g.stream.active.values()){
          const image=node?.material?.uniforms?.groundMap?.value?.image;
          if(!image||!(image.width in masks))continue;
          if(!image.getContext('2d').getContextAttributes().willReadFrequently)
            throw Error('Missing CPU hint on '+image.width+' px terrain mask');
          masks[image.width]++
        }
        return {flying,frames,backlog:window.phase.backlog,masks,quality:g.q,rt:g.settings.rays,
          active:g.rays.active,traced:g.optics.rays.frames>0,error:gl.getError()}
      },{flying,rt});
      const result=await state.jsonValue();
      console.log(result);
      assert.equal(result.active,rt==='on');
      assert.equal(result.traced,rt==='on');
      assert.equal(result.error,0);
      assert(result.masks[36]&&result.masks[68]);
      if(!flying)assert(result.backlog>0,'Expected distant scenery to stream after arrival');
      assert.deepEqual(errors,[])
    }
  }finally{await browser.close()}
}
// A failed RT-on run must still leave a clean browser for the RT-off control.
for(const rt of modes.length?modes:['on','off']){
  try{await run(rt)}
  catch(error){console.error('Failed with RT',rt,error);process.exitCode=1}
}

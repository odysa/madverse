// Run against the dev server with hardware acceleration. On Intel Arc the
// first frame succeeded, then the GPU process exited as distant tiles loaded.
import assert from 'node:assert/strict';
import {launch} from './screen.mjs';

const url=new URL(process.env.URL||'http://127.0.0.1:5174/');
url.search=new URLSearchParams({start:'terrace',mode:'walk',quality:'balanced',rt:'on'});
process.env.URL=url.href;
const {browser,page,errors,start,click}=await launch();
try{
  await page.waitForFunction(()=>window.tour,null,{timeout:90000});
  await page.evaluate(()=>{
    tour.game.canvas.addEventListener('webglcontextlost',()=>{window.lostContext=true});
  });
  await start();
  for(const flying of [false,true]){
    if(flying)await click('#drone-button');
    await page.waitForFunction(flying=>{
      const g=tour.game;
      return window.lostContext||g.drone.flying===flying&&!g.stream.jobs.length&&g.optics.rays.frames>=30;
    },flying,{timeout:90000});
    const state=await page.evaluate(()=>{
      const g=tour.game,gl=g.renderer.getContext();
      return {lost:!!window.lostContext||gl.isContextLost(),error:gl.getError(),view:tour.view(),quality:g.q};
    });
    assert.deepEqual(state,{lost:false,error:0,view:'game',quality:1});
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}

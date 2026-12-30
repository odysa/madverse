// Compare the initial view to a full stream at the same instant.
import {launch} from './screen.mjs';
import assert from 'node:assert/strict';
const mobile=process.env.MOBILE==='1';
const {browser,page,errors}=await launch(...(mobile?[378,686,true]:[848,468,false]));
try{
  await page.waitForFunction(()=>window.tour,null,{timeout:60000});
  // Fail the second upload while the worker is still busy. A retry must
  // neither race that plan nor send the first, already released array.
  const retry=await page.evaluate(async()=>{
    const game=Object.create(Object.getPrototypeOf(tour.game));
    const uploads=[],events=[];
    const map=name=>({value:{name,image:{data:new Uint8Array([1])}}});
    const u={palette:map('color'),reliefMap:map('relief'),closeTex:map('close')};
    let done;
    const plan=new Promise(resolve=>done=resolve);
    Object.assign(game,{
      outdoors:true,light:{u},state:{},settings:{},relocate(){},size(){},player:{camera(){}},
      stream:{prime(){events.push('plan');return plan}},
      renderer:{initTexture(texture){
        if(!texture.image.data)throw Error('Missing bytes');
        uploads.push(texture.name);
        if(uploads.length===2){
          setTimeout(()=>{events.push('ready');done()},0);
          throw Error('Test upload failure')
        }
      }},
      render(){events.push('draw')}
    });
    const first=game.arrive().catch(error=>events.push(error.message));
    if(!events.length||uploads.length!==1)throw Error('District planning and uploads did not start together');
    await first;
    await game.arrive();
    return {events,uploads}
  });
  assert.deepEqual(retry,{events:['plan','ready','Test upload failure','plan','draw'],uploads:['color','relief','relief','close']});
  const places=process.argv.slice(2);
  // The Mall and the Armory entrance reuse the same Red Gym partitions,
  // initially distant at the Mall and then directly in front of the camera.
  for(const where of places.length?places:['terrace','lakeshore','library','uw-343','bascom']){
    const info=await page.evaluate(async where=>{
      const {game:g,atlas,state,settings}=tour;
      settings.quality='auto';
      const p=atlas.directory.resolve(where);
      if(!p)throw Error('Unknown viewpoint '+where);
      const s=g.stream,gl=g.renderer.getContext(),progress=[];
      const t=performance.now();
      await g.arrive(p,k=>progress.push(k));
      const t1=performance.now();
      const copy=()=>{
        const bytes=new Uint8Array(g.canvas.width*g.canvas.height*4);
        gl.readPixels(0,0,g.canvas.width,g.canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
        return bytes
      };
      const firstShown=copy(),before=s.active.size,backlog=s.jobs.length;
      const t2=performance.now(),minDist=Math.min(...s.jobs.map(j=>j.d));
      // Redraw before loading anything else to isolate first-frame
      // material changes from geometry left on the background queue.
      g.optics.temporal.reset();
      g.optics.rays.reset();
      g.optics.render(g.scene,g.camera,g.time,g.q);
      const first=copy();
      s.step(state.x,state.z,true,g.camera);
      g.optics.temporal.reset();
      g.optics.rays.reset();
      g.optics.render(g.scene,g.camera,g.time,g.q);
      const last=copy();
      let changed=0,dev=0,switched=0;
      for(let i=0;i<last.length;i+=4){
        const error=Math.max(...[0,1,2].map(k=>Math.abs(first[i+k]-last[i+k])));
        if(error>9)changed++;
        if(Math.max(Math.abs(firstShown[i]-first[i]),Math.abs(firstShown[i+1]-first[i+1]),
          Math.abs(firstShown[i+2]-first[i+2]))>9)switched++;
        dev+=error
      }
      let registered=0;
      for(const [id,entry] of s.active)if(entry.forest){
        registered+=Number(entry.forest.tiles.has(id));
        if(!entry.forest.node?.parent)throw Error('Orphan canopy '+id)
      }
      const indexCount=Array.from(s.forests.values()).reduce((n,a)=>n+a.tiles.size,0);
      const palette=g.light.u.palette.value.image.width,close=g.light.u.closeTex.value.image.width;
      for(const key of ['palette','reliefMap','closeTex']){
        if(g.light.u[key].value.image.data)throw Error('Retained CPU texture after upload: '+key)
      }
      return {where,progress:progress.length,order:progress.every((n,i)=>n>=(progress[i-1]||0))&&progress.at(-1)===1,
        before,backlog,minDist,compact:g.compact,palette,close,indexCount,registered,
        residual:s.jobs.length,loadMs:Math.round(t1-t),readMs:Math.round(t2-t1),
        software:g.software,switched:switched*4/last.length,changed:changed*4/last.length,deviation:dev*4/last.length,gl:gl.getError()}
    },where);
    console.log(JSON.stringify(info));
    assert.equal(info.residual,0);
    assert.equal(info.order,true);
    assert.equal(info.registered,info.indexCount);
    assert.equal(info.gl,0);
    assert.equal(info.compact,mobile);
    assert.equal(info.palette,mobile?256:512);
    assert.equal(info.close,mobile?512:1024);
    assert.ok(!info.backlog||info.minDist>=158);
    if(info.software)assert.ok(info.switched<.001,'Visible material change on the first frame at '+where);
    assert.ok(info.changed<.004,'Deferred chunks changed the view');
    assert.ok(info.deviation<.27,'Visible difference after streaming')
  }
  // A late arrival must not cover the recovery prompt with a game whose
  // GPU textures are gone. A second Play cannot reuse the old renderer.
  const visits=await page.evaluate(async()=>{
    const {game,travel,view}=tour;
    let entries=0;
    game.arrive=async()=>{
      entries++;
      game.canvas.dispatchEvent(new Event('webglcontextlost',{cancelable:true}))
    };
    for(let i=0;i<2;i++){
      await travel();
      if(view()!=='title'||!document.querySelector('#hud').hidden||
        !document.querySelector('#panel[open] [data-do=reload]'))throw Error('Lost graphics resumed');
      document.querySelector('#panel [data-do=dismiss]').click()
    }
    return entries
  });
  assert.equal(visits,1);
  assert.deepEqual(errors,[])
}finally{await browser.close()}

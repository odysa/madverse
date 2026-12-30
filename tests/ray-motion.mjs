// Exercise the real simulation, moving BVHs, partial float texture uploads
// and water/traffic reflections through successive in-game frames.
import {launch} from './screen.mjs';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
const mobile=process.env.MOBILE==='1';
const {browser,page,errors}=await launch(+process.env.WIDTH||568,+process.env.HEIGHT||320,mobile);
try{
  await page.waitForFunction(()=>window.tour,null,{timeout:90000});
  const modes=process.argv.length>2?process.argv.slice(2):['terrace','steps','avenue','kayak','sailing','redgym'];
  for(const id of modes){
    const {images,stats}=await page.evaluate(async({id,q,frames,mobile})=>{
      const {game:g,atlas,state,settings}=tour;
      const {optics:o,light:{u},renderer:r}=g,gl=r.getContext();
      const water=id==='kayak'||id==='sailing'||id==='open';
      state.mode=water?'kayak':id==='recumbent'?'recumbent':'walk';
      settings.rays='on';settings.quality=q;
      settings.reduce=false;g.time=12;
      const where=name=>atlas.pins.find(p=>p.place.id===name).place;
      const spot=id==='kayak'?{x:47.4,z:-4.786,yaw:256,pitch:-14}:
        id==='sailing'?{x:4.2,z:-40.95,yaw:183,pitch:-9}:
        id==='open'?{x:-270,z:-316,yaw:121,pitch:-24}:
        id==='recumbent'?where('lakeshore'):where(id);
      g.place(spot);
      if(!await g.rays.ready())throw Error('No ray field at '+id);
      const image=u.rayAtlas.value;
      const start=g.rays.start,generation=g.rays.stats.generation;
      const stats=[],images=[];
      const pixel=new Uint8Array(4);
      let first;
      if(water){
        g.player.forward=4.12;g.player.speed=4.12;
        g.player.keys.add('KeyW');g.kayak.phase=.16;g.kayak.effort=.85
      }
      for(let i=0;i<frames;i++){
        const t=performance.now();
        const dt=water?.091:.076;
        if(water)g.player.tick(dt);
        const uploads=[],submit=gl.texSubImage2D,ready=image.userData.ready;
        gl.texSubImage2D=function(...args){
          if(args[4]===image.image.width&&args[6]===gl.RGBA&&args[7]===gl.FLOAT&&
            args[8]?.buffer===image.image.data.buffer)uploads.push(args.slice(2,6));
          return submit.apply(this,args)
        };
        try{g.render(dt)}finally{gl.texSubImage2D=submit}
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        const ms=Math.round(performance.now()-t);
        const {rows,people,faces,refitMs,rigid}=g.rays.people.stats||{};
        const range=u.rayMoving.value.toArray();
        const info={ms,rows,people,faces,refit:+(refitMs||0).toFixed(2),rigid,range,uploads};
        if(ready){
          const expected=rows?[[0,start/image.image.width,image.image.width,rows]]:[];
          if(JSON.stringify(uploads)!==JSON.stringify(expected))throw Error('Unexpected motion upload '+JSON.stringify(info))
        }
        if(gl.getError()!==0)throw Error('WebGL error '+id+' '+i);
        if(!image.userData.ready||image!==u.rayAtlas.value||generation!==g.rays.stats.generation)throw Error('unexpected reallocation at '+id);
        if(range[1]&&(!(range[0]===start&&range[1]>start)||image.updateRanges.length))throw Error('dynamic atlas not updated');
        if(!o.rays.frames||!o.u.rayStrength.value)throw Error('No ray samples');
        if(!i)first=image.image.data.slice(start*4);
        else info.changed=first.some((v,j)=>v!==image.image.data[start*4+j]);
        if(water){
          if(!g.world.onWater(state.x,state.z))throw Error('Kayak beached');
          if(!g.kayak.afloat||rigid<2)throw Error('Kayak lost rigid members');
          info.stroke=g.weather.wake.next;
          info.x=+state.x.toFixed(2);info.z=+state.z.toFixed(2)
        }
        if(i===0||i===frames-1)images.push(g.canvas.toDataURL('image/jpeg',.983));
        stats.push(info)
      }
      g.player.stop();
      if(water&&!stats.at(-1).changed)throw Error('Rigid mesh not refitted');
      if(!mobile&&q!=='0'&&id==='terrace'&&!stats.some(frame=>frame.people>0))throw Error('No skinned mesh within range');
      return {stats,images}
    },{id,q:process.env.Q||'1',frames:+process.env.FRAMES||4,mobile});
    console.log(id,JSON.stringify(stats[0]),JSON.stringify(stats.at(-1)));
    for(const [i,url] of images.entries()){
      const path=(process.env.OUT||'../scratch')+'/'+(process.env.TAG||'motion-')+id+'-'+i+'.jpg';
      writeFileSync(path,Buffer.from(url.split(',')[1],'base64'))
    }
    assert.deepEqual(errors,[])
  }
}finally{await browser.close()}

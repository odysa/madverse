import {nativeKernels} from './walk-bridge.js';
import {drawOrder} from './draw-kernel.js';
import {CODE} from './room-wire.js';
import {snackMap,writeSnack} from './native-snack.js';
import {writeRider} from './native-rider.js';
import {writeMachine} from './native-machine.js';
import {writeVisitor} from './native-visitors.js';
import {writeContacts} from './native-contact.js';
import {writeBuckyShadow} from './native-bucky.js';
import {writeTraffic} from './native-traffic.js';
import {writeWaterfront,waterfrontPass} from './native-waterfront.js';
import {NativeRays} from './native-rays.js';
import {NativeTemporal} from './native-temporal.js';
import {RayBudget} from './ray-budget.js';
import {wantsCoverage} from './native-coverage.js';
import {blockFormat} from './native-blocks.js';
import {lawnCompute} from './native-lawn-compute.js';
import {packLawn} from './native-lawn.js';
import {Frustum,Matrix4,Vector3} from 'three';
import {gpuTiming} from './native-timing.js';
import {profiling} from '../devtool/perf/enabled.js';
import {MeshCache} from './native-mesh.js';
import {classify,depthKind} from './native-surface.js';
import {pipelines} from './native-passes.js';
import {cameraBytes} from './native-shader.js';
import {ClusterLight} from './cluster-light.js';
import {updateParticles,particleState} from './particles.js';
import {MotorcyclePass} from './native-motorcycle.js';
import {DistrictView} from './district-view.js';
import {nativeEnvironment,nativeWeather,writeNativeWeather,updateEnvironment,nativeShadows} from './native-environment.js';
import {ranges} from './cascades.js';

const textureUsage=()=>GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING;
const uniform=(device,size)=>device.createBuffer({size,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
const stride=768,capacity=1024,actorPoses=15*512;
// Traverse once. Group order is also the tie-breaker in the draw sort.
export function drawLists(g,scene,cam,frustum,center,shadow,outside){
  const opaque=[],alpha=[],leaves=[],lanterns=[],glows=[],particles=particleState(g);
  scene.traverseVisible(o=>{
    // Visiting anglers submit a non-indexed continuous line strip.
    const line=!shadow&&o.isLine&&o.material?.isLineBasicMaterial&&!o.isLineSegments&&!o.isLineLoop;
    if((!o.isMesh&&!line)||!cam.layers.test(o.layers)||o===g.weather?.sky||o===g.weather?.water||o===g.fireworks?.mesh||o===particles?.rain||o===particles?.points)return;
    const geo=o.geometry;
    if(!geo.attributes.position?.count||!geo.drawRange.count)return;
    const instances=o.isInstancedMesh?o.count:1;
    if(!instances||o.frustumCulled&&!frustum.intersectsObject(o))return;
    if(o.name==='Lights at night'||(geo.attributes.source?.itemSize===4&&geo.attributes.tint)){if(outside)glows.push(o);return}
    if(geo.attributes.leafOrigin){if(outside)leaves.push(o);return}
    if(geo.attributes.emitter){if(outside)lanterns.push(o);return}
    const range=geo.drawRange;
    const total=(shadow?geo.userData.casterCount:null)??geo.index?.count??geo.attributes.position.count;
    const add=(m,start=0,length=total)=>{
      if(!m?.visible)return;
      const first=Math.max(range.start,start);
      const count=Math.min(range.start+range.count,start+length,total)-first;
      if(count<3)return;
      const sphere=o.boundingSphere||geo.boundingSphere;
      const z=shadow||!sphere?0:center.copy(sphere.center).applyMatrix4(o.matrixWorld).distanceToSquared(cam.position);
      (!shadow&&m.transparent?alpha:opaque).push({o,g:geo,m,first,count,instances,z,order:o.renderOrder})
    };
    if(Array.isArray(o.material))for(const group of geo.groups)add(o.material[group.materialIndex],group.start,group.count);
    else add(o.material)
  });
  return {opaque,alpha,leaves,lanterns,glows}
}

export async function openNative(canvas,allowSoftware=false){
  if(!navigator.gpu)return null;
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
  if(!adapter||!allowSoftware&&(adapter.info?.isFallbackAdapter||adapter.isFallbackAdapter))return null;
  const stats=new URLSearchParams(location.search).get('stats')==='1';
  const wantTiming=stats||profiling;
  const blocks=new URLSearchParams(location.search).get('ktx2')==='1'&&blockFormat(adapter.features);
  const requiredFeatures=[];
  if(wantTiming&&adapter.features.has('timestamp-query'))requiredFeatures.push('timestamp-query');
  if(blocks)requiredFeatures.push(blocks.feature);
  let d;
  try{d=await adapter.requestDevice({requiredFeatures})}
  catch(error){
    if(!requiredFeatures.length)throw error;
    d=await adapter.requestDevice()
  }
  const info=adapter.info;
  const meta={
    vendor:info?.vendor||'',
    architecture:info?.architecture||'',
    device:info?.device||'',
    description:info?.description||'',
    isFallbackAdapter:!!(info?.isFallbackAdapter||adapter.isFallbackAdapter)
  };
  try{return new NativeRenderer(canvas,d,meta,stats)}
  catch(error){d.destroy();throw error}
}

class NativeRenderer{
  constructor(canvas,d,adapter,stats=false){
    this.domElement=canvas;this.device=d;this.adapter=adapter;this.isNativeGPU=true;
    this.blocks=blockFormat(d.features);
    this.capabilities={maxTextureSize:d.limits.maxTextureDimension2D};
    this.timer=gpuTiming(d,30,{active:stats,pinned:stats});this.matrices=new Map();
    this.frames=0;this.errors=[];this.cache=new MeshCache(d);
    this.frustum=new Frustum();this.matrix=new Matrix4();this.inverse=new Matrix4();
    this.center=new Vector3();this.district=new DistrictView();
    this.pages=[];this.maxViews=32;this.cameraData=new Float32Array(stride*this.maxViews/4);
    this.retire=[];
    // Keep room for the tackle overlay and ripples even in a full crowd.
    this.skin=new Float32Array((actorPoses+96)*16);
    this.poses=d.createBuffer({size:this.skin.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
    this.cameras=uniform(d,this.cameraData.byteLength);
    this.format=navigator.gpu.getPreferredCanvasFormat();
    this.optics={primaryScale:1,wide:true,rays:new NativeRays(this),rayBudget:new RayBudget(),reflections:{},
      clusters:new ClusterLight(),u:{exposure:{value:1}}};
    this.optics.temporal=new NativeTemporal(this.optics.u);
    this.info={render:{calls:0,triangles:0,frame:0},memory:{geometries:0,textures:0},reset:()=>{
      this.info.render.calls=this.info.render.triangles=0;this.info.render.frame++;
      this.info.memory.geometries=this.cache?.entries?.size??0
    }};
    d.addEventListener('uncapturederror',e=>{
      if(this.context&&this.errors.length>=2)this.recover(e.error.message);
      if(this.errors.length<12){this.errors.push(e.error.message);console.error(e.error.message)}
    });
    this.gate={ready:()=>this.pending<2,submit(){}};this.pending=0;
    d.lost.then(info=>{
      // Initialization also disposes abandoned devices. Only the live
      // renderer must restart when the underlying device goes away.
      if(this.context&&!this.game?.cancelled)this.recover(info.message||info.reason)
    });
  }
  async prepare(game){
    this.game=game;nativeEnvironment(game);
    if(new URLSearchParams(location.search).get('gpuLawn')==='1'&&this.device.limits.maxComputeInvocationsPerWorkgroup>=256){
      try{
        this.lawn=await lawnCompute(this.device);
        this.cache.computeLawn=true
      }catch(error){console.warn('Using CPU lawn visibility',error)}
    }
    this.p=await pipelines(this.device,game,this.format);
    await this.p.post.prepare(this.optics.temporal);
    // writeTexture has consumed these CPU staging arrays by now. Keep
    // the palette, which the vegetation generators still read.
    for(const key of ['closeTex','reliefMap']){
      const map=game.light.u[key]?.value;
      map?.onUpdate?.(map)
    }
    this.context=this.domElement.getContext('webgpu');
    if(!this.context)throw Error('WebGPU canvas unavailable');
    this.context.configure({device:this.device,format:this.format,alphaMode:'opaque'});
    if(this.errors.length)throw Error(this.errors[0]);
    this.domElement.dataset.backend='native'
  }
  recover(reason){
    if(this.restarting)return;
    this.restarting=true;
    console.warn('WebGPU device unavailable',reason);
    location.replace(recoveryURL(location.href,this.game))
  }
  setSize(w,h){this.domElement.width=w;this.domElement.height=h}
  cockpit(){return this.motorcycle??=new MotorcyclePass(this)}
  getRenderTarget(){return this.target}
  setRenderTarget(t){
    // Keep all dirty tiles of an atlas inside one render pass. Mobile GPUs
    // can retain the attachment until we move to the next atlas.
    if(this.target!==t&&this.shadowPass){
      this.shadowPass.end();this.shadowPass=null
    }
    this.target=t
  }
  // The cascade scheduler requests a scissored clear. WebGPU loadOp acts
  // on the entire attachment, so clear each dirty rectangle by drawing it.
  clear(){this.clearTile=true}
  createSnackShadow(size){return snackMap(this,size,capacity)}
  clearDepth(){this.overlay=true}
  cockpitDepth(){
    if(!this.overlayDepth){
      this.overlayDepth=this.device.createTexture({label:'Cockpit depth',size:[this.color.width,this.color.height],
        format:'depth24plus',usage:textureUsage()});
      this.overlayView=this.overlayDepth.createView()
    }
    return this.foreground=this.overlayView
  }
  updateWeather(game,dt){
    nativeWeather(game);
    updateParticles(game,dt)
  }
  shadows(pos,force){nativeShadows(this.game,pos,force)}
  begin(){
    updateEnvironment(this.game);
    const {device:d,domElement:{width:w,height:h},game:g,p}=this;
    this.foreground=null;
    this.optics.rays.begin();
    this.timer?.begin(this.frames);
    this.lawn?.begin();
    this.encoder=d.createCommandEncoder({label:'Campus frame'});
    this.matrices.clear();this.shadowPasses=0;
    this.cache.begin(true);this.count=0;this.bones=0;this.views=0;this.overlay=false;this.target=null;
    if(!this.color||w!==this.color.width||h!==this.color.height){
      this.color?.destroy();this.depth?.destroy();
      const make=format=>d.createTexture({format,size:[w,h],usage:textureUsage()|GPUTextureUsage.COPY_DST});
      this.overlayDepth?.destroy();this.overlayDepth=this.overlayView=null;
      this.optics.image=this.color=make('rgba16float');this.depth=make('depth24plus');
      this.hdr=this.color.createView();this.z=this.depth.createView()
    }
    const high=wantsCoverage(g);
    if(high&&!p.high&&!this.compilingHigh){
      this.compilingHigh=p.prepareHigh().catch(error=>this.recover(error))
    }
    this.multisample=high&&p.high?p.high.coverage.resize(w,h):null;
    if(!high)p.high?.coverage.destroy();
    this.optics.samples=this.multisample?4:1;
    const {width,height}=g.light.target;
    if(this.atlas?.width!==width||this.atlas?.height!==height){
      this.atlas?.destroy();
      this.atlas=d.createTexture({size:[width,height],format:'depth24plus',usage:textureUsage()});
      this.casters?.destroy();
      this.casters=d.createTexture({size:[width,height],format:'r8unorm',usage:textureUsage()});
      this.casterView=this.casters.createView();
      this.maps=this.atlas.createView();this.receiver=p.receivers(this.maps,this.casterView);g.light.last=null
    }
    p.sky.update();
    const c=this.optics.clusters;
    if(g.interior)c.count=0;
    else c.update(g,g.camera,w,h,true);
    p.cluster(this.encoder,g.camera,w,h,c,this.timer)
  }
  cameraGroup(buffer){
    return this.device.createBindGroup({layout:this.p.layout,entries:[
      {binding:0,resource:{buffer:this.cameras,size:cameraBytes}},
      {binding:1,resource:{buffer,size:192}},
      {binding:2,resource:{buffer:this.poses}}
    ]})
  }
  view(cam,mode){
    if(this.views>=this.maxViews){
      this.maxViews*=2;
      const next=new Float32Array(stride*this.maxViews/4);
      next.set(this.cameraData);
      this.cameraData=next;
      this.retire.push(this.cameras);
      this.cameras=uniform(this.device,next.byteLength);
      for(const page of this.pages)if(page)page.group=this.cameraGroup(page.buffer)
    }
    const {game:g,cameraData:data}=this,u=g.light.u;
    const off=this.views++*stride,j=off/4;
    const vp=this.matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(vp);
    vp.toArray(data,j);this.inverse.copy(vp).invert().toArray(data,j+16);
    (mode===3?cam:g.camera).position.toArray(data,j+32);data[j+35]=g.time;
    writeNativeWeather(data,j,g.light);
    const dusk=u.dusk.value.z;
    data.set([1,1-.33*dusk,1-.55*dusk,this.optics.u.exposure.value],j+44);
    data.set([this.color.width,this.color.height,mode?0:this.optics.clusters.count,mode],j+52);
    for(let i=0;i<4;i++){
      u.cascadeVP.value[i].toArray(data,j+56+i*16);
      const t=u.cascadeTile.value[i];
      t.toArray(data,j+120+i*4);
      data[j+123+i*4]=2*Math.ceil(1.012*ranges[i]+[1,2,6,32][i])/t.z
    }
    g.landscape?.grade?.corner.toArray(data,j+140);
    data[j+142]=Math.max(1,Math.min(8,cam.projectionMatrix.elements[5]*.625));
    data[j+143]=g.q;
    if(g.light.last&&u.shadowOrigin?.value){
      const o=u.shadowOrigin.value;
      data[j+59]=o.x;data[j+63]=o.y;data[j+67]=o.z;data[j+139]=1
    }else data[j+139]=0;
    return off
  }
  page(id){
    if(this.pages[id])return this.pages[id];
    const buffer=uniform(this.device,capacity*256);
    return this.pages[id]={group:this.cameraGroup(buffer),buffer,data:new Float32Array(capacity*64)}
  }
  draw(pass,list,scene,cam,view,shadow,receiver=null,eye=this.p){
    const {p,cache}=this;
    let pipeline,last,lighting;
    for(const item of list){
      const {o,g,m,first,count}=item,a=g.attributes;
      let instances=item.instances,start=0,packed=false;
      const indirect=item.indirectOffset!==undefined;
      if(!indirect&&!shadow&&m.uniforms?.tufts&&o.isInstancedMesh&&o.instanceColor&&
         (o.name==='Lawn'||o.name==='Meadow shoots'||o.name==='Border grass'||o.name==='Hedge leaves')&&
         cache.turfUsed+instances*20<=cache.turf.length){
        start=cache.turfUsed;
        const end=packLawn(o,this.game.camera.position,this.game.q,this.frustum.planes,cache.turf,start);
        if(end===start)continue;
        cache.turfUsed=end;instances=(end-start)/20;packed=true;
        cache.lawnBuffer??=this.device.createBuffer({label:'Visible lawn',size:cache.turf.byteLength,
          usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST})
      }
      const fade=m.uniforms?.levelCoverage&&Object.hasOwn(o,'onBeforeRender');
      if(fade)o.onBeforeRender(this,scene,cam,g,m);
      const info=shadow?{kind:depthKind(m,this.game.light)}:classify(m,g,o);
      if(fade)o.onAfterRender(this,scene,cam,g,m);
      if(info.skip&&!shadow)continue;
      const cut=shadow&&info.kind!==0;
      const mesh=cache.mesh(g,shadow,cut);
      const waterside=info.waterfront?waterfrontPass(eye.waterfront,info):null;
      let next=receiver??waterside;
      if(!next){
        if(shadow)next=cut?(mesh.vertex?p.leaves:p.cutLean):mesh.vertex?p.shadow:p.lean;
        else next=eye.getPipeline(info.kind,!!info.transparent)
      }
      if(next!==pipeline){
        pipeline=next;pass.setPipeline(next);last=null;
        lighting=null
      }
      if(!shadow){
        const lights=info.kind===64?m.uniforms.snackMap.value?.receiver??this.receiver:this.receiver;
        if(lights!==lighting){pass.setBindGroup(2,lights);lighting=lights}
      }
      const idx=this.count++,page=this.page(Math.floor(idx/capacity)),data=page.data,k=idx%capacity*64;
      o.matrixWorld.toArray(data,k);
      if(!shadow||cut){
        const c=m.color;
        data.set([c?.r??1,c?.g??1,c?.b??1,m.opacity??1],k+16);
        data.set([info.kind,a.tile||a.coat?1:0,a.tint||a.color||a.coat?1:0,a.normal?1:0],k+20);
        data.set(info.extra||[0,0,0,0],k+24);data[k+28]=info.kind===28||info.kind===10?info.prop||0:info.kind===7?0:info.extra?.[3]||0;
        if((info.kind===64||info.kind===65)&&!writeSnack(this,data,k,m))continue;
        if(info.kind===7&&!writeRider(this,data,k,m.uniforms))continue;
        if(info.kind===9)writeTraffic(data,k+32,m.uniforms);
        const rig=a.jointIds?m.uniforms?.skin?.value:
          a.skinIndex&&info.kind===66?m.uniforms?.pose?.value:
          a.joint&&info.kind===14?m.uniforms?.pose?.value:
          a.joint&&info.kind===62?m.uniforms.moves.value:null;
        data[k+31]=o.isInstancedMesh?1:0;
        data[k+29]=0;data[k+30]=o.isInstancedMesh&&a.hinge?1:0;
        if(rig&&this.bones+rig.length<=actorPoses){
          data[k+29]=1+this.bones;
          for(const bone of rig)bone.toArray(this.skin,16*this.bones++)
        }
        if(info.waterfront)writeWaterfront(this,info.kind,m.uniforms,data,k);
        if(!shadow&&(info.kind===62||info.kind===63)&&!writeMachine(this,data,k,o,m))continue;
        if(!shadow&&info.kind===8&&(!rig||!data[k+29]||!writeVisitor(this,data,k,m)))continue;
        if(!shadow&&info.kind===66&&a.skinIndex&&(!rig||!data[k+29]))continue;
        if(!shadow&&info.kind===67&&!writeBuckyShadow(this,data,k,m))continue;
        if(!shadow&&(info.kind===60||info.kind===61)&&
          !writeContacts(this,data,k,m.uniforms.bodies.value.image))continue;
        const group=p.surface.forMaterial(m);
        if(last!==group){pass.setBindGroup(1,group);last=group}
      }
      pass.setBindGroup(0,page.group,[view,k*4]);
      pass.setVertexBuffer(0,mesh.vertex||mesh.depth);
      if(indirect)pass.setVertexBuffer(1,this.lawn.output,item.lawnOffset);
      else pass.setVertexBuffer(1,packed?cache.lawnBuffer:cache.instance(o),start*4);
      if(g.index){
        pass.setIndexBuffer(mesh.index,mesh.format);
        if(indirect)pass.drawIndexedIndirect(this.lawn.indirect,item.indirectOffset);
        else pass.drawIndexed(count,instances,first)
      }else pass.draw(count,instances,first);
      if(!o.isLine)this.info.render.triangles+=Math.floor(count/3)*instances;
      this.info.render.calls++
    }
  }
  render(scene,cam){
    if(this.target||this.overlay)return this.drawScene(scene,cam);
    // The shadow atlas, mirror cameras and simulation have already advanced.
    // Only the eye pass is repeated for the four shutter samples. Submit
    // each sample before replacing the shared camera and parameter buffers.
    const temporal=this.optics.temporal;
    if(!cam.parent)cam.updateMatrixWorld();
    temporal.configure(this,scene,cam);
    for(let i=0;i<temporal.exposures;i++){
      if(i)this.begin();
      temporal.start(cam,i);
      try{this.drawScene(scene,cam)}
      finally{temporal.restore(cam)}
      if(i+1<temporal.exposures)this.finish(false)
    }
  }
  drawScene(scene,cam){
    const {game:g,p,encoder}=this;
    const shadow=!!this.target,overlay=this.overlay;
    const outside=!shadow&&!overlay&&!g.interior;
    if(scene.matrixWorldAutoUpdate&&!this.matrices.has(scene)){
      scene.updateMatrixWorld();this.matrices.set(scene,true)
    }
    if(!cam.parent)cam.updateMatrixWorld();
    const view=this.view(cam,overlay?2:g.interior?1:0);
    const {opaque,alpha,leaves,lanterns,glows}=drawLists(g,scene,cam,this.frustum,this.center,shadow,outside);
    if(shadow){
      const {x,y,z:w}=this.target.viewport;
      if(!this.shadowPass)this.shadowPasses++;
      const pass=this.shadowPass??=encoder.beginRenderPass({label:'Shadow atlas',
        colorAttachments:[{view:this.target===g.light.target?this.casterView:p.fields.dummy,
          loadOp:'load',storeOp:this.target===g.light.target?'store':'discard'}],
        timestampWrites:this.timer?.pass(this.target===g.light.target?'sun':'lamp'),
        depthStencilAttachment:{view:this.target===g.light.target?this.maps:p.fields.maps,depthLoadOp:'load',depthStoreOp:'store'}});
      pass.setViewport(x,y,w,w,0,1);pass.setScissorRect(x,y,w,w);
      if(this.clearTile){
        pass.setPipeline(p.clear);pass.setBindGroup(0,this.page(0).group,[view,0]);pass.draw(3);this.clearTile=false
      }
      this.draw(pass,opaque,scene,cam,view,true);return
    }
    const ms=!overlay&&this.multisample;
    const eye=ms?p.high:p;
    const color={view:this.hdr,loadOp:overlay?'load':'clear',clearValue:[.18,.22,.27,1],storeOp:'store'};
    const fx=outside&&particleState(g),wet=fx&&(fx.rain?.visible||fx.points.visible);
    const rays=this.optics.rays;
    const trace=rays.active&&(outside||(overlay&&scene===g.kayak?.scene));
    if(outside&&this.lawn){
      this.lawn.prepare(this,opaque);
      this.lawn.prepare(this,alpha)
    }
    const pass=encoder.beginRenderPass({label:overlay?'Cockpit':'Campus',
      colorAttachments:[ms?{...color,view:ms.color,resolveTarget:this.hdr,storeOp:'discard'}:color],
      timestampWrites:this.timer?.pass(overlay?'cockpit':'scene'),
      depthStencilAttachment:{view:ms?ms.depth:overlay?this.cockpitDepth():this.z,depthLoadOp:'clear',depthClearValue:1,depthStoreOp:ms||outside||trace||this.optics.temporal.active?'store':'discard'}});
    const sort=nativeKernels('draw');
    this.draw(pass,drawOrder(opaque,false,sort),scene,cam,view,false,null,eye);
    if(outside){
      p.lake.draw(pass,this,g,view,ms?p.lake.high:undefined);
      pass.setPipeline(eye.skyPass);pass.setBindGroup(0,this.page(0).group,[view,0]);pass.setBindGroup(1,p.sky.group);pass.draw(3);
      eye.details.draw(pass,g,leaves,lanterns,view)
    }
    this.draw(pass,drawOrder(alpha,true,sort),scene,cam,view,false,null,eye);
    if(outside&&glows.length)eye.details.drawGlow?.(pass,g,glows,view);
    if(outside)eye.spray.draw(pass,g);
    if(outside)eye.fireworks.draw(pass,g);
    pass.end();
    if(ms)eye.coverage.resolve(encoder,this.z);
    if(outside)p.contact.render(this,view);
    else if(g.interior)p.contact.release();
    if(trace)rays.render(view,scene,cam,opaque,alpha,overlay);
    if(!overlay)this.particleInstances=0;
    if(wet){
      color.loadOp='load';
      const drops=encoder.beginRenderPass({label:'Weather',timestampWrites:this.timer?.pass('weather'),colorAttachments:[color]});
      this.particleInstances=p.weather.draw(drops,this.z,cam,this.color.width,this.color.height,fx);
      drops.end()
    }
  }
  world(scene,cam){
    const g=this.game;
    if(g.weather.water){
      g.weather.water.position.set(cam.position.x,0,cam.position.z);
      g.weather.water.updateMatrixWorld()
    }
    // Match WebGL's patch selection after the caster passes. Keep instances
    // visible from the reflected camera as well as from the main view.
    const quality=this.optics.capturing&&!g.software?Math.max(1,g.q):g.q;
    g.landscape.view.render(g.landscape.cells,cam,quality>0&&cam.position.y<15&&cam.position.z<135);
    this.p.lake.update(this,g,scene,cam,quality);
    this.p.surface.pond.update(this,g,scene,cam);
    this.district.draw(this,scene,cam,g.stream)
  }
  finish(present=true){
    const {encoder,device:d,game:g}=this;
    this.p.fields.update();
    this.p.post.draw(encoder,this.hdr,present?this.context.getCurrentTexture().createView():null,
      // Rooms are finished at a fixed exposure. The meter only reads outdoors.
      g.interior?1:this.optics.u.exposure.value,g.settings.bloom!==false,this.color.width,this.color.height,this.timer,
      this.optics.temporal,this.foreground);
    for(const old of this.retire){
      d.queue.writeBuffer(old,0,this.cameraData,0,Math.min(this.views*stride,old.size)/4)
    }
    d.queue.writeBuffer(this.cameras,0,this.cameraData,0,this.views*stride/4);
    for(let i=0;i*capacity<this.count;i++){
      const page=this.pages[i];
      d.queue.writeBuffer(page.buffer,0,page.data,0,Math.min(this.count-i*capacity,capacity)*64)
    }
    if(this.bones)d.queue.writeBuffer(this.poses,0,this.skin,0,16*this.bones);
    this.cache.uploadLawn();
    this.timer?.resolve(encoder);
    d.queue.submit([encoder.finish()]);
    for(const old of this.retire)old.destroy();
    this.retire.length=0;
    this.timer?.read();this.cache.flush();this.frames++;this.pending++;
    const memory=this.info.memory;
    memory.textures=this.p.surface.memory.count;
    memory.surfaceBytes=this.p.surface.memory.bytes;
    memory.meshBytes=this.cache.bytes+(this.cache.lawnBuffer?.size??0);
    memory.lawnComputeBytes=this.lawn?.bytes??0;
    this.info.render.indirectDraws=this.lawn?.draws??0;
    this.info.render.lawnCandidates=this.lawn?.roots??0;
    d.queue.onSubmittedWorkDone().then(()=>this.pending--,()=>this.pending--);
    this.encoder=null
  }
  destroy(){
    if(this.destroyed)return;
    this.destroyed=true;
    this.p?.destroy();
    this.optics.rays.release();
    this.optics.temporal.destroy();
    this.lawn?.destroy();
    this.cache.destroy();
    this.motorcycle?.uniform?.destroy();
    for(const page of this.pages)page?.buffer?.destroy();
    this.pages.length=0;
    for(const old of this.retire)old.destroy();
    this.retire.length=0;
    this.cameras?.destroy();this.poses?.destroy();
    this.color?.destroy();this.depth?.destroy();this.overlayDepth?.destroy();
    this.atlas?.destroy();this.casters?.destroy();
    this.context?.unconfigure?.();
    this.device.destroy()
  }
}

export function recoveryURL(href,game){
  const url=new URL(href);
  // Joining consumed the invitation. Restore the normal confirmation
  // flow on fallback, keeping the private code out of the HTTP request.
  const room=game?.friends?.room;
  if(room&&!room.closed&&!room.public&&CODE.test(room.code)){
    url.hash='room='+room.code;
    url.searchParams.set('piers',game.world.summerPiers?'summer':'fall')
  }
  url.searchParams.set('renderer','webgl2');
  return url
}

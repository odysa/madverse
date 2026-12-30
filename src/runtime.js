import * as T from 'three';
import {readCampus,clamp} from './geo.js';
import {loadPalette,loadDetails,Light,getImage} from './light.js';
import {plantMaterials,plantDetails,Drift} from './foliage.js';
import {loadCrowns} from './treeline.js';
import textureURL from './texture-worker.js?worker&url';
import {exposureAt,readLighting} from './irradiance.js';
import {Weather} from './weather.js';
import {breathe,prepareScenery} from './scenery-build.js';
import {WorldStream} from './stream.js';
import {prepareFacades} from './landmark-surfaces.js';
import {DistrictQueue} from './district-client.js';
import districtURL from './district-worker.js?worker&url';
import {Terrace} from './terrace.js';
import {Lake} from './lake.js';
import {Wildlife} from './wildlife.js';
import {drive} from './ramp.js';
import {Woodland,woodlandAssets} from './woodland.js';
import {Landscape} from './landscape.js';
import {Roadside} from './roadside.js';
import {ParkBridge} from './park-bridge.js';
import {Wayfinding} from './wayfinding.js';
import {loadVisitors} from './visitor-library.js';
import {CampusLife} from './life.js';
import {RayWorld} from './ray-world.js';
import {Optics} from './optics.js';
import {Bicycle} from './bicycle.js';
import {Recumbent} from './recumbent.js';
import {Kayak} from './kayak.js';
import {HotdogVehicle} from './hotdog-vehicle.js';
import {isAfloat} from './sailing-rules.js';
import {updateSailing} from './sailing-scene.js';
import {SailingBoat} from './sailing-boat.js';
import {Player} from './player.js';
import {Drone} from './drone.js';
import {DroneCatch} from './drone-catch.js';
import {DronePilot} from './drone-pilot.js';
import {defaultCharacter} from './characters.js';
import {FrameGate} from './frame-gate.js';
import {warmupShaders} from './shader-warmup.js';
import {profiling} from '../devtool/perf/enabled.js';

const phone=matchMedia('(pointer:coarse)').matches;
const label=gl=>{
  const debug=gl.getExtension('WEBGL_debug_renderer_info');
  return debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'';
};
const AERIAL_REACH=1.9;
export class Runtime{
  constructor(canvas,state,settings,audio,toast){
    Object.assign(this,{canvas,state,settings,audio,toast});
    const ctx=canvas.getContext('webgl2',{antialias:false,powerPreference:'high-performance',alpha:false});
    if(!ctx)throw new Error('This browser needs WebGL 2. Try enabling hardware acceleration or using a current version of Chrome, Firefox, Edge or Safari.');
    // Inspect the actual context. A separate probe can select a different
    // adapter on laptops and used to create a second context at startup.
    const device=label(ctx);
    this.software=/swiftshader|llvmpipe|software rasterizer|basic render/i.test(device);
    this.frames=this.software?new FrameGate(ctx):null;
    this.renderer=new T.WebGLRenderer({canvas,context:ctx});
    this.renderer.info.autoReset=false;
    this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(64,innerWidth/innerHeight,.065,11200);
    this.shadowEye=new T.Vector3();
    this.scale=1;this.time=12;this.frame=0;this.average=0;this.handling=0;
    this.q=this.quality();
  }
  async prepare(inside=false){
    try{return await this.initialize(inside)}
    catch(error){
      // A network error can arrive before or after geometry creation.
      // Do not leave a worker waiting for a scene that will never open.
      this.cancelled=true;
      this.releaseDistricts();
      throw error
    }
  }
  releaseDistricts(){
    this.districts?.fallback();
    this.districts=null;this.lakeData=null
  }
  async initialize(inside){
    // Keep WebKit and low-memory phones below their texture budget even
    // when deviceMemory is unavailable. Larger hardware uses full atlases.
    const ram=navigator.deviceMemory||4;
    const compact=this.compact=phone&&(ram<=4||this.software)||(ram<=2&&this.q===0);
    const afternoon=!!this.settings.afternoon;
    const params=new URLSearchParams(location.search);
    this.textureWorker=params.get('textures')==='sync'?null:textureURL;
    const threaded=typeof Worker!=='undefined'&&ram>=3&&params.get('stream')!=='sync';
    // While the texture worker is decoding, the main thread can already
    // build the campus. No material is drawn until both are complete.
    const campus=readCampus();
    const geometry=Promise.all([campus,readLighting(campus,afternoon)])
      .then(([world,bounce])=>{
        if(!this.cancelled)return this.build(world,bounce,afternoon,threaded,inside)
      });
    const [,palette,visitors,crowns,outside]=await Promise.all([
      geometry,loadPalette(compact,afternoon,this.textureWorker,inside),
      loadVisitors(compact),getImage(afternoon?'treeline-late':'treeline',compact),
      inside?null:this.outdoorAssets()
    ]);
    const {light}=this;
    if(this.software)palette.anisotropy=2;
    light.install(palette);
    light.visitors=visitors;
    light.crowns=loadCrowns(light,crowns);
    if(outside)await this.finishOutside(outside,true);
    if(this.world.summerPiers!==!!this.settings.summerPiers)this.setPiers(this.settings.summerPiers);
    this.ready=true;
    return this
  }
  async build(world,bounce,afternoon,threaded,inside){
    this.world=world;this.audio.world=world;world.texturedShore=true;
    if(this.settings.summerPiers)world.setPiers(true);
    await breathe();
    const light=this.light=new Light(this.renderer,null,this.q,world,bounce,{compact:this.compact,afternoon});
    light.software=this.software;
    plantMaterials(light);
    this.rays=new RayWorld(this);
    this.optics=new Optics(this.renderer,light.sun,this.software,this.compact,light);
    await breathe();
    this.threaded=threaded;
    if(!inside){
      if(threaded)this.prepareLake(true);
      else this.weather=new Weather(this.scene,world,light);
      await breathe()
    }
    this.terrace=await prepareScenery(Terrace,this.scene,world,light);
    drive(this.scene,world,light);
    await breathe();
    // Piers, seated guests and street furniture are also used in the
    // indoor lake views, map routes and multiplayer meeting points.
    this.lake=await prepareScenery(Lake,this.scene,world,light);
    world.moorings=this.lake.moored;
    world.sailFleet=this.lake.fleet;
    await breathe();
    if(!inside)this.wildlife=new Wildlife(this.scene,world,light);
    this.life=new CampusLife(this.scene,world,light);
    this.player=new Player(world,this.state,this.audio,this.toast);
    this.drone=new Drone(world,this.player);
    this.droneCatch=new DroneCatch(this.scene,light);
    this.pilot=new DronePilot(this);
    await breathe();
    this.signs=new Wayfinding(this.scene,world,light);
    this.roads=new Roadside(this.scene,world,light);
    this.bridge=new ParkBridge(this.scene,world,light);
    // The facade shader only needs the shared uniform wrappers. Start
    // its driver check while the vehicles and atlas are still loading.
    if(!inside&&!this.cancelled)await Promise.all([this.vehicles(),prepareFacades(light,world,this.camera)])
  }
  async vehicles(){
    const {light}=this;
    await breathe();
    this.bike=new Bicycle(light);
    await breathe();
    this.recumbent=new Recumbent(light);
    this.kayak=new Kayak(light);
    this.hotdog=new HotdogVehicle(this.scene,this.world,light);
    this.optics.reflections.boat=this.kayak
  }
  prepareLake(predict=false){
    if(this.cancelled||!this.threaded||this.districts)return;
    // Reuse the streaming worker while the main thread builds the piers,
    // Terrace and vehicles. Indoor links wait until the first exit.
    const queue=this.districts=new DistrictQueue(this.world,districtURL);
    const arrival=predict&&!isAfloat(this.state.mode)?this.state:null;
    this.lakeData=queue.prepareLake(this.world,this.compact,arrival,this.q)
  }
  outdoorAssets(){
    return Promise.all([getImage('woods',this.compact),woodlandAssets(this.compact)])
  }
  async finishOutside([woods,florets],checked=false){
    const {world,light,scene}=this;
    if(this.software)florets.texture.anisotropy=1;
    plantDetails(light,woods);
    await breathe();
    this.weather??=new Weather(scene,world,light,await this.lakeData);
    this.lakeData=null;
    this.wildlife??=new Wildlife(scene,world,light);
    if(!this.kayak)await this.vehicles();
    this.leaves=new Drift(scene,world,light);
    this.landscape=new Landscape(scene,world,light);
    this.woodland=new Woodland(scene,world,light,florets);
    await breathe();
    if(!checked)await prepareFacades(light,world,this.camera);
    this.stream=new WorldStream(scene,world,light,this.q,this.districts);
    this.outdoors=true;
    warmupShaders(this)
  }
  async prepareOutside(){
    if(this.outdoors)return;
    if(this.opening)return this.opening;
    this.prepareLake();
    this.opening=Promise.all([this.outdoorAssets(),loadDetails(this.compact,this.textureWorker)])
      .then(([plants,details])=>{
        this.light.surfaces(details);
        return this.finishOutside(plants)
      });
    try{await this.opening}
    catch(error){
      this.releaseDistricts();
      throw error
    }finally{this.opening=null}
  }
  createFriendBoat(visitor){
    return new SailingBoat(this.scene,this.light,{remote:true,visitor})
  }
  async setAfternoon(enabled){
    await this.light.setAfternoon(!!enabled);
    this.optics.temporal.reset();this.optics.rays.reset();
    this.force=true
  }
  setPiers(show){
    if(!!show===this.world.summerPiers)return;
    this.fishing?.stow();
    const {x,z}=this.state;
    this.rays.invalidate();
    this.lake.dispose?.();
    this.world.setPiers(show);
    this.lake=new Lake(this.scene,this.world,this.light);
    this.world.moorings=this.lake.moored;
    this.world.sailFleet=this.lake.fleet;
    this.optics.temporal.reset();this.optics.rays.reset();
    if(this.ready&&isAfloat(this.state.mode)){
      this.player.launchWater(true)
    }else if(!this.interior&&this.ready&&this.world.floor(x,z)<.14){
      this.player.relocate({x:49.2,z:6.67,yaw:330,pitch:-12})
    }
    this.force=true
  }
  quality(){
    return this.settings.quality==='auto'?(phone||this.software?0:1):Number(this.settings.quality)
  }
  apply(){
    this.scale=1;this.average=0;this.frame=0;
    const q=this.quality();
    if(q!==this.q){
      this.stream?.setQuality(q);
      this.rays.invalidate();
      this.light.setQuality(q);this.q=q;this.force=true
    }
  }
  relocate(p){
    this.droneCatch.stop();
    this.fishing?.stow();
    this.apply();this.player.relocate(p);this.optics.temporal.reset();this.optics.rays.reset();
    this.bike.raising=this.state.mode==='bike'?1:0;
    this.recumbent.raising=this.state.mode==='recumbent'?1:0;
    this.kayak.raising=this.state.mode==='kayak'?1:0;
    this.handling=0
  }
  place(p){
    this.relocate(p);
    this.render(0,{force:true})
  }
  async uploadSurfaces(){
    // The CPU has sampled the foliage by the first outdoor arrival,
    // including exits from an indoor start. Each array is immutable.
    const {palette,reliefMap,closeTex}=this.light.u;
    for(const {value:texture} of [palette,reliefMap,closeTex]){
      if(!texture.image.data)continue;
      this.renderer.initTexture(texture);
      texture.image.data=null;
      if(texture!==closeTex.value)await breathe()
    }
  }
  async arrive(p,progress,beforePrime){
    if(!this.outdoors)await this.prepareOutside();
    this.relocate(p);
    beforePrime?.();
    this.size(0,false,false,true);
    this.player.camera(this.camera,this.settings.reduce);
    // Give the district worker the real view before starting the three
    // uploads. Finish both jobs before drawing or letting a retry start.
    const tasks=await Promise.allSettled([
      this.stream.prime(this.state.x,this.state.z,this.camera,progress),
      this.uploadSurfaces()
    ]);
    for(const task of tasks)if(task.status==='rejected')throw task.reason;
    this.render(0,{force:true,primed:true});
    this.frames?.submit()
  }
  // Without a choice, look the way friends already see this player.
  get character(){return this.settings.character??defaultCharacter(this.friends?.room?.seat)}
  launchDrone(){
    this.droneCatch.stop();
    this.player.settle();
    this.drone.launch(this.settings.reduce);
    this.stream.setReach(AERIAL_REACH);
    this.cutView()
  }
  // The visitor's surroundings may have been unloaded during a long flight.
  async landDrone(progress){
    this.drone.land();
    this.cutView();
    this.player.camera(this.camera,this.settings.reduce);
    await this.stream.prime(this.state.x,this.state.z,this.camera,progress);
    if(!this.settings.reduce)this.droneCatch.begin({world:this.world,state:this.state})
  }
  cutView(){
    if(!this.drone.flying)this.stream.setReach(1);
    this.optics.temporal.reset();this.optics.rays.reset();
    this.force=true
  }
  // Adjust pixel count under load while keeping the interface at native resolution.
  size(dt,photo,save,force){
    const w=innerWidth||1,h=innerHeight||1,auto=this.settings.quality==='auto';
    if(auto&&this.frame>4&&!force&&!save&&dt>0){
      // Many long frames mean a slow computer, a few stalls do not. They count
      // from the fourth on, each within a second of the last, as .06 s at most.
      const long=dt>.06;
      if(long){this.stalls=this.time-this.stall<1?this.stalls+1:1;this.stall=this.time}
      if(!long||this.stalls>3)this.average=this.average*.91+Math.min(dt,.06)*.09;
      if(this.frame%32===0&&!this.software){
        if(this.average>.031)this.scale=Math.max(.61,this.scale-.105);
        else if(this.average<.019)this.scale=Math.min(1,this.scale+.047);
      }
    }
    let pixels=[1.12e6,2.44e6,5e6][this.q],density=[1,1.52,2][this.q];
    if(auto&&this.software){
      pixels=this.handling>0&&!photo?440000:1.62e6;
      density=1;
    }else if(auto&&phone){pixels=1e6;density=1.8}
    // High detail also samples above the display resolution on standard
    // monitors. Respect the same pixel budget as on high-density screens.
    if(this.compact)pixels=Math.min(pixels,2.23e6);
    const targetDPR=Math.max(devicePixelRatio||1,this.q===2&&!this.software?1.334:1.);
    let k=Math.min(targetDPR,density,Math.sqrt(pixels/(w*h)))*(auto&&!photo?this.scale:1);
    if(save)k=Math.min(3,Math.max(k,Math.min(2560/Math.max(w,h),Math.sqrt((this.compact?2.23e6:4.2e6)/(w*h)))));
    const W=Math.max(1,Math.round(w*k)),H=Math.max(1,Math.round(h*k));
    if(this.canvas.width!==W||this.canvas.height!==H){
      this.renderer.setSize(W,H,false);
      this.camera.aspect=w/h;
    }
  }
  render(dt,{force=false,photo=false,save=false,zoom=1,primed=false,moveLens=false,settle=false}={}){
    const {camera,scene,renderer,player,light,q,drone}=this;
    const perf=profiling&&this.perf?.active?this.perf:null;
    if(profiling&&this.stream){
      if(perf)(this.stream.lastBuilt??=[]).length=0;
      else this.stream.lastBuilt=null;
    }
    const flying=drone.flying,{x,z}=flying?drone:this.state;
    force=force||this.force||save;this.force=false;
    this.time+=dt;this.frame++;
    this.handling=player.speed>.12||player.airborne||player.keys.size?.72:Math.max(0,this.handling-dt);
    this.size(dt,photo,save,force);
    // On touch hardware, retain fine twigs and sunlit rigging at the
    // Auto resolution budget. Performance remains the low-memory option.
    this.optics.lens=photo?this.focus:null;
    this.optics.capturing=save;
    this.optics.autoAA=q===0&&!this.software&&this.settings.quality==='auto';
    renderer.info.reset();
    perf?.beginCpu('sim');
    if(flying)drone.camera(camera,zoom);
    else player.camera(camera,this.settings.reduce||photo,zoom);
    const cut=this.pilot.camera(camera,photo);
    if(cut){
      this.optics.temporal.reset();this.optics.rays.reset();
      if(this.pilot.dancing)this.droneCatch.stop()
    }
    this.droneCatch.update(camera,dt,photo||flying);
    if(this.droneCatch.active||this.pilot.dancing)this.handling=Math.max(this.handling,.2);
    this.pilot.update(camera,this.time,dt,q);
    this.bagsCourt?.update();
    if(this.interior){
      this.interior.tick?.(this.time,dt,camera);
      this.interior.people?.tick(this.time,dt,camera,q);
      light.u.time.value=this.time;
      if(this.friends?.room)this.friends.frame(camera,dt,this.time,q,photo);
      perf?.endCpu('sim');
      this.optics.renderInterior(this.interior.scene,camera,q);
      perf?.beginPass('overlay');
      this.snack?.render(renderer,camera,dt,{photo,save,indoor:true,seated:!!player.chair,visible:!this.pilot.dancing});
      perf?.endPass('overlay');
      return
    }
    const meter=this.optics.u.exposure,target=exposureAt(light,camera.position)*(light.afternoon?1.061:1.);
    const settling=target>meter.value?1.304:2.897;
    meter.value+=((force&&!save)?1:1-Math.exp(-dt*settling))*(target-meter.value);
    this.leaves.update(x,z,this.settings.reduce);
    this.regattaMarks?.update(this.time);
    this.flock?.render();
    light.u.time.value=this.time;
    const tables=this.terrace.update(x,z);
    const street=this.life.update(camera,this.time,dt,q);
    this.lake.update(this.time,camera);
    this.wildlife.update(camera,this.time,dt,q);
    const planted=this.landscape.update(x,z,q,force);
    this.woodland.update(x,z,q,force);
    const signs=this.signs.update(x,z,q);
    const curbs=this.roads.update(x,z,q);
    const bridge=this.bridge.update(x,z,q);
    perf?.endCpu('sim');
    perf?.beginCpu('stream');
    const changed=this.stream.step(x,z,settle||(force&&!primed),camera);
    perf?.endCpu('stream');
    perf?.beginCpu('sim');
    // Sailing uses the world camera. Never draw an outgoing cockpit
    // overlay across the dinghy, even on an immediate B-key switch.
    if(this.state.mode==='sail'||this.state.mode==='hotdog')this.kayak.raising=this.recumbent.raising=this.bike.raising=0;
    this.hotdog?.update(player,dt,!this.outdoors,this.friends?.room?.peers?.values(),this.friends?.room?.hotdog);
    for(const ride of [this.bike,this.recumbent,this.kayak])ride.wear(this.character);
    const hideCockpit=photo||flying||this.pilot.dancing;
    const showBoat=this.kayak.preparePose(camera,player,dt,hideCockpit,this.settings.reduce);
    if(showBoat)this.fishing?.paddle(this.kayak);
    this.weather.wake.update(this.kayak,this.time,this.settings.reduce);
    updateSailing(this,this.settings.reduce||photo);
    if(this.friends?.room)this.friends.frame(camera,dt,this.time,q,photo);
    perf?.endCpu('sim');
    perf?.beginCpu('raybvh');
    this.rays.update(photo);
    this.optics.rayBudget.update(camera,dt,this.rays.active,this.settings.quality==='auto',this.software);
    perf?.endCpu('raybvh');
    // Center the sun map on the ground below, where its shadows land.
    const shaded=flying?this.shadowEye.set(x,drone.ground(x,z),z):camera.position;
    perf?.beginPass('shadow');
    light.updateShadow(scene,shaded,force||changed||tables||street||planted||signs||curbs||bridge);
    perf?.endPass('shadow');
    const reflections=save&&!this.software?Math.max(1,q):q;
    perf?.beginPass('reflect');
    this.landscape.view.render(this.landscape.cells,camera,reflections>0&&camera.position.y<15&&camera.position.z<135);
    this.weather.reflect(renderer,scene,camera,this.time,reflections,force||moveLens||settle||cut);
    perf?.endPass('reflect');
    const fishing=this.fishing?.prepare(photo,zoom);
    if(save&&q>0&&!this.software)this.optics.photograph(scene,camera,this.time);
    else this.optics.render(scene,camera,this.time,save&&!this.compact?2:q);
    perf?.beginPass('overlay');
    this.bike.render(renderer,camera,player,dt,hideCockpit,this.settings.reduce);
    this.recumbent.render(renderer,camera,player,dt,hideCockpit,this.settings.reduce);
    if(showBoat)this.kayak.draw(renderer);
    if(fishing)this.fishing.draw(renderer);
    this.snack?.render(renderer,camera,dt,{photo,save,indoor:false,seated:!!player.chair,
      visible:!flying&&!this.pilot.dancing&&this.state.mode==='walk'&&!this.fishing?.busy});
    perf?.endPass('overlay');
    this.warmVisitors?.()
  }
}

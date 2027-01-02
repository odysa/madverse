import {indexTrees} from './tree-index.js';
import {indexFootprints} from './footprint-kernel.js';
import {indexRoadways} from './roadway-kernel.js';
import {rendererOption} from './renderer-option.js';
import * as T from 'three';
import {createSpray} from './hagenah-water.js';
import {createFireworks} from './fireworks.js';
import {BusRide} from './bus-ride.js';
import {BusRiders} from './bus-riders.js';
import {SolidTraffic} from './solid-traffic.js';
import {readCampus,unpack,clamp} from './geo.js';
import {loadPalette,loadDetails,Light,getImage} from './light.js';
import {plantMaterials,plantDetails,Drift} from './foliage.js';
import {loadCrowns} from './treeline.js';
import textureURL from './texture-worker.js?worker&url';
import {exposureAt} from './irradiance.js';
import {Weather} from './weather.js';
import {breathe,prepareScenery} from './scenery-build.js';
import {WorldStream} from './stream.js';
import {nativeKernels} from './walk-bridge.js';
import {prepareFacades} from './landmark-surfaces.js';
import {DistrictQueue} from './district-client.js';
import districtURL from './district-worker.js?worker&url';
import {Terrace} from './terrace.js';
import {AlumniPark} from './alumni-park.js';
import {PicnicPoint} from './picnic-point.js';
import {Lake} from './lake.js';
import {Wildlife} from './wildlife.js';
import {Bucky} from './bucky.js';
import {drive} from './ramp.js';
import {Woodland,woodlandAssets} from './woodland.js';
import {Landscape} from './landscape.js';
import {Roadside} from './roadside.js';
import {ParkBridge} from './park-bridge.js';
import {Wayfinding} from './wayfinding.js';
import {loadVisitors} from './visitor-library.js';
import {loadHeroAvatars} from './hero-avatars.js';
import {CampusLife} from './life.js';
import {RayWorld} from './ray-world.js';
import {Optics} from './optics.js';
import {Bicycle} from './bicycle.js';
import {Recumbent} from './recumbent.js';
import {MotorcycleSeat} from './motorcycle-seat.js';
import {truck} from './ride.js';
import {Kayak} from './kayak.js';
import {HotdogVehicle} from './hotdog-vehicle.js';
import {isAfloat} from './sailing-rules.js';
import {updateSailing} from './sailing-scene.js';
import {SailingBoat} from './sailing-boat.js';
import {Player} from './player.js';
import {Drone} from './drone.js';
import {Precipitation} from './precipitation.js';
import {NightLights} from './night-lights.js';
import {DroneCatch} from './drone-catch.js';
import {Cars} from './cars.js';
import {ThirdPerson} from './third-person.js';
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
// About three degrees. A smaller step of the sun blends into the last frame.
const SUN_JUMP=.0027;
export class Runtime{
  constructor(canvas,state,settings,audio,toast){
    Object.assign(this,{canvas,state,settings,audio,toast});
    const backend=this.backend=rendererOption(new URL(location.href),url=>history.replaceState(history.state,'',url));
    // Select one renderer per visit. Never probe WebGL on a WebGPU visit.
    this.nativeRequested=backend!=='webgl2'&&!!navigator.gpu;
    if(!this.nativeRequested)this.openGL();
    // Campus coordinates never move. Updating this identity matrix each
    // pass forces Three to multiply every static descendant's world matrix.
    // Leave world propagation on for new objects and all moving parents.
    this.scene=new T.Scene();this.scene.matrixAutoUpdate=false;
    this.camera=new T.PerspectiveCamera(64,innerWidth/innerHeight,.065,11200);
    this.shadowEye=new T.Vector3();
    this.scale=1;this.time=12;this.frame=0;this.average=0;this.handling=0;
    this.q=this.quality();
  }
  openGL(){
    const {canvas}=this;
    this.nativeRequested=false;
    const ctx=canvas.getContext('webgl2',{antialias:false,powerPreference:'high-performance',alpha:false});
    if(!ctx)throw new Error('No supported renderer available. This browser needs WebGPU or WebGL 2. Try enabling hardware acceleration or using a current version of Chrome, Firefox, Edge or Safari.');
    this.software=/swiftshader|llvmpipe|software rasterizer|basic render/i.test(label(ctx));
    this.frames=this.software?new FrameGate(ctx):null;
    this.renderer=new T.WebGLRenderer({canvas,context:ctx});
    this.renderer.info.autoReset=false;
    canvas.dataset.backend='webgl2'
  }
  async prepare(inside=false){
    if(this.nativeRequested){
      try{
        const {openNative}=await import('./native-renderer.js');
        this.native=await openNative(this.canvas,this.backend==='webgpu'||!!navigator.webdriver)
      }catch(error){console.warn('Using WebGL 2',error)}
      if(this.native){
        this.renderer=this.native;this.frames=this.native.gate;
        this.software=!!this.native.adapter?.isFallbackAdapter
      }else this.openGL();
      this.q=this.quality()
    }
    try{return await this.initialize(inside)}
    catch(error){
      // A network error can arrive before or after geometry creation.
      // Do not leave a worker waiting for a scene that will never open.
      this.cancelled=true;
      this.releaseDistricts();
      if(this.native){
        const native=this.native,hasContext=!!native.context;
        native.destroy();
        if(hasContext){
          native.recover(error);
          return new Promise(()=>{})
        }
        // Until getContext('webgpu') succeeds we can reuse the same
        // canvas. Rebuild scenes so device-bound textures cannot leak.
        console.warn('Using WebGL 2',error);
        const next=new Runtime(this.canvas,this.state,this.settings,this.audio,this.toast);
        next.nativeRequested=false;
        if(!next.renderer)next.openGL();
        next.q=next.quality();
        next.outlook=this.outlook;
        return next.prepare(inside)
      }
      throw error
    }
  }
  releaseDistricts(){
    this.districts?.fallback();
    this.districts=null;this.lakeData=null
  }
  async initialize(inside){
    nativeKernels(); // Overlap compilation with fetching the survey and light bake.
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
    // Start fetching the 5.4 MB visitor library immediately in the background,
    // attaching error handling right away so an early failure cannot reject
    // unhandled while geometry builds. Only block first-frame startup indoors.
    this._visitorsPromise=null;
    this._heroPromise=null;
    const visitorsPromise=this.ensureVisitors();
    const heroPromise=this.ensureHeroAvatars();
    // The compact pass adds a second download. Keep touch, Data Saver and
    // explicit High on the original path, as well as native and indoor starts.
    const progressiveDetails=!this.native&&!phone&&!compact&&!inside&&this.q<2&&
      this.settings.quality!=='2'&&!navigator.connection?.saveData;
    const geometry=Promise.all([readCampus(),unpack(afternoon?'afternoon':'light')])
      .then(([world,bounce])=>this.build(world,bounce,afternoon,threaded,inside));
    const [,palette,initialDetails,visitors,heroVisitors,crowns,outside]=await Promise.all([
      geometry,loadPalette(compact,afternoon,this.textureWorker,(inside||progressiveDetails)&&!this.native,this.native?.blocks),
      progressiveDetails
        ? loadDetails(true,this.textureWorker)
            .then(details=>({details,isCompact:true}))
            .catch(()=>loadDetails(false,this.textureWorker).then(details=>({details,isCompact:false})))
        : Promise.resolve(null),
      inside?visitorsPromise:Promise.resolve(null),
      inside?heroPromise:Promise.resolve(null),
      getImage(afternoon?'treeline-late':'treeline',compact),
      inside?null:this.outdoorAssets()
    ]);
    const {light}=this;
    if(this.software)palette.anisotropy=2;
    light.install(palette);
    if(initialDetails?.details){
      light.surfaces(initialDetails.details);
      this._needsFullDetails=initialDetails.isCompact;
      this._detailRetries=0;
      this._fullDetailsPromise=null;
      this._detailTimer=0
    }
    if(visitors)light.visitors=visitors;
    else if(this._visitorsLoaded)light.visitors=this._visitorsLoaded;
    if(heroVisitors)light.heroVisitors=heroVisitors;
    else if(this._heroLoaded)light.heroVisitors=this._heroLoaded;
    this.visitorsReady=this.ensureVisitors();
    this.heroVisitorsReady=this.ensureHeroAvatars();
    light.crowns=loadCrowns(light,crowns);
    if(this.outlook)light.setScene(this.outlook);
    if(outside)await this.finishOutside(outside);
    if(this.native)await this.native.prepare(this);
    if(this.world.summerPiers!==!!this.settings.summerPiers)this.setPiers(this.settings.summerPiers);
    this.ready=true;
    return this
  }
  ensureVisitors(){
    if(this.light?.visitors)return Promise.resolve(this.light.visitors);
    if(this._visitorsLoaded){
      if(this.light)this.light.visitors=this._visitorsLoaded;
      return Promise.resolve(this._visitorsLoaded);
    }
    if(this._visitorsPromise)return this._visitorsPromise;
    const p=this._visitorsPromise=loadVisitors(!!this.compact).then(loaded=>{
      if(this.cancelled||!loaded)return null;
      this._visitorsLoaded=loaded;
      if(this.light){
        this.light.visitors=loaded;
        this.life?.people?.upgradeVisitors?.();
        this.force=true;
      }
      return loaded;
    }).catch(err=>{
      if(this._visitorsPromise===p)this._visitorsPromise=null;
      console.warn('Deferred visitors load failed',err);
      return null;
    });
    return p
  }
  ensureHeroAvatars(){
    if(this.light?.heroVisitors)return Promise.resolve(this.light.heroVisitors);
    if(this._heroLoaded){
      if(this.light)this.light.heroVisitors=this._heroLoaded;
      return Promise.resolve(this._heroLoaded);
    }
    if(this._heroPromise)return this._heroPromise;
    const p=this._heroPromise=loadHeroAvatars(!!this.compact).then(loaded=>{
      if(this.cancelled||!loaded)return null;
      this._heroLoaded=loaded;
      if(this.light){
        this.light.heroVisitors=loaded;
        this.force=true;
      }
      return loaded;
    }).catch(err=>{
      if(this._heroPromise===p)this._heroPromise=null;
      console.warn('Deferred hero avatars load failed',err);
      return null;
    });
    return p
  }
  async build(world,bounce,afternoon,threaded,inside){
    this.world=world;this.audio.world=world;world.texturedShore=true;
    indexRoadways(world,nativeKernels('roads'));
    indexTrees(world,nativeKernels('treeIndex'));
    indexFootprints(world,nativeKernels('footprints'));
    if(this.settings.summerPiers)world.setPiers(true);
    await breathe();
    const light=this.light=new Light(this.renderer,null,this.q,world,bounce,{compact:this.compact,afternoon});
    light.software=this.software;
    this.spray=createSpray(this.scene,light);
    this.fireworks=createFireworks(this.scene,light,this.audio);
    plantMaterials(light);
    this.rays=new RayWorld(this);
    this.optics=this.native?.optics??new Optics(this.renderer,light.sun,this.software,this.compact,light);
    this.optics.game=this;
    await breathe();
    this.threaded=threaded;
    if(!inside){
      if(threaded)this.prepareLake(true);
      else this.weather=new Weather(this.scene,world,light);
      await breathe()
    }
    this.terrace=await prepareScenery(Terrace,this.scene,world,light);
    this.alumniPark=new AlumniPark(this.scene,world,light);
    this.picnicPoint=new PicnicPoint(this.scene,world,light);
    drive(this.scene,world,light);
    await breathe();
    // Piers, seated guests and street furniture are also used in the
    // indoor lake views, map routes and multiplayer meeting points.
    this.lake=await prepareScenery(Lake,this.scene,world,light);
    world.moorings=this.lake.moored;
    world.sailFleet=this.lake.fleet;
    await breathe();
    if(!inside){
      this.wildlife=new Wildlife(this.scene,world,light);
      this.bucky=new Bucky(this.scene,world,light);
    }
    this.life=new CampusLife(this.scene,world,light);
    this.precipitation=new Precipitation(this.scene,light);
    this.player=new Player(world,this.state,this.audio,this.toast);
    this.player.ride.around=()=>{
      const {cars,people}=this.life.around();
      return {people,cars:this.hotdog?[...cars,truck(this.hotdog.pose)]:cars,friends:this.friends?.around()}
    };
    this.drone=new Drone(world,this.player);
    this.droneCatch=new DroneCatch(this.scene,light);
    this.pilot=new DronePilot(this);
    this.thirdPerson=new ThirdPerson(this);
    this.solidTraffic=new SolidTraffic(this);
    this.busRiders=new BusRiders(this);
    this.bus=new BusRide(this,(text,ms)=>this.toast(text,ms,'BusFront'));
    this.eyes=new T.PerspectiveCamera();
    this.cars=new Cars(this);
    this.nightLights=new NightLights(this.scene,world,light,this.life,this.cars);
    await breathe();
    this.signs=new Wayfinding(this.scene,world,light);
    this.roads=new Roadside(this.scene,world,light);
    this.bridge=new ParkBridge(this.scene,world,light);
    if(!inside)this.ensureVehicle(this.state.mode)
  }
  ensureVehicle(kind){
    const {light}=this;
    if(!light)return;
    if(kind==='bike'&&!this.bike)this.bike=new Bicycle(light);
    else if(kind==='recumbent'&&!this.recumbent)this.recumbent=new Recumbent(light);
    else if(kind==='moto'&&!this.moto){this.moto=new MotorcycleSeat(light,this.audio);this.moto.game=this}
    else if(kind==='kayak'&&!this.kayak){this.kayak=new Kayak(light);this.optics.reflections.boat=this.kayak}
    else if(kind==='hotdog'&&!this.hotdog)this.hotdog=new HotdogVehicle(this.scene,this.world,light);
  }
  async vehicles(){
    for(const kind of ['bike','recumbent','moto','kayak','hotdog']){
      if(this.cancelled)return;
      if(!this[kind]){
        await breathe();
        if(this.cancelled)return;
        this.ensureVehicle(kind);
      }
    }
  }
  schedulePostArrival(){
    if(this._postArrivalScheduled||this.cancelled)return;
    this._postArrivalScheduled=true;
    const idle=(fn,delay=120)=>{
      if(typeof requestIdleCallback==='function')requestIdleCallback(()=>fn(),{timeout:delay+400});
      else setTimeout(fn,delay);
    };
    // Stagger remaining non-spawn vehicle builds one per idle slice after frame 0,
    // then run WebGL shader warmup once deferred vehicles and visitors are ready
    // so warmup never skips vehicle or visitor shaders.
    idle(()=>{
      if(this.cancelled)return;
      const done=Promise.all([this.vehicles(),this.ensureVisitors()]);
      if(!this.native){
        done.then(()=>{
          if(this.cancelled||!this.outdoors)return;
          setTimeout(()=>{if(!this.cancelled&&this.outdoors)warmupShaders(this)},900)
        })
      }
    },120);
  }
  prepareLake(predict=false){
    if(this.cancelled||!this.threaded||this.districts)return;
    // Reuse the streaming worker while the main thread builds the piers,
    // Terrace and vehicles. Indoor links wait until the first exit.
    const queue=this.districts=new DistrictQueue(this.world,districtURL);
    const arrival=predict&&!isAfloat(this.state.mode)?this.state:null;
    this.lakeData=queue.prepareLake(this.world,this.compact,arrival)
  }
  outdoorAssets(){
    return Promise.all([getImage('woods',this.compact),woodlandAssets(this.compact)])
  }
  async finishOutside([woods,florets]){
    const {world,light,scene}=this;
    if(this.software)florets.texture.anisotropy=1;
    plantDetails(light,woods,nativeKernels('textures'));
    await breathe();
    this.weather??=new Weather(scene,world,light,await this.lakeData);
    this.lakeData=null;
    this.wildlife??=new Wildlife(scene,world,light);
    this.bucky??=new Bucky(scene,world,light);
    this.ensureVehicle(this.state.mode);
    this.leaves=new Drift(scene,world,light);
    this.landscape=new Landscape(scene,world,light);
    this.woodland=new Woodland(scene,world,light,florets);
    await breathe();
    if(!this.native)await prepareFacades(light,world,this.camera);
    this.stream=new WorldStream(scene,world,light,this.q,this.districts);
    this.outdoors=true
  }
  async prepareOutside(){
    if(this.outdoors)return;
    if(this.opening)return this.opening;
    this.prepareLake();
    this.opening=Promise.all([this.outdoorAssets(),this.native?this.light.u.palette.value.userData:loadDetails(this.compact,this.textureWorker)])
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
  // Season, weather and time of day arrive as one scene, see climate.js.
  async setOutlook(scene){
    this.outlook=scene;
    const {light}=this;
    if(!light?.crowns)return;
    const sun=light.sun.clone(),{afternoon}=light;
    await light.setAfternoon(scene.afternoon);
    if(this.outlook!==scene)return;
    const {climate,foliageYear}=light.u;
    const before=[...climate.value,...foliageYear.value];
    light.setScene(scene);
    const changed=[...climate.value,...foliageYear.value].some((v,i)=>Math.abs(v-before[i])>.05);
    if(changed||light.afternoon!==afternoon||light.sun.distanceToSquared(sun)>SUN_JUMP){this.optics.temporal.reset();this.optics.rays.reset()}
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
      if(q===2&&this._needsFullDetails)this.ensureFullDetails();
      this.stream?.setQuality(q);
      this.rays.invalidate();
      this.light.setQuality(q);this.q=q;this.force=true
    }
  }
  relocate(p){
    this.droneCatch.stop();
    this.fishing?.stow();
    this.apply();this.player.relocate(p);this.optics.temporal.reset();this.optics.rays.reset();
    this.ensureVehicle(this.state.mode);
    if(this.bike)this.bike.raising=this.state.mode==='bike'?1:0;
    if(this.moto)this.moto.raising=this.state.mode==='moto'?1:0;
    if(this.recumbent)this.recumbent.raising=this.state.mode==='recumbent'?1:0;
    if(this.kayak)this.kayak.raising=this.state.mode==='kayak'?1:0;
    this.handling=0
  }
  place(p){
    this.relocate(p);
    this.render(0,{force:true})
  }
  ensureFullDetails(loader=loadDetails){
    if(this.cancelled||!this._needsFullDetails)return Promise.resolve(!this.cancelled);
    if(this._fullDetailsPromise)return this._fullDetailsPromise;
    if(this._detailTimer){clearTimeout(this._detailTimer);this._detailTimer=0}
    if(this._detailOnlineListener){
      removeEventListener('online',this._detailOnlineListener);
      this._detailOnlineListener=null
    }
    const p=this._fullDetailsPromise=Promise.resolve()
      .then(()=>loader(false,this.textureWorker))
      .then(details=>{
        if(this.cancelled){
          details?.reliefMap?.dispose?.();
          details?.closeTex?.dispose?.();
          return false
        }
        this.light.surfaces(details);
        this._needsFullDetails=false;
        this._detailRetries=0;
        this._fullDetailsPromise=null;
        this.force=true;
        return true
      })
      .catch(err=>{
        if(this._fullDetailsPromise===p)this._fullDetailsPromise=null;
        console.warn('Background full detail texture upgrade failed',err);
        if(!this.cancelled&&this._needsFullDetails&&(this._detailRetries||0)<3){
          const delays=[3000,8000,15000];
          const delay=delays[this._detailRetries++];
          this._detailTimer=setTimeout(()=>{
            this._detailTimer=0;
            this.ensureFullDetails(loader)
          },delay)
        }else if(!this.cancelled&&this._needsFullDetails&&!this._detailOnlineListener&&typeof addEventListener==='function'){
          this._detailOnlineListener=()=>{
            this._detailOnlineListener=null;
            this._detailRetries=0;
            this.ensureFullDetails(loader)
          };
          addEventListener('online',this._detailOnlineListener,{once:true})
        }
        return false
      });
    return p
  }
  scheduleFullDetails(loader=loadDetails){
    if(!this._needsFullDetails||this._fullDetailsPromise||this._detailTimer||this.cancelled)return;
    this._detailTimer=setTimeout(()=>{
      this._detailTimer=0;
      const run=()=>this.ensureFullDetails(loader);
      if(typeof requestIdleCallback==='function')requestIdleCallback(run,{timeout:2000});
      else run()
    },1200)
  }
  async arrive(p,progress,beforePrime){
    if(!this.outdoors)await this.prepareOutside();
    this.relocate(p);
    beforePrime?.();
    this.size(0,false,false,true);
    this.player.camera(this.camera,this.settings.reduce);
    await this.stream.prime(this.state.x,this.state.z,this.camera,progress);
    this.render(0,{force:true,primed:true});
    this.frames?.submit();
    this.schedulePostArrival();
    this.scheduleFullDetails()
  }
  // Without a choice, look the way friends already see this player.
  get character(){return this.settings.character??defaultCharacter(this.friends?.room?.seat)}
  launchDrone(){
    this.droneCatch.stop();
    this.player.settle();
    this.drone.launch(this.settings.reduce);
    this.stream.setReach(this.drone.reach);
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
    // The passenger camera and cabin must use the same pose for this frame.
    if(!this.interior){
      this.hotdog?.wear(this.character);
      this.hotdog?.update(player,dt,!this.outdoors,this.friends?.room?.peers?.values(),this.friends?.room?.hotdog);
    }
    const flying=drone.flying,{x,z}=flying?drone:this.state;
    force=force||this.force||save;this.force=false;
    this.time+=dt;this.frame++;
    this.handling=player.speed>.12||player.airborne||player.keys.size?.72:Math.max(0,this.handling-dt);
    this.size(dt,photo,save,force);
    // On touch hardware, retain fine twigs and sunlit rigging at the
    // Auto resolution budget. Performance remains the low-memory option.
    this.optics.lens=photo?this.focus:null;
    this.optics.capturing=save;this.optics.photo=photo;
    this.optics.autoAA=q===0&&!this.software&&this.settings.quality==='auto';
    renderer.info.reset();
    perf?.beginCpu('sim');
    this.bus.advance(this.time,dt);
    if(flying)drone.camera(camera,zoom);
    else player.camera(camera,this.settings.reduce||photo,zoom);
    const moved=this.thirdPerson.place(camera,dt);
    const cut=this.pilot.camera(camera,photo)||moved;
    const outside=this.thirdPerson.active||this.pilot.dancing;
    // People and traffic make way for the visitor, not for the camera.
    const walker=outside?this.eyes.position.set(this.state.x,player.eye,this.state.z):camera.position;
    if(cut){
      this.optics.temporal.reset();this.optics.rays.reset();
      if(this.pilot.dancing)this.droneCatch.stop()
    }
    this.droneCatch.update(camera,dt,photo||flying);
    if(this.droneCatch.active||this.pilot.dancing)this.handling=Math.max(this.handling,.2);
    this.pilot.update(camera,this.time,dt,q);
    this.bagsCourt?.update();
    if(this.interior){
      this.fireworks?.update(camera,this.time,0,this.canvas.height,this.settings.reduce,false,this.canvas.width);
      this.interior.tick?.(this.time,dt,camera);
      this.interior.people?.tick(this.time,dt,camera,q,walker);
      light.u.time.value=this.time;
      if(this.friends?.room)this.friends.frame(camera,dt,this.time,q,photo);
      perf?.endCpu('sim');
      if(this.native){
        renderer.begin();renderer.render(this.interior.scene,camera)
      }else{
        this.optics.renderInterior(this.interior.scene,camera,q)
      }
      perf?.beginPass('overlay');
      this.snack?.render(renderer,camera,dt,{photo,save,indoor:true,seated:!!player.chair,visible:!outside});
      perf?.endPass('overlay');
      this.native?.finish();
      return
    }
    const meter=this.optics.u.exposure,target=exposureAt(light,camera.position)*(light.afternoon?1.061:1.);
    const settling=target>meter.value?1.304:2.897;
    meter.value+=((force&&!save)?1:1-Math.exp(-dt*settling))*(target-meter.value);
    this.spray.update(camera,this.time,this.canvas.height,this.settings.reduce);
    this.fireworks?.update(camera,this.time,dt,this.canvas.height,this.settings.reduce,true,this.canvas.width);
    this.leaves.update(x,z,this.settings.reduce||light.u.foliageYear.value.w>0);
    if(this.native){
      this.precipitation.update(null,q);
      this.native.updateWeather(this,dt)
    }else this.precipitation.update(this.outlook?.falling,q);
    this.regattaMarks?.update(this.time);
    this.flock?.render();
    light.u.time.value=this.time;
    if(!flying&&!this.settings.reduce&&light.u.leafWake){
      const px=this._wakeX??x,pz=this._wakeZ??z,dx=x-px,dz=z-pz;
      const dist=Math.hypot(dx,dz);
      const speed=dt>.001?dist/dt:0;
      if(dist>.02)light.u.leafVel.value.set(dx/dist,dz/dist);
      if(speed>.55&&this.time-(this._wakeAt??-1)>.09){
        const i=this._wakeIdx=((this._wakeIdx??-1)+1)%6;
        const lead=Math.min(2.6,Math.max(.85,.55+speed*.18));
        const vx=light.u.leafVel.value.x,vz=light.u.leafVel.value.y;
        light.u.leafWake.value[i].set(x+vx*lead,z+vz*lead,this.time,Math.min(14,speed));
        this._wakeAt=this.time
      }
      this._wakeX=x;this._wakeZ=z
    }
    const tables=this.terrace.update(x,z);
    this.alumniPark?.update(x,z);
    this.picnicPoint?.update(x,z);
    const moto=this.state.mode==='moto'?player.ride.body:undefined;
    const street=this.life.update(camera,this.time,dt,q,moto,walker);
    this.solidTraffic.makeWay(dt);
    this.cars.update(camera,this.time,dt,q);
    this.busRiders.update(camera,this.time,dt,q);
    this.nightLights.update(camera,this.state,!this.thirdPerson.active&&!this.drone.flying);
    this.lake.update(this.time,camera);
    this.wildlife.update(camera,this.time,dt,q);
    const buckyEligible=!this.interior&&!flying&&!photo&&!this.fishing?.busy&&!player.chair&&
      (this.state.mode==='walk'||this.state.mode==='bike'||this.state.mode==='recumbent');
    const buckyShadow=this.bucky?.update(dt,{x,z},{
      x:this.state.x,z:this.state.z,y:player.eye,
      eligible:buckyEligible,
      mode:this.state.mode,
      gesture:this.friends?.gestures?.pose||null
    },this.software)||false;
    const planted=this.landscape.update(x,z,q,force,photo||flying?0:moto?.speed);
    this.woodland.update(x,z,q,force);
    const signs=this.signs.update(x,z,q);
    const curbs=this.roads.update(x,z,q,moto?.lead);
    const bridge=this.bridge.update(x,z,q);
    perf?.endCpu('sim');
    perf?.beginCpu('stream');
    if(flying)this.stream.setReach(drone.reach);
    const changed=this.stream.step(x,z,settle||(force&&!primed),camera,dt);
    perf?.endCpu('stream');
    perf?.beginCpu('sim');
    // Sailing uses the world camera. Never draw an outgoing cockpit
    // overlay across the dinghy, even on an immediate B-key switch.
    this.ensureVehicle(this.state.mode);
    if(this.state.mode==='sail'||this.state.mode==='hotdog'){
      if(this.kayak)this.kayak.raising=0;
      if(this.recumbent)this.recumbent.raising=0;
      if(this.bike)this.bike.raising=0;
      if(this.moto)this.moto.raising=0;
    }
    for(const ride of [this.bike,this.recumbent,this.kayak,this.moto])ride?.wear(this.character);
    const hideCockpit=photo||flying||outside;
    // Seen from behind, the unseen cockpit still leaves its wake.
    const trailing=this.thirdPerson.active&&!photo&&!this.pilot.dancing;
    if(trailing)player.camera(this.eyes,this.settings.reduce);
    const afloat=this.kayak?this.kayak.preparePose(trailing?this.eyes:camera,player,dt,hideCockpit&&!trailing,this.settings.reduce):false;
    const showBoat=afloat&&!trailing;
    this.optics.reflections.boat=trailing?null:this.kayak||null;
    if(showBoat)this.fishing?.paddle(this.kayak);
    if(this.kayak)this.weather.wake.update(this.kayak,this.time,this.settings.reduce);
    updateSailing(this,this.settings.reduce||photo);
    if(this.friends?.room)this.friends.frame(camera,dt,this.time,q,photo);
    perf?.endCpu('sim');
    perf?.beginCpu('raybvh');
    // Only defer the first scan. apply() resets frame on travel and settings
    // changes. An existing worker still needs to invalidate or stop immediately.
    if(photo||this.rays.worker||this.frame>10)this.rays.update(photo);
    this.optics.rayBudget.update(camera,dt,this.rays.active,this.settings.quality==='auto',this.software);
    perf?.endCpu('raybvh');
    // Center the sun map on the ground below, where its shadows land.
    const shaded=flying?this.shadowEye.set(x,drone.ground(x,z),z):
      this.state.mode==='hotdog'?this.shadowEye.set(x,this.state.foot??0,z):camera.position;
    perf?.beginPass('shadow');
    const redraw=force||changed||tables||street||planted||signs||curbs||bridge||buckyShadow;
    if(this.native){renderer.begin();renderer.shadows(shaded,redraw)}
    else light.updateShadow(scene,shaded,redraw);
    perf?.endPass('shadow');
    const reflections=save&&!this.software?Math.max(1,q):q;
    perf?.beginPass('reflect');
    if(!this.native){
      this.landscape.view.render(this.landscape.cells,camera,reflections>0&&camera.position.y<15&&camera.position.z<135);
      this.weather.reflect(renderer,scene,camera,this.time,reflections,force||moveLens||settle||cut)
    }
    perf?.endPass('reflect');
    const fishing=this.fishing?.prepare(photo,zoom);
    if(this.native)renderer.world(scene,camera);
    else if(save&&q>0&&!this.software)this.optics.photograph(scene,camera,this.time);
    else this.optics.render(scene,camera,this.time,save&&!this.compact?2:q);
    perf?.beginPass('overlay');
    this.bike?.render(renderer,camera,player,dt,hideCockpit,this.settings.reduce);
    this.recumbent?.render(renderer,camera,player,dt,hideCockpit,this.settings.reduce);
    const motoLayer=this.native&&(this.state.mode==='moto'||(this.moto?.raising||0)>.001)&&!hideCockpit;
    this.moto?.render(motoLayer?renderer.cockpit(camera):renderer,camera,player,dt,hideCockpit,this.settings.reduce,photo);
    if(showBoat)this.kayak?.draw(renderer);
    if(fishing)this.fishing.draw(renderer);
    this.snack?.render(renderer,camera,dt,{photo,save,indoor:false,seated:!!player.chair,
      visible:!flying&&!outside&&this.state.mode==='walk'&&!this.fishing?.busy});
    perf?.endPass('overlay');
    this.native?.finish();
    this.warmVisitors?.()
  }
}

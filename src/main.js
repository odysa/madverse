import './style.css';
import './hud.css';
import {profiling} from '../devtool/perf/enabled.js';
import './panels.css';
import './activities.css';
import {activityList,featureGames} from './activities.js';
import './fishing.css';
import {Fishing} from './fishing.js';
import {tripStop} from './fishing-trip.js';
import {decorate,icon,$,all,showPage} from './interface.js';
import {PLACES} from './places.js';
import {shoreName} from './waterfront-place.js';
import {dist,closest} from './geo.js';
import {Friends} from './room-ui.js';
import {worldAvailable,worldEndpoint} from './world.js';
import {invitation,invitedPiers} from './room-meet.js';
import {standUp} from './indoor-chair.js';
import {COURSES} from './regatta.js';
import {RegattaSession} from './regatta-session.js';
import {FlockSession} from './flamingo-session.js';
import {onLand} from './flamingo-hunt.js';
import {PoolSession} from './pool.js';
import {BagsSession,BAGS_SPOT} from './bags-session.js';
import {atBags} from './bags-sim.js';
import {BagsCourt} from './bags-court.js';
import {BowlingSession} from './bowling-session.js';
import {FieldGoalSession} from './field-goal-session.js';
import {Indoors} from './indoors.js';
import {findSite} from './indoor-sites.js';
import {Counters} from './counters.js';
import {VENUES,VENUE_BY_ID} from './dining.js';
import {Pocket} from './pocket.js';
import {Runtime} from './runtime.js';
import {Outdoors} from './audio.js';
import {travelSpeed} from './travel-speeds.js';
import {isAfloat} from './sailing-rules.js';
import {SailingPanel} from './sailing-panel.js';
import {DronePanel} from './drone-panel.js';
import {defaultCharacter,isCharacter} from './characters.js';
import {markCharacter,readName} from './character-panel.js';
import {playerProfile,validName} from './profile.js';
import {Guide} from './guide.js';
import {Atlas} from './atlas.js';
import {resolveDestination} from './destinations.js';
import {enableLook,enablePad,motionKeys} from './player.js';

import {PhotoSession} from './photo-session.js';
const photoSession=new PhotoSession();
const canvas=$('#game'),title=$('#title'),panel=$('#panel'),hud=$('#hud'),loading=$('#loading');
const action=name=>document.querySelector(`#tools [data-do="${name}"]`);
const isTouch=matchMedia('(pointer:coarse)').matches;
const place=id=>PLACES.find(p=>p.id===id);
const prefs='mendota.v1';
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
// The save as this tab last read or wrote it, parsed once at the start.
let seen,stored={};
try{stored=JSON.parse(seen=localStorage.getItem(prefs))||{}}catch{}
const link=new URLSearchParams(location.search);
let pendingPerf=profiling&&link.get('perf')==='1';
const requestedLight=link.get('light');
// Let a visitor sample High from a direct link on one device without
// overwriting the quality they chose for subsequent ordinary visits.
let savedQuality=['0','1','2'].includes(stored.quality)?stored.quality:'auto';
const rayChoice=s=>['on','off','auto'].includes(s)?s:null;
let savedRays=rayChoice(stored.rays)||'auto';
// Joining a room can set the scene for this visit. Keep the guest's
// own defaults on autosaves until they make a choice for that field.
const guestDefaults={};
const usualPiers=stored.summerPiers!==false;
const invited=!!invitation(location.hash);
if(invited){
  if(link.has('start'))guestDefaults.origin=stored.origin;
  if(link.has('mode'))guestDefaults.mode=stored.mode;
  if(link.has('light'))guestDefaults.afternoon=stored.afternoon===true;
  if(link.has('piers'))guestDefaults.summerPiers=usualPiers
}
const requestQuality=new Map([['auto','auto'],['performance','0'],['balanced','1'],['high','2']]);
const settings={
  afternoon:requestedLight==='afternoon'||(requestedLight!=='morning'&&stored.afternoon===true),
  summerPiers:invitedPiers(location)??usualPiers,
  reduce:stored.reduce??matchMedia('(prefers-reduced-motion:reduce)').matches,
  rays:rayChoice(link.get('rt'))??savedRays,
  quality:requestQuality.get(link.get('quality'))??savedQuality,
  nickname:validName(stored.nickname)?stored.nickname:'',
  character:isCharacter(stored.character)?stored.character:undefined
};
const bag=new Pocket(stored.pocket);
let origin=resolveDestination(link.get('start'),VENUES)||resolveDestination(stored.origin,VENUES)||PLACES[0];
const MODES=['walk','bike','recumbent','kayak','sail'];
const FLIGHT_KEYS=new Set(['KeyU','KeyP','KeyM','KeyF','KeyH','KeyV','Escape','Enter','Slash']);
const isWheeled=m=>m==='bike'||m==='recumbent';
// Only a venue explicitly named in this public link selects a room view.
let initialVisit=findSite(link.get('inside'),invited?null:link.get('start'));
let initialCast=!initialVisit&&link.get('fish')==='1';
let initialSeat=!initialVisit&&!initialCast&&origin.id==='terrace'&&link.get('sit')==='1';
let initialRace=!invited&&!initialVisit&&!initialSeat&&!initialCast&&COURSES.find(c=>c.id===link.get('race'));
let initialFlock=!invited&&!initialRace&&!initialVisit&&!initialCast&&!initialSeat&&link.get('hunt')==='flamingos';
let initialTrip=!invited&&!initialVisit&&!initialSeat&&!initialCast&&!initialRace&&!initialFlock&&tripStop(link.get('trip'));
const venues={bags:'terrace',bowling:'union',fieldgoal:'stadium'};
const gameIds=Object.keys(venues);
let initialGame=!invited&&!initialVisit&&!initialSeat&&!initialCast&&!initialRace&&!initialFlock&&!initialTrip&&
  gameIds.find(id=>link.get(id)==='1');
if(initialGame)origin=place(venues[initialGame]);
if(initialTrip)origin=place(initialTrip.pin);
if(initialRace)origin=place('terrace');
if(initialFlock)origin=place('bascom');
const linkedMode=link.get('mode');
const initialMode=initialTrip?initialTrip.mode:initialRace?'sail':initialVisit||initialSeat||initialGame?'walk':
  initialFlock?(onLand(linkedMode)?linkedMode:'walk'):
  MODES.includes(linkedMode)?linkedMode:initialCast?'walk':stored.mode;
const state={
  ...origin,speed:0,target:null,afternoon:settings.afternoon,mode:MODES.includes(initialMode)?initialMode:'walk',
  visited:new Set(Array.isArray(stored.visited)?stored.visited.filter(place):[])
};
const audio=new Outdoors(null,stored.sound!==false);
// Every open tab writes this save, so a tab catches up before a change or a save.
// The saved bag wins as a whole: tabs buy, eat and earn on top of it and save at once.
function catchUp(){
  let save;
  try{
    const text=localStorage.getItem(prefs);
    // Nothing new. What this tab could not save stays for the visit.
    if(text===seen)return;
    save=JSON.parse(seen=text)||{}
  }catch{return}
  const {visited,reduce,pocket,nickname,character}=save;
  if(Array.isArray(visited))for(const id of visited.filter(place))state.visited.add(id);
  if(typeof reduce==='boolean'){settings.reduce=reduce;motion()}
  // The last chosen name and outfit stay saved. A game in play keeps its own.
  for(const to of view==='title'&&!panelName?[settings,guestDefaults]:[guestDefaults]){
    if(validName(nickname))to.nickname=nickname;
    if(isCharacter(character))to.character=character
  }
  if(Number.isSafeInteger(pocket?.balance)&&JSON.stringify(pocket)!==JSON.stringify(bag.save())){
    Object.assign(bag,new Pocket(pocket));counters?.draw()
  }
}
// A page that slept or came back with Back may not have heard of a save.
for(const type of ['storage','pageshow','visibilitychange'])window.addEventListener(type,catchUp);
function persist(changed){
  catchUp();
  if(changed)delete guestDefaults[changed];
  try{
    const text=JSON.stringify({...settings,rays:savedRays,quality:savedQuality,
      origin:origin.id,mode:state.mode==='hotdog'?'walk':state.mode,...guestDefaults,
      sound:audio.enabled,pocket:bag.save(),visited:[...state.visited]});
    localStorage.setItem(prefs,text);seen=text
  }catch{/* exploration works even with site storage disabled */}
}
let view='title',panelName='',previous='',area=origin.name;
let game,player,atlas,guide,friends,helm,pilot,counters,indoors,booting,problem,zoom=1,showed=false,zoomDirty=false;
let pool,race,flock,runOnFoot=false;
const localGames={};
const sessions={bags:BagsSession,bowling:BowlingSession,fieldgoal:FieldGoalSession};
// The campus pins are viewpoints across the street. Follow the approach
// to The Sett and the west arcade on Breese Terrace as visitors walk in.
const sett=VENUE_BY_ID.get('sett-pub');
const approaches={bowling:[sett.x,sett.z],fieldgoal:[-1125,799,-1123,817,-1128,833]};
const invitations=gameIds.map(id=>{
  const {x,z}=place(venues[id]);
  return {id,button:$('#'+id+'-near'),path:[x,z,...(approaches[id]||[x,z])]}
});
let lastDraw=0,lastTick=0,lastInfo=0,queued=0,toastTimer,hintTimer,touch=isTouch;
let discovery=0,landing=null;
const active=()=>view==='game'||view==='photo';
const flying=()=>!!game?.drone?.flying;
const flash=$('#toast'),hint=$('#hint');
function toast(text,duration=2450,symbol=''){
  clearTimeout(toastTimer);flash.textContent=text;
  if(symbol)flash.insertAdjacentHTML('afterbegin',icon(symbol,19));
  flash.classList.add('visible');
  toastTimer=setTimeout(()=>flash.classList.remove('visible'),duration)
}
function hintOff(){clearTimeout(hintTimer);hint.classList.remove('visible')}
function activity(){
  friends?.gestures.stop();
  cancelGuide();
  if(game)game.handling=.7;
  if(showed)hintOff()
}
function firstWalk(){
  if(showed)return;
  showed=true;
  hint.innerHTML=state.mode==='sail'?
    isTouch?'Set sail · Drag the stick to steer · Swipe to look':
      '<span><kbd>W</kbd> Set sail</span><span><kbd>A</kbd><kbd>D</kbd> Steer</span><span><kbd>C</kbd> View</span>':
    isTouch?'Drag the stick to move · Swipe to look':
    '<span><kbd>WASD</kbd> Move</span><span>'+icon('MousePointer2',16)+' Drag to look</span><span><kbd>H</kbd> Controls</span>';
  hint.classList.add('visible');
  hintTimer=setTimeout(hintOff,7400)
}
function sound(){
  const b=action('sound');b.setAttribute('aria-pressed',String(audio.enabled));
  b.title=audio.enabled?'Mute sound':'Enable sound';b.innerHTML=icon(audio.enabled?'Volume2':'VolumeX');
  panel.querySelector('[data-do="sound"]')?.setAttribute('aria-checked',String(audio.enabled))
}
function motion(){
  document.body.classList.toggle('still',settings.reduce);
  panel.querySelector('[data-do="motion"]')?.setAttribute('aria-checked',String(settings.reduce))
}
function mode(to){
  if(game?.interior&&to!=='walk'){
    if(view==='game')toast('Step outside first',2100,'DoorOpen');return
  }
  if(view==='title'&&initialGame==='bags')$('#origin').textContent=to==='walk'?'Alumni Park':origin.name;
  if(view==='title'&&initialTrip)$('#origin').textContent=to===initialTrip.mode?initialTrip.name:origin.name;
  const prev=state.mode,wheeled=isWheeled(to);
  if(prev!==to){
    friends?.gestures.reset();
    if(to!=='sail')race?.stop();
    if(!onLand(to)&&state.target?.bird)target(null);
    if(wheeled&&player&&active()&&!isAfloat(prev)&&!player.makeRoomForCycle(to)){
      toast('Step into a wider space to ride',2400,'Footprints');return
    }
    if(player?.chair)standUp(player);
    game?.fishing?.stow();
    counters?.servings.pack();
    state.mode=to;
    if(player&&active()){
      if(isAfloat(to)||isAfloat(prev)){
        game.optics.temporal.reset();game.optics.rays.reset()
      }
      if(isAfloat(to)){
        cancelGuide();
        if(isAfloat(prev)){player.stop();state.speed=0}
        if(to==='kayak'&&prev==='sail'){player.eye=.86;state.pitch=-5}
        if(player.launchWater())toast(to==='sail'?'Ready to sail · Lake Mendota':'Launched onto Lake Mendota',2600,'Waves');
        if(state.target)atlas.routeTo(state.target,state);
        game.force=true
      }else{
        if(isAfloat(prev)){
          cancelGuide();
          player.landShore();
          if(prev==='sail')state.pitch=Math.max(-16,Math.min(9,state.pitch));
          game.force=true
        }
        const front=player.forward;
        const top=travelSpeed(to,true);
        player.forward=wheeled?Math.max(-top,Math.min(top,front)):Math.min(2.5,Math.max(-1.5,front));
        player.side=0;player.turn=0;player.gait=0;
        player.speed=state.speed=Math.abs(player.forward);
        if(wheeled)audio.ring();
        if(state.target)atlas.routeTo(state.target,state)
      }
    }
    persist('mode')
  }
  for(const m of MODES)for(const b of all(`[data-do="${m}"]`))b.setAttribute('aria-pressed',String(m===to));
  $('#speed').hidden=to==='walk'||to==='sail';
  hud.classList.toggle('bike',wheeled||isAfloat(to));
  hud.classList.toggle('sail',to==='sail');
  if(to==='sail'&&active())helm?.update();
  hud.classList.toggle('kayak',to==='kayak')
}
function unlock(){if(document.pointerLockElement)document.exitPointerLock?.()}
function stop(){
  friends?.gestures.reset();
  game?.snack?.quiet();
  game?.fishing?.suspend();
  cancelGuide();
  race?.suspend();
  player?.stop();state.speed=0;
  unlock();cancelAnimationFrame(queued);queued=0;
  hintOff();flash.classList.remove('visible');
  audio.mode('pause')
}
// Keep direct-link hints for a solo retry if joining from the title fails.
// A deliberate return home or a new destination consumes them together.
function clearLaunchHints(){
  if(initialTrip||initialGame==='bags')$('#origin').textContent=origin.name;
  initialVisit=null;initialRace=null;initialTrip=null;initialFlock=false;initialGame=null;
  initialSeat=initialCast=false
}
let titleCheck=0;
async function launchChoices(unavailable=false){
  const check=++titleCheck;
  const invite=invitation(location.hash);
  // Idle preparation can finish before a fragment-only invitation arrives.
  if(friends)friends.invite=invite;
  $('#featured').hidden=!!invite;
  const choices=location.protocol!=='file:'&&!invite;
  const play=$('#play'),join=$('#play-online');
  if(!choices&&panelName==='online')dismiss();
  join.hidden=!choices;
  join.disabled=true;
  play.classList.toggle('solo',choices);
  play.innerHTML=choices?icon('UserRound')+'Play solo':'Start exploring'+icon('ArrowRight');
  if(!choices)return;
  const endpoint=worldEndpoint(location),status=$('#online-status');
  if(!endpoint||unavailable){status.textContent='Not available';return}
  status.textContent='Checking…';
  const available=await worldAvailable(endpoint);
  if(check!==titleCheck)return;
  status.textContent=available?'':'Not available';
  join.disabled=!available
}
async function joinWorld(){
  if(view!=='title'||panelName!=='online'||$('#play-online').disabled||!saveName())return;
  await travel();
  // Let the first scene draw before the server starts waiting for a pose.
  await frame();
  if(view==='game'&&!panelName)friends.start(null,()=>{
    stop();screen('title',{unavailable:true})
  })
}
function screen(to,{unavailable=false}={}){
  // A room transition or landing can finish after a context loss.
  if(problem&&to!=='title')return;
  photoSession.reset();
  view=to;title.hidden=to!=='title';hud.hidden=to!=='game';
  $('#photo').hidden=to!=='photo';$('#tools').hidden=to==='photo';
  action('friends').hidden=to!=='game';
  action('options').hidden=to!=='title';action('pause').hidden=to!=='game';
  document.body.classList.toggle('playing',to!=='title');
  if(to==='title'){
    endFlight();race?.stop();flock?.stop();
    for(const id of Object.keys(localGames)){
      localGames[id].close(false);
      delete localGames[id];
      if(import.meta.env.DEV&&game)game[id]=null
    }
    game?.bagsCourt?.clear();
    if(!unavailable)clearLaunchHints();
    counters?.servings.pack();game?.fishing?.stow();indoors?.leave();friends?.leave();
    launchChoices(unavailable);audio.mode('title');return
  }
  lastTick=lastDraw=performance.now();lastInfo=0;
  if(profiling)game?.perf?.resetPacing();
  audio.mode('game');
  canvas.focus({preventScroll:true});
  if(to==='game'){if(!flying())race?.resume();flock?.refresh();telemetry(true)}
  if(!queued)queued=requestAnimationFrame(update)
}
async function prepare(startsInside=!!initialVisit){
  if(booting)return booting;
  title.dispatchEvent(new Event('campus-loading'));
  booting=(async()=>{
    try{
      game=await new Runtime(canvas,state,settings,audio,toast).prepare(startsInside);
      player=game.player;
      atlas=new Atlas(game.world,{
        destinations:VENUES,onTravel:travel,onGame:id=>startActivity(id,'map'),
        onClose:()=>{if(profiling)atlas.perfHeatmap?.onMapClose();if(view==='map')screen('game')},
        onTarget:p=>target(p),
        onPeer:peer=>{atlas.close();popup('friends');friends.meet(peer.id).catch(()=>friends.note('Could not reach this spot.'))}
      });
      // Keep the dynamic import behind a build-time condition. Otherwise Vite
      // can extract the profiler stylesheet into the public game's CSS.
      if((import.meta.env.DEV||import.meta.env.MODE==='perf')&&game.renderer?.getContext){
        const {attach}=await import('../devtool/perf/index.js');
        attach(game,atlas);
        if(pendingPerf){pendingPerf=false;game.perf.setMode('full')}
      }
      friends=game.friends=new Friends({
        game,atlas,saveName,activity,read:()=>({player,state,profile:playerProfile(settings),paused:view!=='game',interior:game.interior?.id,
          dance:friends?.gestures.dance,
          snack:state.mode==='walk'&&!flying()&&!game.fishing?.busy?game.snack?.presence:undefined,
          fishing:game.fishing?.pose?.()}),toast,dismiss,popup,view:()=>view,
        travel:destination=>travel(destination,destination.mode)
      });
      counters=new Counters({game,state,bag,catchUp,persist,popup,dismiss,atlas,target,toast,
        travel:place=>travel(place,'walk')
      });
      guide=new Guide(player,atlas);
      race=new RegattaSession({game,atlas,hud,toast,isTouch,show:()=>popup('regatta')});
      flock=new FlockSession({game,hud,atlas,toast,target,isTouch,show:()=>popup('flock')});
      helm=new SailingPanel({hud,player,guide,game,activity,active,
        focus:()=>canvas.focus({preventScroll:true}),dock:()=>mode('walk')});
      game.fishing=new Fishing(game,{view:()=>view,guide,activity,physics,travel,unlock});
      pilot=new DronePanel({hud,player,activity:()=>{takeOver();activity()}});
      $('#map-thumb').prepend(atlas.mini);
      indoors=new Indoors({game,hud,state,audio,atlas,friends,counters,guide});
      game.bagsCourt=new BagsCourt(game);
      indoors.actions.append(...invitations.map(g=>g.button));
      hotdogBtn.hidden=true;
      indoors.actions.append(hotdogBtn);
      friends.roomName=id=>findSite(id)?.name;
      friends.enterRoom=(id,peer,others)=>enter(findSite(id),-1,peer,others);
      const lens={
        turnView:(dx,dy)=>(flying()?game.drone:player).turnView(dx,dy),
        set goal(point){player.goal=point}
      };
      enableLook(canvas,lens,{
        active,photo:()=>zoom,activity,
        moveTo:(x,y)=>{
          if(view==='game'&&!flying()&&!game.fishing.busy){
            if(flock.tap(x,y))return;
            const goal=player.moveToPoint(game.camera,x,y);
            if(goal&&race.run)race.run.aimThrough(goal)
          }
          else if(view==='photo')setFocus(x/innerWidth,1-y/innerHeight)
        }
      });
      enablePad($('#stick'),player,activity);
      rayOptions();
      if(import.meta.env.DEV)window.tour={game,state,player,atlas,guide,race,flock,friends,counters,indoors,enter,travel,settings,audio,view:()=>view};
    }catch(err){problem=err;console.error(err)}
  })();
  return booting
}
let sunlightUpdate,lightChange=0;
async function changeSunlight(select){
  const change=++lightChange,enabled=select.value==='afternoon';
  const info=$('#sunlight-status');
  settings.afternoon=enabled;
  if(info)info.textContent='Changing light…';
  select.disabled=true;
  try{
    if(booting){
      await prepare();
      if(problem)throw problem;
      await game.setAfternoon(enabled)
    }
    if(change!==lightChange)return;
    settings.afternoon=state.afternoon=enabled;
    persist('afternoon');
    if(info)info.textContent=''
  }catch(error){
    if(change!==lightChange)return;
    settings.afternoon=state.afternoon=game?.light?.afternoon??false;
    select.value=state.afternoon?'afternoon':'morning';
    if(info)info.textContent='Could not load that sky. Check your connection and try again.';
    console.warn('Lighting change was cancelled.',error)
  }finally{select.disabled=false}
}
async function enter(site,i=-1,peer,others){
  if(!site||view==='loading')return false;
  const starting=view==='title';
  dismiss(true);stop();endFlight();view='loading';
  loading.querySelector('strong').textContent=site.name;loading.hidden=false;
  loading.style.setProperty('--progress',.23);
  let arrived=false;
  try{
    await frame();
    if(sunlightUpdate)await sunlightUpdate;
    if(problem)return false;
    arrived=await indoors.enter(site,i,peer,others,()=>{
      if(problem)throw problem;
      game.apply();
      loading.style.setProperty('--progress',.82);
      game.render(0,{force:true});game.frames?.submit()
    });
    if(!arrived||problem)return false;
    race.stop();
    mode('walk');zoom=1;
    loading.style.setProperty('--progress',1);
    await frame();
    return !problem
  }catch(err){
    console.warn('Indoor visit unavailable',err);
    return false
  }finally{
    loading.hidden=true;loading.style.removeProperty('--progress');
    if(!starting||arrived)screen('game');
    if(!starting&&!arrived&&!problem)toast(peer?'No clear spot nearby':'Could not open the door. Try again.',3200,'DoorOpen')
  }
}
const hotdogBtn=document.createElement('button');
hotdogBtn.id='hotdog-near';
hotdogBtn.type='button';
hotdogBtn.className='glass sit-nearby';
hotdogBtn.hidden=true;
hotdogBtn.innerHTML=icon('Utensils')+'<span>Drive Hot Dog Truck</span><kbd>Enter</kbd>';
hotdogBtn.addEventListener('click',()=>boardHotdog());

function nearHotdog(){
  if(!game?.hotdog||game.interior||flying()||state.mode!=='walk'||player.raised||player.airborne||
    player.chair||game.fishing.busy||game.snack?.active||guide.active||
    indoors.seat||!indoors.action.hidden)return null;
  return game.hotdog.nearRole(state,4.8);
}
function boardHotdog(){
  const role=nearHotdog();
  if(view!=='game'||!role)return false;
  const pose=game.hotdog.pose;
  cancelGuide();
  player.stop();
  state.x=pose.x;state.z=pose.z;state.yaw=pose.yaw;state.pitch=-4;
  state.foot=game.world.floor(pose.x,pose.z);
  player.hotdogSeat=role==='driver'?0:game.hotdog.nextPassengerSeat();
  player.hotdogPose=pose;
  player.hotdogView=role==='driver'?'third':'first';
  mode('hotdog');
  game.force=true;
  toast(role==='driver'
    ?'Hot Dog Mobile · Z door · C view · Space horn · Enter exit'
    :'Riding as Passenger · Z door · C view · Enter exit',4200,'Utensils');
  return true;
}
function exitHotdog(){
  if(view!=='game'||state.mode!=='hotdog')return false;
  const pose=game.hotdog?.pose??state;
  const rad=pose.yaw*Math.PI/180,cos=Math.cos(rad),sin=Math.sin(rad);
  // Prefer stepping out through the right-side gullwing door (+X), then fallbacks.
  const offsets=[[1.75,.95],[-1.75,0],[0,3.2],[1.9,-1.2]];
  for(const [lx,lz] of offsets){
    const u=pose.x+lx*cos-lz*sin,v=pose.z+lx*sin+lz*cos;
    if(!game.world.collide(u,v,.26)){
      state.x=u;state.z=v;state.foot=game.world.floor(u,v);
      break;
    }
  }
  player.hotdogSeat=0;
  player.hotdogPose=null;
  mode('walk');
  game.force=true;
  return true;
}

// A door, chair or other counter takes precedence. The Sett shares its
// entrance between the pub on floor 1 and bowling on the lower level.
function nearbyGame(){
  if(game.interior||flying()||state.mode!=='walk'||player.raised||player.airborne||
    player.chair||game.fishing.busy||game.snack?.active||guide.active||
    indoors.seat||!indoors.action.hidden)return;
  if(!indoors.counter.hidden&&counters.near!==sett)return;
  for(const {id,path} of invitations){
    if(id==='bags'?atBags(state):closest(path,state.x,state.z).dist<10)return id
  }
}
function playLocal(id){
  if(view!=='game'||nearbyGame()!==id)return;
  stop();view=id;
  const Session=sessions[id];
  try{
    const session=localGames[id]??=new Session({game,audio,mute:()=>dispatch('sound'),
      reduce:()=>settings.reduce,leave:()=>screen('game')});
    if(import.meta.env.DEV)game[id]=session;
    session.open()
  }catch(err){
    localGames[id]?.close(false);
    delete localGames[id];
    screen('game');
    console.warn('Game unavailable',id,err);
    toast('This game could not open. Try again.',3000)
  }
}
function playPool(){
  if(view!=='game'||!indoors.nearTable())return;
  stop();view='pool';
  pool??=new PoolSession({audio,mute:()=>dispatch('sound'),reduce:()=>settings.reduce,leave:()=>screen('game')});
  if(import.meta.env.DEV)game.pool=pool;
  try{pool.open()}
  catch(err){
    pool.close(false);
    screen('game');
    console.warn('Pool table unavailable',err);
    toast('The pool table could not open. Try again.',3000)
  }
}
function doorway(){
  if(view!=='game')return;
  const d=indoors.door();
  if(d?.leave)return travel(indoors.outside(),'walk');
  if(d)return enter(d.site,d.i)
}
async function startActivity(id,source='menu'){
  if(source==='map'){
    if(view!=='game'||panelName)return
  }else if(source==='quick'){
    if(view!=='title'||panelName||invitation(location.hash))return
  }else if(panelName!=='activities'||(view!=='title'&&view!=='pause'))return;
  const action=activityList.find(p=>p.id===id);
  if(!action)return;
  // In play the old room and chair must survive a failed interior load.
  if(view!=='title'&&action.inside){
    if(await enter(findSite(action.inside,action.start))){
      flock.stop();
      if(action.pool)playPool()
    }
    return
  }
  const place=resolveDestination(action.start,VENUES);
  await travel(place,action.mode||'walk',action)
}
async function travel(destination=origin,to,activity){
  if(view==='loading')return;
  const launch=!activity&&view==='title';
  const hunt=activity?.hunt||launch&&onLand(state.mode)&&!invitation(location.hash)&&initialFlock;
  // The online join waits for a playable frame before opening the socket.
  // Leave its hunt accessible from the counter without pausing that join.
  const journal=hunt&&panelName!=='online';
  const course=activity?.race?COURSES.find(c=>c.id===activity.race):
    launch&&state.mode==='sail'&&!invitation(location.hash)&&initialRace;
  if(course){destination=course.start;to='sail'}
  const visit=activity?.inside?findSite(activity.inside,activity.start):launch&&state.mode==='walk'&&initialVisit;
  const table=activity?.pool||launch&&panelName!=='online'&&!invitation(location.hash)&&visit?.arrival?.id==='stiftskeller'&&link.get('pool')==='1';
  const seating=activity?.seat||launch&&state.mode==='walk'&&initialSeat;
  const trip=activity?.trip?tripStop(activity.trip):
    launch&&state.mode===initialTrip?.mode&&!invitation(location.hash)&&initialTrip;
  if(trip){destination=trip;to=trip.mode}
  const cast=trip||activity?.cast||launch&&initialCast;
  const play=activity?.game||(launch&&!invitation(location.hash)&&state.mode==='walk'&&initialGame);
  // A public join opens the socket after arrival. Keep its Play button visible.
  const openGame=play&&panelName!=='online';
  if(play==='bags')destination={...place('terrace'),...BAGS_SPOT,name:'Alumni Park'};
  if(!launch)clearLaunchHints();
  dismiss(true);stop();endFlight();audio.init();view='loading';
  loading.querySelector('strong').textContent=destination.name;
  loading.hidden=false;await frame();await frame();
  try{
    await prepare(!!visit);
    if(sunlightUpdate)await sunlightUpdate;
    if(problem)throw problem;
    // If the outdoor textures failed to load, keep the previous room,
    // chair and route intact. The next exit attempt can retry.
    if(!visit&&game.interior&&game.prepareOutside){
      try{await game.prepareOutside()}
      catch(err){
        if(problem)throw problem;
        console.warn('Could not finish loading the outdoor scene.',err);
        screen('game');toast('Could not load the campus. Try stepping outside again.',3500,'DoorOpen');
        return
      }
      if(problem)throw problem;
    }
    race.stop();
    if(activity||course)flock.stop();
    indoors.leave();
    if(to)mode(to);
    if(play)counters.servings.pack();
    state.target=null;atlas.routeTo(null,state);zoom=1;
    if(visit){
      // Direct interior links should not start a district build or spend
      // a frame compiling the outdoor scene just to cover it immediately.
      view='title';
      if(await enter(visit)){friends.welcome();if(table)playPool();return}
      if(problem)throw problem;
      view='loading';loading.hidden=false;
      loading.querySelector('strong').textContent=destination.name
    }
    // A clear aisle behind a green sunburst chair on the lower deck.
    const atLake=seating?{...destination,x:28.79,z:3.62,yaw:346.73,pitch:-14}:destination;
    // A direct start paints the active court itself. Don't build and
    // immediately discard the walk-up display during the loading screen.
    if(openGame&&play==='bags')game.bagsCourt.suspend(true);
    await game.arrive(atLake,fraction=>{
      loading.style.setProperty('--progress',.12+.84*fraction)
    },()=>{
      if(course)race.start(course);
      if(hunt)flock.start(!!activity?.replay)
    });
    loading.style.setProperty('--progress',1);
    await frame();
    if(problem)throw problem;
    screen('game');
    if(seating&&indoors.seat)indoors.sit();
    if(!course&&!flock.hunt&&!play)firstWalk();
    friends.welcome();
    if(visit)toast('The room is unavailable. Try the door again.',3200,'DoorOpen');
    if(view==='game'){
      if(openGame)playLocal(play);
      else if(journal)popup('flock');
      else if(cast&&(state.mode==='walk'||state.mode==='kayak'))game.fishing.toggle(trip);
      else if(activity?.counter&&counters.here===destination)counters.show()
    }
  }catch(err){
    if(err!==problem)console.error(err);
    screen('title');popup('error',err.message||String(err))
  }finally{
    if(openGame&&play==='bags'&&view!=='bags')game?.bagsCourt?.suspend(false);
    loading.hidden=true;loading.style.removeProperty('--progress')
  }
}
// Closer than this, the visitor's surroundings are still loaded on landing.
const STILL_LOADED=60;
function endFlight(){
  if(!flying())return;
  game.drone.land();game.cutView();pilot.show(false)
}
function launch(){
  if(view!=='game'||flying())return;
  friends.gestures.reset();
  if(game.interior){toast('Step outside to launch the drone',2300,'DoorOpen');return}
  cancelGuide();game.fishing.stow();counters.servings.pack();
  // The boat waits for its pilot, so the race clock does too.
  race.suspend();
  player.stop();state.speed=0;hintOff();
  game.launchDrone();pilot.show(true);telemetry();
  toast(isTouch?'Stick to fly · Swipe to look · Tap the drone to land':'WASD to fly · E / Q up and down · Shift faster · U to land',5200,'Drone')
}
function takeOver(){
  if(view!=='game'||!game.drone.homing)return;
  game.drone.takeOver();pilot.returning(false)
}
function retrieve(){
  if(view!=='game')return;
  if(settings.reduce||game.drone.homing)return land();
  game.drone.returnHome();pilot.returning(true);
  toast(isTouch?'Returning · Use the stick to take over · Tap again to skip':'Returning · WASD to take over · U to skip',2600,'Drone')
}
async function land(){
  if(view!=='game'||!flying())return;
  const {drone}=game,far=dist(drone.x,drone.z,state.x,state.z)>STILL_LOADED;
  // Even a nearby landing can yield while the ground detail reloads.
  // Keep input and the render loop paused until priming has finished.
  stop();pilot.show(false);view='loading';
  if(far){
    loading.querySelector('strong').textContent='Landing';
    loading.style.setProperty('--progress',.1);loading.hidden=false;
    await frame()
  }
  try{await game.landDrone(part=>loading.style.setProperty('--progress',.1+.9*part))}
  finally{
    if(far){loading.hidden=true;loading.style.removeProperty('--progress')}
    screen('game')
  }
}
function openMap(){
  if(view==='map'){atlas.close();return}
  if(view!=='game'&&view!=='pause')return;
  dismiss(true);stop();view='map';
  atlas.open(game.interior?{...state,...indoors.outside()}:state);
  if(profiling)atlas.perfHeatmap?.onMapOpen()
}
function jump(){
  if(view!=='game'||flying()||game.fishing.busy)return;
  physics(performance.now());
  activity();player.jump()
}
function assistanceUI(){
  const b=$('[data-do="follow"]');
  const running=!!guide?.active;
  b.setAttribute('aria-pressed',String(running));
  b.title=running?'Take control (G)':'Follow route automatically (G)';
  b.setAttribute('aria-label',b.title);
  b.innerHTML=icon(running?'Pause':'Play',14)+(running?'<span>Stop</span>':'<span>Follow</span>')
}
function cancelGuide(){
  if(!guide?.active)return;
  guide.stop();assistanceUI()
}
function assist(){
  if(!state.target||view!=='game')return;
  game.fishing.stow();
  if(guide.active){cancelGuide();return}
  if(player.chair)standUp(player);
  if(guide.start()){
    if(!state.target.bird)toast(isTouch?'Use the stick or touch the view to take control':'Move or drag to take control',2400,'Navigation')
  }else toast('Use the map to choose another route');
  assistanceUI()
}
function target(p){
  const endTrial=p&&race.run;
  if(endTrial)race.stop();
  if(p&&game.interior){
    travel(indoors.outside(),'walk').then(()=>{if(view==='game'&&!game.interior)target(p)});
    return
  }
  cancelGuide();
  state.target=p;
  atlas.routeTo(p,state);
  $('#nav').hidden=!p;
  if(p&&!p.bird)toast((endTrial?'Course ended · Route to ':'Follow the route to ')+p.name,3000,'Navigation')
}
function areaName(nearest,distance,{x,z,mode}=state){
  const w=game.world;
  const shore=shoreName(w,x,z,mode);
  if(shore)return shore;
  if(distance<Math.max(39,nearest.radius*1.51))return nearest.name;
  if(w.deck(x,z))return 'Lake Mendota';
  let best=24,name='';
  for(const r of w.roadsGrid.near(x,z,best)){
    if(!r[3]||r[0]===7)continue;
    const d=closest(r[4],x,z).dist-r[1]*.5;
    if(d<best){best=d;name=r[3]}
  }
  if(name)return name;
  if(z<-410)return 'Lakeshore Nature Preserve';
  if(x<-1690)return 'West Campus';
  if(z<0)return 'Lakeshore';
  if(x>-340&&x<-92&&z>70&&z<310)return 'Bascom Hill';
  return 'Madison, Wisconsin'
}
function flightTelemetry(){
  const {drone}=game,at={...state,x:drone.x,z:drone.z,yaw:drone.yaw,mode:'drone',speed:0,target:null};
  const nearest=PLACES.reduce((a,b)=>dist(at.x,at.z,a.x,a.z)<=dist(at.x,at.z,b.x,b.z)?a:b);
  area=areaName(nearest,dist(at.x,at.z,nearest.x,nearest.z),at);
  $('#area').textContent=area;
  $('#ribbon').style.transform='translateX('+(-2.4*drone.yaw)+'px)';
  pilot.update(drone);atlas.draw(at);audio.update({...at,mode:'walk'},player.sail,game?.hotdog?.sourcePosition(),false)
}
function telemetry(start=false){
  if(flying()){
    for(const {button} of invitations)button.hidden=true;
    hotdogBtn.hidden=true;
    return flightTelemetry()
  }
  game.fishing.refresh(start);
  const {x,z,visited}=state;
  let nearest=null,best=Infinity;
  if(!game.interior)for(const p of PLACES){
    const d=dist(x,z,p.x,p.z);
    if(d<best){nearest=p;best=d}
    // A boat keeps its route as far as the landing, which has its own message.
    if(state.target===p&&isAfloat(state.mode)&&visited.has(p.id))continue;
    if(d<=p.radius&&(!visited.has(p.id)||state.target===p)&&!(guide.active&&state.target===p)){
      catchUp();
      const first=!visited.has(p.id);
      visited.add(p.id);bag.discover(p.id);persist();
      if(!start){
        if(first&&visited.size===PLACES.length)toast('All '+visited.size+' landmarks explored!',5400,'Trophy');
        else toast((first?'Discovered · ':'Arrived · ')+p.name,3500,first?p.icon:'Check');
        if(first)discovery=performance.now()+(visited.size===PLACES.length?5400:3500)
      }
      if(state.target===p&&!isAfloat(state.mode))target(null)
    }
  }
  counters?.update();
  const room=indoors.update();
  const nearby=nearbyGame();
  for(const {id,button} of invitations)button.hidden=nearby!==id;
  const hdRole=nearby?null:nearHotdog();
  hotdogBtn.hidden=!hdRole;
  if(hdRole){
    const label=hotdogBtn.querySelector('span');
    if(label)label.textContent=hdRole==='driver'?'Drive Hot Dog Mobile':'Ride as Passenger';
  }
  if(indoors.action.hidden)indoors.actions.classList.toggle('joint',nearby==='bowling'&&counters.near===sett);
  const name=counters?.near?.name||room||(player.chair?'Memorial Union Terrace':areaName(nearest,best));
  if(area!==name||start){area=name;$('#area').textContent=name}
  $('#visited').textContent=room?'Campus map':visited.size+' / '+PLACES.length+' visited';
  const bearing=state.mode==='sail'?player.sail.viewYaw:state.yaw;
  $('#ribbon').style.transform='translateX('+(-2.4*bearing)+'px)';
  $('#speed b').textContent=(state.speed*2.23694).toFixed(state.speed<4?1:0);
  if(state.mode==='sail')helm.update();
  let nav=room?null:atlas.draw(state);
  if(nav?.landfall&&!guide.active){
    target(null);nav=null;landing={x,z}
  }else if(nav&&!guide.active&&(nav.arrived||
    (state.target?.bird&&flock.nearby?.id===state.target.bird))){
    const p=state.target;
    target(null);nav=null;
    if(!p.bird)toast('Arrived · '+p.name,3500,'Check')
  }
  // A new landmark is announced first. Then say how to go ashore, unless the
  // boat has left the landing in the meantime.
  if(landing&&performance.now()>=discovery){
    if(isAfloat(state.mode)&&!state.target&&dist(x,z,landing.x,landing.z)<5)
      toast(state.mode==='sail'?'Reached the landing · Dock to step ashore':'Reached the shore · Switch to Walk or Bike to continue',3700,'Waves');
    landing=null
  }
  if(race.run)race.update();
  else if(flock.hunt&&!nav)flock.update();
  else{
    if(flock.hunt)flock.toggle(false);
    $('#nav').hidden=!nav
  }
  if(nav){
    $('#turn').style.transform='rotate('+(nav.bearing-bearing)+'deg)';
    $('#nav-info').textContent=(nav.water?'Shore near ':'')+state.target.name+' · '+(nav.distance>1000?(nav.distance/1000).toFixed(1)+' km':Math.ceil(nav.distance)+' m')
  }
  audio.update(state,player.sail,game?.hotdog?.sourcePosition(),player?.hotdogView==='first')
}
function physics(now){
  if(!active())return;
  if(flying()){
    const {drone}=game,homing=drone.homing;
    // Leave the return paused while a photo is framed.
    if(!homing||view==='game')drone.tick(Math.min(.38,(now-lastTick)/1000));
    lastTick=now;
    if(homing&&!drone.homing)pilot.returning(false);
    if(drone.homing?.done&&view==='game')land();
    return
  }
  // Keep the angler at the original bank or kayak while framing a catch.
  // Turning the camera still works. Walking away would discard the catch.
  if(view==='photo'&&game.fishing.line.phase==='landed'){lastTick=now;return}
  if(view==='photo'&&state.mode==='sail'&&(race.run||!player.keys.size&&!player.goal)){lastTick=now;return}
  const dt=Math.min(.38,(now-lastTick)/1000);
  if(dt>.0003){
    if(view==='game'&&game.fishing.busy)game.fishing.tick(dt);
    else if(guide.active){
      guide.tick(dt);
      if(!guide.active){
        assistanceUI();
        if(guide.reason==='blocked')toast('Path obstructed · continue manually');
      }
    }else{
      // Follow steers at its planned speed. Run is a manual pace choice.
      player.tick(dt,runOnFoot);
      if(view==='game'&&race.run)race.tick(dt)
    }
    lastTick=now
  }
}
function update(){
  queued=0;
  if(!active()||document.hidden)return;
  const now=performance.now(),ms=now-lastDraw;
  const perf=profiling&&game?.perf?.active?game.perf:null;
  perf?.noteRaf(now);
  const simT0=perf?performance.now():0;
  physics(now);
  if(!active())return;
  friends.gestures.tick();
  const simMs=perf?performance.now()-simT0:0;
  let uiMs=0;
  if(now-lastInfo>65){
    const uiT0=perf?performance.now():0;
    if(view==='game')telemetry();else if(!flying())audio.update(state,player.sail,game?.hotdog?.sourcePosition(),player?.hotdogView==='first');
    if(perf)uiMs+=performance.now()-uiT0;
    lastInfo=now
  }
  // Environment and reflection changes must be visible on the first frame
  // on resume, even if the idle renderer is currently throttled.
  const still=game.software&&view==='game'&&!game.force&&!game.snack?.busy&&!zoomDirty&&game.handling<=0&&!player.keys.size&&!player.goal&&player.speed<.02&&!player.airborne&&!(flying()&&game.drone.moving);
  if(game.frames&&!game.frames.ready(now,still)){
    queued=requestAnimationFrame(update);
    return
  }
  if(view==='photo'){
    const rayChanged=photoSession.field!==game.rays.generation;
    const pose=flying()?game.drone:state.mode==='sail'?{...state,yaw:state.yaw+player.sail.look}:state;
    const mode=photoSession.next(now,pose,flying()?game.drone.y:player.eye,game.force||zoomDirty||rayChanged,game.software);
    photoSession.field=game.rays.generation;
    if(mode){
      lastDraw=now;zoomDirty=false;
      perf?.beginFrame(now,ms,simMs,uiMs);
      game.render(0,{...mode,zoom});
      game.frames?.submit(now);
      perf?.endFrame(performance.now())
    }
  }else if(game.force||zoomDirty||ms>=(still?136:9)){
    lastDraw=now;zoomDirty=false;
    perf?.beginFrame(now,ms,simMs,uiMs);
    game.render(Math.min(ms*.001,.48));
    game.frames?.submit(now);
    perf?.beginCpu('ui');
    atlas.projectLabels(game.camera,flying()?{...state,x:game.drone.x,z:game.drone.z,target:null}:state,!game.interior);
    perf?.endCpu('ui');
    perf?.endFrame(performance.now())
  }
  queued=requestAnimationFrame(update)
}
// Show the effective automatic mode once the context has identified
// the device. A broken worker must never be presented as active.
function rayOptions(){
  const select=panel.querySelector('#rays');
  if(!select||!game?.rays)return;
  const {automatic,failed}=game.rays;
  select.querySelector('[value=auto]').textContent='Auto · '+(automatic&&!failed?'On':'Off');
  if(failed){
    select.value='off';
    select.disabled=true;
    select.querySelector('[value=off]').textContent='Unavailable'
  }
}
function popup(name,error){
  previous=panelName==='pause'&&name!=='pause'&&name!=='error'?'pause':'';
  if(view==='game'){view='pause';stop()}
  panelName=name;
  showPage(name,{origin,settings,audio,touch,area,error,character:game?.character??settings.character??defaultCharacter(),race,flock},!!previous);
  if(name==='friends')friends?.mount();
  if(name==='gestures')friends.gestures.mount();
  if(name==='chat')friends.chat.mount();
  if(name==='options')rayOptions()
}
function dismiss(silent=false,back=false){
  if(!panelName)return;
  if(previous&&back){popup(previous);return}
  if(panelName==='friends')friends?.clearInvite();
  panelName=previous='';panel.close();
  if(view==='pause'&&!silent)screen('game')
}
function photo(){
  if(!active())return;
  friends.gestures.reset();
  game.fishing.suspend();game.snack?.quiet();
  if(view==='game')race.suspend();
  cancelGuide();player.stop();unlock();hintOff();flash.classList.remove('visible');
  const show=view==='game'&&game.fishing.line.phase==='landed';
  $('#net-button').hidden=!show;
  $('#net-button').setAttribute('aria-pressed',String(show));
  game.fishing.photoCatch=show;
  setZoom(1);setFocus();screen(view==='photo'?'game':'photo')
}
function setFocus(x,y){
  const on=x!==undefined&&y!==undefined;
  const mark=$('#focus-marker'),button=$('#focus-button');
  button.setAttribute('aria-pressed',String(on));
  button.querySelector('span').textContent=on?'ƒ/1.8':'Focus';
  mark.hidden=!on;
  if(on){
    mark.style.left=x*100+'%';mark.style.top=(1-y)*100+'%';
    if(!settings.reduce)mark.animate?.([{scale:'1.27',opacity:.4},{scale:'1',opacity:1}],{duration:212,easing:'ease-out'})
  }
  game.focus=on?{x,y}:null;
  zoomDirty=true
}
function changeFocus(){
  if(view!=='photo')return;
  if(game.focus)setFocus();
  else setFocus(.5,.5);
  toast(game.focus?(isTouch?'Tap a subject to focus':'Click a subject to focus'):'Full depth of field',1800,'Aperture')
}
function setZoom(value){
  zoomDirty=zoomDirty||zoom!==Number(value);
  zoom=Math.max(1,Math.min(Number($('#zoom').max),Number(value)));
  if(state.mode==='sail'&&!flying())player.sail.lens(zoom);
  $('#zoom').value=zoom;$('#camera-bar output').textContent=zoom.toFixed(1)+'×'
}
async function save(){
  if(view!=='photo'||save.busy)return;
  save.busy=true;
  try{
    if(game.rays.enabled)await game.rays.ready();
    if(view!=='photo')return;
    const line=game.fishing.line;
    const subject=game.fishing.photoCatch&&line.phase==='landed'?
      line.fish.species.name+'-'+line.fish.mm+'mm':area;
    game.render(0,{photo:true,save:true,zoom});
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob)throw new Error('Capture unavailable');
    const a=document.createElement('a');
    const url=URL.createObjectURL(blob);
    a.href=url;a.download='Madverse-'+subject.replace(/[^a-z0-9]+/gi,'-')+'-'+new Date().toISOString().slice(11,19).replaceAll(':','')+'.png';
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);toast('Photo captured',2100,'Camera')
  }catch{toast('This browser could not save the photo.')}
  finally{save.busy=false;photoSession.reset()}
}
function fullIcon(){
  const b=action('full');
  b.hidden=!document.fullscreenEnabled;
  b.title=document.fullscreenElement?'Exit fullscreen (F)':'Fullscreen (F)';
  b.innerHTML=icon(document.fullscreenElement?'Minimize':'Maximize')
}
async function full(){
  if(!document.fullscreenEnabled)return;
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{toast('Fullscreen is unavailable in this window')}
}


function saveName(){
  const name=readName(panel);
  if(name===null)return false;
  if(name!==undefined&&settings.nickname!==name){
    settings.nickname=name;persist('nickname')
  }
  return true
}
function pickCharacter(id){
  if(!isCharacter(id))return;
  settings.character=id;persist('character');
  markCharacter(panel,id);
  const list=panel.querySelector('.profile-outfit');
  if(list){list.open=false;list.querySelector('summary').focus()}
  if(game?.ready)game.force=true
}
function dispatch(what){
  if(view==='loading')return;
  if(what!=='sound'&&audio.enabled&&!audio.ctx)audio.init();
  switch(what){
    case 'play':travel();break;
    case 'online':if(view==='title'&&!$('#play-online').disabled)popup('online');break;
    case 'join-world':joinWorld();break;
    case 'door':doorway();break;
    case 'bags':case 'bowling':case 'fieldgoal':playLocal(what);break;
    case 'pool':playPool();break;
    case 'flock':
      if(!flock?.hunt)break;
      if(view==='game')flock.interact();
      else if(view==='pause')popup('flock');
      break;
    case 'flock-claim':if(flock?.hunt){dismiss();flock.interact()}break;
    case 'flock-route':if(flock?.hunt){dismiss();flock.route()}break;
    case 'flock-leave':
      if(flock?.hunt){flock.stop();dismiss();toast('Left the flock · Resume from Activities',2400,'Bird')}
      break;
    case 'flock-replay':if(flock?.hunt)travel(place('bascom'),'walk',{hunt:true,replay:true});break;
    case 'flock-visit':
      if(flock?.hunt?.complete)travel({...place('bascom'),x:-232,z:192,yaw:274,pitch:-3},'walk');
      break;
    case 'regatta':if(race?.run)popup('regatta');break;
    case 'race-leave':
      race.stop();dismiss();toast('Free sailing · Lake Mendota',2200,'Sailboat');break;
    case 'race-retry':case 'race-other':{
      if(!race?.run)break;
      const current=race.run.course;
      const course=what==='race-retry'?current:COURSES.find(c=>c!==current);
      travel(course.start,'sail',{race:course.id});break
    }
    case 'taste':if(view==='game')counters.servings.taste();break;
    case 'pack':if(view==='game')counters.servings.pack();break;
    case 'sit':if(view==='game')indoors.sit();break;
    case 'friends':if(friends&&(view==='game'||view==='pause'))popup('friends');break;
    case 'chat':if(friends?.chat&&(view==='game'||view==='pause'))popup('chat');break;
    case 'gestures':
      if(view==='game'&&!flying())friends.gestures.toggle();
      else if(panelName==='friends')popup('gestures');
      break;
    case 'wave':friends?.gestures.play('wave');break;
    case 'market':if(counters&&(view==='game'||view==='pause'))counters.show();break;
    case 'home':dismiss(true);stop();screen('title');break;
    case 'character':case 'help':case 'activities':case 'locations':case 'about':case 'options':case 'pause':popup(what);break;
    case 'touch':case 'keyboard':
      touch=what==='touch';showPage('help',{touch},!!previous);break;
    case 'piers':
      settings.summerPiers=!settings.summerPiers;
      panel.querySelector('[data-do="piers"]').setAttribute('aria-checked',String(settings.summerPiers));
      if(game?.ready){
        cancelGuide();
        game.setPiers(settings.summerPiers);atlas.updateDocks();
        if(state.target)atlas.routeTo(state.target,state)
      }
      persist('summerPiers');break;
    case 'motion':{
      const reduce=!settings.reduce;
      catchUp();settings.reduce=reduce;motion();persist();break
    }
    case 'dismiss':case 'resume':dismiss();break;
    case 'close':if(panelName!=='character'||saveName())dismiss(false,true);break;
    case 'sound':audio.toggle();sound();persist();break;
    case 'full':full();break;
    case 'walk':case 'bike':case 'recumbent':case 'kayak':case 'sail':mode(what);break;
    case 'map':openMap();break;
    case 'photo':photo();break;
    case 'run':
      if(view==='game'&&state.mode==='walk'&&!flying()&&!game.fishing.busy){
        hintOff();runOnFoot=!runOnFoot;
        $('#run-button').setAttribute('aria-pressed',String(runOnFoot))
      }
      break;
    case 'jump':jump();break;
    case 'drone':if(flying())retrieve();else launch();break;
    case 'net':
      if(view==='photo'&&!$('#net-button').hidden){
        game.fishing.photoCatch=!game.fishing.photoCatch;
        $('#net-button').setAttribute('aria-pressed',String(game.fishing.photoCatch));
        game.force=true
      }
      break;
    case 'focus':changeFocus();break;
    case 'save':save();break;
    case 'bell':if(state.mode==='hotdog')audio.honk();else audio.ring();break;
    case 'follow':assist();break;
    case 'clear':target(null);break;
    case 'reload':location.reload();break
  }
  if(active()&&document.activeElement instanceof HTMLButtonElement)canvas.focus({preventScroll:true})
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(b?.dataset.do)dispatch(b.dataset.do);
  if(b?.dataset.outing)startActivity(b.dataset.outing);
  if(b?.dataset.quick)startActivity(b.dataset.quick,'quick');
  if(b?.dataset.character)pickCharacter(b.dataset.character);
  if(b?.dataset.start){
    clearLaunchHints();
    origin=place(b.dataset.start);$('#origin').textContent=origin.name;
    persist('origin');dismiss()
  }
});
panel.addEventListener('click',e=>{
  if(e.target===panel){
    const r=panel.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss()
  }
});
panel.addEventListener('cancel',e=>{e.preventDefault();dismiss(false,true)});
// A browser that closes the panel by itself must not leave the game paused.
panel.addEventListener('close',()=>{if(panelName&&!panel.open)dismiss()});
panel.addEventListener('change',e=>{
  if(e.target.id==='sunlight')sunlightUpdate=changeSunlight(e.target);
  if(e.target.id==='rays'){
    settings.rays=savedRays=e.target.value;persist();game?.apply()
  }
  if(e.target.id==='quality'){
    settings.quality=savedQuality=e.target.value;persist();game?.apply();rayOptions()
  }
});
$('#zoom').addEventListener('input',e=>setZoom(e.target.value));
canvas.addEventListener('wheel',e=>{
  if(view==='photo'){e.preventDefault();setZoom(zoom*Math.exp(-.00152*e.deltaY))}
},{passive:false});
document.addEventListener('fullscreenchange',fullIcon);
window.addEventListener('keydown',e=>{
  const key=e.code;
  if(profiling&&key==='KeyP'&&e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    if(e.repeat||e.isComposing||e.target instanceof HTMLInputElement||
      e.target instanceof HTMLTextAreaElement||e.target.isContentEditable)return;
    e.preventDefault();
    if(game?.perf)game.perf.cycle();
    else pendingPerf=!pendingPerf;
    return
  }
  if(e.ctrlKey||e.metaKey||e.altKey||view==='loading'||view==='pool'||gameIds.includes(view)||e.defaultPrevented)return;
  if(panelName){
    if(e.target.id==='player-name'&&key==='Enter'&&!e.isComposing){
      e.preventDefault();
      if(panelName==='character')dispatch('close');
      else if(saveName())e.target.blur();
      return
    }
    // Chrome lets a page refuse Escape on a dialog only a few times, then closes
    // it while the game still waits behind the pause menu. Going back one step
    // here keeps both in agreement. Escape that ends text composition stays put.
    if(key==='Escape'&&!e.isComposing){e.preventDefault();if(!e.repeat)dismiss(false,true);return}
    if((key==='KeyO'||key==='KeyI')&&panelName==='market'&&!e.repeat)dismiss(false,true);
    if(key==='Digit6'&&panelName==='activities'&&!e.repeat)dismiss(false,true);
    if(key==='KeyN'&&panelName==='gestures'&&!e.repeat)dismiss(false,true);
    if(key==='KeyV'&&panelName==='friends'&&!e.repeat&&!(e.target instanceof HTMLInputElement))dismiss(false,true);
    if((key==='KeyH'||e.key==='?')&&panelName==='help'&&!e.repeat)dismiss(false,true);
    return
  }
  if(view==='map'){
    if(key==='Escape'||key==='KeyM'){e.preventDefault();if(!e.repeat)atlas.close()}
    return
  }
  if(e.target instanceof HTMLInputElement&&key!=='Escape'&&key!=='KeyP'&&key!=='Enter')return;
  if(key==='Slash'&&!e.shiftKey&&!e.repeat&&view==='game'&&friends?.chat){
    e.preventDefault();dispatch('chat');return
  }
  if(flying()&&view==='game'&&!motionKeys.has(key)&&!FLIGHT_KEYS.has(key)&&e.key!=='?')return;
  if(!flying()&&game?.fishing?.key(e))return;
  if((key==='Enter'||key==='Space')&&e.target.closest('button,a[href]'))return;
  if(view==='game'&&!flying()&&counters.servings.key&&(key==='Space'||key==='KeyK')){
    e.preventDefault();
    if(!e.repeat)dispatch(key==='Space'?'taste':'pack');
    return
  }
  if(view==='game'&&!flying()&&state.mode==='hotdog'&&key==='Space'){
    e.preventDefault();if(!e.repeat)audio.honk();return
  }
  if(view==='game'&&!flying()&&state.mode==='walk'&&key==='Space'){
    e.preventDefault();if(!e.repeat)jump();return
  }
  const sailing=active()&&!flying()&&state.mode==='sail';
  if(active()&&(motionKeys.has(key)||sailing&&(key==='KeyZ'||key==='KeyX'))){
    e.preventDefault();
    if(!e.repeat){
      takeOver();
      physics(performance.now());
      if(active()){player.keys.add(key);activity()}
    }
    return
  }
  if(e.repeat)return;
  if(sailing&&(view==='game'||key==='KeyC')&&helm.key(key)){e.preventDefault();return}
  if(key==='KeyF')return dispatch('full');
  if(key==='Escape'){
    e.preventDefault();
    if(document.pointerLockElement){unlock();return}
    if(view==='photo')photo();else if(view==='game')popup('pause');return
  }
  if(key==='KeyP'&&active())return photo();
  if(view==='photo'){if(key==='Enter')save();if(key==='KeyL')changeFocus();if(key==='KeyN')dispatch('net');return}
  if(key==='KeyH'||e.key==='?')return popup('help');
  if(key==='Digit6'&&(view==='title'||view==='game'))return popup('activities');
  if(key==='Digit1'||key==='Digit2'||key==='Digit3'||key==='Digit4'||key==='Digit5'||key==='KeyB'){
    hintOff();
    if(key==='Digit1')mode('walk');
    else if(key==='Digit2')mode('bike');
    else if(key==='Digit3')mode('recumbent');
    else if(key==='Digit4')mode('kayak');
    else if(key==='Digit5')mode('sail');
    else mode(MODES[(MODES.indexOf(state.mode)+1)%MODES.length]);
    return
  }
  if(view==='title'){
    if(['Enter','KeyW','Space','ArrowUp'].includes(key)){e.preventDefault();travel()}
  }else if(view==='game'){
    if(key==='Enter'&&!flying()){
      e.preventDefault();
      if(state.mode==='hotdog'){exitHotdog();return}
      if(nearHotdog()){boardHotdog();return}
      const nearby=nearbyGame();
      if(nearby)playLocal(nearby);
      else doorway()
    }
    if(key==='KeyZ'&&!flying()&&game?.hotdog&&!e.isComposing&&!e.target.isContentEditable&&!(e.target instanceof HTMLTextAreaElement)){
      const pose=game.hotdog.pose;
      if(state.mode==='hotdog'||(!game.interior&&dist(state.x,state.z,pose.x,pose.z)<=5.5)){
        e.preventDefault();
        const open=game.hotdog.toggleDoor();
        activity();game.force=true;
        toast(open?'Gullwing door opened (Z)':'Gullwing door closed (Z)',1800,'DoorOpen');
        return
      }
    }
    if(key==='KeyC'&&state.mode==='hotdog'&&!flying()&&!e.isComposing&&!e.target.isContentEditable&&!(e.target instanceof HTMLTextAreaElement)){
      e.preventDefault();
      const v=player.toggleHotdogView();
      activity();game.force=true;
      toast(v==='first'?'First-person cab view (C)':'Third-person view (C)',2200,'Camera');
      return
    }
    if(key==='KeyC'&&flock.hunt&&flock.outdoors&&!e.isComposing&&!e.target.isContentEditable&&!(e.target instanceof HTMLTextAreaElement))dispatch('flock');
    if(key==='KeyO')dispatch('market');
    if(key==='KeyX'&&!e.repeat)dispatch('sit');
    if(key==='KeyI')counters.show(counters.here,true);
    if(key==='KeyV')dispatch('friends');
    if(key==='KeyY')dispatch('wave');
    if(key==='KeyN')dispatch('gestures');
    if(key==='KeyG')assist();
    if(key==='KeyM')openMap();
    if(key==='KeyU'&&!e.repeat)dispatch(!flying()&&indoors.nearTable()?'pool':'drone');
    if(key==='KeyR'&&!e.isComposing&&!e.target.isContentEditable&&!(e.target instanceof HTMLTextAreaElement)){
      if(state.mode==='hotdog')audio.honk();
      else if(isWheeled(state.mode))audio.ring();
      else if(state.mode==='walk')dispatch('run')
    }
  }
});
window.addEventListener('keyup',e=>{
  game?.fishing?.keyUp(e);
  if(player?.keys.has(e.code)){physics(performance.now());player.keys.delete(e.code)}
});
window.addEventListener('storage',()=>flock?.refresh());
window.addEventListener('pageshow',()=>flock?.refresh());
window.addEventListener('blur',()=>{
  if(view==='game'&&race?.run&&!race.run.finished)popup('pause');
  else{cancelGuide();player?.stop()}
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&view==='game'&&race?.run&&!race.run.finished)popup('pause');
  friends?.gestures.reset();
  audio.fade();player?.stop();lastTick=lastDraw=performance.now();
  if(profiling)game?.perf?.resetPacing();
  photoSession.reset();
  if(!document.hidden&&active()&&!queued)queued=requestAnimationFrame(update)
});
canvas.addEventListener('webglcontextlost',e=>{
  // Only a fresh runtime can rebuild the lost textures. Dismissing the
  // error during startup must not resume an incomplete scene.
  problem=Error('The graphics context was lost. Reload to continue with your saved discoveries.');
  e.preventDefault();pool?.close(false);stop();screen('title');
  popup('error',problem.message)
});

decorate();
featureGames($('#featured'));
launchChoices();
window.addEventListener('hashchange',()=>{if(view==='title')launchChoices()});
window.addEventListener('online',()=>{if(view==='title'&&!panelName)launchChoices()});
$('#origin').textContent=origin.name;mode(state.mode);sound();fullIcon();
document.body.classList.toggle('still',settings.reduce);
title.dispatchEvent(new Event('title-ready'));
if('requestIdleCallback' in window)requestIdleCallback(()=>prepare(),{timeout:1800});
else setTimeout(prepare,480);

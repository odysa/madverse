import {initAnalytics,track} from './posthog.js';
import './style.css';
import './hud.css';
import {FilmClock,filmHeight} from './film.js';
import {profiling} from '../devtool/perf/enabled.js';
import './panels.css';
import './bug-report.css';
import './activities.css';
import {activityList,featureGames} from './activities.js';
import './fishing.css';
import {Fishing} from './fishing.js';
import {tripStop} from './fishing-trip.js';
import {decorate,icon,$,all,showPage} from './interface.js';
import {PLACES} from './places.js';
import {shoreName,waterModesVisible,WATER_MODE_RANGE} from './waterfront-place.js';
import {dist,closest,clamp} from './geo.js';
import {roomState} from './hilldale.js';
import {Friends} from './room-ui.js';
import {isLivePanel,toggleMicKey} from './voice-keys.js';
import {worldAvailable,worldEndpoint} from './world.js';
import {invitation,invitedPiers} from './room-meet.js';
import {standUp} from './indoor-chair.js';
import {eblingDirectApproach} from './picnic-point-site.js';
import {COURSES} from './regatta.js';
import {RegattaSession} from './regatta-session.js';
import {FlockSession} from './flamingo-session.js';
import {onLand} from './flamingo-hunt.js';
import {ActivityRegistry,activities} from './activity-registry.js';
import {atBags,BAGS_SPOT} from './bags-sim.js';
import {BagsCourt} from './bags-court.js';
import {Indoors} from './indoors.js';
import {findSite} from './indoor-sites.js';
import {Counters} from './counters.js';
import {VENUES,VENUE_BY_ID} from './dining.js';
import {Pocket} from './pocket.js';
import {Runtime} from './runtime.js';
import {ClimateSession} from './climate-session.js';
import {BascomBanners} from './landmark-banners.js';
import {climateNote,climatePopover,clockIcon,clockLabel,sceneryLink} from './climate-panel.js';
import {ENABLE_SEASON_WEATHER,DEFAULT_CLIMATE,TIMES,WEATHERS,choice,resolveSeason,savedTimeChoice} from './climate.js';
import {SEASONS} from './seasons.js';
import {Outdoors} from './audio.js';
import {travelSpeed} from './travel-speeds.js';
import {isAfloat} from './sailing-rules.js';
import {SailingPanel} from './sailing-panel.js';
import {DronePanel} from './drone-panel.js';
import {RidePanel} from './ride-panel.js';
import {HOTDOG_IDLE_RETURN_MS} from './hotdog-vehicle.js';
import {shouldStopParkedHotdog} from './voice-spatial.js';
import {VehicleRadio} from './vehicle-radio.js';
import {defaultCharacter,isCharacter} from './characters.js';
import {markCharacter,readName} from './character-panel.js';
import {bikeOf,isBike} from './motorcycle-garage.js';
import {playerProfile,validName} from './profile.js';
import {Guide} from './guide.js';
import {Atlas} from './atlas.js';
import {drawTeamBearings} from './team-bearings.js';
import {CarTalk} from './car-talk.js';
import {BuckyUI} from './bucky-ui.js';
import {resolveDestination} from './destinations.js';
import {enableLook,enablePad,motionKeys} from './player.js';

import {PhotoSession} from './photo-session.js';
import {bugScreenshotEndpoint,captureCanvasSnapshot,collectDiagnostics,mountBugReport} from './bug-report.js';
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
function localOtlp(raw){
  if(typeof raw!=='string')return '';
  try{
    const u=new URL(raw.trim());
    if((u.protocol==='http:'||u.protocol==='https:')&&/^(localhost|127\.0\.0\.1|\[::1\]|::1)$/i.test(u.hostname)){
      return u.origin+u.pathname.replace(/\/+$/,'');
    }
  }catch{}
  return '';
}
const linkPerf=link.get('perf');
const linkOtel=link.get('otel');
const linkOtelOn=linkOtel==='1'||linkOtel==='true';
const linkOtelOff=linkOtel==='0'||linkOtel==='false';
let savedPerfHud=stored.perfHud===true;
let savedOtelEnabled=stored.otelEnabled===true;
let savedOtelEndpoint=localOtlp(stored.otelEndpoint);
let pendingPerf=profiling&&(linkPerf==='1'||(linkPerf!=='0'&&savedPerfHud));
let perfLoading=null;
// Saves from before the time of day had more than two choices or defaulted to live Madison time.
let savedTimePicked=stored.timePicked===true;
const savedTime=savedTimeChoice(stored);
const savedSeason=choice(SEASONS,stored.season,DEFAULT_CLIMATE.season),savedWeather=choice(WEATHERS,stored.weather,DEFAULT_CLIMATE.weather);
// Let a visitor sample High from a direct link on one device without
// overwriting the quality they chose for subsequent ordinary visits.
let savedQuality=['0','1','2','film'].includes(stored.quality)?stored.quality:'auto';
const rayChoice=s=>['on','off','auto'].includes(s)?s:null;
let savedRays=rayChoice(stored.rays)||'auto';
// Joining a room can set the scene for this visit. Keep the guest's
// own defaults on autosaves until they make a choice for that field.
// Keep past choices in storage while the controls are paused.
const guestDefaults=ENABLE_SEASON_WEATHER?{}:{season:savedSeason,weather:savedWeather};
const usualPiers=stored.summerPiers!==false;
const invited=!!invitation(location.hash);
if(invited){
  if(link.has('start'))guestDefaults.origin=stored.origin;
  if(link.has('mode'))guestDefaults.mode=stored.mode;
  if(link.has('bike'))guestDefaults.bike=stored.bike;
  if(link.has('light')){guestDefaults.time=savedTime;guestDefaults.afternoon=stored.afternoon===true}
  if(link.has('season'))guestDefaults.season=savedSeason;
  if(link.has('weather'))guestDefaults.weather=savedWeather;
  if(link.has('piers'))guestDefaults.summerPiers=usualPiers
}
const requestQuality=new Map([['auto','auto'],['performance','0'],['balanced','1'],['high','2'],['film','film']]);
const settings={
  time:choice(TIMES,link.get('light'),savedTime),
  season:resolveSeason(link.get('season'),savedSeason,ENABLE_SEASON_WEATHER,import.meta.env.DEV||import.meta.env.MODE==='lab'),
  weather:ENABLE_SEASON_WEATHER?choice(WEATHERS,link.get('weather'),savedWeather):DEFAULT_CLIMATE.weather,
  summerPiers:invitedPiers(location)??usualPiers,
  reduce:stored.reduce??matchMedia('(prefers-reduced-motion:reduce)').matches,
  rays:rayChoice(link.get('rt'))??savedRays,
  quality:requestQuality.get(link.get('quality'))??savedQuality,
  nickname:validName(stored.nickname)?stored.nickname:'',
  character:isCharacter(stored.character)?stored.character:undefined,
  thirdPerson:stored.thirdPerson===true,
  driverView:stored.driverView===true,
  bike:bikeOf(isBike(link.get('bike'))?link.get('bike'):stored.bike).id,
  bgVolume:Number.isFinite(stored.bgVolume)?clamp(stored.bgVolume,0,1):1,
  backgroundVoice:stored.backgroundVoice!==false,
  voiceVolume:Number.isFinite(stored.voiceVolume)?clamp(stored.voiceVolume,0,2):1,
  perfHud:profiling&&(linkPerf==='1'||(linkPerf!=='0'&&savedPerfHud)),
  otelEnabled:profiling&&(linkOtelOn||(!linkOtelOff&&savedOtelEnabled)),
  otelEndpoint:savedOtelEndpoint
};
// Render Film on High's numeric path. Save only the selected preset,
// never transient resolution overrides or flags from a shared URL.
const filmClock=new FilmClock();
Object.defineProperties(settings,{
  film:{value:settings.quality==='film',writable:true},
  filmHeight:{value:filmHeight(link.get('filmHeight'))}
});
if(settings.film)settings.quality='2';

const climate=new ClimateSession(settings,()=>updateScenery());
// Which of the two baked lights suits the sun. Invitations and older saves use it.
settings.afternoon=climate.read().afternoon;
const bag=new Pocket(stored.pocket);
let origin=resolveDestination(link.get('start'),VENUES)||resolveDestination(stored.origin,VENUES)||PLACES[0];
// Cars are taken where they stand, so 'car' is no travel button or start.
const MODES=['walk','bike','recumbent','kayak','sail'];
const LAND_MODES=['walk','bike','recumbent'];
// B goes round these five and still steps ashore from a boat. The motorcycle has its own key.
const allModes=[...MODES,'moto'];
const FLIGHT_KEYS=new Set(['KeyU','KeyP','KeyM','KeyF','KeyH','KeyV','Escape','Enter','Slash']);
const isWheeled=m=>m==='bike'||m==='recumbent';
// Only a venue explicitly named in this public link selects a room view.
let initialVisit=findSite(link.get('inside'),invited?null:link.get('start'));
if(initialVisit?.arrival?.stop)origin=resolveDestination(initialVisit.arrival.stop,VENUES);
let initialCast=!initialVisit&&link.get('fish')==='1';
let initialSeat=!initialVisit&&!initialCast&&(origin.id==='terrace'||origin.id==='picnic')&&link.get('sit')==='1';
let initialRace=!invited&&!initialVisit&&!initialSeat&&!initialCast&&COURSES.find(c=>c.id===link.get('race'));
let initialFlock=!invited&&!initialRace&&!initialVisit&&!initialCast&&!initialSeat&&link.get('hunt')==='flamingos';
let initialTrip=!invited&&!initialVisit&&!initialSeat&&!initialCast&&!initialRace&&!initialFlock&&tripStop(link.get('trip'));
const registry=new ActivityRegistry();
const gameIds=Object.keys(activities).filter(id=>activities[id].venue);
let initialGame=!invited&&!initialVisit&&!initialSeat&&!initialCast&&!initialRace&&!initialFlock&&!initialTrip&&
  gameIds.find(id=>link.get(id)==='1');
if(initialGame)origin=resolveDestination(activities[initialGame].venue);
if(initialTrip)origin=place(initialTrip.pin);
if(initialRace)origin=place('terrace');
if(initialFlock)origin=place('bascom');
const linkedMode=link.get('mode');
const initialMode=initialTrip?initialTrip.mode:initialRace?'sail':initialVisit||initialSeat||initialGame?'walk':
  initialFlock?(onLand(linkedMode)?linkedMode:'walk'):
  allModes.includes(linkedMode)?linkedMode:initialCast?'walk':stored.mode;
const state={
  ...origin,speed:0,target:null,afternoon:settings.afternoon,scenery:sceneryLink(settings),mode:allModes.includes(initialMode)?initialMode:'walk',bike:settings.bike,
  visited:new Set(Array.isArray(stored.visited)?stored.visited.filter(place):[])
};
const audio=new Outdoors(null,stored.sound!==false,settings.bgVolume);
const radio=new VehicleRadio(hud,audio,canvas,()=>friends?.chat?.close(),state=>friends?.voice?.setRadioSource(state));
// The motorcycle in the save as this tab last knew it.
let savedBike=stored.bike;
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
  const {visited,reduce,pocket,nickname,character,bike}=save;
  if(Array.isArray(visited))for(const id of visited.filter(place))state.visited.add(id);
  if(typeof save.backgroundVoice==='boolean'&&save.backgroundVoice!==settings.backgroundVoice){
    settings.backgroundVoice=save.backgroundVoice;
    friends?.voice?.setBackgroundVoice(settings.backgroundVoice)
  }
  if(typeof reduce==='boolean'){settings.reduce=reduce;motion()}
  // The last chosen name, outfit and motorcycle stay saved. A game in play keeps its own.
  for(const to of view==='title'&&!panelName?[settings,guestDefaults]:[guestDefaults]){
    if(validName(nickname))to.nickname=nickname;
    if(isCharacter(character))to.character=character;
    // A link decides for its own tab. A newer choice of another tab still stays saved.
    if(isBike(bike)&&(!link.has('bike')||to===guestDefaults&&bike!==savedBike))to.bike=bike
  }
  savedBike=bike;state.bike=settings.bike;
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
    const {perfHud:_ph,otelEnabled:_oe,otelEndpoint:_ou,...baseSettings}=settings;
    const perfPrefs=profiling?{perfHud:savedPerfHud,otelEnabled:savedOtelEnabled,otelEndpoint:savedOtelEndpoint}:{};
    const text=JSON.stringify({...baseSettings,...(savedTimePicked&&{timePicked:true}),rays:savedRays,quality:savedQuality,...perfPrefs,
      origin:origin.id,mode:state.mode==='hotdog'?'walk':state.mode,...guestDefaults,
      sound:audio.enabled,pocket:bag.save(),visited:[...state.visited]});
    localStorage.setItem(prefs,text);seen=text;savedBike={...settings,...guestDefaults}.bike
  }catch{/* exploration works even with site storage disabled */}
}
let view='title',panelName='',previous='',area=origin.name;
let bugReport=null,disposeBugReport=null;
let game,player,atlas,guide,friends,helm,pilot,counters,indoors,banners,booting,problem,zoom=1,showed=false,zoomDirty=false;
let lastOffer,race,flock,buckyUI,runOnFoot=false;
let rides;
// The campus pins are viewpoints across the street. Follow the approach
// to The Sett, the west arcade on Breese Terrace and the north doors of the
// Nick as visitors walk in.
const sett=VENUE_BY_ID.get('sett-pub');
const approaches={bowling:[sett.x,sett.z],fieldgoal:[-1125,799,-1123,817,-1128,833],badminton:[83.2,683]};
const invitations=gameIds.map(id=>{
  const {x,z}=resolveDestination(activities[id].venue);
  return {id,button:$('#'+id+'-near'),path:[x,z,...(approaches[id]||[x,z])]}
});
let lastDraw=0,lastTick=0,lastInfo=0,queued=0,toastTimer,hintTimer,touch=isTouch;
let discovery=0,landing=null,viewHinted=false;
let waterModesShown=true,waterCheckX=Infinity,waterCheckZ=Infinity,waterCheckMode='',waterCheckInside=null;
const hudModes=$('#hud .modes');
const hudKayakBtn=$('#hud .modes [data-do="kayak"]');
const hudSailBtn=$('#hud .modes [data-do="sail"]');
function syncWaterModes(force=false){
  const w=game?.world;
  if(!w)return;
  const inside=game.interior||null;
  if(!force&&state.mode===waterCheckMode&&inside===waterCheckInside&&dist(state.x,state.z,waterCheckX,waterCheckZ)<=3)return;
  waterCheckX=state.x;waterCheckZ=state.z;waterCheckMode=state.mode;waterCheckInside=inside;
  const show=waterModesVisible(w,state,inside,waterModesShown);
  if(show===waterModesShown)return;
  waterModesShown=show;
  hudModes.classList.toggle('land-only',!show);
  hudKayakBtn.hidden=!show;
  hudSailBtn.hidden=!show
}
const active=()=>view==='game'||view==='photo';
const flying=()=>!!game?.drone?.flying;
const flash=$('#toast'),hint=$('#hint');
function toast(text,duration=2450,symbol=''){
  clearTimeout(toastTimer);flash.textContent=text;
  if(symbol)flash.insertAdjacentHTML('afterbegin',icon(symbol,19));
  // A zero-duration status stays available to screen readers without covering controls.
  flash.classList.toggle('visible',duration>0);
  if(duration>0)toastTimer=setTimeout(()=>flash.classList.remove('visible'),duration)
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
  radio.sync();
  const b=action('sound');b.setAttribute('aria-pressed',String(audio.enabled));
  b.title=audio.enabled?'Mute sound':'Enable sound';b.innerHTML=icon(audio.enabled?'Volume2':'VolumeX');
  panel.querySelector('[data-do="sound"]')?.setAttribute('aria-checked',String(audio.enabled));
  friends?.voice?.syncAudioState()
}
function motion(){
  document.body.classList.toggle('still',settings.reduce);
  panel.querySelector('[data-do="motion"]')?.setAttribute('aria-checked',String(settings.reduce))
}
function mode(to){
  if(game?.interior&&to!=='walk'){
    if(view==='game')toast('Step outside first',2100,'DoorOpen');return
  }
  game?.ensureVehicle?.(to);
  if(view==='title'&&initialGame==='bags')$('#origin').textContent=to==='walk'?'Alumni Park':origin.name;
  if(view==='title'&&initialTrip)$('#origin').textContent=to===initialTrip.mode?initialTrip.name:origin.name;
  const prev=state.mode,wheeled=isWheeled(to),riding=to==='moto'&&player&&active();
  if(prev!==to&&stayAboard())return;
  if(prev==='car'&&to!=='car'&&to!=='walk'){
    mode('walk');
    return state.mode==='car'?undefined:mode(to)
  }
  const leftCar=prev==='car'&&to!=='car'?game.cars.current:null;
  if(prev==='car'&&to!=='car'&&!game.cars.leave(!active())){
    toast('No room to open a door here',2400,'CarFront');return
  }
  if(prev==='car'&&to!=='car')game.cars.shared?.release();
  // Have the chosen motorcycle ready early. The view from its seat asks again if that fails.
  if(to==='moto')bikeOf(state.bike).load().catch(()=>{});
  if(prev!==to){
    friends?.gestures.reset();
    if(to!=='sail')race?.stop();
    // Without a street in reach nothing changes, except that a boat still lands.
    if(riding&&!player.ride.mount(state))return isAfloat(prev)?mode('walk'):undefined;
    if(isAfloat(to)&&game?.world?.lakeFrozen){
      if(view==='game')toast('Lake Mendota is frozen in winter · Walk, bike or drive onto the ice',2800,'Snowflake');
      return
    }
    if(isAfloat(to)&&!isAfloat(prev)&&player&&active()&&!waterModesVisible(game?.world,state,game?.interior,waterModesShown)){
      toast(`Move within ${WATER_MODE_RANGE} m of Lake Mendota to ${to==='sail'?'sail':'kayak'}`,2400,'Waves');
      return
    }
    if(!onLand(to)&&state.target?.bird)target(null);
    if(wheeled&&player&&active()&&!isAfloat(prev)&&!player.makeRoomForCycle(to)){
      toast('Step into a wider space to ride',2400,'Footprints');return
    }
    if(prev==='moto')rides?.leave();
    if(player?.chair)standUp(player);
    game?.fishing?.stow();
    counters?.servings.pack();
    state.mode=to;
    if(player&&active()){
      if(isAfloat(to)||isAfloat(prev)||riding){
        game.optics.temporal.reset();game.optics.rays.reset()
      }
      if(riding){cancelGuide();game.force=true}
      else if(isAfloat(to)){
        cancelGuide();
        if(isAfloat(prev)){player.stop();state.speed=0}
        if(to==='kayak'&&prev==='sail'){player.eye=.86;state.pitch=-5}
        const launched=player.launchWater();
        if(to==='sail'){
          const hintView=!isTouch&&!viewHinted&&!linkedMode;
          if(hintView)viewHinted=true;
          if(launched)toast(hintView?'Ready to sail · Press C to switch 1st / 3rd-person view':'Ready to sail · Lake Mendota',hintView?3800:2600,'Waves');
          else if(hintView)toast('Press C to switch 1st / 3rd-person view',3400,'Camera')
        }else if(launched)toast('Launched onto Lake Mendota',2600,'Waves');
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
  for(const m of allModes)for(const b of all(`[data-do="${m}"]`))b.setAttribute('aria-pressed',String(m===to));
  $('#speed').hidden=to==='walk'||to==='sail';
  $('#view-button').setAttribute('aria-pressed',String(seenFromBehind()));
  const bell=$('#speed button'),car=to==='car',horn=car||to==='hotdog';
  bell.title=horn?'Sound the horn (R)':'Ring bell (R)';bell.setAttribute('aria-label',horn?'Sound the horn':'Ring bike bell');
  hud.classList.toggle('driving',car);
  const carDiscarded=!!(leftCar&&!game.cars.list.includes(leftCar));
  const vehPos=state.mode==='hotdog'||prev==='hotdog'||radio.vehicleMode==='hotdog'
    ?game?.hotdog?.sourcePosition?.()
    :(leftCar&&!carDiscarded)
      ?{x:leftCar.x,y:Number.isFinite(leftCar.y)?leftCar.y:(state.foot||0),z:leftCar.z}
      :{x:state.x,y:state.foot||0,z:state.z};
  radio.vehicle(view==='game'&&!flying()&&to,vehPos,carDiscarded);
  hud.classList.toggle('bike',wheeled||horn||isAfloat(to)||to==='moto');
  rides?.show(to==='moto',car,to==='moto'||horn);
  hud.classList.toggle('sail',to==='sail');
  if(to==='sail'&&active())helm?.update();
  hud.classList.toggle('kayak',to==='kayak');
  syncWaterModes(true)
}
function unlock(){if(document.pointerLockElement)document.exitPointerLock?.()}
function stop({browse=false}={}){
  if(browse)radio.open(false);
  else radio.vehicle(false,null,true);
  friends?.chat?.close();
  friends?.gestures.reset();
  game?.snack?.quiet();
  game?.fishing?.suspend();
  cancelGuide();
  race?.suspend();
  player?.stop();state.speed=0;
  unlock();cancelAnimationFrame(queued);queued=0;
  hintOff();flash.classList.remove('visible');
  audio.mode(browse?'browse':'pause');
  if(browse)radio.notifyBroadcast()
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
  if(to==='title'){radio.vehicle(false,null,true)}
  else if(to!=='game'){radio.setViewHidden(true)}
  else{radio.setViewHidden(false)}
  if(to!=='game'){friends?.chat?.close();closeClimateMenu();buckyUI?.hide()}
  photoSession.reset();
  view=to;title.hidden=to!=='title';hud.hidden=to!=='game';
  $('#photo').hidden=to!=='photo';$('#tools').hidden=to==='photo';
  action('friends').hidden=to!=='game';
  action('bug').hidden=to!=='game';
  action('options').hidden=to!=='title';action('pause').hidden=to!=='game';
  document.body.classList.toggle('playing',to!=='title');
  if(to==='title')game?.bus?.leave();
  if(to==='title'){
    if(state.mode==='car')mode('walk');
    game?.cars?.reset();endFlight();race?.stop();flock?.stop();
    if(import.meta.env.DEV&&game)for(const id of registry.sessions.keys())game[id]=null;
    registry.clear();
    // A pending import may never finish after returning to the title.
    loading.hidden=true;loading.style.removeProperty('--progress');
    game?.bagsCourt?.suspend(false);
    game?.bagsCourt?.clear();
    if(!unavailable)clearLaunchHints();
    counters?.servings.pack();game?.fishing?.stow();indoors?.leave();friends?.leave();
    launchChoices(unavailable);audio.mode('title');return
  }
  lastTick=lastDraw=performance.now();lastInfo=0;
  if(profiling)game?.perf?.resetPacing();
  audio.mode('game');
  radio.notifyBroadcast();
  canvas.focus({preventScroll:true});
  if(to==='game'){if(!flying())race?.resume();flock?.refresh();telemetry(true)}
  if(!queued)queued=requestAnimationFrame(update)
}
async function ensurePerf(){
  // Keep the dynamic import behind a build-time condition so production and
  // offline builds omit the profiler and lighting-lab can rewrite the gate.
  if((import.meta.env.DEV||import.meta.env.MODE==='perf')&&game?.renderer){
    if(game.perf)return game.perf;
    if(perfLoading)return perfLoading;
    perfLoading=(async()=>{
      const {attach}=await import('../devtool/perf/index.js');
      const probe=attach(game,atlas,{
        otelEnabled:settings.otelEnabled,
        otelEndpoint:settings.otelEndpoint,
      });
      const prevOnHud=probe.onHudVisibility;
      probe.onHudVisibility=visible=>{
        prevOnHud?.(visible);
        if(settings.perfHud!==visible){
          settings.perfHud=savedPerfHud=visible;
          panel.querySelector('[data-do="perf"]')?.setAttribute('aria-checked',String(visible));
          persist();
        }
      };
      if(pendingPerf||settings.perfHud){
        pendingPerf=false;
        probe.setMode(innerWidth<=640?'compact':'full');
      }
      return probe;
    })().finally(()=>{perfLoading=null});
    return perfLoading;
  }
  return null;
}
async function prepare(startsInside=!!initialVisit){
  if(booting)return booting;
  booting=(async()=>{
    try{
      followMadison();
      const runtime=new Runtime(canvas,state,settings,audio,toast);
      runtime.outlook=climate.read();
      game=await runtime.prepare(startsInside);
      // The interface also runs without a renderer in tests.
      if(game.renderer){
        banners=new BascomBanners(game.scene,game.world,game.light);
        banners.hang(new Date())
      }
      player=game.player;
      atlas=new Atlas(game.world,{
        destinations:VENUES,onTravel:travel,onGame:id=>startActivity(id,'map'),
        onClose:()=>{if(profiling)atlas.perfHeatmap?.onMapClose();if(view==='map')screen('game')},
        onTarget:p=>target(p),
        onPeer:peer=>{atlas.close();popup('friends');friends.meet(peer.id).catch(()=>friends.note('Could not reach this spot.'))}
      });
      if(profiling&&(pendingPerf||settings.perfHud||settings.otelEnabled)){
        await ensurePerf();
      }
      friends=game.friends=new Friends({
        game,atlas,saveName,activity,ready:leaveVehicle,voiceVolume:settings.voiceVolume,
        backgroundVoice:settings.backgroundVoice,
        onVolumeChange:({bg,voice,commit})=>{
          if(bg!==undefined)settings.bgVolume=bg;
          if(voice!==undefined)settings.voiceVolume=voice;
          if(commit)persist()
        },
        read:()=>({player,state:roomState(game.world,state),profile:playerProfile(settings),paused:view!=='game',interior:game.interior?.id,
          dance:friends?.gestures.dance,
          snack:state.mode==='walk'&&!flying()&&!game.fishing?.busy?game.snack?.presence:undefined,
          fishing:game.fishing?.pose?.()}),toast,dismiss,popup,view:()=>view,
        travel:destination=>travel(destination,destination.mode)
      });
      radio.notifyBroadcast();
      counters=new Counters({game,state,bag,catchUp,persist,popup,dismiss,atlas,target,toast,
        travel:place=>travel(place,'walk')
      });
      guide=new Guide(player,atlas);
      race=new RegattaSession({game,atlas,hud,toast,isTouch,show:()=>popup('regatta')});
      flock=new FlockSession({game,hud,atlas,toast,target,isTouch,show:()=>popup('flock')});
      helm=new SailingPanel({hud,player,guide,game,activity,active,
        focus:()=>canvas.focus({preventScroll:true}),dock:()=>mode('walk'),
        // A race picks its own view and puts the old one back.
        viewed:chase=>{if(!race.run)preferView(chase)}});
      preferView(settings.thirdPerson);
      game.fishing=new Fishing(game,{view:()=>view,guide,activity,physics,travel,unlock});
      pilot=new DronePanel({hud,player,activity:()=>{takeOver();activity()}});
      rides=new RidePanel({hud,player,toast,mode,view:()=>view,touch:isTouch});
      $('#map-thumb').prepend(atlas.mini);
      indoors=new Indoors({game,hud,state,audio,atlas,friends,counters,guide});
      game.bagsCourt=new BagsCourt(game);
      if(game.cars){
        const talk=new CarTalk(hud);
        Object.assign(game.cars,{talk,board:()=>mode('car'),say:(text,where)=>talk.say(text,where),
          honked:({first,red})=>{if(first)toast(red?'You ran a red light · Someone had to brake for you':'Someone behind you honks',red?2600:1900,'CarFront')}})
      }
      indoors.actions.append(...invitations.map(g=>g.button),hotdogBtn,hotdogDoorBtn,busButton,carButton);
      buckyUI=new BuckyUI({hud,actions:indoors.actions,onInteract:()=>interactBucky()});
      friends.roomName=id=>findSite(id)?.name;
      friends.enterRoom=(id,peer,others)=>enter(findSite(id),-1,peer,others);
      const lens={
        turnView:(dx,dy)=>(flying()?game.drone:player).turnView(dx,dy),
        set goal(point){player.goal=point}
      };
      enableLook(canvas,lens,{
        active:()=>active()&&!panelName,photo:()=>zoom,activity,
        moveTo:(x,y)=>{
          if(view==='game'&&!panelName&&!flying()&&!game.fishing.busy){
            if(flock.tap(x,y))return;
            if(buckyEligible()&&game.bucky?.tap(game.camera,x,y,state,player)){game.force=true;return}
            const goal=player.moveToPoint(game.camera,x,y);
            if(goal&&race.run)race.run.aimThrough(goal)
          }
          else if(view==='photo')setFocus(x/innerWidth,1-y/innerHeight)
        }
      });
      enablePad($('#stick'),player,activity);
      rayOptions();
      if(import.meta.env.MODE==='lab')globalThis.__lightLab.attach(game,{
        state,player,settings,friends,mode,view:()=>view,
        refresh:()=>{telemetry();atlas.projectLabels(game.camera,state,!game.interior)}
      });
      if(import.meta.env.DEV)window.tour={game,state,player,atlas,guide,race,flock,friends,counters,indoors,enter,travel,settings,audio,view:()=>view};
    }catch(err){problem=err;console.error(err)}
  })();
  return booting
}
let sunlightUpdate,lightChange=0;
const CLIMATE_FIELDS={season:'season',weather:'weather',sunlight:'time'};
const CLIMATE_SELECT={season:'season',weather:'weather',time:'sunlight'};
const climateMenu=$('#climate-menu'),clockToggle=$('#clock-toggle'),climatePop=$('#climate-popover');
let climateHovered=false,climatePinned=false,climateLeaveTimer=0;
const climateMenuOpen=()=>!!climatePop&&!climatePop.hidden;
function setClimateMenu(open){
  if(!climateMenu||!climatePop||!clockToggle)return;
  climateMenu.classList.toggle('open',open);
  climatePop.hidden=!open;
  clockToggle.setAttribute('aria-expanded',String(open));
  if(open)showClock()
}
function closeClimateMenu(focusTrigger=false){
  clearTimeout(climateLeaveTimer);
  const wasOpen=climateMenuOpen();
  climateHovered=climatePinned=false;
  setClimateMenu(false);
  if(focusTrigger&&wasOpen)clockToggle?.focus({preventScroll:true})
}
function syncClimateUI(busy=false){
  if(!climatePop)return;
  for(const b of climatePop.querySelectorAll('.climate-pill')){
    b.setAttribute('aria-pressed',String(settings[b.dataset.climateField]===b.dataset.climateValue));
    b.disabled=busy
  }
}
if(climatePop){
  climatePop.innerHTML=climatePopover(settings);
  climatePop.addEventListener('click',e=>{
    const b=e.target.closest('.climate-pill');
    if(!b||b.disabled)return;
    sunlightUpdate=setClimate(b.dataset.climateField,b.dataset.climateValue)
  })
}
if(clockToggle){
  clockToggle.addEventListener('click',e=>{
    e.stopPropagation();
    clearTimeout(climateLeaveTimer);
    if(climatePinned){closeClimateMenu();return}
    climatePinned=true;
    setClimateMenu(true)
  })
}
if(climateMenu){
  climateMenu.addEventListener('pointerenter',e=>{
    if(e.pointerType!=='mouse'||view!=='game'||panelName)return;
    clearTimeout(climateLeaveTimer);
    climateHovered=true;
    setClimateMenu(true)
  });
  climateMenu.addEventListener('pointerleave',e=>{
    if(e.pointerType!=='mouse')return;
    clearTimeout(climateLeaveTimer);
    climateLeaveTimer=setTimeout(()=>{
      climateHovered=false;
      if(!climatePinned)setClimateMenu(false)
    },160)
  })
}
document.addEventListener('pointerdown',e=>{
  if(climateMenuOpen()&&!climateMenu.contains(e.target))closeClimateMenu()
});
async function applyScenery(scene){
  await prepare();
  if(problem)throw problem;
  const hadPiers=game.world?.summerPiers,wasMode=state.mode;
  await game.setOutlook(scene);
  if(game.world?.summerPiers!==hadPiers){
    atlas?.updateDocks?.();
    if(state.target)atlas?.routeTo?.(state.target,state)
  }
  if(state.mode!==wasMode)mode(state.mode);
  syncWaterModes(true)
}
function noteScenery(scene){
  settings.afternoon=state.afternoon=scene.afternoon;
  state.scenery=sceneryLink(settings)
}
async function setClimate(field,value){
  if(!field||(!ENABLE_SEASON_WEATHER&&field!=='time')||settings[field]===value)return;
  const change=++lightChange,prior=settings[field];
  const select=panel.querySelector('#'+CLIMATE_SELECT[field]);
  const setStatus=text=>{
    const info=$('#sunlight-status');
    if(info)info.textContent=text;
    const hudInfo=$('#hud-climate-status');
    if(hudInfo)hudInfo.textContent=text
  };
  settings[field]=value;
  if(select){select.value=value;select.disabled=true}
  setStatus('Changing the scene…');
  syncClimateUI(true);
  climate.tick();
  try{
    const scene=climate.read();
    // Before the campus loads, a choice is saved at once.
    if(booting)await applyScenery(scene);
    if(field==='time')savedTimePicked=true;
    persist(field);
    if(change!==lightChange)return;
    noteScenery(scene);
    if(field==='time')persist('afternoon');
    setStatus('')
  }catch(error){
    if(change!==lightChange)return;
    settings[field]=prior;
    if(select)select.value=prior;
    setStatus('Could not load that sky. Check your connection and try again.');
    console.warn('Scenery change was cancelled.',error)
  }finally{
    if(select)select.disabled=false;
    syncClimateUI(change!==lightChange);
    showClock()
  }
}
// A sky that fails to load on its own is tried again at the next change.
async function updateScenery(){
  try{
    const scene=climate.read();
    if(booting)await applyScenery(scene);
    noteScenery(scene)
  }catch(error){console.warn('Scenery did not update.',error)}
  showClock()
}
function showClock(){
  const now=new Date();
  $('#clock').textContent=clockLabel(climate,now);
  if(clockToggle)clockToggle.dataset.sky=clockIcon(climate,now);
  const text=climateNote(climate,now);
  const note=panel.querySelector('#climate-note');
  if(note)note.textContent=text;
  const hudNote=$('#hud-climate-note');
  if(hudNote)hudNote.textContent=text
}
const CLOCK_CHECK=5000;
// The title page asks no one for the weather. It waits for the campus or Settings.
let outdoors=false;
function followMadison(){outdoors=true;climate.tick();banners?.hang(new Date());showClock()}
setInterval(()=>{if(!document.hidden&&outdoors)followMadison()},CLOCK_CHECK);
showClock();
async function enter(site,i=-1,peer,others){
  if(!site||view==='loading'||backToSeat())return false;
  if(state.mode==='car')mode('walk');
  if(state.mode==='car')return false;
  const starting=view==='title';
  dismiss(true);stop();endFlight();view='loading';
  loading.querySelector('strong').textContent=site.name;loading.hidden=false;
  loading.style.setProperty('--progress',.23);
  let arrived=false;
  try{
    await frame();
    if(sunlightUpdate)await sunlightUpdate;
    if(game?.ensureVisitors){
      const visitors=await game.ensureVisitors();
      if(!visitors)return false;
    }
    arrived=await indoors.enter(site,i,peer,others,()=>{
      game.apply();
      loading.style.setProperty('--progress',.82);
      game.render(0,{force:true});game.frames?.submit()
    });
    if(!arrived)return false;
    race.stop();
    mode('walk');zoom=1;
    loading.style.setProperty('--progress',1);
    await frame();
    return true
  }catch(err){
    console.warn('Indoor visit unavailable',err);
    // Browsers remember failed module URLs for the lifetime of this page.
    // Never reload automatically and disconnect a multiplayer session.
    if(err instanceof TypeError&&/dynamically imported module|importing a module script|module script failed/i.test(err.message))
      indoors.notice='Room files unavailable. Check your connection and refresh the page.';
    return false
  }finally{
    loading.hidden=true;loading.style.removeProperty('--progress');
    if(!starting||arrived)screen('game');
    if(indoors.notice||!starting&&!arrived)toast(indoors.notice||(peer?'No clear spot nearby':'Could not open the door. Try again.'),3200,'DoorOpen')
  }
}
const hotdogBtn=document.createElement('button');
hotdogBtn.id='hotdog-near';
hotdogBtn.type='button';
hotdogBtn.className='glass sit-nearby';
hotdogBtn.hidden=true;
hotdogBtn.innerHTML=icon('Utensils')+'<span>Drive Hot Dog Mobile</span><small>Drive</small><kbd>Enter</kbd>';
hotdogBtn.addEventListener('click',()=>boardHotdog());

// Hidden by default; appears on mobile & desktop only when near or inside the Hot Dog Mobile.
const hotdogDoorBtn=document.createElement('button');
hotdogDoorBtn.id='hotdog-door';
hotdogDoorBtn.type='button';
hotdogDoorBtn.className='glass sit-nearby';
hotdogDoorBtn.hidden=true;
hotdogDoorBtn.innerHTML=icon('DoorOpen')+'<span>Open Door</span><small>Open</small><kbd>Z</kbd>';
hotdogDoorBtn.addEventListener('click',()=>toggleHotdogDoor());

const compactHotdog=matchMedia('(pointer:coarse), (max-width:780px), (max-height:540px)');
function toggleHotdogDoor(){
  if(view!=='game'||flying()||!game?.hotdog)return false;
  const pose=game.hotdog.pose;
  if(state.mode!=='hotdog'&&(game.interior||dist(state.x,state.z,pose.x,pose.z)>5.5))return false;
  const open=game.hotdog.toggleDoor();
  activity();game.force=true;telemetry(true);
  toast(open?'Gullwing door opened · slow speed until closed':'Gullwing door closed',compactHotdog.matches?0:2000,'DoorOpen');
  return true;
}
function honkHotdog(){
  audio.honk();
  const pose=game?.hotdog?.pose??state;
  const dancers=game?.life?.triggerHotdogDance(pose.x,pose.z,50,8.4)||0;
  if(dancers>0)audio.hotdog?.singChorus(dancers,8.4);
}

function nearHotdog(){
  if(!game?.hotdog||game.interior||flying()||game.cars?.boarding||state.mode!=='walk'||player.raised||player.airborne||
    player.chair||game.fishing.busy||game.snack?.active||guide.active||
    indoors.seat||!indoors.action.hidden)return null;
  return game.hotdog.nearRole(state,4.8);
}
function buckyEligible(){
  return view==='game'&&!game?.interior&&!flying()&&!game?.fishing?.busy&&!race?.run&&!player?.chair&&
    (state.mode==='walk'||state.mode==='bike'||state.mode==='recumbent')
}
function allowBuckyPrompt(){
  return buckyEligible()&&!panelName&&indoors.action.hidden&&!nearbyGame()&&!nearHotdog()&&
    !game.bus?.near&&!game.cars?.near&&!game.bus?.riding&&!game.cars?.boarding&&!guide.active&&!game.snack?.active
}
function interactBucky(){
  if(!buckyEligible()||!game?.bucky?.nearInteract)return false;
  activity();
  game.bucky.interact(state);
  game.force=true;
  return true
}
function boardHotdog(){
  const role=nearHotdog();
  if(view!=='game'||!role)return false;
  if(!game.hotdog.doorOpen){
    toast(isTouch?'Open the gullwing door first':'Open the gullwing door first (Z)',compactHotdog.matches?0:2200,'DoorOpen');
    return false;
  }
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
  if(compactHotdog.matches){
    toast(role==='driver'?'Driving the Hot Dog Mobile. Close the door to go faster.':'Riding as Passenger',0);
    return true
  }
  const hintView=!isTouch&&!viewHinted&&!linkedMode;
  if(hintView)viewHinted=true;
  toast(role==='driver'
    ?(hintView?'Hot Dog Mobile · Press C to switch 1st / 3rd-person view · Z door · Enter exit'
      :'Hot Dog Mobile · Z door · C view · Space horn · Enter exit')
    :(hintView?'Riding as Passenger · Press C to switch 1st / 3rd-person view · Z door · Enter exit'
      :'Riding as Passenger · Z door · C view · Enter exit'),4200,'Utensils');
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
  // The Nick has both on offer: Enter goes through the door, L plays.
  const both=!indoors.action.hidden&&indoors.play;
  if(game.interior&&!both||flying()||state.mode!=='walk'||player.raised||player.airborne||
    player.chair||game.fishing.busy||game.snack?.active||guide.active||
    indoors.seat||!indoors.action.hidden&&!both)return;
  if(both)return both;
  if(!indoors.counter.hidden&&counters.near!==sett)return;
  for(const {id,path} of invitations){
    if(id==='bags'?atBags(state):closest(path,state.x,state.z).dist<10)return id
  }
}
async function playLocal(id){
  if(view!=='game'||(id==='pool'?!indoors.nearTable():nearbyGame()!==id))return;
  stop();view='loading';
  loading.querySelector('strong').textContent=activityList.find(item=>item.id===id)?.name||'Campus game';
  loading.hidden=false;
  try{
    if(id==='badminton'&&game?.ensureVisitors){
      const loaded=await game.ensureVisitors();
      if(!loaded)throw Error('Could not load players');
    }
    const session=await registry.open(id,{game,audio,mute:()=>dispatch('sound'),
      reduce:()=>settings.reduce,leave:()=>screen('game')});
    if(!session)return;
    view=id;loading.hidden=true;
    if(import.meta.env.DEV)game[id]=session;
    track('minigame_opened',{game:id})
  }catch(err){
    if(view!=='loading')return;
    loading.hidden=true;
    screen('game');
    console.warn('Game unavailable',id,err);
    toast('This game could not open. Try again.',3000)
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
  track('activity_started',{activity:id,source});
  // In play the old room and chair must survive a failed interior load.
  if(view!=='title'&&action.inside){
    if(await enter(findSite(action.inside,action.start))){
      flock.stop();
      if(action.pool)await playLocal('pool')
    }
    return
  }
  const place=resolveDestination(action.start,VENUES);
  await travel(place,action.mode||'walk',action)
}
async function travel(destination=origin,to,activity){
  if(view==='loading')return;
  if(backToSeat())return;
  const launch=!activity&&view==='title';
  const launchMode=panelName==='online'||invitation(location.hash)?'online':'solo';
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
  if(table||openGame)registry.preload(table?'pool':play);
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
        console.warn('Could not finish loading the outdoor scene.',err);
        screen('game');toast('Could not load the campus. Try stepping outside again.',3500,'DoorOpen');
        return
      }
    }
    race.stop();
    if(activity||course)flock.stop();
    indoors.leave();game.bus?.leave();
    game.cars?.reset();
    if(to)mode(game.world?.lakeFrozen&&isAfloat(to)?'walk':to);
    else if(state.mode==='car'||game.world?.lakeFrozen&&isAfloat(state.mode))mode('walk');
    if(play)counters.servings.pack();
    state.target=null;atlas.routeTo(null,state);zoom=1;
    if(visit){
      // Direct interior links should not start a district build or spend
      // a frame compiling the outdoor scene just to cover it immediately.
      view='title';
      if(await enter(visit)){
        if(launch)track('game_entered',{mode:launchMode});
        friends.welcome();if(table)await playLocal('pool');return
      }
      view='loading';loading.hidden=false;
      loading.querySelector('strong').textContent=destination.name
    }
    // A clear aisle behind a green sunburst chair on the lower deck,
    // or inside Ebling Circle facing the northwest curved stone wall.
    const atLake=seating?(destination.id==='picnic'?{...destination,...eblingDirectApproach(game.world)}:{...destination,x:28.79,z:3.62,yaw:346.73,pitch:-14}):destination;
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
    screen('game');
    if(launch)track('game_entered',{mode:launchMode});
    if(seating&&indoors.seat)indoors.sit();
    if(!course&&!flock.hunt&&!play)firstWalk();
    friends.welcome();
    if(visit)toast(indoors.notice||'The room is unavailable. Try the door again.',3200,'DoorOpen');
    if(view==='game'){
      if(openGame)await playLocal(play);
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
  if(stayAboard())return;
  if(game.cars?.boarding)return;
  if(state.mode==='car'){mode('walk');if(state.mode==='car')return}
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
  dismiss(true);stop({browse:audio.listening});view='map';
  atlas.open(game.interior?{...state,...indoors.outside()}:state);
  if(profiling)atlas.perfHeatmap?.onMapOpen()
}
// A car starts with the view from behind. The others start with your eyes.
const seenFromBehind=()=>state.mode==='car'?!settings.driverView:state.mode==='hotdog'?player.hotdogView==='third':settings.thirdPerson;
function preferView(outside){
  if(state.mode==='car')settings.driverView=!outside;
  else{
    settings.thirdPerson=outside;
    if(player)player.sail.preferChase=outside
  }
  persist();
  $('#view-button').setAttribute('aria-pressed',String(outside))
}
// A solo ride has no server reservation. Leave it before joining.
const sharing=()=>!!friends?.room&&!friends.room.closed;
function leaveVehicle(){
  const {bus,cars}=game,used=bus?.riding||cars?.boarding||state.mode==='car';
  if(!used)return true;
  if(cars.current&&!cars.doorstep(cars.current))return false;
  if(bus.riding){bus.leave();game.cutView()}
  cars.reset();
  if(state.mode==='car')mode('walk');
  refreshBus();refreshCar();syncWaterModes(start);
  toast('Parked before joining multiplayer',3200,'UsersRound');
  return true
}
function stayAboard(){
  if(!game?.bus?.riding)return false;
  toast('Get off at a bus stop first',2100,'BusFront');return true
}
// The map, the pause menu and Games lead elsewhere. Not from a moving bus.
function backToSeat(){
  if(view==='title'||!game?.bus?.riding)return false;
  dismiss(true);
  if(view==='map')atlas.close();
  screen('game');
  return stayAboard()
}
const busButton=$('#bus-near');
const canBoard=()=>view==='game'&&!sharing()&&!flying()&&state.mode!=='car'&&!game.cars.boarding&&!game.interior&&!game.fishing.busy&&!guide.active&&indoors.action.hidden&&!nearbyGame()&&!nearHotdog();
function refreshBus(){
  const {bus}=game;
  if(!bus)return;
  const free=canBoard();bus.near=free?bus.find():null;if(free)bus.hint();
  const {label}=bus;
  busButton.hidden=!label;
  if(label&&busButton.dataset.label!==label){
    busButton.dataset.label=label;busButton.querySelector('span').textContent=label;
    busButton.title=label+' (Enter)'
  }
  busButton.setAttribute('aria-pressed',String(bus.requested))
}
function useBus(){
  if(view!=='game'||flying())return false;
  const {bus}=game;
  if(!bus)return false;
  if(bus.riding){
    if(!bus.path){
      if(!bus.stuck)audio.ring();
      bus.press();
      if(!bus.riding)game.cutView()
    }
  }
  else{
    if(!canBoard()||!bus.find())return false;
    counters.servings.pack();friends.gestures.reset();hintOff();bus.board()
  }
  refreshBus();
  return true
}
const carButton=$('#car-near'),SLOW_TO_LEAVE=1;
// A bus at the door comes first, so Enter never has two meanings.
const canTakeCar=()=>view==='game'&&(!sharing()||friends.room.carsSupported&&friends.room.status==='live'&&friends.room.hunt?.players[friends.room.id]===undefined)&&!flying()&&!game.bus.riding&&!game.bus.near&&!game.interior&&!game.fishing.busy&&!game.snack?.active&&!guide.active&&
  indoors.action.hidden&&!nearbyGame()&&!nearHotdog();
function refreshCar(){
  const {cars}=game,driving=state.mode==='car';
  if(!cars)return;
  if(cars.shared?.sync(friends?.room,canTakeCar())==='lost'){
    if(state.mode==='car')mode('walk');
    toast('Car unavailable · Try another car',2200,'CarFront')
  }
  const found=cars.near=!cars.shared?.claim&&!driving&&canTakeCar()?cars.find():null;
  const label=driving?player.speed<SLOW_TO_LEAVE?'Get out':'':found?found.kind==='traffic'?'Ask for this car':'Drive':'';
  carButton.hidden=!label;
  if(label&&carButton.dataset.label!==label){
    carButton.dataset.label=label;carButton.querySelector('span').textContent=label;
    carButton.title=label+' (Enter)'
  }
}
function useCar(){
  if(view!=='game'||flying()||!game.cars)return false;
  if(state.mode==='car'){
    if(player.speed>SLOW_TO_LEAVE)toast('Stop the car to get out',1700,'CarFront');
    else{mode('walk');activity();refreshCar()}
    return true
  }
  if(!canTakeCar()||!game.cars.find())return false;
  counters.servings.pack();player.stop();hintOff();
  if(sharing()){
    if(!game.cars.shared.claim&&!game.cars.shared.request(friends.room,game.cars.find()))
      toast('Car unavailable',1800,'CarFront');
    return true
  }
  const kind=game.cars.take();
  refreshCar();
  return !!kind
}
function changeView(){
  if(view!=='game'||flying()||state.mode==='sail')return;
  if(game.fishing.busy){toast('Finish fishing to change the view',2100,'PersonStanding');return}
  hintOff();
  if(state.mode==='hotdog'){
    const outside=player.toggleHotdogView()==='third';
    activity();game.force=true;
    $('#view-button').setAttribute('aria-pressed',String(outside));
    toast(outside?'Third-person view (C)':'First-person cab view (C)',2200,'Camera');return
  }
  preferView(!seenFromBehind());
  game.force=true;
  toast(seenFromBehind()?'Third-person view':state.mode==='car'?'Driver’s seat':'First-person view',1600,'PersonStanding')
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
  if(!state.target||view!=='game'||stayAboard())return;
  if(state.mode==='car'){toast('Follow the line on the map · Automatic travel is for walks and rides',2900,'CarFront');return}
  if(state.mode==='moto'){toast('Follow can’t ride the motorcycle yet · The arrow shows the way',3400,'Navigation');return}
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
  if(p&&!p.bird)toast((endTrial?'Course ended · Route to ':state.mode==='moto'?'Motorcycle routes come later · The arrow points to ':'Follow the route to ')+p.name,3000,'Navigation')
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
  if(x<-4620&&z>205)return 'Hill Farms';
  if(x<-4180&&z>205)return 'Hilldale';
  if(x<-3584)return z<195?'Shorewood Hills':'Near West Side';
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
  const radioVoice=friends?.voice;
  const paAvail=!!(radioVoice?.supported&&radioVoice.enabled&&!radioVoice.deafened&&
    radioVoice.room.status==='live'&&(!radioVoice.room.public||radioVoice.room.radioSupported));
  const parkedMode=!paAvail?'none':!radioVoice.room.public?'all':(radioVoice.room.parkedRadioSupported?'hotdog':'none');
  radio.setPAAvailable(paAvail,!!(radioVoice?.micOpen&&!radioVoice.room?.public),parkedMode);
  const radioVehPos=state.mode==='hotdog'||radio.vehicleMode==='hotdog'
    ?game?.hotdog?.sourcePosition?.()
    :{x:state.x,y:state.foot||0,z:state.z};
  radio.vehicle(!flying()&&state.mode,radioVehPos);
  if(radio.parked?.mode==='hotdog'&&shouldStopParkedHotdog(radio.parked,{
    occupiedBy:game?.hotdog?.occupiedBy,
    selfId:friends?.room?.id!=null?String(friends.room.id):null,
    hotdogPos:game?.hotdog?.sourcePosition?.(),
    now:performance.now(),
    idleLimitMs:HOTDOG_IDLE_RETURN_MS
  })){
    radio.stopParked();
  }
  if(radio.parked?.mode==='car'&&game?.cars?.list&&
    !game.cars.list.some(c=>!c.remote&&Math.hypot(c.x-radio.parked.x,c.z-radio.parked.z)<=1.5)){
    radio.stopParked();
  }
  radio.updateListener({x:state.x,y:state.foot||0,z:state.z,yaw:state.yaw,interior:game?.interior?.id||0});
  if(flying()){
    for(const {button} of invitations)button.hidden=true;
    carButton.hidden=true;
    busButton.hidden=true;
    hotdogBtn.hidden=true;
    hotdogDoorBtn.hidden=true;
    return flightTelemetry()
  }
  game.fishing.refresh(start);
  rides.update(start);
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
      if(!start)rides.after(()=>{
        if(first&&visited.size===PLACES.length)toast('All '+visited.size+' landmarks explored!',5400,'Trophy');
        else toast((first?'Discovered · ':'Arrived · ')+p.name,3500,first?p.icon:'Check');
        if(first)discovery=performance.now()+(visited.size===PLACES.length?5400:3500)
      });
      if(state.target===p&&!isAfloat(state.mode))target(null)
    }
  }
  counters?.update();
  const room=indoors.update();
  const nearby=nearbyGame();
  const offer=nearby||(!indoors.pool.hidden?'pool':null);
  if(offer!==lastOffer){lastOffer=offer;if(offer)registry.preload(offer)}
  for(const {id,button} of invitations)button.hidden=nearby!==id;
  if(nearby){
    const b=$('#'+nearby+'-near'),key=indoors.action.hidden?'Enter':'L',kbd=b.querySelector('kbd');
    if(kbd.textContent!==key){kbd.textContent=key;b.setAttribute('aria-keyshortcuts',key);b.title=b.title.replace(/\(.*\)/,'('+key+')')}
  }
  const hdRole=nearby?null:nearHotdog();
  const hdDoorNear=!!(game?.hotdog&&!nearby&&!flying()&&!game.cars?.boarding&&state.mode==='walk'&&
    !player.raised&&!player.airborne&&!player.chair&&!game.fishing.busy&&!game.snack?.active&&
    !guide.active&&!indoors.seat&&indoors.action.hidden&&!counters?.near&&
    dist(state.x,state.z,game.hotdog.pose.x,game.hotdog.pose.z)<=5.5);
  const hdDoorAvailable=!!(game?.hotdog&&!game.interior&&(state.mode==='hotdog'||hdDoorNear));
  hotdogDoorBtn.hidden=!hdDoorAvailable;
  if(hdDoorAvailable){
    const dLabel=hotdogDoorBtn.querySelector('span'),dShort=hotdogDoorBtn.querySelector('small');
    const limited=state.mode==='hotdog'&&player.hotdogSeat===0&&compactHotdog.matches;
    const label=game.hotdog.doorOpen?(limited?'Close · 8 mph limit':'Close Door'):'Open Door';
    const short=game.hotdog.doorOpen?'Close':'Open';
    if(dLabel&&dLabel.textContent!==label)dLabel.textContent=label;
    if(dShort&&dShort.textContent!==short)dShort.textContent=short;
  }
  hotdogBtn.hidden=!(hdRole&&game.hotdog?.doorOpen);
  if(hdRole&&game.hotdog?.doorOpen){
    const label=hotdogBtn.querySelector('span'),short=hotdogBtn.querySelector('small');
    if(label)label.textContent=hdRole==='driver'?'Drive Hot Dog Mobile':'Ride as Passenger';
    if(short)short.textContent=hdRole==='driver'?'Drive':'Ride';
  }
  if(indoors.action.hidden)indoors.actions.classList.toggle('joint',(nearby==='bowling'&&counters.near===sett)||(!hotdogBtn.hidden&&!hotdogDoorBtn.hidden));
  refreshBus();refreshCar();syncWaterModes(start);
  const name=counters?.near?.name||room||(player.chair&&!game.bus?.riding?(player.chair.at.place||'Memorial Union Terrace'):areaName(nearest,best));
  if(area!==name||start){area=name;$('#area').textContent=name}
  $('#visited').textContent=room?'Campus map':visited.size+' / '+PLACES.length+' visited';
  const bearing=state.mode==='sail'?player.sail.viewYaw:state.mode==='car'?player.driving.viewYaw:state.mode==='moto'?player.ride.viewYaw:state.yaw;
  $('#ribbon').style.transform='translateX('+(-2.4*bearing)+'px)';
  drawTeamBearings($('#team-bearings'),friends?.teamPins,state,bearing);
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
  audio.update(state,player.sail,game?.hotdog?.sourcePosition(),player?.hotdogView==='first',!!(friends?.voice?.hotdogRadioActive||radio.hotdogPlaying))
}
function physics(now){
  if(!active())return;
  if(flying()){
    const {drone}=game,homing=drone.homing;
    // Leave the return paused while a photo is framed.
    if(!homing||view==='game')drone.tick(Math.min(.38,(now-lastTick)/1000));
    if(state.mode==='moto')player.ride.wait((now-lastTick)/1000);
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
  if(import.meta.env.MODE==='lab'&&globalThis.__lightLab?.hold&&view==='game'){
    lastDraw=lastTick=performance.now();
    queued=requestAnimationFrame(update);
    return
  }
  const now=performance.now(),ms=now-lastDraw;
  const perf=profiling&&game?.perf?.active?game.perf:null;
  perf?.noteRaf(now);
  const simT0=perf?performance.now():0;
  const tickInterval=lastTick>0?now-lastTick:16.67;
  physics(now);
  if(!active())return;
  friends.gestures.tick();
  const simMs=perf?performance.now()-simT0:0;
  perf?.noteTick(simMs,tickInterval);
  let uiMs=0;
  if(now-lastInfo>65){
    const uiT0=perf?performance.now():0;
    if(view==='game')telemetry();else if(!flying())audio.update(state,player.sail,game?.hotdog?.sourcePosition(),player?.hotdogView==='first',!!(friends?.voice?.hotdogRadioActive||radio.hotdogPlaying));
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
  if(settings.film&&view==='game'&&!filmClock.ready(document.timeline.currentTime??now)){
    queued=requestAnimationFrame(update);
    return
  }
  banners?.follow(game.stream);
  if(view==='photo'){
    const rayChanged=photoSession.field!==game.rays.generation;
    const pose=flying()?game.drone:state.mode==='sail'?{...state,yaw:state.yaw+player.sail.look}:state.mode==='car'?{...state,yaw:player.driving.viewYaw}:state.mode==='moto'?{...state,yaw:player.ride.viewYaw}:state;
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
    buckyUI?.update(game.bucky,game.camera,{eligible:buckyEligible(),allowPrompt:allowBuckyPrompt()});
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
function resumeLive(){
  view='game';
  lastTick=lastDraw=performance.now();
  if(profiling)game?.perf?.resetPacing();
  audio.mode('game');
  radio.notifyBroadcast();
  if(!document.hidden&&!queued)queued=requestAnimationFrame(update)
}
function popup(name,error,{pause=false}={}){
  closeClimateMenu();
  if(name==='chat'&&friends?.chat){
    if(panelName)dismiss();
    if(view==='game'){
      unlock();radio.open(false);
      friends.chat.mount()
    }
    return
  }
  previous=panelName==='pause'&&name!=='pause'&&name!=='error'?'pause':'';
  if(panelName==='bug'&&name!=='bug'){disposeBugReport?.();disposeBugReport=null;bugReport=null}
  const live=isLivePanel(name,{pause,racing:!!(race?.run&&!race.run.finished)});
  if(view==='game'){
    if(live){
      unlock();
      player?.stop();
    }else{
      view='pause';stop({browse:!pause&&name!=='pause'&&name!=='error'})
    }
  }else if(view==='pause'&&live){
    resumeLive()
  }
  panelName=name;
  showPage(name,{origin,settings,audio,paused:view==='pause',touch:name==='help'?touch:isTouch,area,error,canStartHunt:name==='activities'&&friends?.hunt?.canStart,character:game?.character??settings.character??defaultCharacter(),race,flock,moto:state.mode==='moto'},!!previous);
  if(name==='options')followMadison();
  if(name==='friends')friends?.mount();
  if(name==='gestures')friends.gestures.mount();
  if(name==='options')rayOptions();
  if(name==='bug'&&bugReport){
    disposeBugReport?.();
    disposeBugReport=mountBugReport(panel,bugReport)
  }
}
function dismiss(silent=false,back=false){
  if(!panelName)return;
  if(panelName==='bug'){disposeBugReport?.();disposeBugReport=null;bugReport=null}
  if(previous&&back){popup(previous);return}
  if(panelName==='friends')friends?.clearInvite();
  panelName=previous='';panel.close();
  if(view==='pause'&&!silent)screen('game');
  else if(view==='game'&&!silent)canvas.focus({preventScroll:true})
}
async function openBugReport(){
  if((view!=='game'&&view!=='pause')||!game||openBugReport.busy)return;
  openBugReport.busy=true;
  try{
    const diagnostics=collectDiagnostics({
      game,state,settings,area,climate,flying:flying(),seenFromBehind:seenFromBehind()
    });
    const snapshot=await captureCanvasSnapshot(game,canvas);
    if(view!=='game'&&view!=='pause')return;
    bugReport={diagnostics,snapshot,uploadEndpoint:bugScreenshotEndpoint()};
    popup('bug')
  }finally{openBugReport.busy=false}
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
    // A photo needs both final materials and dressed visitors. Keep the
    // requests concurrent so a slow retry doesn't hold up the other loads.
    const [visitors,fullReady]=await Promise.all([
      game.ensureVisitors?game.ensureVisitors():true,
      game.ensureFullDetails?game.ensureFullDetails():true,
      ...(game.rays.enabled?[game.rays.ready(),game.native?.optics.rays.prepare()]:[])
    ]);
    if(view!=='photo')return;
    if(!visitors||!fullReady){
      toast(!visitors?'Visitors are still loading. Try saving again.':
        'Full-resolution textures are still loading. Try saving again.',2800,'Camera');
      return
    }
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
    setTimeout(()=>URL.revokeObjectURL(url),30000);toast('Photo captured',2100,'Camera');
    track('photo_saved',{of_catch:!!(game.fishing.photoCatch&&line.phase==='landed'),zoom})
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
  track('character_selected',{character:id});
  markCharacter(panel,id);
  const list=panel.querySelector('.profile-outfit');
  if(list){list.open=false;list.querySelector('summary').focus()}
  if(game?.ready)game.force=true
}
function pickBike(id){
  if(!isBike(id))return;
  settings.bike=state.bike=id;persist('bike');
  if(game?.ready)game.force=true;
  dismiss()
}
function dispatch(what){
  if(view==='loading')return;
  if(what!=='sound'&&audio.enabled&&audio.ctx?.state!=='running')audio.init();
  if(what!=='sound'&&audio.enabled)friends?.voice?.unlockAudio();
  if(Object.hasOwn(activities,what))return playLocal(what);
  switch(what){
    case 'play':
      if(view==='title')track('play_clicked',{mode:invitation(location.hash)?'online':'solo'});
      travel();break;
    case 'online':
      if(view==='title'&&!$('#play-online').disabled){
        track('play_clicked',{mode:'online'});
        popup('online')
      }
      break;
    case 'join-world':joinWorld();break;
    case 'start-prop-hunt':
      if(panelName==='activities'){
        dismiss();
        friends?.hunt?.start()
      }
      break;
    case 'door':doorway();break;
    case 'flock':
      if(!flock?.hunt)break;
      if(view==='game'&&!panelName)flock.interact();
      else if(view==='pause'||panelName)popup('flock');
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
    case 'phone':case 'canvas-course':popup(what);break;
    case 'friends':if(friends&&(view==='game'||view==='pause'))popup('friends');break;
    case 'bug':openBugReport();break;
    case 'chat':if(friends?.chat&&(view==='game'||view==='pause'))popup('chat');break;
    case 'gestures':
      if(panelName==='friends')popup('gestures');
      else if(view==='game'&&!panelName&&!flying())friends.gestures.toggle();
      break;
    case 'wave':friends?.gestures.play('wave');break;
    case 'market':if(counters&&(view==='game'||view==='pause'))counters.show();break;
    case 'home':dismiss(true);stop();screen('title');break;
    case 'character':case 'help':case 'activities':case 'locations':case 'about':case 'options':case 'pause':case 'bikes':popup(what);break;
    case 'touch':case 'keyboard':
      touch=what==='touch';showPage('help',{touch},!!previous);break;
    case 'background-voice':{
      catchUp();
      settings.backgroundVoice=!settings.backgroundVoice;
      friends?.voice?.setBackgroundVoice(settings.backgroundVoice);
      panel.querySelector('[data-do="background-voice"]')?.setAttribute('aria-checked',String(settings.backgroundVoice));
      persist();break
    }
    case 'motion':{
      const reduce=!settings.reduce;
      catchUp();settings.reduce=reduce;motion();persist();break
    }
    case 'perf':{
      if(!profiling)break;
      settings.perfHud=savedPerfHud=!settings.perfHud;
      panel.querySelector('[data-do="perf"]')?.setAttribute('aria-checked',String(settings.perfHud));
      persist();
      if(settings.perfHud){
        pendingPerf=true;
        if(game)ensurePerf().then(p=>p?.setMode(innerWidth<=640?'compact':'full'));
      }else{
        pendingPerf=false;
        game?.perf?.setMode('off');
      }
      break
    }
    case 'otel':{
      if(!profiling)break;
      settings.otelEnabled=savedOtelEnabled=!settings.otelEnabled;
      panel.querySelector('[data-do="otel"]')?.setAttribute('aria-checked',String(settings.otelEnabled));
      const otelRow=panel.querySelector('.otel-row');
      if(otelRow)otelRow.hidden=!settings.otelEnabled;
      persist();
      if(settings.otelEnabled){
        if(game)ensurePerf().then(p=>p?.setOtel(true,settings.otelEndpoint));
      }else{
        game?.perf?.setOtel(false,settings.otelEndpoint);
      }
      break
    }
    case 'dismiss':case 'resume':dismiss();break;
    case 'close':if(panelName!=='character'||saveName())dismiss(false,true);break;
    case 'sound':audio.toggle();sound();persist();break;
    case 'full':full();break;
    case 'walk':case 'bike':case 'recumbent':case 'kayak':case 'sail':mode(what);break;
    // On the motorcycle, the same button and key offer the others.
    case 'moto':if(state.mode==='moto'&&(view==='title'||view==='game')&&!flying())popup('bikes');else mode('moto');break;
    case 'map':openMap();break;
    case 'photo':photo();break;
    case 'run':
      if(view==='game'&&state.mode==='walk'&&!flying()&&!game.fishing.busy){
        hintOff();runOnFoot=!runOnFoot;
        $('#run-button').setAttribute('aria-pressed',String(runOnFoot))
      }
      break;
    case 'jump':jump();break;
    case 'view':changeView();break;
    case 'bus':useBus();break;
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
    case 'bell':
      if(state.mode==='car')audio.horn();
      else if(state.mode==='moto'){game.ensureVehicle?.('moto');game.moto?.horn()}
      else if(state.mode==='hotdog')honkHotdog();
      else audio.ring();
      break;
    case 'car':useCar();break;
    case 'follow':assist();break;
    case 'clear':target(null);break;
    case 'reload':location.reload();break
  }
  if(active()&&!panelName&&document.activeElement instanceof HTMLButtonElement)canvas.focus({preventScroll:true})
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(b?.dataset.do)dispatch(b.dataset.do);
  if(b?.dataset.outing)startActivity(b.dataset.outing);
  if(b?.dataset.quick)startActivity(b.dataset.quick,'quick');
  if(b?.dataset.character)pickCharacter(b.dataset.character);
  if(b?.dataset.bike)pickBike(b.dataset.bike);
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
const updateVolumeSlider=(target,commit)=>{
  if(target.id==='bg-volume'){
    settings.bgVolume=audio.setVolume(Number(target.value)/100);
    const out=panel.querySelector('[data-volume-out="bg-volume"]');
    if(out)out.textContent=Math.round(settings.bgVolume*100)+'%';
    if(commit)persist()
  }else if(target.id==='voice-volume'){
    const v=clamp(Number(target.value)/100,0,2);
    settings.voiceVolume=friends?.voice?friends.voice.setVolume(v):v;
    const out=panel.querySelector('[data-volume-out="voice-volume"]');
    if(out)out.textContent=Math.round(settings.voiceVolume*100)+'%';
    if(commit)persist()
  }
};
panel.addEventListener('input',e=>updateVolumeSlider(e.target,false));
panel.addEventListener('change',e=>{
  updateVolumeSlider(e.target,true);
  if(Object.hasOwn(CLIMATE_FIELDS,e.target.id))sunlightUpdate=setClimate(CLIMATE_FIELDS[e.target.id],e.target.value);
  if(e.target.id==='rays'){
    settings.rays=savedRays=e.target.value;persist();game?.apply()
  }
  if(e.target.id==='quality'){
    if(settings.film!==(e.target.value==='film')){
      settings.film=e.target.value==='film';
      filmClock.reset();
      if(profiling)game?.perf?.resetPacing(true)
    }
    savedQuality=e.target.value;
    settings.quality=settings.film?'2':savedQuality;
    persist();game?.apply();rayOptions()
  }
  if(profiling&&e.target.id==='otel-endpoint'){
    const clean=localOtlp(e.target.value);
    if(e.target.value.trim()&&!clean)toast('OTLP endpoint must use localhost / 127.0.0.1');
    e.target.value=clean;
    settings.otelEndpoint=savedOtelEndpoint=clean;
    persist();
    if(game&&(settings.otelEnabled||game.perf)){
      ensurePerf().then(p=>p?.setOtel(settings.otelEnabled,settings.otelEndpoint));
    }
  }
});
$('#zoom').addEventListener('input',e=>setZoom(e.target.value));
canvas.addEventListener('wheel',e=>{
  if(view==='photo'){e.preventDefault();setZoom(zoom*Math.exp(-.00152*e.deltaY))}
  // Closer to the motorcycle, or further away from it.
  else if(view==='game'&&!panelName&&state.mode==='moto'&&game.thirdPerson.active){e.preventDefault();game.thirdPerson.scale(Math.exp(.0012*e.deltaY))}
},{passive:false});
document.addEventListener('fullscreenchange',fullIcon);
window.addEventListener('keydown',e=>{
  const key=e.code;
  if(profiling&&key==='KeyP'&&e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    if(e.repeat||e.isComposing||e.target instanceof HTMLInputElement||
      e.target instanceof HTMLTextAreaElement||e.target.isContentEditable)return;
    e.preventDefault();
    if(game?.perf){
      game.perf.cycle();
    }else if(game){
      settings.perfHud=savedPerfHud=true;pendingPerf=true;persist();
      ensurePerf().then(p=>p?.setMode(innerWidth<=640?'compact':'full'));
    }else{
      pendingPerf=!pendingPerf;settings.perfHud=savedPerfHud=pendingPerf;persist();
    }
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
    if(view==='game'&&toggleMicKey(e,friends?.voice))return;
    // Chrome lets a page refuse Escape on a dialog only a few times, then closes
    // it while the game still waits behind the pause menu. Going back one step
    // here keeps both in agreement. Escape that ends text composition stays put.
    if(key==='Escape'&&!e.isComposing){e.preventDefault();if(!e.repeat)dismiss(false,true);return}
    if((key==='KeyO'||key==='KeyI')&&panelName==='market'&&!e.repeat)dismiss(false,true);
    if(key==='Digit9'&&(panelName==='phone'||panelName==='canvas-course')&&!e.repeat)dismiss();
    if(key==='Digit6'&&panelName==='activities'&&!e.repeat)dismiss(false,true);
    if(key==='Digit7'&&panelName==='bikes'&&!e.repeat)dismiss(false,true);
    if(key==='KeyN'&&panelName==='gestures'&&!e.repeat)dismiss(false,true);
    if(key==='KeyV'&&panelName==='friends'&&!e.repeat&&!(e.target instanceof HTMLInputElement))dismiss(false,true);
    if((key==='KeyH'||e.key==='?')&&panelName==='help'&&!e.repeat)dismiss(false,true);
    return
  }
  if(friends?.chat?.open){
    if(e.isComposing||e.keyCode===229)return;
    if(key==='Escape'){
      e.preventDefault();friends.chat.close();canvas.focus({preventScroll:true});return
    }
    if(friends.chat.view.contains(e.target)){
      // Leave text editing and IME selection alone. Only steering keys
      // reach the normal movement handler while driving.
      if((state.mode!=='hotdog'&&state.mode!=='moto'&&state.mode!=='car')||!key.startsWith('Arrow')||e.shiftKey)return
    }
  }
  if(view==='map'){
    if(key==='Escape'||key==='KeyM'){e.preventDefault();if(!e.repeat)atlas.close()}
    return
  }
  if(view==='game'&&!flying()&&!friends?.chat?.open&&radio.key(e))return;
  if(e.target instanceof HTMLInputElement&&e.target!==friends?.chat?.input&&key!=='Escape'&&key!=='KeyP'&&key!=='Enter')return;
  if(key==='Slash'&&!e.shiftKey&&!e.repeat&&view==='game'&&friends?.chat){
    e.preventDefault();dispatch('chat');return
  }
  const sailing=active()&&!flying()&&state.mode==='sail';
  if(view==='game'&&!sailing&&toggleMicKey(e,friends?.voice))return;
  if(flying()&&view==='game'&&!motionKeys.has(key)&&!FLIGHT_KEYS.has(key)&&e.key!=='?')return;
  if(!flying()&&game?.fishing?.key(e))return;
  if((key==='Enter'||key==='Space')&&e.target.closest('button,a[href]'))return;
  if(view==='game'&&!flying()&&counters.servings.key&&(key==='Space'||key==='KeyK')){
    e.preventDefault();
    if(!e.repeat)dispatch(key==='Space'?'taste':'pack');
    return
  }
  if(view==='game'&&!flying()&&state.mode==='hotdog'&&key==='Space'){
    e.preventDefault();if(!e.repeat)honkHotdog();return
  }
  if(view==='game'&&!flying()&&state.mode==='walk'&&key==='Space'){
    e.preventDefault();if(!e.repeat)jump();return
  }
  if(view==='game'&&!flying()&&!e.repeat&&key==='KeyE'&&allowBuckyPrompt()&&game?.bucky?.nearInteract){
    e.preventDefault();interactBucky();return
  }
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
    if(climateMenuOpen()){closeClimateMenu(true);return}
    if(document.pointerLockElement){unlock();return}
    if(view==='photo')photo();else if(view==='game')popup('pause',undefined,{pause:true});return
  }
  if(key==='KeyP'&&active())return photo();
  if(view==='photo'){if(key==='Enter')save();if(key==='KeyL')changeFocus();if(key==='KeyN')dispatch('net');return}
  if(key==='KeyH'||e.key==='?')return popup('help');
  if(key==='Digit9'&&view==='game'&&!flying())return popup('phone');
  if(key==='Digit6'&&(view==='title'||view==='game'))return popup('activities');
  if(key==='Digit1'||key==='Digit2'||key==='Digit3'||key==='Digit4'||key==='Digit5'||key==='Digit7'||key==='KeyB'){
    hintOff();
    if(key==='Digit1')mode('walk');
    else if(key==='Digit2')mode('bike');
    else if(key==='Digit3')mode('recumbent');
    else if(key==='Digit4')mode('kayak');
    else if(key==='Digit5')mode('sail');
    else if(key==='Digit7')dispatch('moto');
    else{
      const cycle=waterModesShown?MODES:LAND_MODES;
      mode(cycle[(cycle.indexOf(state.mode)+1)%cycle.length])
    }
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
      if(nearby&&indoors.action.hidden)playLocal(nearby);
      else if(!useBus()&&!useCar())doorway()
    }
    if(key==='KeyL'&&!e.repeat&&!indoors.action.hidden&&nearbyGame()){e.preventDefault();playLocal(indoors.play);return}
    if(key==='KeyZ'&&!flying()&&game?.hotdog&&!e.isComposing&&!e.target.isContentEditable&&!(e.target instanceof HTMLTextAreaElement)){
      if(toggleHotdogDoor()){
        e.preventDefault();
        return
      }
    }
    if(key==='KeyC'&&!e.isComposing&&!e.target.isContentEditable&&!(e.target instanceof HTMLTextAreaElement))
      dispatch(flock.hunt&&flock.outdoors&&state.mode!=='hotdog'?'flock':'view');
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
      if(isWheeled(state.mode)||state.mode==='moto'||state.mode==='car'||state.mode==='hotdog')dispatch('bell');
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
  if(view==='game'&&race?.run&&!race.run.finished)popup('pause',undefined,{pause:true});
  else{cancelGuide();player?.stop()}
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&view==='game'&&race?.run&&!race.run.finished)popup('pause',undefined,{pause:true});
  friends?.gestures.reset();
  friends?.voice?.visibilityChanged();
  audio.fade();
  // Never start media on a hide event. The voice controller independently
  // gates capture, incoming speech and vehicle broadcasts while hidden.
  if(!document.hidden)radio.sync();
  player?.stop();lastTick=lastDraw=performance.now();
  if(profiling)game?.perf?.resetPacing();
  photoSession.reset();
  if(!document.hidden&&active()&&!queued)queued=requestAnimationFrame(update)
});
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();stop();screen('title');
  popup('error','The graphics context was lost. Reload to continue with your saved discoveries.')
});

decorate();
featureGames($('#featured'));
initAnalytics();
launchChoices();
window.addEventListener('hashchange',()=>{if(view==='title')launchChoices()});
window.addEventListener('online',()=>{if(view==='title'&&!panelName)launchChoices()});
$('#origin').textContent=origin.name;mode(state.mode);sound();fullIcon();
document.body.classList.toggle('still',settings.reduce);
if('requestIdleCallback' in window)requestIdleCallback(()=>prepare(),{timeout:1800});
else setTimeout(prepare,480);

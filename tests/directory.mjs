// node tests/directory.mjs checks the final approach. --all runs the full trips.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Campus, inPolygon, closest, dist, wrap, RAD } from '../src/geo.js';
import { PLACES } from '../src/places.js';
import { Terrace } from '../src/terrace.js';
import { Street } from '../src/street.js';
import { Player } from '../src/player.js';
import { Guide } from '../src/guide.js';
import * as T from 'three';
import { DirectoryIndex, resolveDestination, roomDestination, destinationGroup, TEACHING } from '../src/destinations.js';
import { visibleSites } from '../src/atlas-scene.js';
import { SiteLayer } from '../src/atlas-sites.js';
import { academicDoors } from '../src/directory-doors.js';
import { Lake } from '../src/lake.js';
import { bridgeBlocked } from '../src/park-bridge.js';


const extra={id:'test-cafe',name:'Test Café',category:'food',aliases:['Bakery'],x:6,z:8};
const directory=new DirectoryIndex([extra,extra,PLACES[2]]);
assert.deepEqual(directory.extras,[extra]);
assert.equal(resolveDestination(extra.id,[extra]),extra);
for (const p of PLACES) assert.equal(resolveDestination(p.id),p);

const games=new DirectoryIndex([{id:'stiftskeller',name:'Der Stiftskeller',category:'food',x:1,z:62}]);
for (const [query,id] of Object.entries({
  bowling:'union',tenpin:'union',football:'stadium','field goals':'stadium',billiards:'stiftskeller',
  badminton:'nick',shuttlecock:'nick',cornhole:'alumni-park','Lakefront Green':'alumni-park',regatta:'terrace',
  'West Reach':'terrace',fishing:'mendota',flamingos:'bascom'
})) assert.equal(games.search(query)[0].place.id,id,query);
assert.equal(games.search('games').length,8);
assert.equal(resolveDestination('alumni-park').category,'game');

const classrooms=TEACHING.filter(p=>p.code);
const total=classrooms.reduce((n,p)=>n+p.rooms.length,0);
assert.equal(PLACES.length,17);
assert.equal(TEACHING.length,123);
assert.equal(classrooms.length,38);
assert.equal(total,361);
assert.equal(directory.search('rooms').length,total);
assert.equal(directory.search('in service').length,356);
assert(directory.search('in service').every(item=>!item.place.room.offline));
assert.deepEqual(directory.search('offline').map(x=>x.place.id).sort(),[
  'uw-354-r145','uw-363-rb344','uw-394-r1295','uw-457-r180','uw-457-r360',
]);
for (const field of ['osm','mapId','facility','id']) {
  assert.equal(new Set(TEACHING.map(p=>p[field])).size,TEACHING.length,field);
}
for (const p of TEACHING) {
  assert.equal(resolveDestination(p.id),p);
  assert.equal(p.category,'academic');
  assert.equal(!!p.code,!!p.rooms.length);
  assert(directory.search(p.address).some(r=>r.place===p),p.address);
  // Enter picks the first result. An address must not open a numbered room.
  const [first]=directory.search(p.address);
  assert(first.place.address===p.address&&!first.place.room,p.address+' opens '+first.place.name);
  assert(directory.search(p.facility).some(r=>r.place===p),p.facility);
  for (const {number,capacity} of p.rooms) {
    const room=roomDestination(p,number);
    assert(capacity>0);
    assert.equal(room.room.number,number);
    assert.equal(room.name.includes('(Offline)'),room.room.offline);
    assert.equal(resolveDestination(room.id),room);
    assert.equal(room.building,p);
    for (const q of [p.code+' '+number,p.name+' '+number,number+' '+p.shortName]) {
      assert.equal(directory.search(q)[0]?.place.id,room.id,q);
    }
  }
}
for (const [q,id] of [
  ['UW–Madison Chemistry','uw-363'],['History Department','uw-740'],
  ['Comp Sci & Stats 1221','uw-366-r1221'],['COMP S ST 1240','uw-366-r1240'],
  ['Chemistry 1101 University Ave B344','uw-363-rb344'],['Sewell 4308','uw-466-r4308'],
  ['Test cafe','test-cafe'],['Bákery','test-cafe'],['CS1221','uw-366-r1221'],
  ['comp s & st 1257','uw-366-r1257'],['Chem B-344','uw-363-rb344'],
  ['classroom b 115 VV','uw-482-rb115'],['Room 1116 Biochem','uw-352-r1116'],
  ['Levy L1192','uw-740-rl1192'],['Bardeen #140','uw-515-r140'],
  ['Nicholas Hall 1125','uw-404-r1125'],['HC White 4208','uw-490-r4208'],
  ['VanHise 104','uw-481-r104'],['CDIS','uw-729'],['Ebling Library','uw-397'],
  ['Law Library','uw-417'],['nursing','uw-689'],['SOHE','uw-404'],
  ['Discovery Building','uw-648'],['420 Henry Mall','uw-352'],
  ['433 Babcock Drive','uw-351'],['1220 Linden Drive','uw-481'],['MSB 1220','uw-551-r1220'],['Helen C. White Hall','uw-490'],
]) assert.equal(directory.search(q)[0]?.place.id,id,q);
// A district is a stop with a name on the map, not one of the 17 landmarks.
for (const q of ['Hilldale','hilldale mall','Apple Store','lululemon','Price Place'])
  assert.equal(directory.search(q)[0]?.place.id,'hilldale',q);
assert.equal(destinationGroup(resolveDestination('hilldale')),'places');
assert(!PLACES.some(p=>p.id==='hilldale'));
for (const q of ['chem room 9999','Chazen 180','Smith Greenhouse B344','Chem 344','Chem 2344 offline','Chem B344 in service']) {
  assert.deepEqual(directory.search(q),[],q);
}
assert.equal(resolveDestination('uw-351-r1116'),undefined);
assert.equal(directory.alternatives('Chem 344')[0]?.place.id,'uw-363-rb344');
assert.equal(directory.alternatives('Van Vleck 115')[0]?.place.id,'uw-482-rb115');
assert.equal(directory.alternatives('Chem 9999')[0]?.place.id,'uw-363');
assert.equal(directory.alternatives('Bardeen 9999')[0]?.place.id,'uw-515');
console.log(TEACHING.length+' buildings, '+classrooms.length+' GA buildings, '+total+' rooms, 5 Offline');
if (process.argv.includes('--index')) process.exit(0);

// Load the real routing methods in Node without the canvas UI.
const loader=registerHooks({load(url,context,next) {
  if (url.endsWith('.css')) return {format:'module',source:'',shortCircuit:true};
  return next(url,context);
}});
const {Atlas}=await import('../src/atlas.js');
const {AtlasDirectory}=await import('../src/atlas-directory.js');
loader.deregister();

// Two tabs save the switches for the names on the map and in the scene
// together. A click changes one and keeps what another tab saved for the
// other. Storage may be damaged, full or switched off.
{
  let save=null,full=false,off=false;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem(){if(off)throw Error('denied');return save},
    setItem(key,text){if(off||full)throw Error('denied');save=text}
  }});
  const tab=()=>{
    const shown={},button=key=>({setAttribute:(_,on)=>{shown[key]=on==='true'}});
    const d=Object.assign(Object.create(AtlasDirectory.prototype),
      {atlas:{action:button,request(){}},mapLabels:true,sceneLabels:false});
    d.load();d.switches();
    const read=()=>[shown['map-labels'],shown['scene-labels']];
    return {read,map(){d.act('map-labels');return read()},scene(){d.act('scene-labels');return read()}}
  };
  const a=tab(),b=tab();
  assert.deepEqual(a.map(),[false,false]);
  assert.deepEqual(b.scene(),[false,true],'the other tab put the map names back');
  assert.deepEqual(tab().read(),[false,true]);
  // A click always flips what this tab shows, whatever was saved.
  assert.deepEqual(a.map(),[true,true]);
  assert.deepEqual(b.map(),[true,true]);
  assert.deepEqual(b.map(),[false,true]);
  full=true;
  assert.deepEqual(b.map(),[true,true]);
  assert.deepEqual(b.scene(),[true,false],'a click that could not be saved is lost');
  full=false;
  for(const text of ['{',']','5','null','[]','{"map":1}']){
    save=text;
    assert.deepEqual(tab().read(),[true,false],text);
    const c=tab();
    assert.deepEqual(c.map(),[false,false]);
    save=text;
    assert.deepEqual(c.scene(),[false,true],text);
    assert.equal(save,'{"map":false,"scene":true}')
  }
  off=true;
  const c=tab();
  assert.deepEqual([c.read(),c.map(),c.scene(),c.map()],[[true,false],[false,false],[false,true],[true,true]]);
  delete globalThis.localStorage
}
const asset=name=>gunzipSync(readFileSync(new URL('../public/world/'+name+'.gz',import.meta.url)));
const h=asset('height');
const world=new Campus(JSON.parse(asset('campus')),new Int16Array(h.buffer,h.byteOffset,h.byteLength/2));
const scene=new T.Scene(),light={solid:new T.ShaderMaterial(),plants:new T.ShaderMaterial(),u:{}};
new Terrace(scene,world,light);
new Street(scene,world,light);
const atlas=Object.assign(Object.create(Atlas.prototype),{world,base:{},miniBase:{}});
const state={mode:'walk',target:null};
let steps=0;
const player=new Player(world,state,{step(){steps++}},()=>{});
const guide=new Guide(player,atlas);
const all=process.argv.includes('--all');

const failures=[];
let meters=0,trips=0,tests=0;
function check(p,fn) {
  try { fn(); tests++; }
  catch (e) {
    const label=p.id+' ('+p.name+') · '+e.message;
    failures.push(label);
    console.error(label);
  }
}
const layer=Object.assign(Object.create(SiteLayer.prototype),{
  atlas:{directory:{mapLabels:true},world,view:{x:0,z:0,k:3},w:900,h:700},
});
const camera=new T.PerspectiveCamera(63,16/9,.1,1000);
for (const p of TEACHING) check(p,()=>{
  assert(!world.collide(p.x,p.z,.79),'stop obstructed');
  assert(!bridgeBlocked(p.x,p.z,.35,world.floor(p.x,p.z)));
  const b=world.buildings.find(b=>b[0]===p.osm);
  assert(b&&inPolygon(b[6],p.labelX,p.labelZ),'label outside mapped building');
  assert.equal(layer.hit(450+p.labelX*3,350+p.labelZ*3)?.id,p.id,'map hit test');
  // The two shared stops lead to a connected building. Its own name
  // should be visible at the entrance.
  const host=({515:429,532:403})[p.mapId]||p.mapId;
  camera.position.set(p.x,world.floor(p.x,p.z)+1.72,p.z);
  camera.rotation.set(p.pitch*RAD,-p.yaw*RAD,0,'YXZ');
  camera.updateMatrixWorld();
  const seen=visibleSites(world,TEACHING,camera.position);
  const anchor=seen.find(t=>t.place.mapId===host);
  assert(anchor,'entrance label occluded');
  const q=new T.Vector3(anchor.x,anchor.y,anchor.z).project(camera);
  assert(q.z>=0&&q.z<=1&&Math.abs(q.x)<.85&&q.y>-.14&&q.y<.75,'entrance label off screen');
  const door=academicDoors[p.osm];
  if (!door) return;
  const [x,z,wall]=door,ring=b[6][0],i=wall*2,j=i?i-2:ring.length-2;
  const err=closest([ring[i],ring[i+1],ring[j],ring[j+1]],x,z);
  assert(err.dist<.003,'misplaced door');
  const dx=x-p.x,dz=z-p.z;
  assert(Math.abs(wrap(Math.atan2(dx,-dz)-p.yaw*RAD))<.003,'door out of view');
  const gap=Math.hypot(dx,dz);
  for (let i=1;i<gap-.42;i+=.29) {
    const X=p.x+dx*i/gap,Z=p.z+dz*i/gap;
    const hit=world.collide(X,Z,.22);
    assert(hit!=='building'&&hit!=='wall','line of sight blocked at '+X+', '+Z);
  }
});

function checkFrame(path,a,b) {
  // A short landscape viewport leaves a strip alongside the details panel.
  // Both ends of the route should remain visible there or above the card.
  for (const [w,h,cw,ch] of [[1024,835,438,248],[390,844,362,262],[768,375,370,220],[568,320,312,210]]) {
    const view=Object.assign(Object.create(Atlas.prototype),{
      w,h,state,minimum:.1,selected:b,el:{hidden:true},view:{},
      card:{offsetHeight:ch,offsetWidth:cw},
    });
    view.frameRoute(path);
    const {x,z,k}=view.view;
    for (const p of [a,b]) {
      const X=w/2+(p.x-x)*k,Y=h/2+(p.z-z)*k;
      const label=w+'×'+h+' route frame · '+p.id;
      assert(X>10&&X<w-10&&Y>10&&Y<h-10,label);
      assert(view.sideCard()?X>cw+20:Y<h-ch-20,label+' covered by card');
    }
  }
}
function run(a,b,mode) {
  state.mode=mode;
  player.relocate(a);
  state.target=b;
  const route=atlas.routeTo(b,state);
  const label=mode+' · '+a.id+' → '+b.id;
  assert(route.path.length>1,label+' no path');
  if (mode==='walk') checkFrame(route.path,a,b);
  if (!all) {
    // Include at least the final 30 metres for each stop.
    let i=route.path.length-1,range=0;
    while (i>0&&range<30) {
      range+=dist(...route.path[i],...route.path[i-1]);
      i--;
    }
    const [x,z]=route.path[i];
    player.relocate({...a,x,z});
    atlas.routeTo(b,state);
  }
  assert(guide.start(),label+' could not start');
  const dt=[.011,.26,.378,.081,.33,.215,.127,.025];
  let n=0,t=0;
  while (guide.active) {
    const h=dt[n++%dt.length],{x,z}=state;
    const moved=guide.tick(h);
    meters+=moved;
    t+=h;
    if (n%8===0) atlas.follow(state);
    assert(!world.collide(state.x,state.z,mode==='bike'?.302:mode==='walk'?.219:.33),label+' obstacle');
    assert(dist(x,z,state.x,state.z)<=moved+.0001,label+' jumped');
    assert(t<route.distance*1.5+60,label+' stalled');
  }
  assert.equal(guide.reason,'arrived',label+' '+guide.reason+' near '+state.x+', '+state.z);
  assert(dist(state.x,state.z,b.x,b.z)<.015,label+' missed stop');
  assert(Math.abs(wrap((state.yaw-b.yaw)*RAD))<.001,label+' heading');
  assert(Math.abs(state.pitch-b.pitch)<.001,label+' pitch');
  assert.equal(state.speed,0);
  assert(atlas.follow(state)?.arrived,label+' navigation remains active');
  trips++;
}

for (const summer of (all?[false,true]:[false])) {
  world.setPiers(summer);
  const lake=new Lake(scene,world,light);
  world.moorings=lake.moored;
  atlas.updateDocks();
  const modes=all?['walk','bike','recumbent']:['walk'];
  for (const mode of modes) {
    for (const [i,p] of TEACHING.entries()) {
      const from=summer ? PLACES[i%PLACES.length] : PLACES[0];
      check(p,()=>run(from,p,mode));
    }
    console.log({summer,mode,trips,meters:Math.round(meters),failed:failures.length});
  }
  for (const p of TEACHING) check(p,()=>{
    const back=atlas.routeTo(PLACES[0],{...p,mode:'bike'});
    assert(back.path.length>1,'cannot return to Terrace');
    const r=atlas.routeTo(p,{x:43,z:-89,mode:'kayak'});
    assert(r.path.length>1&&r.water&&!r.arrived,'missing shore route');
    assert(!world.collideWater(r.water.x,r.water.z),'invalid landing');
  });
  lake.dispose();
}
console.log({tests,trips,meters:Math.round(meters),steps,failures:failures.length});
assert.deepEqual(failures,[]);

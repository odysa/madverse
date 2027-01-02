// One room number covers all connected spaces. It is sent over the
// wire, so keep existing numbers stable when another room becomes public.
// All exterior and interior coordinates use the campus metre grid.
import {ground,grounded,level,stepHeight,together} from './indoor-level.js';
import {occupiedChair,besideChair} from './indoor-chair.js';
import {inside as unionPoint,pose as unionPose} from './rathskeller-plan.js';
import {pose as collegePose} from './college-plan.js';
import {pose as bookstorePose} from './bookstore-plan.js';
import {upper as quietFloor} from './college-upper-plan.js';
import {arrivals as nickStarts,court7,floor as nickFloor} from './nick-site.js';
import {arrivals as bakkeArrivals,door as bakkeDoor,floor as bakkeFloor} from './bakke-place.js';
import {neighbors} from './union-neighbors.js';
function unionArea(x,z){
  const [u,v]=unionPoint(x,z);
  if(u>14.18&&v< -1.28)return 'Lakeview Lounge';
  if(u< -8.79&&v> -1.37)return 'Der Stiftskeller';
  return 'Der Rathskeller'
}
const door=(label,x,z,yaw,pitch=4)=>({label,name:label,x,z,yaw,pitch,mode:'walk'});
export const INDOORS=[
  {id:1,slug:'union',name:'Memorial Union',floor:4.26,sound:'hall',areaAt:unionArea,
    // Direct venue links look down the lounge aisle or across the pool
    // tables. The west exterior door itself opens into the shared hall.
    arrivals:[
      {id:'lakeview-lounge',...unionPose(19.35,-21.658,87,-4)},
      {id:'stiftskeller',...unionPose(-10.56,4.57,230,-2)}
    ],
    entries:[
      door('Der Rathskeller',25.48,60.01,183.15),
      door('Der Stiftskeller',1.15,62.56,91.5),
      door('Lakeview Lounge',40.31,39.62,180.98),
      door('Lakeview Lounge',25.55,46.26,90.55)
    ],
    // Two opposing seats, then their two wardrobe indices. Keep the
    // tables closest to the entrances and the accessible aisles clear.
    tables:[
      [5,6,6,10],[32,34,14,17],[37,39,12,3],[51,53,17,12],
      [69,71,3,10],[83,84,14,6],[89,90,12,17],[108,109,3,10]
    ],
    attendants:[7,13,21],
    bounds:[-15,39,72,93]},
  {id:2,slug:'college',name:'College Library',floor:9.47,sound:'hall',
    entries:[door('College Library',-104.4344,41.03968,1.071431,2)],
    // Upstairs: the big quiet room, and the way into its prayer space.
    // Both are reached from the café's stop in the courtyard.
    arrivals:[
      {id:'second-floor',stop:'open-book',...collegePose(-25.2,18.5,318,-2),y:quietFloor},
      {id:'reflection-space',stop:'open-book',...collegePose(-44.9,9.05,14,-4),y:quietFloor}
    ],
    tables:[
      [22,23,6,10],[32,33,14,17],[44,45,12,3],[97,98,17,12],
      [106,107,14,6],[136,137,3,10],[173,174,12,17]
    ],
    attendants:[0,13,7],
    bounds:[-155,3,-60,72]},
  {id:3,slug:'redgym',name:'Red Gym',floor:2.86,sound:'hall',useSpawn:true,
    entries:[door('Red Gym',121.18633,106.76843,.91673,4)],
    tables:[[0,2,6,10],[5,7,12,17],[12,14,3,14]],
    bounds:[111,47,143,106]},
  {id:4,slug:'fugu',name:'Fugu Asian Fusion',floor:5.48,sound:'hall',useSpawn:true,
    entries:[door('Fugu Asian Fusion',506.645,276.451,136.02,2)],
    tables:[[4,5,6,10],[6,7,14,17]],
    attendants:[13],
    bounds:[503,274,530,302]},
  {id:5,slug:'bookstore',name:'University Book Store',floor:3.42,sound:'hall',useSpawn:true,
    arrivals:[
      {id:'apparel',...bookstorePose(4.6,9.8,308,-4)},
      {id:'books',...bookstorePose(0.6,11.6,180,-14)}
    ],
    entries:[
      door('University Book Store',159.4,239.4,181.08,2),
      door('University Book Store',174.9,240.1,181.08,2),
      door('University Book Store',200.68,240.56,181.04,2)
    ],
    tables:[[0,1,6,10]],
    attendants:[13,7],
    bounds:[155,240,183,263]},
  // The sidewalk outside is .7 m lower than Level 1, like the doors inside.
  // Both pairs of doors on Dayton Street lead into the one lobby.
  {id:6,slug:'nick',name:'Nicholas Recreation Center',floor:nickFloor,sound:'hall',useSpawn:true,
    entries:[door('The Nick',83.2,684,180,7),door('The Nick',96.6,686.6,176,7)],
    arrivals:nickStarts,play:{id:'badminton',...court7},
    bounds:[75,684,205,748]},
  {id:7,slug:'bakke',name:'Bakke Recreation & Wellbeing Center',floor:bakkeFloor,sound:'hall',useSpawn:true,
    entries:[door('the Bakke',bakkeDoor.x,bakkeDoor.z,bakkeDoor.yaw,bakkeDoor.pitch)],
    arrivals:bakkeArrivals,
    bounds:[-1714,-54,-1556,41]},
  ...neighbors
];
export function findSite(key,start){
  const site=INDOORS.find(site=>site.id===key||site.slug===key);
  const arrival=start&&site?.arrivals?.find(p=>p.id===start);
  return arrival?{...site,arrival}:site
}
export const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function nearestDoor(places,p,range=Infinity){
  let result=-1;
  for(let i=0;i<places.length;i++){
    const distance=gap(places[i],p);
    if(distance<range){range=distance;result=i}
  }
  return result
}
export function entrance(p,sites=INDOORS){
  if(p.mode==='kayak'||p.mode==='sail'||p.mode==='car')return;
  let closest=3.63,match;
  for(const site of sites){
    const i=nearestDoor(site.entries,p,closest);
    if(i===-1)continue;
    const door=site.entries[i];
    const a=door.yaw*Math.PI/180;
    // The jamb is ~1.7m from the approach. Do not offer a way through
    // the back of a wall, including when the player is on a terrace above.
    const beyond=(p.x-door.x)*Math.sin(a)-(p.z-door.z)*Math.cos(a);
    if(beyond>1.58||Math.abs(p.foot-site.floor)>1.75)continue;
    match={site,i,door};
    closest=gap(p,door)
  }
  return match
}
// An elevator answers on its own floor, within reach and when the visitor
// looks toward its doors. Anywhere else the way outside stays on offer.
// The first stop is where a press on the button leads, unless the visitor
// picked another floor.
export function elevator(room,s,to){
  const stops=elevatorStops(room,s);
  return stops.find(p=>p.to===to)||stops[0]
}
export const elevatorStops=(room,s)=>(room.elevators||[]).filter(p=>Math.abs(p.y-s.foot)<.5&&gap(p,s)<1.9&&
  Math.cos((p.yaw-s.yaw)*Math.PI/180)>.4);
// A number key presses the button of its floor while the buttons can be used.
export function floorKey(e,lift){
  if(lift.hidden||!lift.offsetParent||!/^\d$/.test(e.key)||e.ctrlKey||e.metaKey||e.altKey||
    /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)||lift.ownerDocument.querySelector('dialog[open]'))return;
  e.preventDefault();
  if(!e.repeat)lift.querySelector(`[data-key="${e.key}"]:not(:disabled)`)?.click()
}
export function stepOut(site,i){
  const pos=site.entries[i]||site.entries[0];
  return {...pos,yaw:(pos.yaw+180)%360,pitch:-5}
}
export function approach(room,i,arrival){
  if(i<0&&arrival&&!room.blocked(arrival.x,arrival.z,.36,ground(room,arrival)))return arrival;
  const spot=room.exits[i];
  if(!spot||room.useSpawn)return room.spawn;
  const src=room.entries[i],a=src.yaw*Math.PI/180;
  // Look into the hall, with a little room to turn around at the door.
  let player={...spot,yaw:src.yaw,pitch:0};
  for(let d=.15;d<1.45;d+=.15){
    const x=spot.x+d*Math.sin(a),z=spot.z-d*Math.cos(a);
    if(room.blocked(x,z,.36,ground(room,spot)))break;
    player={x,z,yaw:src.yaw,pitch:-1}
  }
  return room.blocked(player.x,player.z,.23,ground(room,spot))?room.spawn:player
}
export function clearWalk(room,a,b,r=.224){
  const n=Math.max(1,Math.ceil(gap(a,b)/.12));
  let y=ground(room,a);
  for(let i=0;i<=n;i++){
    const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n;
    y=stepHeight(room,x,z,r,y);
    if(y===null)return false
  }
  return Math.abs(y-ground(room,b))<.04
}
export function indoorMeeting(room,p,others=[]){
  if(!p||p.interior!==room.id||p.mode!=='walk'||!Number.isFinite(p.x+p.z+p.yaw))return;
  if(room.upper&&!grounded(room,p))return;
  const seat=occupiedChair(room,p),y=ground(room,p);
  if(!seat&&room.blocked(p.x,p.z,.19,y))return;
  const gaps=[0,16,-16,40,-40,66,-66,90,-90,124,-124,145,-145,180];
  for(const r of (seat?[1.39,1.17,.96,.76,.58]:[2.78,2.12,3.44,1.65,1.21]))for(const delta of gaps){
    const yaw=(p.yaw+delta+360)%360,angle=yaw*Math.PI/180;
    const spot={x:p.x+r*Math.sin(angle),z:p.z-r*Math.cos(angle),yaw:(yaw+180)%360,pitch:-6};
    spot.y=level(room,spot.x,spot.z,y);
    if(room.blocked(spot.x,spot.z,.32,y)||others.some(v=>v?.interior===p.interior&&gap(v,spot)<1.18&&together(room,v,spot)))continue;
    if(seat?besideChair(room,spot,seat,.049):clearWalk(room,p,spot,.085))return spot
  }
}
export function validateInterior(visit){
  if(visit.entries.length!==visit.exits?.length||!Number.isInteger(visit.id)||visit.id<1||visit.id>31)
    throw Error('A matching public entrance is missing.');
  for(const p of [visit.spawn,...visit.exits,...visit.counters||[]]){
    if(!p||!Number.isFinite(p.x+p.z+p.yaw)||visit.blocked(p.x,p.z,.224,ground(visit,p)))
      throw Error('One of the public areas is currently unavailable.')
  }
  return visit
}

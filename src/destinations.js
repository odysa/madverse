import { gamesAt } from './activities.js';
import { BAGS_SPOT } from './bags-sim.js';
import { bakke } from './bakke-place.js';
import { squareStop } from './capitol-square.js';
import { PLACES } from './places.js';
import { buildings } from './teaching-data.js';

const icon={
  Classroom:'GraduationCap', Academic:'Landmark', Research:'FlaskConical',
  Arts:'Palette', Library:'BookOpen', Clinical:'Hospital', 'Student services':'Users',
};

// The map label belongs on the roof. The actual destination belongs on the
// path outside the door. Room lookups reuse that outdoor stop and heading.
export const TEACHING=buildings.map(([
  mapId,facility,osm,name,address,type,label,aliases,departments,code,rows,
  labelX,labelZ,x,z,yaw,pitch,approach,
])=>({
  id:'uw-'+mapId,category:'academic',name,shortName:label||name,icon:icon[type],
  address,aliases,departments,type,code,facility,mapId,osm,labelX,labelZ,
  rooms:rows.map(([number,capacity,flag])=>({number,capacity,offline:flag===1})),
  x,z,yaw,pitch,radius:2.4,approach,note:approach+' · Exterior stop',
}));

// A separate stop on the green, without changing the 17 landmark stamps.
// https://www.alumnipark.com/map/
export const green={...BAGS_SPOT,id:'alumni-park',name:'Alumni Park',icon:'Gamepad2',
  category:'game',area:'Lakefront Green',radius:2.4,aliases:['Lakefront Green'],
  note:'The cornhole boards sit on Lakefront Green, between the Terrace and Goodspeed Family Pier.'};
// The sidewalk on West Dayton, looking along the front to the north doors. They
// lead inside, and badminton starts at Court 7 right away.
export const nick={id:'nick',name:'Nicholas Recreation Center',shortName:'The Nick',icon:'Gamepad2',
  category:'game',area:'West Dayton Street',radius:2.4,x:94,z:683.3,yaw:248,pitch:7,
  address:'797 W. Dayton Street',aliases:['The Nick','Rec Well','RecWell','Nick Recreation Center','recreation center','gym','SERF','Soderholm Family Aquatic Center','swimming pool','running track','racquetball','weight room'],
  note:'Walk in from Dayton Street: pool, fitness floors, eight courts and a track on five levels. Badminton is on Court 7.'};
export { bakke };
// A district west of the campus. The stop is on the green of the mall, facing
// the Apple Store. Its name stays on the map when the other shops' names go.
export const hilldale={id:'hilldale',name:'Hilldale',icon:'ShoppingBag',district:true,
  x:-4284,z:541,yaw:262,pitch:3,radius:24,labelX:-4325,labelZ:470,address:'726 N Midvale Blvd.',
  aliases:['Hilldale Shopping Center','Hilldale Mall','Price Place','The Plaza','Apple Store','lululemon',"Macy's",'Target',
    'Sephora',"L.L.Bean",'Shake Shack','Sur La Table','Anthropologie',"Levi's",'Madewell','sweetgreen'],
  note:'Shops and restaurants along Price Place and The Plaza, west of campus.'};
// Downtown meeting points do not change the landmark passport.
const landmarks=[squareStop,
  {
    id: 'towers', name: 'The Towers on State', icon: 'Landmark',
    address: '502 N Frances St.', aliases: ['Towers', 'Buckner', '604 State St', 'Towers apartments'],
    x: 371.7, z: 207.1, yaw: 269, pitch: 16, radius: 9,
    note: 'Meet by the apartment canopy on North Frances, just north of State Street.'
  },
  {
    id: 'lark-kohl', name: 'Lark at Kohl', icon: 'Landmark',
    aliases: ['Lark Kohl', 'Lark at Kohl apartments', 'North Bedford Street'],
    x: 474.55, z: 774.1, yaw: 226, pitch: 14, radius: 9,
    note: 'Look up from North Bedford Street at the apartment tower near the Kohl Center.'
  },
];
const fixed=new Map([...PLACES,hilldale,...landmarks,green,nick,bakke,...TEACHING].map(place=>[place.id,place]));
const roomId=(building,number)=>building.id+'-r'+number.toLowerCase();
for (const building of TEACHING) for (const room of building.rooms) {
  const id=roomId(building,room.number);
  fixed.set(id,{
    ...building,id,building,room,name:building.shortName+' · '+room.number+(room.offline?' (Offline)':''),
  });
}
export function resolveDestination(id,extras=[]) {
  return fixed.get(id)||extras.find(place=>place.id===id);
}
export function roomDestination(building,number) {
  return number ? fixed.get(roomId(building,number)) : building;
}

export function destinationGroup(place) {
  if (place.category==='game') return 'games';
  if (place.category==='academic') return 'academic';
  return (PLACES.includes(place)||place===hilldale||landmarks.includes(place)) ? 'places' : 'food';
}

const abbr={
  street:'st',avenue:'ave',drive:'dr',
  court:'ct',lane:'ln',building:'bldg',
};
function normalize(value) {
  return value.toLowerCase().normalize('NFKD')
    .replace(/[\u0300-\u036f.'’]/g,'').replace(/&/g,' and ')
    .replace(/[^a-z0-9\p{Script=Han}]+/gu,' ').trim()
    .replace(/\b(street|avenue|drive|court|lane|building)\b/g,word=>abbr[word]);
}
const join=value=>value.replaceAll(' ','');
const remove=(text,pattern)=>text.replace(pattern,' ').trim().replace(/ +/g,' ');

const terms={
  bowling:['tenpin','ten pin','bowl','Sett Recreation','the Sett bowling'],
  bags:['corn hole','bag toss','bean bags','backyard games'],
  badminton:['shuttlecock','racket','birdie'],
  fieldgoal:['football','field goal','kick','kickoff'],
  flock:['flamingos','pink flamingo','scavenger hunt'],
  angler:['fishing','fish','lure'],
  pool:['eight ball','8 ball','billiards','pool table'],
  sprint:['sailing','regatta','sailboat race'],reach:['sailing','regatta']
};
function index(place) {
  const fields=[],seen=new Set();
  function add(label,weight,match='') {
    if (!label) return;
    const text=normalize(label);
    if (seen.has(text)) return;
    fields.push({text,compact:join(text),weight,match});
    seen.add(text);
  }
  add(place.code,52);
  add(place.name,place.code?51:50);
  add(place.shortName,48);
  if (place.code?.includes('&')) add(place.code.replace('&',' '),49);
  for (const name of place.aliases||[]) add(name,40);
  for (const game of gamesAt(place.id)) {
    add(game.name,42,game.name);
    add(place.name+' '+game.name,36,game.name);
    for (const word of terms[game.id]||[]) add(word,40,game.name);
    add('games',24,game.name);
  }
  add(place.address,36);
  if (place.address) add(place.name+' '+place.address,21);
  if (place.address) add(place.address.replace(/\b[NESW]\./g,s=>({N:'North',E:'East',S:'South',W:'West'})[s[0]]),34);
  add(place.facility,26);
  for (const name of place.departments||[]) add(name,25,name);
  if (!fixed.has(place.id)) add(place.category,14);
  return {place,fields};
}

function score(fields,text) {
  if (!text) return {rank:1};
  const compact=join(text),words=text.split(' '),single=words.length===1;
  let rank=0,match='';
  for (const f of fields) {
    let strength;
    if (text===f.text||compact===f.compact) strength=130;
    else if (f.text.startsWith(text)||f.compact.startsWith(compact)) strength=80;
    else if ((' '+f.text).includes(' '+text)) strength=55;
    else if (single) continue;
    else if (words.every(word=>(' '+f.text).includes(' '+word))) strength=35;
    else continue;
    if (strength+f.weight>rank) {
      rank=strength+f.weight;
      match=f.match;
    }
  }
  return {rank,match};
}


// Recognize either order, abbreviated BLDG fields and printed variants like
// "B-344". Also try the digits alone so "CS1221" keeps the S in "CS".
function roomQueries(text) {
  const found=[];
  const withNumber=(full,number,offset,penalty=0)=>{
    const name=normalize(text.slice(0,offset)+' '+text.slice(offset+full.length));
    found.push({name,number:number.toUpperCase(),penalty});
  };
  for (const digits of text.matchAll(/\d+/g)) {
    // Keep pasted schedules with many unrelated numbers inexpensive.
    if (found.length>=6) break;
    const before=text.slice(0,digits.index);
    const prefix=before.match(/[bls] *$/);
    const separate=prefix&&(prefix.index===0||text[prefix.index-1]===' ');
    if (separate||prefix?.[0].length===1) withNumber(prefix[0]+digits[0],prefix[0][0]+digits[0],prefix.index);
    if (!separate) withNumber(digits[0],digits[0],digits.index,prefix ? 3 : 0);
  }
  return found;
}

export class DirectoryIndex {
  constructor(extras=[]) {
    const used=new Set(fixed.keys());
    this.extras=extras.filter(place=>{
      if (!place?.id||used.has(place.id)||!place.name||
          !Number.isFinite(place.x)||!Number.isFinite(place.z)) return false;
      used.add(place.id);
      return true;
    });
    this.entries=[...PLACES,hilldale,...landmarks,green,nick,bakke,...TEACHING,...this.extras].map(index);
  }
  // An unlisted room can still lead to its building. Keep these suggestions
  // separate from real matches so an unknown room never gets an identifier.
  alternatives(query) {
    const text=normalize(query.slice(0,120)).replace(/^uw madison /,'');
    const seen=new Set();
    const suggestions=[],variants=[];
    for (const {name,number} of roomQueries(text)) {
      const title=remove(name,/\b(room|rooms|rm|classrooms?|offline|in service)\b/g);
      if (title.length<2) continue;
      const matches=this.search(title);
      for (const result of matches) {
        const p=result.place;
        if (p.category!=='academic'||p.room||seen.has(p.id)) continue;
        if (result.rank<matches[0].rank-29) break;
        seen.add(p.id);
        suggestions.push(result);
        // Preserve floor prefixes in the register. If the query omitted a
        // letter, offer the listed variant without silently selecting it.
        if (/^\d+$/.test(number)) {
          for (const room of p.rooms) {
            if (room.number.replace(/^[BLS]/,'')===number) {
              variants.push({place:roomDestination(p,room.number)});
            }
          }
        }
        if (suggestions.length===3) break;
      }
    }
    return [...variants,...suggestions].slice(0,3);
  }

  search(query) {
    const words=normalize(query.slice(0,120)).replace(/^uw madison /,'');
    const offline=/\boffline\b/.test(words);
    const active=/\bin service\b/.test(words);
    const requested=offline||active||/\b(room|rooms|rm|classrooms?)\b/.test(words);
    const text=remove(words,/\b(offline|in service|room|rooms|rm|classrooms?|department of|dept of|department|dept)\b/g);
    // A complete street address is never a room. "1220 Linden Dr" is Van Hise
    // Hall, not room 1220 of another building on the same street.
    const address=!requested&&this.entries.some(({place})=>place.address&&normalize(place.address)===text);
    const numbers=address?[]:roomQueries(text);
    if (!text&&!requested) return [];
    if (requested&&!numbers.length) numbers.push({name:text,number:'',penalty:0});
    // A named building takes precedence over a loose department prefix.
    // "Chem 344" should never land in Engineering Hall 3444.
    for (const q of numbers) {
      q.scores=this.entries.map(row=>score(row.fields,q.name));
      const high=Math.max(...q.scores.map(s=>s.rank));
      q.minimum=high>=144?high-26:1;
    }
    const results=[];
    for (const [i,{place,fields}] of this.entries.entries()) {
      if (!requested) {
        const {rank,match}=score(fields,text);
        if (rank) results.push({place,rank,match});
      }
      if (!numbers.length||!place.rooms?.length) continue;
      for (const {number,penalty,scores,minimum} of numbers) {
        const {rank,match}=scores[i];
        if (rank<minimum) continue;
        for (const room of place.rooms) {
          if (offline&&!room.offline||active&&room.offline||!room.number.startsWith(number)) continue;
          const exact=number===room.number;
          results.push({
            place:roomDestination(place,room.number),match,
            rank:rank+(exact?155:30)-penalty,
          });
        }
      }
    }
    results.sort((a,b)=>b.rank-a.rank);
    const seen=new Set();
    return results.filter(({place})=>{
      if (seen.has(place.id)) return false;
      seen.add(place.id);
      return true;
    });
  }
}

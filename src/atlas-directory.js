import {
  Search, Gamepad2, X, ChevronRight, ChevronDown, MapPin, Map as MapIcon, Eye,
  GraduationCap, Palette, Users, Hospital, Utensils, ShoppingBag, Store,
  IceCreamBowl, Pizza, Sandwich, ShoppingBasket, Croissant, CupSoda,
  Soup, CakeSlice, Milk, Beer, ChefHat, Coffee, Check, ArrowUpRight,
  Dumbbell, createElement,
} from 'lucide';
import {
  DirectoryIndex, TEACHING, hilldale, green, nick, bakke, destinationGroup, resolveDestination, roomDestination,
} from './destinations.js';

import { squareStop } from './capitol-square.js';
import { campusGames, gamesAt } from './activities.js';

export const directoryIcons={
  Gamepad2, Dumbbell,
  GraduationCap, Palette, Users, Hospital, Utensils, ShoppingBag, Store,
  IceCreamBowl, Pizza, Sandwich, ShoppingBasket, Croissant, CupSoda, Soup,
  CakeSlice, Milk, Beer, ChefHat, Coffee, MapPin,
};

const svg=(node,size=16)=>createElement(node,{
  width:size,height:size,'stroke-width':1.9,'aria-hidden':'true',
});
const icon=(node,size)=>svg(node,size).outerHTML;
const count=(n,noun)=>n+' '+noun+(n===1?'':'s');
const roomCount=p=>count(p.rooms.length,'room');
const offline=p=>p.rooms.filter(row=>row.offline).length;
const terms='Fall 2026';
const preference='mendota.mapLabels';
const classroomBuildings=TEACHING.filter(p=>p.rooms.length);
const rooms=classroomBuildings.reduce((n,p)=>n+p.rooms.length,0);

export function searchControls() {
  return `
    <div class="atlas-directory">
      <div role="search" class="atlas-input">
        ${icon(Search,18)}
        <input type="search" aria-label="Find a building, room, game or place" aria-controls="atlas-results"
          placeholder="Building, game or room" title="Try Bowling, Chemistry or Van Hise 104" maxlength="120" enterkeyhint="search"
          spellcheck="false" autocomplete="off" autocapitalize="off">
        <kbd aria-hidden="true">/</kbd>
        <button type="button" data-action="clear-search" hidden aria-label="Clear search">${icon(X)}</button>
      </div>
      <div class="atlas-tabs" role="group" aria-label="Browse destinations">
        <button type="button" data-action="group-places" aria-pressed="true">${icon(MapPin,15)}Places</button>
        <button type="button" data-action="group-academic" aria-pressed="false">${icon(GraduationCap,17)}Buildings</button>
        <button type="button" data-action="group-games" aria-pressed="false">${icon(Gamepad2,16)}Games</button>
        <button type="button" data-action="group-food" aria-pressed="false" hidden>${icon(Utensils,15)}Food</button>
      </div>
      <div class="atlas-summary" hidden>
        <span role="status" aria-atomic="true"></span>
        <button type="button" data-action="classrooms" aria-pressed="false"
          title="Show only buildings with general assignment classrooms">${icon(Check,13)}Classrooms</button>
      </div>
    </div>`;
}

export function directoryFooter() {
  return `
    <div id="atlas-results" class="atlas-list atlas-results" hidden></div>
    <div class="atlas-label-options" role="group" aria-label="Show building and shop labels">
      <button type="button" role="switch" data-action="map-labels" aria-checked="true">
        ${icon(MapIcon)} Map labels<i></i>
      </button>
      <button type="button" role="switch" data-action="scene-labels" aria-checked="false"
        title="Show nearby building names as you explore">
        ${icon(Eye,17)} In scene<i></i>
      </button>
    </div>`;
}

export function roomControls() {
  return `
    <div class="atlas-rooms" hidden>
      <label>${icon(GraduationCap,18)}
        <em class="atlas-room-current" aria-hidden="true"></em>
        <select aria-label="Fall 2026 general assignment rooms" aria-describedby="atlas-room-status"></select>
        ${icon(ChevronDown)}
      </label>
      <span id="atlas-room-status" aria-live="polite" aria-atomic="true"></span>
    </div>
    <button type="button" class="atlas-store-action" data-action="extra" hidden>
      <span></span> ${icon(ArrowUpRight)}
    </button>`;
}

function node(type,cls,text) {
  const el=document.createElement(type);
  if (cls) el.className=cls;
  if (text) el.textContent=text;
  return el;
}

export class AtlasDirectory {
  constructor(atlas,extras,icons) {
    this.atlas=atlas;
    this.icons=icons;
    this.group='places';
    this.classrooms=false;
    const find=selector=>atlas.el.querySelector(selector);
    this.input=find('.atlas-input input');
    this.shortcut=find('.atlas-input kbd');
    this.tabs=find('.atlas-tabs');
    this.stat=find('.atlas-stat');
    this.track=find('.atlas-track');
    this.summary=find('.atlas-summary');
    this.results=find('.atlas-results');
    this.list=find('.atlas-list');
    this.roomBar=find('.atlas-rooms');
    this.select=this.roomBar.querySelector('select');
    this.input.addEventListener('input',()=>this.show());
    // Some phone keyboards change only the visual viewport. Keep the result
    // list scrollable above them without resizing the background map.
    window.visualViewport?.addEventListener('resize',()=>{
      const height=Math.round(window.visualViewport.height);
      atlas.el.style.setProperty('--keyboard-height',height+'px');
    });
    this.select.addEventListener('change',()=>{
      const selected=atlas.selected;
      const door=roomDestination(selected.building||selected,this.select.value);
      if (!door) return;
      atlas.choose(door);
      this.select.focus({preventScroll:true});
    });
    this.mapLabels=true;
    this.sceneLabels=false;
    this.load();
    this.switches();
    this.setDestinations(extras);
  }

  setDestinations(items) {
    this.index=new DirectoryIndex(items);
    const extras=this.index.extras;
    this.atlas.action('group-food').hidden=!extras.length;
    if (!extras.length&&this.group==='food') this.group='places';
    this.atlas.action('group-games').hidden=!this.atlas.onGame;
    this.sites=[hilldale,...TEACHING,green,nick,bakke,squareStop,...extras];
    this.show();
  }

  get query() { return this.input.value.trim(); }
  get fitSites() {
    if (!this.rows.length) return;
    return [...new Set(this.rows.map(({place})=>place.building||place))];
  }
  resolve(id) { return resolveDestination(id,this.index.extras); }

  open(selected) {
    if (selected) {
      this.group=destinationGroup(selected);
      this.input.value='';
      if (!selected.code) this.classrooms=false;
    }
    this.show();
  }

  // Both switches share one save, and another tab may have changed it since.
  // The one just clicked goes by what this tab shows. Without a new save,
  // as when this browser cannot save, both stay as they are.
  load(clicked) {
    try {
      const save=localStorage.getItem(preference);
      if (save===this.save) return;
      const prefs=JSON.parse(save);
      if (clicked!=='map-labels'&&typeof prefs?.map==='boolean') this.mapLabels=prefs.map;
      if (clicked!=='scene-labels'&&typeof prefs?.scene==='boolean') this.sceneLabels=prefs.scene;
      this.save=save;
    } catch { /* Storage may be disabled. */ }
  }

  switches() {
    const a=this.atlas;
    a.action('map-labels').setAttribute('aria-checked',String(this.mapLabels));
    a.action('scene-labels').setAttribute('aria-checked',String(this.sceneLabels));
  }

  status() {
    const a=this.atlas;
    const selected=a.selected;
    const id=(selected?.building||selected)?.id;
    for (const b of this.results.querySelectorAll('[data-destination]')) {
      const on=[selected?.id,id].includes(b.dataset.destination)&&
        (!b.dataset.game||a.gameChoice===b.dataset.game);
      b.classList.toggle('atlas-active',on);
      b.setAttribute('aria-pressed',String(on));
    }
  }

  show() {
    const {query,group,atlas}=this;
    atlas.layer?.hoverOver(null);
    const landmarks=!query&&group==='places';
    this.list.hidden=this.stat.hidden=this.track.hidden=!landmarks;
    this.results.hidden=this.summary.hidden=landmarks;
    this.tabs.hidden=!!query;
    this.shortcut.hidden=!!this.input.value;
    atlas.action('clear-search').hidden=!this.input.value;
    atlas.action('classrooms').hidden=!!query||group!=='academic';
    atlas.action('classrooms').setAttribute('aria-pressed',String(this.classrooms));
    for (const tab of this.tabs.children) {
      tab.setAttribute('aria-pressed',String(tab===atlas.action('group-'+group)));
    }
    this.page=0;
    this.results.replaceChildren();
    this.results.scrollTop=0;
    this.matches=null;
    this.rows=[];
    if (!landmarks) {
      let status;
      if (query) {
        this.rows=this.index.search(query);
        status=count(this.rows.length,'result');
        this.matches=new Set(this.rows.map(({place})=>(place.building||place).id));
      } else if (group==='games') {
        this.rows=campusGames.map(game=>({place:this.resolve(game.start),game})).filter(r=>r.place);
        this.matches=new Set(this.rows.map(r=>r.place.id));
        status=count(this.rows.length,'game')+' · Choose a location';
      } else if (group==='academic') {
        const buildings=this.classrooms?classroomBuildings:TEACHING;
        this.rows=buildings.map(place=>({place}));
        status=this.classrooms ? rooms+' rooms · '+terms : count(buildings.length,'building');
        this.matches=new Set(buildings.map(p=>p.id));
      } else {
        this.rows=this.index.extras.map(place=>({place}));
        this.matches=new Set(this.index.extras.map(p=>p.id));
        status=count(this.rows.length,'stop')+' · Food & shops';
      }
      this.summary.firstElementChild.textContent=status;
      this.appendPage();
    }
    const fit=atlas.action('fit');
    fit.title=!this.rows.length?'Show all landmarks':query?'Fit search results':
      group==='games'?'Show all games':group==='academic'?'Show all listed buildings':'Show all food and shops';
    fit.setAttribute('aria-label',fit.title);
    this.status();
    atlas.request();
  }

  appendPage() {
    const {results,rows}=this;
    if (!rows.length) {
      const text=node('div','atlas-empty');
      const options=this.index.alternatives(this.query);
      text.append(node('strong','',options.length?'No listed room matches':'No matching stop'),
        node('p','','Room search covers the Fall 2026 general assignment list.'),
        node('p','',options[0]?.place.room?'Check the letter before the room number.':
          options.length?'You can still visit a building.':'Try a building, an address or a room such as Van Hise 104.'));
      results.append(text,...options.map(row=>this.result(row)));
      return;
    }
    // Keep large searches (e.g. all 361 rooms) responsive on phones.
    const limit=this.query ? 36 : rows.length;
    const offset=this.page++*limit;
    const fragment=document.createDocumentFragment();
    this.atlas.action('more')?.remove();
    for (const row of rows.slice(offset,offset+limit)) fragment.append(this.result(row));
    if (offset+limit<rows.length) {
      const more=node('button','atlas-more','Show more results');
      more.type='button';
      more.dataset.action='more';
      fragment.append(more);
    }
    results.append(fragment);
    if (offset) {
      this.status();
      results.children[offset]?.focus();
    }
  }

  result({place:p,match,game}) {
    const group=destinationGroup(p);
    const b=node('button','atlas-entry atlas-result '+(game?'games':group));
    b.type='button';
    b.dataset.destination=p.id;
    const emblem=node('span','atlas-emblem');
    emblem.append(svg(game?Gamepad2:Object.hasOwn(this.icons,p.icon)?this.icons[p.icon]:MapPin,17));
    const copy=node('span','atlas-result-copy');
    const title=node('strong','',p.shortName||p.name);
    let sub,tag;
    if (game) {
      b.dataset.game=game.id;
      title.textContent=game.name;
      sub=p.shortName||p.name;
    } else if (p.room) {
      // A long building name may truncate. Keep the room number legible.
      title.className='atlas-room-title';
      title.replaceChildren(node('span','',p.shortName),node('b','',' · '+p.room.number));
      sub=p.room.capacity+' seats · '+terms;
      if (p.room.offline) tag='Offline';
    } else if (group==='academic') {
      const address=p.address===p.shortName?p.departments[0]||p.type:p.address;
      sub=match||(p.rooms.length?roomCount(p)+' · '+p.address:address);
      if (p.rooms.length&&offline(p)===p.rooms.length) {
        tag=p.rooms.length+' offline';
        sub=roomCount(p)+' · '+terms;
      }
    } else if (group==='places') {
      sub=match||(p.district?'Shopping district':'Landmark');
    } else if (group==='games') {
      sub=match||p.area;
    } else {
      sub=match||p.address||(p.category==='shop'?'Shop':'Food & drink');
    }
    copy.append(title,node('small','',sub));
    b.append(emblem,copy);
    if (tag) b.append(node('span','atlas-offline',tag));
    else b.append(svg(ChevronRight,15));
    b.title=[game?.name||p.name,sub,tag].filter(Boolean).join(' · ');
    return b;
  }

  // Include the term every time the Registrar's service status appears.
  detail(place) {
    const {atlas,roomBar,select}=this;
    const base=place.building||place;
    const room=place.room;
    const box=atlas.card.querySelector('.atlas-games');
    const choices=atlas.onGame?gamesAt(place.id):[];
    // Two races share the Terrace. Put the requested one first.
    const chosen=choices.findIndex(game=>game.id===atlas.gameChoice);
    if (chosen>0) choices.unshift(...choices.splice(chosen,1));
    box.hidden=!choices.length;
    box.replaceChildren(...choices.map(game=>{
      const b=node('button','');
      b.type='button';
      b.dataset.play=game.id;
      b.append(svg(Gamepad2,18),node('span','',game.name));
      b.title=game.hint;
      b.setAttribute('aria-label','Start '+game.name+' · '+game.hint);
      return b;
    }));
    const action=atlas.action('extra');
    action.hidden=!place.action?.label||typeof place.action.run!=='function';
    if (!action.hidden) action.querySelector('span').textContent=place.action.label;
    roomBar.hidden=!base.rooms?.length;
    if (roomBar.hidden) return;
    if (this.lastId!==base.id) {
      select.replaceChildren(new Option(roomCount(base)+' · Show list',''));
      for (const r of base.rooms) {
        select.append(new Option('Room '+r.number+' · '+r.capacity+' seats'+(r.offline?' · Offline':''),r.number));
      }
      this.lastId=base.id;
    }
    select.value=room?.number||'';
    // Keep the native picker and its full room status for assistive tech.
    // The adjacent badge already shows that status in the collapsed view.
    roomBar.querySelector('em').textContent=room
      ? 'Room '+room.number+' · '+room.capacity+' seats' : select.options[0].text;
    const countOff=offline(base);
    const alert=room ? room.offline?'Offline':'' : countOff?countOff+' offline':'';
    roomBar.classList.toggle('atlas-alert',!!alert);
    const label=roomBar.querySelector('span');
    label.textContent=terms;
    if (alert) label.prepend(node('strong','',alert));
    else if (room) label.prepend(node('b','','In service'));
  }

  act(key) {
    const a=this.atlas;
    if (key.startsWith('group-')) {
      this.group=key.slice(6);
      this.input.value='';
      this.show();
    } else if (key==='clear-search') {
      this.input.value='';
      this.show();
      this.input.focus();
    } else if (key==='classrooms') {
      this.classrooms=!this.classrooms;
      this.show();
    } else if (key==='more') {
      this.appendPage();
    } else if (key==='extra') {
      a.selected?.action?.run(a.selected);
    } else if (key==='map-labels'||key==='scene-labels') {
      this.load(key);
      if (key==='map-labels') this.mapLabels=!this.mapLabels;
      else this.sceneLabels=!this.sceneLabels;
      this.switches();
      try {
        const save=JSON.stringify({map:this.mapLabels,scene:this.sceneLabels});
        localStorage.setItem(preference,save);
        this.save=save;
      } catch { /* In-memory preferences still work. */ }
      a.request();
    }
  }

  keyboard(e) {
    const a=this.atlas,input=e.target===this.input;
    if (e.key==='Tab') return false;
    if (e.isComposing||e.ctrlKey||e.altKey||e.metaKey) {
      if (input||e.target===this.select) e.stopPropagation();
      return true; // Leave browser shortcuts to the browser.
    }
    const results=e.target.closest('.atlas-results');
    const focusSearch=()=>{
      if (a.action('list').offsetWidth) a.list(true);
      this.input.focus();
      this.input.select();
    };
    if (e.key==='/'&&!input) focusSearch();
    else if (e.key==='Escape'&&(input||results)&&this.query) this.act('clear-search');
    else if (e.key==='Escape'&&a.el.classList.contains('atlas-list-open')) a.act('hide-list');
    else if (e.key==='Escape'&&input) a.map.focus();
    else if (input&&e.key==='Enter') {
      if (this.query&&this.rows.length) a.choose(this.rows[0].place);
    } else if (input&&e.key==='ArrowDown') {
      (this.list.hidden?this.results:this.list).querySelector('button')?.focus();
    } else if (e.target.closest('.atlas-list')&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)) {
      const b=e.target.closest('button');
      const next=e.key==='Home'?b.parentElement.firstElementChild:e.key==='End'?b.parentElement.lastElementChild:
        e.key==='ArrowDown'?b.nextElementSibling:b.previousElementSibling||this.input;
      next?.focus();
    } else {
      // Let native text editing and select navigation handle letter keys.
      // In particular, "m" must never be interpreted as the map shortcut.
      if (input||e.target===this.select&&e.key!=='Escape') e.stopPropagation();
      return false;
    }
    e.stopPropagation();
    e.preventDefault();
    return true;
  }
}

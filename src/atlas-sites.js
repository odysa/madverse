import { createElement, MapPin } from 'lucide';
import { clamp, dist, inPolygon } from './geo.js';
import { destinationGroup, TEACHING } from './destinations.js';

const academicByFootprint=new Map(TEACHING.map(p=>[p.osm,p]));
const landmarks=new Set([343,443,457]); // Red Gym, observatory and Science Hall
const featured=new Set([348,352,363,366,378,394,405,417,431,471,481,482,490,648,650,729,740]);
const group=destinationGroup;
const parent=p=>p?.building||p;
const ink=color=>typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color)?color:'#465c91';

// These markers have no effect on the route graph or the landmark count.
// Static labels, dynamic pins and map controls share one collision list.
export class SiteLayer {
  constructor(atlas,icons) {
    this.atlas=atlas;
    this.icons=icons;
    this.container=atlas.el.querySelector('.atlas-pins');
    this.nodes=new Map();
    this.widths=new Map();
    this.shown=new Set();
    this.peers=new Map();
  }

  update() {
    for (const b of this.nodes.values()) b.remove();
    this.nodes.clear();
    this.widths.clear();
    this.hoverOver(null);
    this.byWeight=this.atlas.directory.sites.map((place,i)=>{
      // Interleave names instead of filling one side of the map first.
      const weight=place.category!=='academic'?5:featured.has(place.mapId)?4:place.code?3:1;
      return {place,weight:weight+(i*.618)%1};
    }).sort((a,b)=>b.weight-a.weight).map(row=>row.place);
  }

  hoverOver(place) {
    if (place===this.hover) return;
    this.hover=place;
    this.atlas.map.style.cursor=place?'pointer':'';
    this.atlas.map.title=place?.name||'';
  }

  setPeers(items) {
    const peers=new Map();
    for (const item of items) {
      if (item?.id==null||!Number.isFinite(item.x)||!Number.isFinite(item.z)) continue;
      const id=String(item.id);
      peers.set(id,item);
    }
    for (const id of this.peers.keys()) {
      if (peers.has(id)) continue;
      const key='peer:'+id;
      this.nodes.get(key)?.remove();
      this.nodes.delete(key);
    }
    this.peers=peers;
  }

  get focus() {
    const {selected,state}=this.atlas;
    const site=selected||state.target;
    return site&&(site.district||destinationGroup(site)!=='places')?site:null;
  }

  // Hit-testing the actual roof also serves sites whose names were suppressed.
  hit(x,y) {
    const {directory,world,view,w,h}=this.atlas;
    const k=view.k;
    if (!directory.mapLabels||k<.3) return;
    const u=view.x+(x-w*.5)/k,v=view.z+(y-h*.5)/k;
    for (const b of world.buildingsGrid.get(u,v)) {
      const p=academicByFootprint.get(b[0]);
      if (p&&(!directory.matches||directory.matches.has(p.id))&&inPolygon(b[6],u,v)) return p;
    }
  }

  highlight(ctx,pos,k) {
    const hover=this.hover,focus=parent(this.focus);
    for (const p of [focus,hover]) {
      if (!p?.osm) continue;
      const b=this.atlas.world.buildingsGrid.get(p.labelX,p.labelZ).find(o=>o[0]===p.osm);
      if (!b) continue;
      const active=p===focus;
      ctx.save();
      ctx.beginPath();
      for (const ring of b[6]) {
        for (let i=0;i<ring.length;i+=2) {
          const x=pos.x+ring[i]*k,y=pos.y+ring[i+1]*k;
          if (!i) ctx.moveTo(x,y);
          else ctx.lineTo(x,y);
        }
        ctx.closePath();
      }
      ctx.fillStyle=active?'#c828393a':'#31727e27';
      ctx.fill('evenodd');
      ctx.strokeStyle=active?'#9d1d34':'#33636d';
      ctx.lineWidth=active?2.2:1.5;
      ctx.lineJoin='round';
      ctx.stroke();
      ctx.restore();
      if (hover===focus) break;
    }
  }

  button(key,place,active=false) {
    let b=this.nodes.get(key);
    if (!b) {
      b=document.createElement('button');
      b.type='button';
      b.className='atlas-site';
      b.tabIndex=-1;
      const symbol=document.createElement('i'),label=document.createElement('span');
      b.append(symbol,label);
      if (place) {
        b.classList.add(group(place));
        b.dataset.destination=place.id;
        b.title=place.name;
        b.setAttribute('aria-label',place.name+(place.code?' · '+place.code:''));
        const shape=Object.hasOwn(this.icons,place.icon)?this.icons[place.icon]:MapPin;
        symbol.append(createElement(shape,{'stroke-width':2,'aria-hidden':'true'}));
        label.textContent=place.room?place.name:place.shortName||place.name;
      } else {
        b.classList.add('peer');
        b.dataset.peer=key.slice(5);
        b.disabled=!this.atlas.onPeer;
        if (!b.disabled) b.tabIndex=0;
      }
      this.nodes.set(key,b);
      this.container.append(b);
    }
    this.shown.add(key);
    b.classList.toggle('active',active);
    b.hidden=false;
    return b;
  }

  // The icon stays fixed on the map. Only its caption may move or disappear.
  position(b,x,y,width,size,available,occupied) {
    const r=size/2,t=width/2,g=r+5;
    const options=[[g,-9],[-g-width,-9],[-t,g],[-t,-g-18]];
    const label=b.lastChild;
    const offset=width&&options.find(([u,v])=>available(x+u-2,y+v-2,x+u+width+2,y+v+20));
    b.style.transform=`translate(${Math.round(x)}px,${Math.round(y)}px)`;
    b.style.setProperty('--pin-size',size+'px');
    label.hidden=!offset;
    if (offset) {
      const [u,v]=offset;
      label.style.transform=`translate(${Math.round(u)}px,${Math.round(v)}px)`;
      occupied.push([x+u-4,y+v-5,x+u+width+4,y+v+23]);
    }
    occupied.push([x-r-4,y-r-4,x+r+4,y+r+4]);
    return !!offset;
  }

  // Prioritise the actual outdoor entrance and nearby players over text.
  begin(ctx,pos,k,points,available,occupied,mobile) {
    this.shown.clear();
    const {w,h}=this.atlas;
    const p=this.focus;
    ctx.save();
    ctx.font='700 12px "DM Sans Variable",sans-serif';
    // Nearby friends can share a spawn. Keep every pin selectable and
    // draw a short leader from the exact location when two icons overlap.
    const anchor=(place,tint,friend=false)=>{
      const X=pos.x+place.x*k,Y=pos.y+place.z*k;
      const edge=place.team||place.campus;
      if (!edge&&(X<0||Y<0||X>w||Y>h)) return;
      let x=X,y=Y;
      if(edge){
        const k=Math.max(1,Math.abs(X-w/2)/(w/2-26),Math.abs(Y-h/2)/(h/2-26));
        x=w/2+(X-w/2)/k;y=h/2+(Y-h/2)/k
      }
      const originX=x,originY=y,pad=friend?12:19;
      const fits=()=>available(x-pad,y-pad,x+pad,y+pad);
      for (let i=0;i<(friend?32:70)&&!fits();i++) {
        const t=2.4*i-.94,r=(friend?36:43)+Math.floor(i/10)*15;
        x=clamp(originX+Math.cos(t)*r,24,w-24);
        y=clamp(originY+Math.sin(t)*r,24,h-24);
      }
      if (friend&&!fits()&&!edge) return;
      if (dist(X,Y,x,y)>2&&X>=0&&X<=w&&Y>=0&&Y<=h) {
        ctx.beginPath();ctx.moveTo(X,Y);ctx.lineTo(x,y);
        ctx.lineWidth=3;ctx.strokeStyle='#fffbee';ctx.stroke();
        ctx.lineWidth=1.5;ctx.strokeStyle=tint;ctx.stroke();
        ctx.beginPath();ctx.arc(X,Y,friend?2:3,0,Math.PI*2);
        ctx.fillStyle=tint;ctx.fill();
      }
      points.push([x,y]);
      return {x,y};
    };
    const spot=p&&anchor(p,'#b51f31');
    if (spot) {
      const b=this.button(p.id,p,true);
      b.classList.remove('compact','away');
      const width=ctx.measureText(b.lastChild.textContent).width+5;
      this.position(b,spot.x,spot.y,width,mobile?28:34,available,occupied);
    }
    for (const [id,peer] of this.peers) {
      const spot=anchor(peer,ink(peer.color),true);
      if (!spot) continue;
      const b=this.button('peer:'+id,null);
      b.classList.toggle('teammate',!!peer.team);
      b.classList.toggle('position-only',!Number.isFinite(peer.yaw));
      const label=Array.from(String(peer.name||'').trim()).slice(0,24).join('')||'Guest';
      const name=peer.team?'Team · '+label:label;
      if (name!==b.title) {
        b.title=b.lastChild.textContent=name;
        b.setAttribute('aria-label',name);
      }
      b.style.setProperty('--peer-tint',ink(peer.color));
      b.firstChild.style.transform='rotate('+(Number.isFinite(peer.yaw)?peer.yaw:0)+'deg)';
      this.position(b,spot.x,spot.y,ctx.measureText(name).width+7,17,available,occupied);
    }
    // In Games, keep the two non-landmark sites visible even at the
    // lakefront cluster. Normal visits keep the existing label budget.
    const d=this.atlas.directory;
    if (d.group==='games'&&!d.query&&d.mapLabels) {
      for (const {place} of d.rows) {
        if (!place.category||this.shown.has(place.id)) continue;
        const pos=anchor(place,'#953737');
        if (!pos) continue;
        const b=this.button(place.id,place);
        this.position(b,pos.x,pos.y,ctx.measureText(place.name).width+5,mobile?25:29,available,occupied);
      }
    }
    ctx.restore();
  }

  render(ctx,pos,k,available,occupied,mobile) {
    const {directory:d,w,h}=this.atlas;
    const focus=parent(this.focus);
    if (d.mapLabels) {
      const query=!!d.query||d.group==='games'||d.group==='academic'&&d.classrooms;
      const many=k>1.35;
      const size=mobile?11:11.7;
      ctx.save();
      ctx.font=`700 ${size}px "DM Sans Variable",sans-serif`;
      const candidates=this.hover?[this.hover,...this.byWeight]:this.byWeight;
      const centers=[];
      // Once individual roofs have separated, keep a caption on one building
      // from covering the marker on its neighbor (e.g. Hiram Smith Annex).
      const reserved=[];
      if (k>1.95) for (const p of this.byWeight) {
        if (d.matches&&!d.matches.has(p.id)) continue;
        const x=pos.x+(p.labelX??p.x)*k,y=pos.y+(p.labelZ??p.z)*k;
        if (x>=0&&x<w&&y>=0&&y<h) reserved.push({p,x,y});
      }
      for (const p of candidates) {
        const hover=this.hover===p;
        if (this.shown.has(p.id)||focus===p) continue;
        const academic=group(p)==='academic';
        const browse=d.group===group(p);
        const priority=hover||query||browse;
        if (!hover) {
          if (d.matches&&!d.matches.has(p.id)) continue;
          if (!priority&&!p.district&&k<(academic?(mobile?.36:.505):.37)) continue;
          if (academic&&!priority&&(landmarks.has(p.mapId)||!p.code&&k<1.01&&!featured.has(p.mapId))) continue;
          if (academic&&k<.94&&!priority&&!featured.has(p.mapId)) continue;
        }
        let x=pos.x+(p.labelX??p.x)*k,y=pos.y+(p.labelZ??p.z)*k;
        // On the campus overview a district waits at the edge it lies beyond.
        const away=!!p.district&&k<.53&&(x<24||x>w-24||y<24||y>h-24);
        if (away) { x=clamp(x,24,w-24); y=clamp(y,24,h-24); }
        if (x<4||x>w-4||y<4||y>h-4) continue;
        const tight=priority||many;
        const space=many||query?32:browse?(k>.84?48:68):k>1?68:103;
        if (!hover&&centers.some(t=>dist(x,y,t.x,t.y)<space)) continue;
        const span=academic?(tight?18:15):(priority||many?24:20);
        const r=span/2+4;
        if (!available(x-r,y-r,x+r,y+r)) continue;
        const key=p.id+'/'+size;
        if (!this.widths.has(key)) this.widths.set(key,ctx.measureText(p.shortName||p.name).width+3);
        const b=this.button(p.id,p);
        const free=reserved.length?(a,b,c,d)=>available(a,b,c,d)&&!reserved.some(t=>
          t.p!==p&&t.x>a-16&&t.x<c+16&&t.y>b-16&&t.y<d+16):available;
        const label=this.position(b,x,y,this.widths.get(key)+(away?13:0),span,free,occupied);
        b.classList.toggle('compact',!label&&academic);
        b.classList.toggle('away',away);
        centers.push({x,y});
      }
      ctx.restore();
    }
    for (const [key,b] of this.nodes) if (!this.shown.has(key)) b.hidden=true;
  }
}

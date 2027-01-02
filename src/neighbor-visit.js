// Public rooms around Library Mall. Local -v points in from each street door.
// See docs/union-neighbors.md for the limits of the reference material.
import stone from './reading-stone.json' with {type:'json'};
import {openVenue} from './venue-visit.js';
import {rect} from './venue-plan.js';
import {drawGear,gearSeats,gearSolids} from './venue-gear.js';

const walnut=0x69432c,brass=0xc49b56,ivory=0xf2e7d2,charcoal=0x323437,cardinal=0x9d2534;
const spines=[0x803c33,0x344e49,0x333f58,0xa78145,0x624754,0x53616c];
export function neighborModel(site){
  const {name,slug,area,width,depth:D,h,origin,angle,floor}=site,R=width/2;
  const library=slug==='memorial-library',historic=slug==='historical',science=slug==='science-hall';
  const poly=rect(-R,-D,R,0),zone='hall',furniture=[],solids=[],columns=[],stairs=[],lamps=[],rails=[];
  const levels=[{name:'1',title:name,y:0,h}],floors=[{zone,poly,area,level:0,ceiling:{h},
    finish:historic?'wood':science?'tile':slug==='pyle'||slug==='radio-hall'?'carpet':'terrazzo'}];
  const open=[{span:2,kind:'door',at:R,w:2.6,y1:2.65}];
  for(const span of [1,3]){
    const n=Math.floor(D/3.6);
    for(let i=0;i<n;i++)open.push({span,at:(i+.5)*D/n,w:D/n*.69,y0:historic?1:.65,
      y1:h-.58,kind:'glass',bars:historic?[3.6,6.7]:[2.54],mull:1.12})
  }
  const walls=[{zone,path:poly,closed:true,h,paint:historic?ivory:0xe9e5de,front:false,open}];
  const details=[];
  const piece=(paint,x,y,z,w,height,d,style)=>details.push(b=>b.box(paint,x,y,z,w,height,d,style));
  const block=(paint,u,v,w,d,height,style)=>{
    solids.push({u,v,w,d,h:height});piece(paint,u,height/2,v,w,height,d,style)
  };
  const label=(x,y,z,w,text,sub,bg='#792634')=>details.push(b=>b.sign(x,y,z,w,.6,180,{text,sub,bg,fg:'#fff7ea',px:135}));
  const gear=(type,u,v,yaw=0,paint=walnut,more={})=>furniture.push({zone,level:0,type,u,v,yaw,paint,...more});
  const cafe=(u,v,paint=walnut)=>gear('cafe',u,v,0,paint,{chairs:4});
  const column=(u,v,r)=>columns.push({zone,u,v,r,h,paint:ivory});
  const grid=historic?4:3.7;
  for(let u=-R+grid/2;u<R-.85;u+=grid)for(let v=-D+2;v<-.8;v+=grid)
    lamps.push({zone,u,v,y:h-.08,w:historic?.48:.46,d:historic?.48:1.22});
  if(!science)label(0,Math.min(3.1,h-.5),-D+.14,Math.min(6,width*.62),name,area);
  const desk=(x,z,w)=>{
    block(walnut,x,z,w,.9,1.01,{mat:'slats'});
    piece(ivory,x,1.045,z,w+.06,.08,.98);
    piece(charcoal,x,1.35,z,.06,.54,.06);
    piece(charcoal,x,1.5,z,.68,.4,.065)
  };
  function shelf(x,z){
    block(walnut,x,z,2.6,.5,2.12);
    for(let i=0;i<5;i++){
      piece(0x966749,x,.17+i*.4,z+.1,2.6,.04,.46);
      for(let j=0;j<18;j++){
        const k=(i*11+j*7+Math.floor(Math.abs(z)))%13,height=.25+.007*k;
        piece(spines[(j+i+k)%6],x-1.16+j*.135,.19+i*.4+height/2,z+.252,.124,height,.12)
      }
    }
  }
  if(library){
    walls.push({path:[[-R,-9],[R,-9]],zone,open:[{at:R,w:4,y1:3}],finish:'wood'});
    label(0,3.5,-8.87,4,'Reading Room 112','North Stacks   •   Study spaces');
    desk(6,-5,6);
    for(const x of [-9,-6])for(const z of [-3,-7])gear('sofa',x,z,z===-3?0:180,0x88583f);
    for(const x of [-9,-5,5,9]){
      shelf(x,-26);shelf(x,-21);
      for(const z of [-13,-17])cafe(x,z)
    }
    for(const x of [-10,10])gear('plant',x,-9.8)
  }else if(historic){
    // Use the same Blender profiles for every column and light.
    const turned=(index,x,z,tint)=>details.push(b=>{
      const [v,idx]=stone[index],p=b.part('paint'),color=b.rgb(tint);
      const point=i=>[x+v[3*i]/1000,v[3*i+1]/1000,z+v[3*i+2]/1000];
      for(let i=0;i<idx.length;i+=4){
        const a=point(idx[i]),c=point(idx[i+1]),d=point(idx[i+3]);
        const u=c.map((t,j)=>t-a[j]),w=d.map((t,j)=>t-a[j]);
        const n=u.map((_,j)=>u[(j+1)%3]*w[(j+2)%3]-u[(j+2)%3]*w[(j+1)%3]);
        const length=Math.hypot(...n),normal=n.map(t=>t/length);
        const k=b.vertex(p,a,normal,0,0,color);
        for(let j=1;j<4;j++)b.vertex(p,point(idx[i+j]),normal,0,0,color);
        p.idx.push(k,k+1,k+2,k,k+2,k+3)
      }
    });
    for(let i=-2;i<=2;i++){
      piece(0x84613c,i*4,h-.2,-D/2,.39,.4,D);
      piece(brass,i*4,h-.42,-D/2,.52,.08,D);
      for(let z=-2;z>-D;z-=4){
        piece(0xba9359,i*4,h-.05,z,3.49,.08,3.49);
        piece(0xe8cc92,i*4,h-.12,z,3.15,.08,3.15)
      }
    }
    for(let z=-2;z>-D;z-=4){
      piece(0x805a35,0,h-.2,z,width,.4,.37);
      piece(brass,0,h-.43,z,width,.09,.48);
      for(const x of [-7,7]){
        solids.push({u:x,v:z,r:.55,h});
        turned(0,x,z,ivory);
        for(const [y,w,t] of [[.26,1.24,.52],[8.53,1.35,.15],[8.74,1.49,.28]])
          piece(ivory,x,y,z,w,t,w)
      }
    }
    for(const x of [-7,7])piece(ivory,x,9.08,-16,1.5,.57,32);
    for(const x of [-4,4])for(let z=-5;z>-D+3;z-=4.6){
      solids.push({u:x,v:z,w:4,d:.98,h:.78});
      piece(walnut,x,.735,z,4,.09,.98);
      for(const k of [-1,1]){
        gear('seat',x,z+k*.86,k===1?0:180,walnut,{w:3.5});
        for(const side of [-1,1])piece(walnut,x+k*1.82,.35,z+side*.35,.1,.7,.1);
        piece(brass,x+k,.99,z,.04,.42,.04);
        turned(1,x+k,z,0x146348);
        piece(0xf3e6cc,x+k,.79,z+.26,.34,.016,.23)
      }
    }
    for(const x of [-4,4])shelf(x,-31)
  }else if(slug==='pyle'){
    walls.push({zone,path:[[-R,-10],[R,-10]],open:[{at:R,w:3.2,y1:2.7}]});
    label(0,3.13,-9.87,3.4,'Lee Lounge','Lakeside meetings');
    desk(-4,-5,4);
    for(const x of [-5,0,5])for(const z of [-14,-19])cafe(x,z,0x813046);
    block(0x805c46,5,-9.6,4.5,.65,2.7);
    piece(0x251e1a,5,1,-9.24,2,.98,.06);
    piece(ivory,5,1.59,-9.2,2.6,.13,.35);
    gear('sofa',5,-4,0,0x8d7259);
    gear('plant',-6,-22)
  }else if(science){
    levels.push({name:'2',title:'Stair landing',y:3.1,h:2.9});
    floors.push({zone,level:1,poly:rect(-R,-D,R,-13),finish:'tile',area:'Upper landing'});
    stairs.push({zone,w:3.2,rail:'bars',top:walnut,paint:0x88827a,runs:[{a:[0,-5],b:[0,-13],y0:0,y1:3.1}]});
    for(const k of [-1,1]){
      rails.push({zone,level:1,path:[[k*1.63,-13],[k*R,-13]],kind:'bars',top:walnut});
      for(const z of [-5,-13,-19]){
        column(3.1*k,z,.53);
        for(const y of [.48,2.9,5.5])piece(0x9c775e,3.1*k,y,z,1.27,.28,1.27)
      }
      gear('seat',k*6,-7,-90*k,walnut,{w:3.2})
    }
    label(0,5.2,-D+.15,4,'Science Hall','Department of Geography')
  }else if(slug==='radio-hall'){
    walls.push({zone,path:[[-R,-6],[R,-6]],finish:'acoustic',open:[
      {kind:'glass',at:3.4,w:5.3,y0:.94,y1:2.66},{at:8,w:1.6,y1:2.5}]});
    label(-1.6,3,-5.86,1.8,'ON AIR','Radio Hall');
    desk(-1.5,-8.5,4.8);
    for(const x of [-3,-.35]){
      piece(charcoal,x,1.3,-8.5,.045,.5,.045);
      piece(charcoal,x,1.54,-8.5,.15,.2,.15);
      for(let i=0;i<10;i++)piece(i%2?cardinal:ivory,x-.4+i*.08,1.105,-8.18,.05,.04,.1)
    }
    gear('sofa',-4,-3,90,0x5c6877);gear('seat',4,-3,270)
  }else if(slug==='water-science'){
    walls.push({zone,path:[[-R,-8],[R,-8]],finish:'metal',open:[{kind:'glass',at:R,w:8,y0:.86,y1:3}]});
    label(0,3.35,-7.87,4,'Water Science','Research laboratory');
    for(const x of [-3,3]){
      block(0xb3c1c4,x,-11,3,.96,.94);
      piece(0x253943,x,.97,-11,3.12,.09,1);
      for(let i=-2;i<=2;i++)details.push(b=>b.rod(0x528896,[x+i*.5,1,-11],[x+i*.5,1.42,-11],.14,{caps:true}))
    }
    gear('seat',-4,-4,90,0x356076);gear('plant',4,-6)
  }else if(slug==='education'){
    for(const x of [-5,5])for(const z of [-5,-10,-15]){
      cafe(x,z,0xb84b3c);column(x+Math.sign(x)*2.3,z,.28)
    }
    for(let i=-14;i<=14;i++)piece(0xba874f,i*.6,h-.12,-10,.14,.25,20);
    desk(0,-17,6);
    for(const k of [-1,1])gear('plant',k*4,-17)
  }else{
    desk(0,-11,5);
    label(0,2.6,-10.4,4,'One Alumni Place','Welcome back, Badgers');
    gear('sofa',-4,-5,90,cardinal);gear('sofa',4,-5,270,cardinal);
    for(const x of [-4,4])gear('plant',x,-9);
    for(let i=-4;i<=4;i++)piece(i%2?ivory:cardinal,i,.96,-D+.17,.84,1.85,.1)
  }
  // Bearings here are relative to the entrance. Leave the lake side clear.
  const lake=['water-science','one-alumni','pyle'].includes(slug);
  const north=(360-site.entries[0].yaw)%360;
  const outlook={
    trees:Array.from({length:12},(_,i)=>[(i%2?1:-1)*(R+4+i%4*1.4),-D*(Math.floor(i/2)+.5)/6,7+i%5]),
    lamps:[[-R-3,-D*.45],[R+3,-D*.65]],
    areas:[{from:0,to:359.99,near:0,far:3,color:0xbcaf9e},
      ...(lake?[{from:north-65,to:north+65,near:16,water:true}]:[])],
    skyline:[{from:north+(lake?65:0),to:north+(lake?295:360),near:55,low:9,high:24}]
  };
  const plan={name,origin,angle,floor,levels,floors,walls,lamps,columns,rails,stairs,
    exits:[{u:0,v:-1,yaw:0}],spawn:{u:0,v:-2.5,yaw:0},solids:[...solids,...gearSolids(furniture)],
    outlook};
  function furnish(b){
    b.in(zone);for(const draw of details)draw(b);
    drawGear(b,furniture)
  }
  // Keep some study seats occupied without spawning a crowd outside the room.
  const readers=historic?[[2,3],[12,7],[34,12],[56,10],[72,14],[95,6]]:
    library?[[9,6],[15,10],[22,7],[32,14]]:[];
  const tables=slug==='pyle'||slug==='education'?[[0,2,7,13],[12,14,6,10]]:[];
  const extra=({walk})=>({readers,tables,seats:gearSeats(furniture).map(({u,v,y,yaw,type})=>({
    ...walk.pose(u,v,yaw,0,0,y),foot:floor,tableY:floor+.76,back:type==='sofa'
  }))});
  return {plan,furnish,extra}
}
export function openNeighbor(site,options){
  const {plan,furnish,extra}=neighborModel(site);
  return openVenue({plan,furnish},{...options,extra,bake:'inside/'+site.slug+'.bin'})
}

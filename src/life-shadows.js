import * as T from 'three';
import {material,common} from './light.js';
import {clamp} from './geo.js';
import {waterline,stepRun,deckLevel,lowerFlight,lowerStart,topOfStairs} from './waterfront.js';
import {back,front,span} from './street-station.js';

// Project the articulated pose into a single soft-edged silhouette on the
// path. One texture update and one draw cover the crowd, with no need to
// rebuild the sun's entire shadow map every time someone takes a step.
const width=16,rows=21;
const data=`
uniform sampler2D bodies;
varying vec4 v,silhouette;
flat varying vec4 limb[13];`;
const vertex=common+data+`
attribute float actor;
void main(){
  int i=int(actor+.5);
  for(int j=0;j<13;j++)limb[j]=texelFetch(bodies,ivec2(j,i),0);
  // The round head and the width of the shoulders project farther at
  // grazing angles. Compress a copy of their distance field along the
  // light axis. Wheel ellipses and shoe contacts stay in world meters.
  vec2 axis=normalize(sun.xz+vec2(.000001));
  mat2 squash=mat2(1.)-.553*lowSun()*outerProduct(axis,axis);
  silhouette=vec4(squash*position.xz,limb[0].zw);
  for(int j=0;j<10;j++)limb[j]=vec4(squash*limb[j].xy,squash*limb[j].zw);
  v=vec4(position.xz,visibility(position,vec3(0.,1.,0.)),actor);
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
}`;
const fragment=data+`
uniform vec3 sun;
float distanceFrom(vec2 p,vec4 edge){
  vec2 a=p-edge.xy,b=edge.zw-edge.xy;
  return length(a-b*clamp(dot(a,b)/max(.000001,dot(b,b)),0.,1.));
}
float distanceTo(vec4 edge){return distanceFrom(v.xy,edge);}
float bodyGap(vec4 edge){return distanceFrom(silhouette.xy,edge);}
float wheel(vec2 p,mat2 axes){
  // Distance from the tire's elliptical shadow, including the rim.
  float det=determinant(axes);
  float late=1.-smoothstep(.275637,.601815,sun.y);
  if(abs(det)<.008){
    // Edge-on the ellipse becomes a segment. At low light the projected
    // height of the tire is several times its physical radius.
    vec2 axis=normalize(axes[0]);
    vec2 span=vec2(length(axes[0]),dot(axis,axes[1]));
    vec2 halfLine=mix(axes[0],axis*length(span),late);
    return distanceTo(vec4(p-halfLine,p+halfLine))-.021;
  }
  mat2 toCircle=inverse(axes);
  vec2 q=toCircle*(v.xy-p);
  float r=length(q);
  float scale=min(.351,abs(det)*2.8);
  if(late>.0){
    float radial=r<.0001?scale:r/length(transpose(toCircle)*q);
    scale=mix(scale,clamp(radial,.012,1.85),late);
  }
  return abs(r-1.)*scale-.019;
}
void main(){
  vec4 info=limb[12];
  float head=bodyGap(limb[1])-.109;
  float mass=min(head,bodyGap(limb[0])-.203);
  float d=min(bodyGap(limb[2])-.086,bodyGap(limb[3])-.061);
  d=min(d,min(bodyGap(limb[4])-.086,bodyGap(limb[5])-.061));
  float arms=min(min(bodyGap(limb[6]),bodyGap(limb[7])),min(bodyGap(limb[8]),bodyGap(limb[9])));
  float shadow=1.-smoothstep(-.065,.072,min(mass,min(d,arms-.064)));
  float left=distanceTo(limb[10]),right=distanceTo(limb[11]);
  vec2 ground=vec2(left,right);
  float occlusion=.0;
  if(info.z>.5){
    vec4 hubs=texelFetch(bodies,ivec2(13,int(v.w+.5)),0);
    vec4 axes=texelFetch(bodies,ivec2(14,int(v.w+.5)),0);
    float tires=min(wheel(hubs.xy,mat2(axes)),wheel(hubs.zw,mat2(axes)/info.z));
    float frame=min(distanceTo(hubs),distanceTo(vec4(hubs.xy,silhouette.zw)))-.024;
    shadow=max(shadow,.77*(1.-smoothstep(-.026,.045,min(tires,frame))));
    float t=min(left,right);
    occlusion=.62*(1.-smoothstep(.009,.044,t))+.15*(1.-smoothstep(0.,.151,t));
  }else{
    // A raised foot loses its contact shadow before each forward swing.
    vec2 close=1.-smoothstep(vec2(.035),vec2(.091),ground);
    vec2 soft=1.-smoothstep(vec2(.048),vec2(.224),ground);
    vec2 ao=.5*close*info.xy+.183*soft*(.42+.58*info.xy);
    occlusion=max(ao.x,ao.y);
  }
  float penumbra=.086*(1.-smoothstep(.02,.35,min(left,right)));
  float alpha=.51*shadow*(.121+.879*v.z);
  alpha=1.-(1.-alpha)*(1.-occlusion)*(1.-penumbra);
  gl_FragColor=vec4(.039,.042,.059,alpha*info.w);
}`;

// The same pose texture drives shadows on the painted cafe tabletops.
// Slots 13–15 are free on seated figures because they have no bicycle.
class TableContacts{
  constructor(scene,light,texture){
    const g=this.g=new T.BufferGeometry(),idx=[];
    this.vertices=new T.BufferAttribute(new Float32Array(rows*4*3),3).setUsage(T.DynamicDrawUsage);
    this.actor=new T.BufferAttribute(new Float32Array(rows*4),1).setUsage(T.DynamicDrawUsage);
    for(let i=0;i<rows;i++){
      const a=i*4;
      idx.push(a,a+2,a+1,a,a+3,a+2)
    }
    g.setAttribute('position',this.vertices);g.setAttribute('who',this.actor);g.setIndex(idx);
    const mat=material({...light.u,bodies:{value:texture}},`attribute float who;
    varying vec3 point;
    flat varying int id;
    void main(){
      point=position;
      id=int(who+.5);
      gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
    }`,common+`
    uniform sampler2D bodies;
    varying vec3 point;
    flat varying int id;
    vec4 get(int i){return texelFetch(bodies,ivec2(i,id),0);}
    float gap(vec2 p,vec4 edge){
      vec2 a=p-edge.xy,b=edge.zw-edge.xy;
      return length(a-b*sat(dot(a,b)/max(.000001,dot(b,b))));
    }
    void main(){
      vec4 info=get(15);
      if(length(point.xz-info.zw)>.522)discard;
      vec2 ray=-sun.xz/sun.y;
      vec2 ground=point.xz+.764*ray;
      float body=1.-smoothstep(-.08,.043,min(gap(ground,get(0))-.174,gap(ground,get(1))-.111));
      float hands=1.-smoothstep(.022,.086,min(gap(point.xz,get(13)),gap(point.xz,get(14))));
      float cup=1.-smoothstep(.022,.054,gap(point.xz,vec4(info.xy,info.xy+.136*ray)));
      float amount=max(body,max(hands,cup))*(.117+.321*visibility(point,vec3(.0,1.,.0)));
      amount+=.224*(1.-smoothstep(.017,.076,length(point.xz-info.xy)));
      gl_FragColor=vec4(.052,.046,.039,amount*get(12).w);
    }`,{transparent:true,forceSinglePass:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
    const mesh=this.mesh=new T.Mesh(g,mat);
    mesh.name='Table shadows';mesh.renderOrder=11;mesh.frustumCulled=false;
    mesh.visible=false;scene.add(mesh);this.count=0
  }
  place(row,x,y,z){
    for(let i=0;i<4;i++){
      const v=this.count*4+i;
      this.vertices.setXYZ(v,x+(i===1||i===2?.526:-.526),y+.765,z+(i>=2?.526:-.526));
      this.actor.setX(v,row)
    }
    this.count++
  }
  flush(){
    this.mesh.visible=this.count>0;
    this.g.setDrawRange(0,this.count*6);
    if(this.count){
      this.actor.needsUpdate=this.vertices.needsUpdate=true;
      this.count=0
    }
  }
}

// Low-angle light often projects across more than one terrace level.
// Use a longer grid for the afternoon while keeping the original daylight
// mesh, texture, actor capacity and single draw unchanged.
function receiver(columns,rowsAcross){
  const stride=(columns+1)*(rowsAcross+1),indices=[],ids=[];
  const p=new T.BufferAttribute(new Float32Array(rows*stride*3),3).setUsage(T.DynamicDrawUsage);
  for(let i=0;i<rows;i++)for(let r=0;r<=rowsAcross;r++)for(let c=0;c<=columns;c++){
    const v=ids.length;ids.push(i);
    if(c&&r)indices.push(v-columns-2,v-columns-1,v,v-columns-2,v,v-1)
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',p);
  g.setAttribute('actor',new T.Float32BufferAttribute(ids,1));
  g.setIndex(indices);g.setDrawRange(0,0);
  return {p,g,stride,columns,rowsAcross,indices:columns*rowsAcross*6}
}

// Align the sampling grid with each set of risers. Place samples just
// either side of each tread so the shadow stays on top of the paving.
function stairProfile(line,run,count){
  const angle=Math.atan2(-1,line(1)-line(0));
  return {line,run,count,angle,cos:-Math.sin(angle)}
}
const lakeside=stairProfile(waterline,stepRun,4);
const landing=stairProfile(lowerStart,lowerFlight.run,lowerFlight.n);
function shoreGrid(near,far,start,columns,profile){
  const rows=[near,far];
  for(let i=profile.count-1;i>=0&&rows.length+2<=columns+1;i--){
    const t=(start-i*profile.run)*profile.cos;
    if(t>near+.003&&t<far-.003)rows.push(t-.002,t+.002)
  }
  rows.sort((a,b)=>a-b);
  while(rows.length<=columns){
    let best=1;
    for(let i=2;i<rows.length;i++)if(rows[i]-rows[i-1]>rows[best]-rows[best-1])best=i;
    rows.splice(best,0,(rows[best]+rows[best-1])*.5)
  }
  return rows
}

export class Footprints{
  constructor(scene,light){
    this.values=new Float32Array(width*rows*4);
    // Projected joints live only until this actor's shadow has been written.
    this.points=[];
    this.texture=new T.DataTexture(this.values,width,rows,T.RGBAFormat,T.FloatType);
    this.texture.needsUpdate=true;
    this.tables=new TableContacts(scene,light,this.texture);
    this.day=receiver(3,3);this.afternoon=receiver(12,5);
    this.grid=this.day;this.p=this.grid.p;this.g=this.grid.g;
    const mat=material({...light.u,bodies:{value:this.texture}},vertex,fragment,{
      transparent:true,forceSinglePass:true,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-1.25,polygonOffsetUnits:-3
    });
    const mesh=this.mesh=new T.Mesh(this.g,mat);
    mesh.name='Contact shadows';mesh.frustumCulled=false;
    mesh.renderOrder=10;scene.add(mesh);
    // Light rotates this vector in place when the time of day changes.
    this.sun=light.sun;
    this.count=0
  }
  get u(){return -this.sun.x/this.sun.y}
  get v(){return -this.sun.z/this.sun.y}
  get late(){return 1-T.MathUtils.smoothstep(this.sun.y,.275637,.601815)}
  place(w,{x,y,z,dx,dz,ride,fade,grade,d,lowCycle},actor){
    // Both crowds arrive nearest first. Public players can outnumber
    // the pose texture rows and matching ground and tabletop buffers.
    if(this.count>=rows)return;
    const {u,v,late,values:buffer}=this;
    if(!this.count){
      const layout=late>.28?this.afternoon:this.day;
      if(layout!==this.grid){
        this.grid=layout;this.p=layout.p;
        this.mesh.geometry=this.g=layout.g
      }
    }
    const {matrices:m,mesh,scale}=actor;
    mesh.updateMatrix();
    // For longer shadows estimate the receiver slope in the direction
    // of the shadow as well as the grade under the actor's feet. A steep
    // downhill or a stair edge must never produce an unbounded ray.
    const conform=late>0&&!actor.seated&&d<41;
    let slope=grade*(u*dx+v*dz);
    if(conform){
      const middle=(w.floor(x+.76*u,z+.76*v)-y)/.76;
      const end=(w.floor(x+1.58*u,z+1.58*v)-y)/1.58;
      slope+=late*((middle+end)*.5-slope)
    }
    const k=1/Math.max(.214+.372*late,1+slope);
    // Fit the same small shadow grid to the projected direction. At low
    // sun this avoids covering a wide empty area with translucent pixels.
    let steps;
    if(late>.9){
      if(x> -18&&x<50&&Math.abs(y-deckLevel)<.001&&z-waterline(x)<7.13)steps=lakeside;
      else if(x>=34&&x<57&&Math.abs(y-topOfStairs)<.001&&z-lowerStart(x)<6.75)steps=landing
    }
    const angle=steps?steps.angle:late*Math.atan2(v,u),cs=Math.cos(angle),sn=Math.sin(angle);
    let x0=0,x1=0,z0=0,z1=0;
    const row=this.count*width*4;
    let next=0;
    const point=(bone,h=0,b=0,project=true)=>{
      const p=this.points[next++]??=new T.Vector3();
      p.set(0,h,b).applyMatrix4(bone).applyMatrix4(mesh.matrix);
      if(project){
        let amt=(p.y-y-grade*((p.x-x)*dx+(p.z-z)*dz))*k;
        if(conform){
          const ground=w.floor(p.x+amt*u,p.z+amt*v);
          amt+=late*clamp(k*(p.y-ground-amt),-.189,.189)
        }
        p.x+=amt*u;p.z+=amt*v
      }
      return p
    };
    const set=(slot,a,b,c,e)=>{
      const i=row+4*slot;
      buffer[i]=a;buffer[i+1]=b;buffer[i+2]=c;buffer[i+3]=e
    };
    const segment=(index,a,b)=>{
      const ax=(a.x-x)*cs+(a.z-z)*sn,bx=(b.x-x)*cs+(b.z-z)*sn;
      const az=(a.z-z)*cs-(a.x-x)*sn,bz=(b.z-z)*cs-(b.x-x)*sn;
      x0=Math.min(x0,ax,bx);x1=Math.max(x1,ax,bx);
      z0=Math.min(z0,az,bz);z1=Math.max(z1,az,bz);
      set(index,a.x,a.z,b.x,b.z)
    };
    segment(0,point(m.body,0,-.041),point(m.body,.506,-.057));
    segment(1,point(m.head,.057),point(m.head,.163));
    for(const s of ['l','r']){
      const j=s==='l'?0:1;
      const knee=point(m[s+'shin']),elbow=point(m[s+'fore']);
      segment(2+2*j,point(m[s+'thigh']),knee);
      segment(3+2*j,knee,point(m[s+'shoe'],-.048,.044));
      segment(6+2*j,point(m[s+'arm']),elbow);
      segment(7+2*j,elbow,point(m[s+'fore'],.343));
      if(!ride){
        const shoe=m[s+'shoe'];
        const a=point(shoe,-.082,-.04,false),b=point(shoe,-.082,.163,false);
        segment(10+j,a,b);
        const gap=Math.min(a.y-w.floor(a.x,a.z),b.y-w.floor(b.x,b.z));
        buffer[row+48+j]=clamp(1-gap/.119)
      }
    }
    buffer[row+50]=lowCycle?.333/.248:ride?1:0;buffer[row+51]=fade;
    if(ride){
      const rear=lowCycle?.rear.matrix||m.rear,front=lowCycle?.front.matrix||m.front;
      segment(13,point(rear),point(front));
      const r=(lowCycle?.333:.341)*scale;
      set(14,dx*r,dz*r,u*k*r,v*k*r);
      for(const j of [0,1]){
        const pos=lowCycle?(j?lowCycle.front.position.z:lowCycle.rear.position.z):(j?1:-1)*.524;
        segment(10+j,point(m.base,0,pos-.056,false),point(m.base,0,pos+.056,false))
      }
    }
    if(actor.seated&&d<23){
      const {tableX:X,tableZ:Z}=actor;
      for(const [s,index] of [['l',13],['r',14]]){
        const a=point(m[s+'fore'],.252),b=point(m[s+'fore'],.383);
        set(index,a.x-.764*u,a.z-.764*v,b.x-.764*u,b.z-.764*v)
      }
      const cup=actor.coffee?point(m.pedal,0,0,false):null;
      set(15,cup?cup.x:X+4,cup?cup.z:Z,X,Z);
      this.tables.place(this.count,X,y,Z)
    }
    const {columns,rowsAcross,stride}=this.grid;
    let vertex=this.count++*stride;
    const pad=steps?.611:ride?.552:.355,along=pad+.309*late;
    const cuts=steps?shoreGrid(x0-along,x1+along,z-steps.line(x),columns,steps):null;
    for(let r=0;r<=rowsAcross;r++)for(let c=0;c<=columns;c++){
      const a=cuts?cuts[c]:x0-along+c*(x1-x0+along*2)/columns,b=z0-pad+r*(z1-z0+pad*2)/rowsAcross;
      const X=x+a*cs-b*sn,Z=z+a*sn+b*cs;
      const height=d<23||late>.1?w.floor(X,Z):y+grade*((X-x)*dx+(Z-z)*dz);
      this.p.setXYZ(vertex++,X,height+.019,Z)
    }
  }
  flush(){
    this.tables.flush();
    if(this.count){
      this.texture.needsUpdate=true;
      this.p.clearUpdateRanges();this.p.addUpdateRange(0,this.count*this.grid.stride*3);
      this.p.needsUpdate=true
    }
    this.g.setDrawRange(0,this.count*this.grid.indices);this.count=0
  }
}


// Local occlusion remains visible when a car, light pole or bench stands in
// building shade. Rebatch only when a different set of nearby tiles streams in.
export class StreetShadows{
  constructor(group,world){
    this.w=world;this.tiles=[];
    const shadow=material({},`
      attribute vec4 spot;
      varying vec4 v;
      void main(){
        v=spot;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,`
      varying vec4 v;
      void main(){
        vec2 a=abs(v.xy);
        float d=v.z<0.?length(a):length(max(a-.58,0.))+.58;
        float f=1.-smoothstep(abs(v.z),1.,d);
        gl_FragColor=vec4(.029,.027,.033,f*v.w);
      }`,{transparent:true,depthWrite:false,forceSinglePass:true,
        polygonOffset:true,polygonOffsetFactor:-1.,polygonOffsetUnits:-2});
    this.mesh=new T.Mesh(new T.BufferGeometry(),shadow);
    this.mesh.visible=false;this.mesh.name='Ground contact';
    this.mesh.renderOrder=9;group.add(this.mesh)
  }
  update(visible){
    const tiles=[];
    for(const tile of visible.values())if(tile.lod===0)tiles.push(tile.items);
    if(this.tiles.length===tiles.length&&tiles.every((a,i)=>a===this.tiles[i]))return;
    this.tiles=tiles;
    const positions=[],values=[],indices=[];
    const spot=(o,x,z,a,b,core,strength,n=1,lift=.017)=>{
      const c=Math.cos(o.a),s=Math.sin(o.a);
      for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
        const u=i*2/n-1,v=j*2/n-1;
        const X=o.x+c*(x+u*a)-s*(z+v*b),Z=o.z+s*(x+u*a)+c*(z+v*b);
        const k=positions.length/3;
        positions.push(X,(o.covered?this.w.altitude(X,Z):this.w.floor(X,Z))+lift,Z);
        values.push(u,v,core,strength);
        if(i&&j)indices.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
      }
    };
    for(const items of tiles)for(const o of items){
      if(o.kind==='car'){
        spot(o,0,0,1.393,2.741,.649,.609,5);
        for(const i of [-1,1])for(const j of [-1,1]){
          spot(o,i*.798,j*1.35,.26,.328,-.43,.637,2)
        }
      }else if(o.kind==='food-cart'){
        spot(o,0,0,o.half+.38,o.depth+.38,.555,.58,5);
        for(const [x,z] of o.wheels)spot(o,x,z,.219,.224,-.398,.7,2);
        spot(o,o.jack[0],o.jack[1],.092,.097,-.32,.53)
      }else if(o.kind==='touring'){
        spot(o,-.048,0,.291,.9,-.288,.166,2);
        spot(o,0,-.539,.087,.163,-.184,.51);
        spot(o,0,.54,.087,.163,-.184,.51);
        spot(o,-.291,-.247,.071,.067,-.26,.423);
      }else if(o.kind==='bench'||o.kind==='picnic_table'){
        const table=o.kind==='picnic_table';
        spot(o,0,0,1.259,table?1.082:.63,-.365,.287,3);
        for(const i of [-1,1])for(const j of [-1,1]){
          spot(o,i*(table?.62:.704),j*(table?.607:.211),.174,.162,-.165,.417)
        }
      }else if(o.kind==='bicycle_parking'||o.kind==='bicycle_rental'){
        const n=o.rental?4:3;
        for(let i=0;i<n;i++){
          const x=(i-(n-1)/2)*.813;
          spot(o,x,.02,.409,.768,-.224,.184,2);
          spot(o,x,.344,.161,.175,-.112,.449);
          if(!o.rental)spot(o,x,-.344,.161,.175,-.112,.449)
        }
        for(const {x,z,a} of o.wheels||[])spot({x,z,a,covered:o.covered},0,0,.096,.194,-.18,.52)
      }else if(o.kind==='sports-field'){
        // A rail span or open gate has no upright at its midpoint.
        // Anchor contact to the actual supports and leave the walk clear.
        if(o.model==='gate'){
          for(const x of [-2.56,2.56])spot(o,x,0,.697,.667,.565,.427,3)
        }else if(o.model==='stand')spot(o,0,-.58,1.535,2.179,.694,.389,5);
        else if(o.model==='net'){
          for(const x of [-o.detail.r,o.detail.r])spot(o,x,0,.195,.195,-.28,.51)
        }else if(o.model==='light')spot(o,0,0,.591,.591,-.427,.429,2);
        else if(o.model==='board')for(const x of [-.93,.93])spot(o,x,0,.214,.214,-.27,.434);
      }else if(o.kind==='bus_shelter'){
        // The front posts stand in the gutter, which rises 2 cm above the ground.
        for(const x of [-span,span])for(const z of [back,front])
          spot(o,x,z,.24,.24,-.291,.447,1,z===front?.031:.017)
      }else{
        const radius=o.kind==='mall-pot'?.698:o.kind==='waste_basket'?.531:o.kind==='street_lamp'||o.kind==='mall-light'?.419:.195;
        spot(o,0,0,radius,radius,-.291,.447,radius>.32?2:1)
      }
    }
    this.mesh.visible=indices.length>0;
    this.mesh.geometry.dispose();
    const g=this.mesh.geometry=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('spot',new T.Float32BufferAttribute(values,4));
    g.setIndex(indices)
  }
}


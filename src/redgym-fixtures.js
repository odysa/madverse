import * as T from 'three';
import {C,M,tau,signs} from './redgym-kit.js';

// Suspended opal glass with a scalloped rim and an aged bronze canopy.
export function pendant(m,x,y,z,ceiling,r=.247,power=8){
  m.lathe(x,z,[
    [y-r*.65,0],[y-r*.617,r*.283],[y-r*.53,r*.652],[y-r*.31,r*.946],
    [y-.012,r],[y+.025,r],[y+.04,r*1.046],[y+.061,r*.912],
    [y+r*.61,r*.439],[y+r*.71,r*.412]
  ],0xffe9c2,M.shade,12);
  m.lathe(x,z,[
    [y+r*.715,r*.48],[y+r*.795,r*.426],[y+r*.9,r*.246],
    [y+r*.919,r*.286],[y+r*.988,r*.267],[y+r*1.093,r*.074]
  ],0x7e6342,M.brass,10);
  const d=y+r*.984;
  m.cyl(x,(ceiling+d)*.5,z,.014,ceiling-d,C.bronze,M.brass,6,false);
  m.cyl(x,ceiling-.024,z,r*.415,.05,C.iron,M.iron,8);
  m.cyl(x,y-r*.66,z,r*.161,.033,C.brass,M.brass,8);
  m.lamp(x,y,z,power,0xffdfa9,r*.874,0,Math.max(6,2.27*Math.sqrt(power)));
  m.halo(x,y,z,r*3.5,0xffd59d,.108)
}

// Lengthwise luminaires and broad upper acoustic clouds, supported from
// the exposed trusses. The thin suspension wires are real cut profiles.
export function batten(m,x,y,z,angle,len,top,power=1.85,old=false){
  m.side(x,z,angle,()=>{
    for(const s of signs){
      const u=s*(len*.5-.21);
      m.box(u,(top+y)*.5,0,.009,top-y,.009,C.steel,M.steel,48);
      m.box(u,y+.068,0,.091,.047,.145,C.nickel,M.nickel,32)
    }
    m.box(0,y+.031,0,len,.076,.119,old?0xc4baa0:0xb6b8b4,M.enamel,32);
    m.box(0,y-.021,0,len-.033,.032,.109,old?0xffe9c1:0xfcfff9,M.tube,16);
    const n=Math.max(1,Math.round(len/1.255));
    for(let i=0;i<n;i++){
      const xx=(i+.5-n*.5)*len/n;
      m.lamp(xx,y-.054,0,power*len/n,old?0xffecd1:0xfff8ef,.3,2,9.55)
    }
    m.lamp(0,y+.126,0,.612*power*len,0xfff8f0,.257,2,6.88,[0,1,0])
  })
}
export function cloud(m,x,y,z,w,d,top,c=0xe4dfce){
  m.box(x,y,z,w,.055,d,c,M.fabric);
  for(const a of signs)for(const s of signs){
    m.box(x+a*(w*.5-.16),(top+y)*.5,z+s*(d*.5-.15),.008,top-y,.008,C.nickel,M.steel,48)
  }
}
export function wallLight(m,x,y,z,len,power=1.58){
  m.box(x,y,z+.066,len,.114,.144,0xc5b99d,M.enamel,2);
  m.box(x,y-.076,z+.073,len-.059,.039,.113,0xfff5ce,M.tube,16);
  for(const s of signs)m.lamp(x+s*len*.216,y-.106,z+.119,power,0xffecb4,.153,2,4.53,[0,-.91,.416])
}
export function spot(m,x,y,z,target,power){
  const c=[x,y-.261,z],d=target.map((p,i)=>p-c[i]);
  const s=Math.hypot(...d);
  for(let i=0;i<3;i++)d[i]/=s;
  const p=k=>c.map((p,i)=>p+d[i]*k);
  m.cyl(x,y-.133,z,.019,.283,C.iron,M.iron,5,false);
  m.tube(p(-.139),p(.105),.059,.085,C.iron,M.iron,8,true);
  m.tube(p(.104),p(.113),.073,.068,0xfff3d9,M.tube,8,true);
  m.lamp(...p(.128),power,0xffe0b0,.071,1,6.8,d)
}
export function clock(m,x,y,z){
  m.tube([x,y,z],[x,y,z+.071],.224,.222,C.iron,M.iron,20,true);
  const xy=t=>[x+.215*Math.cos(t),y+.215*Math.sin(t),z+.074];
  const uv=t=>[Math.cos(t),Math.sin(t)];
  for(let i=0;i<32;i++){
    const a=i*tau/32,b=(i+1)*tau/32;
    m.tri([x,y,z+.074],xy(a),xy(b),C.paper,M.clock,[0,0,...uv(a),...uv(b)])
  }
}

// One inexpensive draw for the light scattered within the opal glass.
// Keep occlusion from the modeled iron hardware and surrounding beams.
export function blooms(group,spots){
  if(!spots.length)return;
  const geometry=new T.BufferGeometry();
  const p=[],tex=[],colors=[],axis=[],index=[];
  for(const [x,y,z,size,col,strength]of spots){
    const i=p.length/3;
    for(const [u,v]of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      p.push(x,y,z);tex.push(u,v);
      axis.push(size,strength);
      colors.push((col>>16)/255,(col>>8&255)/255,(col&255)/255)
    }
    index.push(i,i+1,i+2,i,i+2,i+3)
  }
  for(const [name,data,n]of [['position',p,3],['uv',tex,2],['color',colors,3],['axis',axis,2]]){
    geometry.setAttribute(name,new T.Float32BufferAttribute(data,n))
  }
  geometry.setIndex(index);
  const material=new T.ShaderMaterial({
    vertexShader:`attribute vec2 axis;
      varying vec3 tint;varying vec2 pos;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        p.xy+=uv*axis.x;
        p.z+=axis.x*.204;
        gl_Position=projectionMatrix*p;
        tint=color*axis.y;pos=uv;
      }`,
    fragmentShader:`varying vec3 tint;varying vec2 pos;
      void main(){
        float d=dot(pos,pos);
        float glow=max(0.,exp2(-7.*d)-.008);
        gl_FragColor=vec4(tint*glow,1.);
      }`,
    transparent:true,vertexColors:true,depthWrite:false,blending:T.AdditiveBlending
  });
  const halo=new T.Mesh(geometry,material);
  halo.name='Opal light';halo.renderOrder=3;group.add(halo)
}

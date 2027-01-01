// A peer carries a category, never an order or an inventory. These small
// silhouettes are independent of the first-person serving and its textures.
// Dimensions below are in millimetres, with the grasp at the origin.
import {Batch,shade} from './mesh.js';
import {common,material} from './light.js';
import {TAU,random} from './geo.js';

const {cos,sin}=Math;
const glass=1,ale=2,waffle=3,kernels=4,checks=5,scoop=6,crisp=7;
const china=0xfff3d9,ivory=0xfff6df,gold=0xf8ac3b,red=0xbc2923;
function band(m,y,h,r,t,c,finish=0,n=20,caps=false){
  m.tube([0,y,0],[0,h,0],r,t,c,n,finish,1,caps)
}
function rim(m,y,r,w,color,finish=0){
  const i=m.tile.length;
  m.ring(0,y,0,r,w,color,22,5,'xz');
  m.tile.fill(finish,i)
}

function beer(m,rng){
  // Ridged foot and rolled lip of a clear Terrace cup. Keep the body
  // opaque so the fingers, the head and overlapping cups sort correctly.
  band(m,-69,-64,30,31,0xe2bb76,glass,24,true);
  m.cyl(0,-69.1,0,27,.61,0x9d4f0b,22,27,glass);
  rim(m,-66,31,1.5,ivory,glass);
  band(m,-64,-60,31,31.4,0xd3720e,glass,24);
  band(m,-60,61,31.4,41,0xe28410,ale,28);
  band(m,61,80,41,42.7,0xffeac1,scoop,24,true);
  rim(m,80,42.8,1.8,0xfff7ea,glass);
  m.oval(0,79,0,41.8,5,41.8,ivory,20,4,scoop);
  for(let i=0;i<13;i++){
    const a=TAU*i/13,r=33+5*rng(),w=4+4*rng();
    m.oval(r*cos(a),61,r*sin(a),w,2+5*rng(),w,0xffe7b5,6,3,scoop)
  }
}
function cone(m,rng){
  band(m,-84,57,1,35,0xdf9b52,waffle,20,true);
  rim(m,56,34.2,2.3,0xc17835);
  // Rolled curls toward the base, with a coarse scraped surface above.
  const first=m.pos.length;
  m.oval(0,80,0,42.8,42,42.8,0xffefcb,25,10,scoop);
  for(let i=first;i<m.pos.length;i+=3){
    const u=m.pos[i]*.174+m.pos[i+2]*.081,v=m.pos[i+1]*.169-m.pos[i]*.048;
    const ripple=1.3*sin(u)*cos(v)+.49*sin(v*2.+u);
    for(let j=i;j<i+3;j++)m.pos[j]+=ripple*m.ns[j];
    m.ns[i]-=.185*cos(u)*cos(v);
    m.ns[i+1]+=.19*sin(u)*sin(v)
  }
  for(let i=0;i<10;i++){
    const a=TAU*(i+.35*rng())/10,r=30+3*rng(),w=11+4*rng();
    m.oval(r*cos(a),59+8*rng(),r*sin(a),w,7+9*rng(),w+2,
      shade(0xffebc4,.921+.082*rng()),8,4,scoop)
  }
}
function coffee(m){
  band(m,-61,67,30,41,ivory,0,18,true);
  band(m,-37,29,33.5,39.2,0xbe864c,0,18);
  rim(m,29,38.6,1.1,0xa16d39);
  band(m,64,70,42,44,0x291916,0,18,true);
  band(m,70,78,43,38,0x42322a,0,18,true);
  rim(m,77,36,2.3,0x514237);
  m.oval(0,78.8,-32,7,1.2,3,0x1c1512,8,3)
}
function cold(m){
  band(m,-65,66,31,41,0xe16972,glass,22,true);
  rim(m,-64,31,1.3,ivory,glass);
  band(m,63,72,41,42,0xf8b3a9,scoop,20,true);
  rim(m,72,42,1.8,ivory,glass);
  for(let i=0;i<7;i++){
    const a=i*2.4;
    m.at(25*cos(a),73,25*sin(a),a).box(0,0,0,13,4,15,0xffddd0,glass)
  }
  m.at();
  m.tube([0,70,-12],[0,120,-39],3.4,3.4,red,9,0,0,true)
}
function burger(m,rng){
  // Palm up beneath the bun. The rear edge faces the mouth.
  m.at(0,0,-17);
  m.oval(0,-22,0,51,14,51,0xcb712e,16,6);
  m.cyl(0,-8,0,52,16,0x6e3219,16,52,crisp);
  m.at(0,0,-17,.57).box(0,1,0,84,4,84,0xffb92f);
  m.at(0,0,-17);
  for(let i=0;i<9;i++){
    const a=i*TAU/9;
    m.oval(42*cos(a),5,42*sin(a),13,3+rng()*4,15,i%3?0x679833:0x99b745,7,3)
  }
  m.cyl(0,10,0,50,7,red,15);
  m.oval(0,15,0,52,24,52,0xe79841,16,7);
  for(let i=0;i<23;i++){
    const a=i*2.39,r=45*Math.sqrt(rng());
    m.at(r*cos(a),15+24*Math.sqrt(1-(r/52)**2),r*sin(a)-17,3*rng())
      .oval(0,0,0,2.5,1.1,1.3,china,5,2)
  }
}
function brat(m){
  band(m,-74,59,29,38,0xd58b39,0,15,true);
  for(const x of [-16,16])m.oval(x,47,-3,21,48,28,0xf7b966,10,6);
  m.oval(0,56,13,18,55,18,0x9e341a,12,8,crisp);
  let p=[0,39,31];
  for(let i=1;i<=16;i++){
    const y=39+i*3.7,x=8*sin(i*1.13),z=14+17.8*Math.sqrt(1-((y-56)/55)**2);
    m.tube(p,[x,y,z],2.7,2.7,0xffca21,5);
    p=[x,y,z]
  }
  band(m,-80,20,30,36.5,china,checks,15,true)
}
function corn(m){
  band(m,-70,95,20,25,0xffc82c,kernels,17,true);
  m.oval(0,95,0,24,11,24,0xfcd666,13,4,kernels, .5);
  band(m,-74,-28,21,23,0xf7f0df,checks,12,true);
  m.cyl(0,-83,0,4,22,0xcfa16c,7)
}
function tender(m,rng){
  m.oval(0,31,0,23,75,21,0xc87921,12,7,crisp);
  for(let i=0;i<34;i++){
    const a=i*2.4,t=rng()*.82+.09,w=5+6*rng(),r=18*Math.sqrt(1-t*t);
    m.oval(r*cos(a),31+t*75,r*sin(a),w,w*1.25,w,shade(gold,.72+.34*rng()),6,3,crisp)
  }
  band(m,-48,29,19,25,china,checks,12,true)
}
function pizza(m){
  // Wide crust towards the fingertips. The slim tip leads when lifted.
  const a=[0,-5,-134],b=[-61,-5,21],c=[61,-5,21],up=([x,y,z])=>[x,y+12,z];
  m.tri(a,c,b,0xf3ab35);
  m.tri(up(a),up(b),up(c),0xffbc45);
  for(const [p,q] of [[a,b],[b,c],[c,a]])m.quad(p,q,up(q),up(p),0xd57728);
  m.tube([-62,6,21],[62,6,21],12,12,0xc8752f,10,crisp,0,true);
  for(const [x,z] of [[0,-88],[-12,-48],[18,-36],[-28,-12],[3,-3],[28,0]]){
    m.cyl(x,8,z,12,3,0xb63014,10);
    m.oval(x-4,10,z,6,.95,3,0xdf7647,5,2)
  }
}
function cup(m,color){
  band(m,-45,42,32,40,color,0,17,true);
  band(m,42,64,40,53,color,0,19,true);
  rim(m,64,52,2,china)
}
function cream(m){
  cup(m,red);
  m.oval(-14,75,4,35,31,36,0xffe7b5,13,7,scoop);
  m.oval(17,68,7,31,29,34,0x733c28,13,7,scoop);
  m.oval(2,91,-8,29,25,33,0xfad099,13,7,scoop);
  m.oval(5,117,-6,9,9,9,0xbd2124,9,5)
}
function bowl(m,rng){
  cup(m,0xe8d7b7);
  m.cyl(0,65,0,49,2,0xbc5218,18);
  for(let i=0;i<13;i++){
    const a=i*2.4,r=35*rng();
    m.oval(r*cos(a),67,r*sin(a),8,4+rng()*5,8,i%4?0xf4bc71:0x5a7728,7,3)
  }
}
function basket(m,rng){
  band(m,-58,42,30,40,red,0,14,true);
  band(m,28,46,39,41,ivory,checks,14);
  for(let i=0;i<19;i++){
    const a=2.4*i,r=7+24*rng(),p=[r*cos(a),40,r*sin(a)];
    m.tube(p,[p[0]*1.5,69+34*rng(),p[2]*1.5],6,6,shade(0xffbf40,.84+.24*rng()),4,0,0,true)
  }
}
function spoon(m){
  m.oval(18,0,10,21,6,13,0xb5c2c7,10,5,glass);
  m.tube([24,0,13],[139,12,72],4,5,0xd6e1df,7,glass,0,true);
  m.oval(15,6,9,13,8,10,0xffd697,8,4,scoop)
}
function fry(m){
  m.tube([0,0,0],[96,6,48],6,6,gold,4,0,0,true)
}

const models={beer,cone,cold,coffee,burger,brat,corn,tender,pizza,cream,bowl,basket,spoon,fry};
export function portion(kind){
  const m=new Batch();
  models[kind](m,random(5489));
  const g=m.geometry();
  g.scale(.001,.001,.001);
  return g
}

const vertex=`
attribute vec3 tint;
attribute float tile;
varying vec3 local,point,norm,base;
varying vec2 st;
varying float surface;
void main(){
  st=uv;surface=tile;local=position;
  point=(modelMatrix*vec4(position,1.)).xyz;
  norm=mat3(modelMatrix)*normal;base=tint;
  gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
}`;
const fragment=common+`
varying vec3 local,point,norm,base;
varying vec2 st;
varying float surface;
float ridge(vec2 uv){
  vec2 q=abs(fract(uv)-.5);
  vec2 line=1.-smoothstep(vec2(.28),vec2(.49),q);
  return 1.-line.x*line.y;
}
void main(){
  vec3 n=normalize(norm),v=normalize(cameraPosition-point),albedo=base;
  float edge=pow(1.-clamp(dot(v,n),0.,1.),3.);
  float gloss=.049;
  vec3 reflection=reflect(-v,n);
  float pitch=length(fwidth(local));
  float detail=1.-smoothstep(.001,.007,pitch);
  if(surface>.5&&surface<2.5){
    gloss=.84;
    if(surface>1.5){
      // A longer path through the amber liquid under the head. A depth
      // gradient, tiny bubbles and sky reflections read at arm's length.
      albedo=mix(vec3(.612,.173,.024),base,smoothstep(.006,.553,st.y));
      albedo+=vec3(.192,.208,.028)*pow(abs(dot(v,n)),3.);
      albedo+=vec3(.12,.19,.137)*smoothstep(.911,1.,st.y);
      vec2 uv=st*vec2(51.,28.);
      float fleck=1.-smoothstep(.054,.206,length(fract(uv)-.5));
      albedo+=.344*detail*fleck*step(.889,hash12(floor(uv)));
    }
  }else if(surface>2.5&&surface<4.5){
    vec2 uv=st*vec2(16.,11.);
    float cells=surface<3.5?ridge(vec2(uv.x+uv.y,uv.x-uv.y)):ridge(uv);
    albedo*=1.+(surface<3.5?.34:-.39)*(cells-.41)*(.28+.72*detail);
  }else if(surface>4.5&&surface<5.5){
    vec2 s=floor(st*vec2(21.,7.));
    albedo=mix(albedo,vec3(.863,.198,.126),mod(s.x+s.y,2.)*.89);
  }else if(surface>5.5){
    vec2 p=local.xy+vec2(.58,.85)*local.z;
    float crumb=hash12(floor(p*577.));
    albedo*=1.+detail*(crumb-.42)*(surface>6.5?.331:.134);
  }
  #ifdef ROOM_SERVICE
    // Match indoorVisitor even on a direct room load, with no outdoor
    // depth or environment sampler active in the shader.
    vec3 key=normalize(vec3(.47,.83,.32)),fill=normalize(vec3(-.22,.31,-1.));
    vec3 color=albedo*(vec3(.687,.601,.527)*(.724+.276*smoothstep(-.817,.361,n.y))
      +vec3(.427,.344,.266)*max(0.,dot(n,key))+vec3(.273,.311,.357)*max(0.,dot(n,fill)));
    float gleam=.41*pow(max(0.,dot(reflection,key)),21.);
    vec3 sky=vec3(.986,.904,.741);
  #else
    exposedSurface=0.;
    vec3 q=(sunVP*vec4(point+n*.022,1.)).xyz*.5+.5;
    q.z-=.000321;
    float sh=shadeOn>.5&&max(abs(q.x-.5),abs(q.y-.5))<.486?texture(shadows,q):1.;
    sh*=directPower();
    vec3 color=litAt(albedo,n,sh,point);
    if(abs(surface-2.)<.5||abs(surface-6.)<.5)color+=albedo*vec3(.146,.102,.063)*(1.-sh);
    float gleam=.77*sh*pow(max(0.,dot(reflection,sun)),34.);
    vec3 sky=skybox(reflection);
  #endif
  // Long reflections of nearby windows bend around the cup.
  float panes=pow(abs(reflection.z),19.)*(.33+.67*smoothstep(-.52,.57,reflection.y));
  float glint=smoothstep(.947,.997,abs(dot(reflection.xz,vec2(-.798,.603))));
  color=mix(color,sky,gloss*(.64*edge+.279*panes+.419*glint));
  color+=gloss*gleam;
  #ifdef ROOM_SERVICE
    gl_FragColor=vec4(color,1.);
  #else
    gl_FragColor=vec4(fogged(color,point),1.);
  #endif
}`;
export function snackFinish(game){
  const mat=material(game.light.u,vertex,fragment,{defines:game.interior?{ROOM_SERVICE:1}:{}});
  mat.userData.roomSnack=true;
  mat.userData.roomService=!!game.interior;
  return mat
}

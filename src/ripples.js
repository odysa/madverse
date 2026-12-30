import * as T from 'three';
import {TAU,random,clamp} from './geo.js';
// A repeatable spectrum of wind-driven surface slopes. Integer wave counts
// on each axis make the texture periodic, without a repeating square grid.
function gradient(){
  const n=256,rnd=random(9401);
  const a=new Float32Array(n*n*2),wave=new Float32Array(n);
  for(let k=0;k<n;k++)wave[k]=Math.sin(k*TAU/n);
  for(let i=0;i<103;i++){
    const freq=5+Math.pow(rnd(),1.7)*67,theta=(rnd()-.5)*1.65+.83;
    const x=Math.floor(Math.cos(theta)*freq),z=Math.floor(Math.sin(theta)*freq);
    const w=.97/Math.pow(freq,.315),X=w*Math.cos(theta),Z=w*Math.sin(theta);
    const seed=(rnd()*n)|0;
    let p=0;
    for(let j=0;j<n;j++){
      let u=seed+j*z;
      for(let k=0;k<n;k++){
        const s=wave[u&255];u+=x;
        a[p++]+=s*X;a[p++]+=s*Z
      }
    }
  }
  const bytes=new Uint8Array(a.length);
  for(let i=0;i<a.length;i++)bytes[i]=clamp(127.5+a[i]*28,0,255);
  return bytes
}
export function slopes(data=gradient()){
  const n=256;
  const tex=new T.DataTexture(data,n,n,T.RGFormat,T.UnsignedByteType);
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.generateMipmaps=true;tex.anisotropy=4;tex.needsUpdate=true;
  return tex
}

// Both the water shader and floating leaves use these same three gravity
// waves, measured in radians per metre, radians per second and metres.
const waves=[
  [1.33,2.04,4.89,.0081],[-1.91,1.1,4.65,.0043],[-1.76,-2.84,5.72,.0029]
];
export const rings={step:.39,count:26,segments:72};
const full=5.1,end=13.8;
const orbital=waves.map(w=>w[3]/Math.hypot(w[0],w[1]));
function attenuation(dx,dz){
  const a=clamp((Math.sqrt(dx*dx+dz*dz)-full)/(end-full));
  return 1-a*a*(3-2*a)
}
const component=i=>'vec3('+waves.map(w=>w[i]).join(',')+')';
export const waveMotion=`
vec3 gravityWave(vec2 q,float radius){
  vec3 k=${component(0)},l=${component(1)};
  vec3 a=q.x*k+q.y*l-time*${component(2)};
  vec3 amplitude=${component(3)}*(1.-smoothstep(${full},${end},radius));
  vec3 ds=amplitude*cos(a);
  return vec3(dot(k,ds),dot(l,ds),dot(amplitude,sin(a)));
}
`;

// The surface between water vertices is planar. Sampling just the analytic
// waves would lift small objects a few millimetres clear or swallow them at
// oblique angles. Interpolate on the actual near-ring triangles instead.
export class WaterHeight{
  constructor(geometry){
    this.points=geometry.attributes.position.array;
    this.cache=new Float32Array(1+rings.count*rings.segments)
  }
  frame(x,z,time){
    this.x=x;this.z=z;this.time=time;this.cache.fill(NaN)
  }
  vertex(k){
    const cached=this.cache[k];
    if(!Number.isNaN(cached))return cached;
    const dx=this.points[3*k],dz=this.points[3*k+2];
    const x=dx+this.x,z=dz+this.z;
    let y=0;
    for(const w of waves)y+=Math.sin(w[0]*x+w[1]*z-this.time*w[2])*w[3];
    this.cache[k]=y*attenuation(dx,dz);
    return this.cache[k]
  }
  // A leaf travels with the crest and returns with the trough. The
  // horizontal orbit is a quarter cycle out of phase with the heave.
  orbit(x,z,out){
    let dx=0,dz=0;
    const fade=attenuation(x-this.x,z-this.z);
    for(let i=0;i<waves.length;i++){
      const w=waves[i],a=orbital[i]*Math.cos(w[0]*x+w[1]*z-this.time*w[2]);
      dx+=a*w[0];dz+=a*w[1]
    }
    out.set(x+dx*fade,z+dz*fade)
  }
  at(x,z){
    const p=this.points,n=rings.segments,dx=x-this.x,dz=z-this.z;
    const s=(Math.floor(Math.atan2(dz,dx)*n/TAU)+n)%n;
    const k=s+1,j=(s+1)%n+1;
    // Expand the point in the two bounding radius vectors. u + v is
    // the (fractional) ring number. Each cell has one diagonal.
    const ax=p[3*k],az=p[3*k+2],bx=p[3*j],bz=p[3*j+2];
    const inv=1/(ax*bz-az*bx);
    const u=(dx*bz-dz*bx)*inv,v=(dz*ax-dx*az)*inv;
    const i=Math.floor(u+v),f=u+v-i;
    const a=i?k+(i-1)*n:0,b=j+i*n;
    if(i&&v>f*(i+1)){
      const w=u/i;
      return w*this.vertex(a)+f*this.vertex(b)+(1-f-w)*this.vertex(b-n)
    }
    const w=v/(i+1);
    return (1-f)*this.vertex(a)+w*this.vertex(b)+(f-w)*this.vertex(k+i*n)
  }
}

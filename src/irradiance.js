import * as T from 'three';
import {asset,inflate} from './game-assets.js';

function lightGrid(bounds,buffer){
  const [x,z,X,Z]=bounds,W=(X-x)/4,H=(Z-z)/4,size=W*H*2;
  if(buffer.byteLength!==size*4&&buffer.byteLength!==size*3.5)
    throw Error('The light grid and survey extents differ.');
  return {x,z,X,Z,W,H,size}
}

// Start the download alongside the map. Only validate once the map is
// available, so a malformed cached grid retries without reloading campus.
export function readLighting(world,afternoon){
  const extent=Promise.resolve(world).then(w=>w.bounds,()=>null);
  return asset(afternoon?'world/afternoon.gz':'world/light.gz',async response=>{
    const bytes=await inflate(response),bounds=await extent;
    if(bounds)lightGrid(bounds,bytes);
    return bytes
  })
}

// Two diffuse probes per 4 m cell. See scripts/irradiance.mjs. The upper
// and lower rows of the atlas are separated vertically, so even devices
// with a small MAX_3D_TEXTURE_SIZE can use hardware bilinear filtering.
export function loadLighting(world,buffer){
  if(!world||!buffer)return {field:{value:null},rect:{value:new T.Vector4(0,0,0,0)}};
  const {x,z,X,Z,W,H,size}=lightGrid(world.bounds,buffer);
  const bytes=new Uint8Array(buffer);
  for(let i=1;i<bytes.length;i++)if(i%W)bytes[i]+=bytes[i-1];
  const data=new Uint8ClampedArray(size*4);
  const deltas=new Int8Array(bytes.buffer,bytes.byteOffset,bytes.length);
  for(let i=0;i<size;i++){
    const k=4*i,y=bytes[i];
    data[k]=(y+deltas[i+size])*3;
    data[k+1]=y*3;
    data[k+2]=(y+deltas[i+size*2])*3;
    data[k+3]=i<size/2?bytes[i+size*3]*2:(bytes[i+size*3]??15)*17
  }
  const tex=new T.DataTexture(new Uint8Array(data.buffer),W,H*2);
  tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  return {field:{value:tex},rect:{value:new T.Vector4(x,z,1/(X-x),1/(Z-z))}}
}
// Approximate a camera meter at eye level, independent of tree wind,
// geometry LOD, screen resolution or any bright UI covering the view.
export function exposureAt(light,p){
  const {skyField,probeRect}=light.u;
  if(!skyField?.value)return 1;
  const {data,width,height}=skyField.value.image,M=width*height/2;
  const {x,y,z,w}=probeRect.value;
  if(!z)return 1;
  const a=Math.min(width-1.001,Math.max(0,(p.x-x)*z*width-.5));
  const b=Math.min(height*.5-1.001,Math.max(0,(p.z-y)*w*height*.5-.5));
  const i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j;
  let shade=0;
  for(let k=0;k<4;k++){
    const idx=i+(k&1)+(j+(k>>1))*width,l=4*idx;
    const f=(k&1?u:1-u)*(k&2?v:1-v);
    const delta=Math.abs(p.y-data[l+3]*.25);
    const canopy=1-data[l+1]/192,blocked=1-data[l+M*4+3]/255;
    const bias=Math.max(0,canopy-.045)*.429+Math.max(0,blocked)*.103;
    shade+=f*Math.min(.226,bias)*Math.max(0,Math.min(1.,(14-delta)*.104))
  }
  return 1.011+shade
}
export const radiance=`
uniform sampler2D skyField;
uniform vec4 probeRect;
vec3 indirectLight(vec3 p,vec3 normal){
  if(probeRect.z==0.)return vec3(1.);
  // Pull wall samples into the street or courtyard. Sub-texel normals
  // shift only part of a 4 m cell so normal-map grain remains stable.
  vec2 st=(p.xz+normal.xz*1.75-probeRect.xy)*probeRect.zw;
  st=clamp(st,vec2(.0008),vec2(.9992));
  st.y*=.5;
  vec4 low=texture2D(skyField,st);
  float height=max(0.,p.y-low.a*63.75);
  vec3 ambient=low.rgb;
  if(height>1.24){
    vec3 raised=texture2D(skyField,st+vec2(0.,.5)).rgb;
    ambient=mix(ambient,raised,smoothstep(1.23,10.8,height));
  }
  return mix(ambient*(255./192.),vec3(1.),smoothstep(10.8,29.,height));
}
`;


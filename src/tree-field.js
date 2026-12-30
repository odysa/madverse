// Reconstruct information lost in the nine photographed-leaf projections.
// The same axial coordinates and specimen cutouts as bake-shoots.mjs give
// us a leaf normal, a light path through the crown and a second, partly
// shed silhouette. No extra images, scene objects or per-tree textures.
import * as T from 'three';
import {makeShoot} from './shoot.js';
import {clamp} from './math.js';

const bite=x=>Math.round(255*clamp(x));

function project(out,side,layer,specimens,texels,density){
  const {leaves,wood,scale}=makeShoot(Math.floor(layer/3),layer%3,true);
  const X=scale[0]*side,Y=scale[1]*side,mid=side*.5;
  const start=layer*side*side*4;
  // Neutral normal in uncovered texels. The centreline survives leaf
  // drop, including the little forks silhouetted against the sky.
  for(let k=start;k<start+side*side*4;k+=4){
    out[k]=out[k+1]=128;
    out[k+2]=137
  }
  for(const {p,q,radius} of wood){
    const x=p[0]*X+mid,y=p[1]*Y,dx=(q[0]-p[0])*X,dy=(q[1]-p[1])*Y;
    const steps=Math.max(1,Math.ceil(2*Math.hypot(dx,dy))),w=.58+radius*X;
    for(let i=0;i<=steps;i++){
      const a=x+dx*i/steps,b=y+dy*i/steps;
      for(let j=Math.floor(b-w);j<=b+w;j++)for(let k=Math.floor(a-w);k<=a+w;k++){
        if(j<0||k<0||j>=side||k>=side)continue;
        const idx=start+4*(j*side+k)+3;
        const xx=k+.5-a,yy=j+.5-b;
        const coverage=bite(w+.39-Math.sqrt(xx*xx+yy*yy));
        if(coverage>out[idx])out[idx]=coverage
      }
    }
  }
  // Look through each leaf blade in depth order. Old, exposed tips shed
  // unevenly, often leaving an entire run of petioles bare on one side.
  density.fill(0);
  for(const {origin:p,blade,half,normal,tile,kept} of leaves){
    const dx=(blade[0]-p[0])*X,dy=(blade[1]-p[1])*Y;
    const x=mid+p[0]*X,y=p[1]*Y,sx=2*half[0]*X,sy=2*half[1]*Y;
    const det=sx*dy-sy*dx;
    if(Math.abs(det)<.5)continue;
    const x0=Math.max(0,Math.floor(Math.min(x,x+dx)-.5*Math.abs(sx)));
    const x1=Math.min(side,Math.ceil(Math.max(x,x+dx)+.5*Math.abs(sx)));
    const y0=Math.max(0,Math.floor(Math.min(y,y+dy)-.5*Math.abs(sy)));
    const y1=Math.min(side,Math.ceil(Math.max(y,y+dy)+.5*Math.abs(sy)));
    const light=clamp(.67+.75*blade[2]+.081*normal[1]);
    const sign=normal[2]<0?-.48:.48;
    const nx=bite(.5+normal[0]*sign),ny=bite(.5+normal[1]*sign);
    for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){
      const a=i+.5-x,b=j+.5-y;
      const u=.5+(a*dy-b*dx)/det,v=(b*sx-a*sy)/det;
      if(u<0||v<0||u>=1||v>=1)continue;
      const src=(tile*texels+Math.floor(v*texels))*texels+Math.floor(u*texels);
      const alpha=specimens[src*4+3]/255;
      if(alpha<.03)continue;
      const k=start+(j*side+i)*4,inv=1-alpha;
      out[k]=inv*out[k]+alpha*nx;
      out[k+1]=inv*out[k+1]+alpha*ny;
      // The first blade admits much more scattered light than a stack.
      const n=j*side+i;
      const overlap=.343*Math.min(1,density[n]);
      out[k+2]=inv*out[k+2]+alpha*bite(light-overlap);
      density[n]+=alpha;
      if(kept)out[k+3]=255*alpha+inv*out[k+3]
    }
  }
}

export function shootPixels(data,width){
  const size=width<512?128:256;
  const pixels=new Uint8Array(9*size*size*4);
  const density=new Float32Array(size*size);
  for(let i=0;i<9;i++)project(pixels,size,i,data,width,density);
  return pixels
}
export function shootField({image:{width,data},userData}){
  const pixels=userData?.shoots??shootPixels(data,width),size=width<512?128:256;
  const field=new T.DataArrayTexture(pixels,size,size,9);
  field.minFilter=T.LinearMipmapLinearFilter;
  field.magFilter=T.LinearFilter;
  field.generateMipmaps=true;
  field.needsUpdate=true;
  return field
}

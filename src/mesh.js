/** Lightweight static batching. Coordinates are [east, up, south], meters.
 * Shapes share a texture array, even when every surface has a different tile. */
import * as T from 'three';
import {PI,TAU} from './geo.js';
import {vec,cross,unit,plus} from './math.js';
export {vec,cross,unit,plus};
const colors=new Map();
export function rgb(co){
  if(Array.isArray(co))return co;
  const cached=colors.get(co);
  if(cached)return cached;
  const n=typeof co==='number'?co:parseInt(co.replace('#',''),16);
  const result=[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];colors.set(co,result);return result
}
export function shade(co,f){return rgb(co).map(c=>c*f)}
// Compute the face normal directly. City blocks contain thousands of
// wall panels and do not need separate temporary edge and cross vectors.
function faceNormal(a,b,d){
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
  const X=d[0]-a[0],Y=d[1]-a[1],Z=d[2]-a[2];
  const u=y*Z-z*Y,v=z*X-x*Z,w=x*Y-y*X;
  const len=Math.hypot(u,v,w)||1;
  return [u/len,v/len,w/len]
}
export class Batch{
  constructor(dynamic=true){
    if(dynamic){this.pos=[];this.ns=[];this.col=[];this.uv=[]}
    this.tile=[];this.idx=[];this.at()
  }
  at(x=0,y=0,z=0,angle=0){
    this.x=x;this.y=y;this.z=z;this.cos=Math.cos(angle);this.sin=Math.sin(angle);
    return this
  }
  point(x,y,z){return [this.x+x*this.cos-z*this.sin,this.y+y,this.z+x*this.sin+z*this.cos]}
  v(p,n,k,u,v,material){
    const {x,y,z,cos,sin}=this;
    this.pos.push(x+p[0]*cos-p[2]*sin,y+p[1],z+p[0]*sin+p[2]*cos);
    this.ns.push(n[0]*cos-n[2]*sin,n[1],n[0]*sin+n[2]*cos);
    this.uv.push(u,v);this.col.push(k[0],k[1],k[2]);this.tile.push(material)
  }
  quad(a,b,c,d,color=0xffffff,mat=0,w=1,h=1,u=0,v=0,normal=null){
    const n=normal||faceNormal(a,b,d),k=rgb(color),i=this.tile.length;
    // A flat wall has one normal, one tint and one material. Append one
    // face at a time while retaining the dynamic arrays used by landmarks.
    // Subclasses can still supply a different vertex layout for foliage etc.
    if(this.v===Batch.prototype.v){
      const {x,y,z,cos,sin}=this;
      const nx=n[0]*cos-n[2]*sin,ny=n[1],nz=n[0]*sin+n[2]*cos;
      const r=k[0],g=k[1],blue=k[2];
      this.pos.push(x+a[0]*cos-a[2]*sin,y+a[1],z+a[0]*sin+a[2]*cos,
        x+b[0]*cos-b[2]*sin,y+b[1],z+b[0]*sin+b[2]*cos,
        x+c[0]*cos-c[2]*sin,y+c[1],z+c[0]*sin+c[2]*cos,
        x+d[0]*cos-d[2]*sin,y+d[1],z+d[0]*sin+d[2]*cos);
      this.ns.push(nx,ny,nz,nx,ny,nz,nx,ny,nz,nx,ny,nz);
      this.uv.push(u,v,u+w,v,u+w,v+h,u,v+h);
      this.col.push(r,g,blue,r,g,blue,r,g,blue,r,g,blue);
      this.tile.push(mat,mat,mat,mat)
    }else{
      this.v(a,n,k,u,v,mat);this.v(b,n,k,u+w,v,mat);this.v(c,n,k,u+w,v+h,mat);this.v(d,n,k,u,v+h,mat)
    }
    this.idx.push(i,i+1,i+2,i,i+2,i+3);return this
  }
  tri(a,b,c,color,mat=0,w=1,h=1){
    let n=faceNormal(a,b,c),k=rgb(color),i=this.tile.length;
    this.v(a,n,k,0,0,mat);this.v(b,n,k,w,0,mat);this.v(c,n,k,w*.5,h,mat);
    this.idx.push(i,i+1,i+2);return this
  }
  panel(x,y,z,w,h,color,tile=0,s=1,t=1){
    return this.quad([x-w*.5,y-h*.5,z],[x+w*.5,y-h*.5,z],[x+w*.5,y+h*.5,z],[x-w*.5,y+h*.5,z],color,tile,s,t)
  }
  box(x,y,z,w,h,d,color,mat=0,repeat=0,noBottom=false){
    let l=x-w*.5,r=x+w*.5,b=y-h*.5,t=y+h*.5,n=z-d*.5,f=z+d*.5;
    let W=repeat?w/repeat:1,H=repeat?h/repeat:1,D=repeat?d/repeat:1;
    const a=[l,b,f],e=[l,t,f],m=[r,b,f],u=[r,t,f],A=[l,b,n],E=[l,t,n],M=[r,b,n],U=[r,t,n];
    this.quad(a,m,u,e,color,mat,W,H);this.quad(M,A,E,U,color,mat,W,H);
    this.quad(A,a,e,E,color,mat,D,H);this.quad(m,M,U,u,color,mat,D,H);
    this.quad(e,u,U,E,color,mat,W,D);
    if(!noBottom)this.quad(A,M,m,a,color,mat,W,D);
    return this
  }
  tube(a,b,r,s,color,segments=7,tile=0,len=0,caps=false){
    const dir=unit(vec(a,b)),right=unit(cross(dir,Math.abs(dir[1])>.98?[0,0,1]:[0,1,0])),up=cross(dir,right),co=rgb(color);
    const start=this.tile.length,scale=len||1;
    for(let i=0;i<=segments;i++){
      const f=i/segments,C=Math.cos(f*TAU),S=Math.sin(f*TAU);
      const n=[C*right[0]+S*up[0],C*right[1]+S*up[1],C*right[2]+S*up[2]];
      this.v(plus(a,n,r),n,co,f,0,tile);this.v(plus(b,n,s),n,co,f,scale,tile);
      if(i){
        let j=start+2*i;
        this.idx.push(j-2,j,j+1,j-2,j+1,j-1);
      }
    }
    // The cap is flat. Give its perimeter its own normals so horizontal
    // surfaces don't interpolate the side lighting across their diameter.
    if(caps)for(let top=0;top<2;top++){
      const pt=top?b:a,rad=top?s:r;
      if(rad<=0)continue;
      const n=top?dir:dir.map(v=>-v),base=this.tile.length;
      for(let i=0;i<segments;i++){
        const C=Math.cos(i*TAU/segments),S=Math.sin(i*TAU/segments);
        this.v(plus(plus(pt,right,C*rad),up,S*rad),n,co,.5+C*.497,.5+S*.497,tile);
        if(i>1)this.idx.push(base,top?base+i-1:base+i,top?base+i:base+i-1)
      }
    }
    return this
  }
  cyl(x,y,z,r,h,color,n=10,top=r,tile=0,caps=true){
    return this.tube([x,y-h*.5,z],[x,y+h*.5,z],r,top,color,n,tile,tile?h/Math.max(.4,TAU*r):1,caps)
  }
  oval(x,y,z,a,b,d,color,sides=10,rings=6,mat=0,portion=1){
    const start=this.tile.length,co=rgb(color);
    for(let j=0;j<=rings;j++){
      const phi=PI*(.5-portion+j*portion/rings),m=Math.cos(phi),n=Math.sin(phi);
      for(let i=0;i<=sides;i++){
        const c=Math.cos(TAU*i/sides),s=Math.sin(TAU*i/sides);
        this.v([x+a*m*c,y+b*n,z+d*m*s],unit([m*c/a,n/b,m*s/d]),co,i/sides,j/rings,mat);
        if(i&&j){
          const k=start+j*(sides+1)+i;
          this.idx.push(k-sides-2,k-1,k,k-sides-2,k,k-sides-1)
        }
      }
    }
    return this
  }
  ring(x,y,z,r,thick,color,steps=22,sides=5,plane='xy',a=0,b=TAU){
    const start=this.tile.length,co=rgb(color);
    const local=(i,j,k)=>plane==='xy'?[i,j,k]:plane==='zy'?[k,j,i]:[i,k,j];
    for(let i=0;i<=steps;i++){
      let t=a+(b-a)*i/steps,u=Math.cos(t),v=Math.sin(t);
      for(let j=0;j<=sides;j++){
        let q=TAU*j/sides,c=Math.cos(q),s=Math.sin(q),d=r+c*thick;
        this.v(plus([x,y,z],local(d*u,d*v,thick*s)),local(c*u,c*v,s),co,i/steps,j/sides,0);
        if(i&&j){
          const k=start+i*(sides+1)+j;
          this.idx.push(k-sides-2,k-1,k,k-sides-2,k,k-sides-1)
        }
      }
    }
    return this
  }
  flat(rings,y,color,tile=0,repeat=3){
    const lines=rings.map(p=>{
      const pts=[];for(let k=0;k<p.length;k+=2)pts.push(new T.Vector2(p[k],p[k+1]));return pts
    });
    let indices=T.ShapeUtils.triangulateShape(lines[0],lines.slice(1)),start=this.tile.length,co=rgb(color);
    for(const p of lines)for(const v of p)this.v([v.x,y,v.y],[0,1,0],co,v.x/repeat,v.y/repeat,tile);
    for(const [a,b,c] of indices)this.idx.push(start+a,start+c,start+b);
    return this
  }
  geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(this.ns,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    g.setAttribute('tint',new T.Float32BufferAttribute(this.col,3));
    g.setAttribute('tile',new T.Float32BufferAttribute(this.tile,1));
    g.setIndex(this.idx);
    g.computeBoundingSphere();return g
  }
  mesh(material,shadow=true){
    const m=new T.Mesh(this.geometry(),material);
    if(shadow)m.layers.enable(1);
    return m
  }
}
export function release(group){
  group.removeFromParent();group.traverse(o=>{
    if(o.geometry&&!o.userData.shared)o.geometry.dispose();
    if(o.userData.dispose)o.userData.dispose()
  })
}

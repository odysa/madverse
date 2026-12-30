// One building block or one crown/trunk pair at a time. Bound the
// retained workspace to 2 × 32k vertices (5.5 MiB) per active thread.
// Large districts can temporarily outgrow it.
import {Batch} from './mesh.js';

const limit=32768;
const spare=[];
function allocate(n){
  return {pos:new Float64Array(3*n),ns:new Float64Array(3*n),
    col:new Float64Array(3*n),uv:new Float64Array(2*n)}
}

export class DistrictBatch extends Batch{
  constructor(){
    // Supply typed storage for the four dynamic attributes. Indices and
    // material IDs still use the normal mutable lists for local edits.
    super(false);
    this.buffers=spare.pop()??allocate(4096)
  }
  // Roof slopes, bark collars and leaf tips read back previous vertices.
  // Expose only the values already written, in full precision.
  get pos(){return this.buffers.pos.subarray(0,3*this.tile.length)}
  get ns(){return this.buffers.ns.subarray(0,3*this.tile.length)}
  get col(){return this.buffers.col.subarray(0,3*this.tile.length)}
  get uv(){return this.buffers.uv.subarray(0,2*this.tile.length)}
  grow(n){
    const old=this.buffers,next=allocate(2*n);
    for(const key of ['pos','ns','col','uv'])next[key].set(old[key]);
    if(n===limit&&spare.length<2)spare.push(old);
    this.buffers=next
  }
  v(p,n,k,u,v,material){
    const {x,y,z,cos,sin}=this;
    const i=this.tile.length,j=3*i;
    if(j>=this.buffers.pos.length)this.grow(i);
    const b=this.buffers;
    b.pos[j]=x+p[0]*cos-p[2]*sin;b.pos[j+1]=y+p[1];b.pos[j+2]=z+p[0]*sin+p[2]*cos;
    b.ns[j]=n[0]*cos-n[2]*sin;b.ns[j+1]=n[1];b.ns[j+2]=n[0]*sin+n[2]*cos;
    b.col[j]=k[0];b.col[j+1]=k[1];b.col[j+2]=k[2];
    b.uv[2*i]=u;b.uv[2*i+1]=v;
    this.tile.push(material)
  }
  geometry(){
    // Batch copies all four views to final, independently owned buffers.
    const g=super.geometry();
    if(this.buffers.pos.length<=3*limit&&spare.length<2)spare.push(this.buffers);
    this.buffers=null;
    return g
  }
}

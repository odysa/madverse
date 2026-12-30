/** Subdivide large, static architectural meshes without duplicating their
 * vertex streams. A plaza can see one facade without submitting the windows,
 * tilework and railings on the other side of the block. */
import * as T from 'three';
export function subdivide(mesh,size=25){
  if(!mesh)return mesh;
  const g=mesh.geometry;
  if(!g.index||g.index.count<25500||g.boundingSphere.radius<size*.72)return mesh;
  // Line up the partitions with 128 m city blocks. Small cells for
  // individual shops can multiply draw calls even on a short street.
  // Split progressively finer as the number of triangles grows.
  const faces=g.index.count/3;
  if(faces<24400)size=64;
  else if(faces<42000)size=128/3;
  else size=Math.max(size,32);
  const cells=new Map(),p=g.attributes.position.array,ind=g.index.array;
  // Count faces by cell first. Neighbouring faces often share the same
  // bin. Preserve first-seen cell order and the input triangle ordering.
  const bins=new Uint32Array(faces),order=[];
  let last,cell;
  for(let k=0;k<ind.length;k+=3){
    const a=ind[k]*3,b=ind[k+1]*3,c=ind[k+2]*3;
    const x=(p[a]+p[b]+p[c])/(3*size),z=(p[a+2]+p[b+2]+p[c+2])/(3*size);
    const key=Math.floor(x)+65536*Math.floor(z);
    if(last!==key){
      cell=cells.get(key);last=key;
      if(!cell){
        cell={number:order.length,count:0,bounds:new T.Box3()};
        order.push(cell);cells.set(key,cell)
      }
    }
    bins[k/3]=cell.number;
    cell.count+=3;
    const {min,max}=cell.bounds;
    min.x=Math.min(min.x,p[a],p[b],p[c]);max.x=Math.max(max.x,p[a],p[b],p[c]);
    min.y=Math.min(min.y,p[a+1],p[b+1],p[c+1]);max.y=Math.max(max.y,p[a+1],p[b+1],p[c+1]);
    min.z=Math.min(min.z,p[a+2],p[b+2],p[c+2]);max.z=Math.max(max.z,p[a+2],p[b+2],p[c+2])
  }
  if(cells.size<2)return mesh;
  // Fill exact-size typed arrays instead of growing and copying a JS list per cell.
  for(const cell of order){
    cell.indices=new ind.constructor(cell.count);cell.count=0
  }
  for(let k=0;k<ind.length;k+=3){
    const cell=order[bins[k/3]],i=cell.count;
    cell.indices[i]=ind[k];cell.indices[i+1]=ind[k+1];cell.indices[i+2]=ind[k+2];
    cell.count+=3
  }
  const root=new T.Group();
  for(const {indices,bounds} of order){
    const geom=new T.BufferGeometry();
    geom.attributes={...g.attributes};
    geom.setIndex(new T.BufferAttribute(indices,1));
    geom.boundingBox=bounds;
    geom.boundingSphere=bounds.getBoundingSphere(new T.Sphere());
    geom.boundingSphere.radius+=.219;
    const part=new T.Mesh(geom,mesh.material);
    part.layers.mask=mesh.layers.mask;
    part.userData={...mesh.userData};
    root.add(part)
  }
  return root
}

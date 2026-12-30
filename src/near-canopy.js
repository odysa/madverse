import * as T from 'three';
import {trimTips} from './tree-view.js';
import {insertion} from './petiole.js';
import {twigRadius} from './leaf-range.js';
import {makeShoot} from './shoot.js';
import {Batch,unit,cross,plus,vec} from './mesh.js';

// A leaf has an anchored petiole, left and right blades with separate
// normals and an asymmetric curl. Trees instance shared GPU buffers for
// three species, three orientations and two foliage densities.
const templates=new Map();
const short=v=>(v>=6&&v<9)||v>=12;
function branchGeometry(species,variant){
  const key=species*15+variant,paired=variant>=3;
  if(templates.has(key))return templates.get(key);
  const {leaves,wood,scale}=makeShoot(species,variant%3,paired);
  // The projection leaves a margin below the stem. Live geometry joins
  // the supporting wood directly, with no gap at the first knuckle.
  wood[0].p=[0,0,0];
  const b=new Batch(),hinges=[],depth=1.49;
  for(const {p,q,radius:r} of wood){
    const a=unit(cross(vec(p,q),[0,0,1]));
    const c=[.268,.178,.096],n=[.1,.53,.8];
    hinges.push(...p,...p,...q,...q);
    b.quad(plus(p,a,-r),plus(p,a,r),plus(q,a,r*.68),plus(q,a,-r*.68),c,0,1,1,0,0,n);
    // At the scale of a terminal stem the second strip projects below
    // a pixel. Only double the thicker forks behind the blade.
    if(r>.00326){
      const z=[0,0,1];
      hinges.push(...p,...p,...q,...q);
      b.quad(plus(p,z,-r),plus(p,z,r),plus(q,z,r*.68),plus(q,z,-r*.68),c,0,1,1,0,0,[.74,.58,-.31])
    }
  }
  // The dorsal ridge is a free vertex. Six radial faces per specimen
  // let it bow down the midrib and cup across it at the same time. A
  // simple centre fold would still make the tip and root collinear.
  for(const {p,origin,blade,half,normal,tile,curl,color,kept} of leaves){
    if(variant>=9&&!kept)continue;
    const side=unit(half),axis=vec(origin,blade),length=Math.hypot(...axis);
    const [u0,v0]=insertion(tile),arm=Math.hypot(...half),along=unit(axis);
    const seed=p[0]*16.4+p[1]*31.1+blade[2]*45.2;
    const cup=curl*.632-.008*length,turn=.097*length*Math.cos(seed*1.37);
    const bow=length*(.083*Math.sin(seed)-.021),droop=length*.085*Math.sin(seed*.761);
    const mid=.51+.085*Math.cos(seed*1.86),last=b.tile.length;
    const dot=(u,t)=>{
      const v=v0+(1-v0)*t;
      const x=2*(u-(u0+(.5-u0)*t));
      const edge=.551+.449*t;
      const fold=.55*Math.abs(x)+.45*x*x;
      const offset=cup*fold*edge+turn*x*t+4*bow*t*(1-t)+droop*t*t;
      const slope=cup*(.55*Math.sign(x)+.9*x)*edge+turn*t;
      const tip=.449*cup*fold+turn*x+4*bow*(1-2*t)+2*droop*t;
      const n=plus(plus(normal,side,-slope/arm),along,-tip/length);
      // The shader handles the instance matrix. Compensate here for
      // the nonuniform stretch baked into the paired blade below.
      if(paired){n[0]/=scale[0];n[1]/=scale[1];n[2]/=depth}
      const o=plus(plus(origin,axis,v),half,2*u-1);
      const pos=plus(o,normal,offset);
      hinges.push(...p);
      b.v(pos,unit(n),color,u,v,tile)
    };
    dot(u0,0);dot(1,0);dot(1,1);dot(.5,1);dot(0,1);dot(0,0);
    dot(u0+(.5-u0)*mid,mid);
    for(let k=0;k<6;k++)b.idx.push(last+k,last+(k+1)%6,last+6)
  }
  if(paired){
    // Project the very same shoot used by bake-shoots.mjs back into a
    // real volume. Give its outer blades their own unique depth again.
    for(let i=0;i<b.tile.length;i++){
      b.tile[i]+=short(variant)?.375:.25;
      for(const points of [b.pos,hinges]){
        points[i*3]*=scale[0];points[i*3+1]*=scale[1];points[i*3+2]*=depth
      }
    }
  }
  const geom=b.geometry();
  geom.userData.bladeIndices=18;
  // Only the shared templates carry a hinge attribute. When
  // transitioning to a projection, each blade closes toward its own
  // petiole and the branch keeps its full length until the last frame.
  geom.setAttribute('hinge',new T.Float32BufferAttribute(hinges,3));
  templates.set(key,geom);
  return geom
}

// These bases remain tied to their live tree stand. The lower four metres
// of a mature canopy get the most detail. No extra instances survive a
// teleport or a chunk unload.
export function addTip(tips,p,axis,w,tilt,shade,variant){
  const u=unit(axis),ref=Math.abs(u[1])>.96?[1,0,0]:[0,1,0];
  const side=unit(cross(u,ref)),v=cross(u,side);
  const r=plus(side.map(d=>d*Math.cos(tilt)),v,Math.sin(tilt));
  const f=cross(r,u);
  const m=new T.Matrix4().set(
    r[0]*w,axis[0],f[0]*w,p[0],
    r[1]*w,axis[1],f[1]*w,p[1],
    r[2]*w,axis[2],f[2]*w,p[2],
    0,0,0,1);
  tips.push({m,shade,variant,rank:p[1]})
}
const tint=new T.Color(),ball=new T.Sphere(),frustum=new T.Frustum(),pv=new T.Matrix4();
const eye=new T.Vector3();
function inside(t,limit2,mirror,view,folds){
  if(t.root)ball.center.fromArray(t.root);
  else ball.center.setFromMatrixPosition(t.m);
  if(eye.distanceToSquared(ball.center)>limit2)return false;
  if(!view)return true;
  // All shoot templates fit inside r=.64 centred at y=.45, including
  // the common root. Scaling toward the root during a fade stays inside
  // this ball too. A tighter test saves invisible close leaves in the
  // upper crown and beside the camera, especially on the Terrace.
  if(t.root){
    const i=t.offset;
    along.fromBufferAttribute(folds,i+2).sub(ball.center);
    right.fromBufferAttribute(folds,i+5).sub(aux.fromBufferAttribute(folds,i))
  }else{
    along.setFromMatrixColumn(t.m,1);
    right.setFromMatrixColumn(t.m,0)
  }
  ball.center.addScaledVector(along,.45);
  // Stream refresh permits 1.43 m of travel, .60 m of eye-height
  // change, .072 rad of rotation and two degrees of FOV change. Include
  // .1 m of wind displacement, even at the edge of a wide photograph.
  const bound=1.68+.64*Math.sqrt(Math.max(along.lengthSq(),right.lengthSq()));
  ball.radius=bound+.111*eye.distanceTo(ball.center);
  if(frustum.intersectsSphere(ball))return true;
  if(!mirror)return false;
  ball.center.y*=-1;
  ball.radius=bound+.111*eye.distanceTo(ball.center);
  return frustum.intersectsSphere(ball)
}
// Reuse the tree's actual branch basis instead of storing a second
// transform for every twig on the map. Only visible twigs need a matrix.
const right=new T.Vector3(),forward=new T.Vector3(),along=new T.Vector3();
const pivot=new T.Vector3(),aux=new T.Vector3(),matrix=new T.Matrix4();
function basis(group,t){
  if(!t.root)return t.m;
  const points=group.userData.folds,i=t.offset;
  pivot.fromBufferAttribute(points,i+1);
  along.fromBufferAttribute(points,i+2).sub(pivot);
  right.fromBufferAttribute(points,i+5).sub(aux.fromBufferAttribute(points,i));
  forward.crossVectors(right,along).setLength(right.length());
  return matrix.makeBasis(right,along,forward).setPosition(pivot)
}
// Shoots on low lateral branches can fill the frame when looking up.
// They share the parent frame exactly, including the tip and span already
// stored in the crown's fold. A 1/64 flag marks the shorter growth.
export function enrollLaterals(crown,tips,first,ground){
  const {pos,col,tile}=crown;
  for(let i=first;i<tile.length;){
    const code=tile[i],k=(i+1)*3;
    if(code>47.5&&code<60.5&&code%1===.125){i+=4;continue}
    if(code>60.5&&code<69.5&&code%1<.125&&pos[k+1]-ground<15.3){
      const variant=6+(Math.floor(code)-61)%3;
      for(let j=i;j<i+8;j++)tile[j]=code+.25-.015625;
      tips.push({variant,offset:i,root:[pos[k],pos[k+1],pos[k+2]],shade:[col[k],col[k+1],col[k+2]]})
    }
    i+=8
  }
  for(const t of tips)if(t.root&&tile[t.offset]%.25>.0625)t.variant+=6;
}
export function registerTree(group,tree,species,tips,light){
  if(!tips.length)return;
  const {detail=[]}=group.userData;
  const variants=Array.from({length:tips.some(t=>t.variant>=6)?15:tips.some(t=>t.root)?6:3},()=>[]);
  for(const t of tips)variants[t.variant].push(t);
  const active=[];
  function apply(range,mirror,view,pairedRange,shortRange){
    if(range===0){
      for(const m of active)if(m){group.remove(m);m.dispose()}
      active.length=0;return
    }
    for(let v=0;v<variants.length;v++){
      const sources=variants[v],limit=v<3?range:short(v)?shortRange:pairedRange;
      let m=active[v],n=0,dirty=false;
      for(let i=0;i<sources.length;i++){
        const t=sources[i];
        if(!inside(t,limit*limit,mirror,view,group.userData.folds))continue;
        if(!m){
          m=active[v]=new T.InstancedMesh(branchGeometry(species,v),light.plants,sources.length);
          m.userData.shared=true;m.userData.dispose=()=>m.dispose();
          m.userData.ids=[];m.name=v<3?'Leaves':short(v)?'Low leaves':'Outer leaves';
          trimTips(m,v<3?0:short(v)?2:1);
          m.instanceMatrix.setUsage(T.DynamicDrawUsage);
          group.add(m)
        }
        if(m.userData.ids[n]!==i){
          m.setMatrixAt(n,basis(group,t));
          m.setColorAt(n,tint.fromArray(t.shade));
          m.userData.ids[n]=i;
          dirty=true
        }
        n++
      }
      if(m){
        m.visible=n>0;
        if(dirty||n!==m.count){
          m.count=n;
          m.instanceMatrix.needsUpdate=true;
          m.instanceColor.needsUpdate=true;
          if(n)m.computeBoundingSphere()
        }
      }
    }
  }
  let extent=0;
  for(const t of tips){
    const x=t.root?t.root[0]:t.m.elements[12],z=t.root?t.root[2]:t.m.elements[14];
    extent=Math.max(extent,Math.hypot(x-tree[0],z-tree[1]))
  }
  detail.push({x:tree[0],z:tree[1],extent,apply});
  group.userData.detail=detail
}
export function updateCanopy(stands,x,z,q,cam){
  const lens=cam?.isPerspectiveCamera?Math.max(1,Math.min(8,cam.projectionMatrix.elements[5]*.625)):1;
  const range=11+3.6*q+2+1.59;
  const paired=twigRadius(q,lens)+3.48,small=twigRadius(q,lens,true)+3.48;
  if(cam){
    eye.copy(cam.position);
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
  }else eye.set(x,2,z);
  const reflect=!!cam&&q>0&&eye.y<15&&z<135;
  for(const {node,lod} of stands.values()){
    if(lod!==0||!node?.userData.detail)continue;
    for(const tree of node.userData.detail){
      const nearby=Math.hypot(x-tree.x,z-tree.z)<Math.max(range,paired,small)+tree.extent;
      tree.apply(nearby?range:0,reflect,cam,paired,small)
    }
  }
}

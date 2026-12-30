import * as T from 'three';
import {hierarchy,packColor,textureWidth} from './ray-bvh.js';

// Refit only the nearest moving meshes. The immutable campus field stays
// on the GPU. The last few rows of the same atlas contain small skinned
// trees. Rays visit their roots first and never need an extra sampler.
const faceBudget=2000;
const cache=new WeakMap();
const matrices=Array.from({length:15},()=>new T.Matrix4());
export function actorLimit(game){
  return game.compact||!game.light.visitors||game.q===0?0:game.q===1?3:5
}
export function motionRows(count){
  return Math.ceil(count*faceBudget*8/textureWidth)
}

// Sample the diffuse map at the centre of each small triangle. The
// reflected silhouette has the same shape, clothing and pose as the
// distant visible model. This pass omits facial expressions and props.
function swatches(image){
  if(!image||typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');
  const w=canvas.width=144,h=canvas.height=216;
  const g=canvas.getContext('2d',{willReadFrequently:true});
  g.imageSmoothingQuality='high';g.drawImage(image,0,0,w,h);
  const p=g.getImageData(0,0,w,h).data;
  return (u,v,part)=>{
    const x=part?(part-1+u)*.5:u;
    const y=part?v/3:(1+v*2)/3;
    const k=4*(Math.max(0,Math.min(h-1,Math.floor((1-y)*h)))*w+Math.max(0,Math.min(w-1,Math.floor(x*w))));
    return [p[k]/255,p[k+1]/255,p[k+2]/255,p[k+3]/255]
  }
}
function prepare(model){
  if(cache.has(model))return cache.get(model);
  const g=model.distant;
  if(!g||g.index.count>faceBudget*3)return null;
  const idx=g.index.array,{position,uv,region,jointIds,weights,mimic}=g.attributes;
  const pos=position.array;
  const paint=swatches(model.map?.image);
  const source=new Float32Array(idx.length/3*16);
  let count=0;
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2],k=count*16;
    const part=region.getX(a);
    const u=(uv.getX(a)+uv.getX(b)+uv.getX(c))/3;
    const v=(uv.getY(a)+uv.getY(b)+uv.getY(c))/3;
    // Additional layers store linear colour in the three former face
    // channels. Their UVs describe the fabric weave, not an atlas tile.
    const layer=part===0&&mimic?.getW(a)>.5;
    const col=layer?[
      (mimic.getX(a)+mimic.getX(b)+mimic.getX(c))/3,
      (mimic.getY(a)+mimic.getY(b)+mimic.getY(c))/3,
      (mimic.getZ(a)+mimic.getZ(b)+mimic.getZ(c))/3,1
    ]:paint?.(u,v,part)||[.487,.315,.252,1];
    if(part>1&&col[3]<.31)continue;
    for(let j=0;j<3;j++){
      source[k+j]=pos[3*a+j];
      source[k+j+4]=pos[3*b+j]-pos[3*a+j];
      source[k+j+8]=pos[3*c+j]-pos[3*a+j]
    }
    source[k+3]=packColor(...col);
    // The dye mask excludes hands and base layers. Older body streams
    // have no tag in channel three and retain the original waist cutoff.
    if(!part&&!layer)source[k+14]=mimic?.getZ(a)>.9?
      Math.round((mimic.getX(a)+mimic.getX(b)+mimic.getX(c))*85):
      (pos[3*a+1]>model.joints.Pelvis[1]?255:0);
    source[k+15]=i;count++
  }
  const value=meshTemplate(pos,idx,source,count);
  value.joints=jointIds.array;value.weights=weights.array;
  cache.set(model,value);
  return value
}

// Partition a rest pose once. The same refitter handles deforming visitors
// and rigid decks, shafts and blades. Vertex numbers use three-float strides.
export function meshTemplate(pos,idx,source,count){
  const field=hierarchy(source,count),start=field.end*4;
  const faces=new Uint16Array(count*3),colors=new Uint32Array(count);
  const seen=new Set(),fabric=new Uint8Array(count);
  for(let i=0;i<count;i++){
    const from=start+16*i,base=field.data[from+15];
    for(let j=0;j<3;j++){
      const id=idx[base+j];seen.add(id);faces[3*i+j]=3*id
    }
    colors[i]=field.data[from+3];fabric[i]=field.data[from+14]
  }
  return {count,faces,colors,fabric,vertices:Uint16Array.from(seen),
    positions:pos,output:new Float32Array(pos.length),
    nodes:field.data.slice(0,start),size:field.end}
}
export function rigidModel(pos,color,ids){
  const records=new Float32Array(ids.length/3*16);
  for(let i=0,k=0;i<ids.length;i+=3,k+=16){
    const a=ids[i]*3,b=ids[i+1]*3,c=ids[i+2]*3;
    for(let j=0;j<3;j++){
      records[k+j]=pos[a+j];
      records[k+4+j]=pos[b+j]-pos[a+j];
      records[k+8+j]=pos[c+j]-pos[a+j]
    }
    records[k+3]=packColor(color[a],color[a+1],color[a+2]);
    records[k+15]=i
  }
  return meshTemplate(pos,ids,records,ids.length/3)
}
const tints=new WeakMap();
function wardrobe(actor,model){
  const paint=actor.visitor.shader?.uniforms?.coat?.value;
  if(!paint)return model.colors;
  if(tints.has(actor.visitor))return tints.get(actor.visitor);
  const colors=model.colors.slice();
  // Apply the same three-channel transform as the visible jacket. Retain
  // the earlier component-wise dye when an old scene supplies a vector.
  const m=paint.isMatrix3?paint.elements:null;
  for(let i=0;i<colors.length;i++)if(model.fabric[i]){
    const c=colors[i],w=model.fabric[i]/255;
    const r=(c>>16)/255,g=((c>>8)&255)/255,b=(c&255)/255;
    const x=m?m[0]*r+m[3]*g+m[6]*b:paint.x*r;
    const y=m?m[1]*r+m[4]*g+m[7]*b:paint.y*g;
    const z=m?m[2]*r+m[5]*g+m[8]*b:paint.z*b;
    colors[i]=packColor(r+w*(x-r),g+w*(y-g),b+w*(z-b))
  }
  tints.set(actor.visitor,colors);
  return colors
}
function skin(actor,mesh){
  actor.mesh.updateWorldMatrix(true,false);
  const pose=actor.visitor.pose;
  for(let i=0;i<pose.length;i++)matrices[i].multiplyMatrices(actor.mesh.matrixWorld,pose[i]);
  const {vertices,output,positions:p,weights,joints}=mesh;
  for(let i=0;i<vertices.length;i++){
    const k=vertices[i],j=3*k,x=p[j],y=p[j+1],z=p[j+2];
    let X=0,Y=0,Z=0;
    for(let a=k*4;a<k*4+4;a++){
      if(!weights[a])continue;
      const m=matrices[joints[a]].elements,w=weights[a]/255;
      X+=w*(m[0]*x+m[4]*y+m[8]*z+m[12]);
      Y+=w*(m[1]*x+m[5]*y+m[9]*z+m[13]);
      Z+=w*(m[2]*x+m[6]*y+m[10]*z+m[14])
    }
    output[j]=X;output[j+1]=Y;output[j+2]=Z
  }
}
function rigid(matrix,model){
  const {positions:p,vertices,output}=model,m=matrix.elements;
  for(let i=0;i<vertices.length;i++){
    const j=3*vertices[i],x=p[j],y=p[j+1],z=p[j+2];
    output[j]=m[0]*x+m[4]*y+m[8]*z+m[12];
    output[j+1]=m[1]*x+m[5]*y+m[9]*z+m[13];
    output[j+2]=m[2]*x+m[6]*y+m[10]*z+m[14]
  }
}
function appendObject(out,start,end,first,actor,model,matrix){
  if(matrix)rigid(matrix,model);
  else skin(actor,model);
  const {nodes,faces,output:p,count}=model;
  const color=matrix?model.colors:wardrobe(actor,model);
  for(let i=0,k=4*end+first*16;i<count;i++,k+=16){
    const a=faces[3*i],b=faces[3*i+1],c=faces[3*i+2];
    for(let j=0;j<3;j++){
      out[k+j]=p[a+j];out[k+4+j]=p[b+j]-p[a+j];out[k+8+j]=p[c+j]-p[a+j]
    }
    out[k+3]=color[i];
    out[k+7]=out[k+11]=out[k+12]=out[k+13]=out[k+14]=out[k+15]=0
  }
  for(let i=nodes.length-8;i>=0;i-=8){
    const k=4*start+i,f=nodes[i+7];
    out[k+3]=nodes[i+3]+start;
    out[k+7]=f?f+first*8:0;
    if(f){
      for(let axis=0;axis<3;axis++){
        let lo=Infinity,hi=-Infinity;
        for(let j=f>>3,last=j+(f&7);j<last;j++){
          const a=p[faces[3*j]+axis],b=p[faces[3*j+1]+axis],c=p[faces[3*j+2]+axis];
          lo=Math.min(lo,a,b,c);hi=Math.max(hi,a,b,c)
        }
        out[k+axis]=lo-.00075;out[k+axis+4]=hi+.00075
      }
    }else{
      const left=k+8,right=4*out[left+3];
      for(let j=0;j<3;j++){
        out[k+j]=Math.min(out[left+j],out[right+j]);
        out[k+j+4]=Math.max(out[left+j+4],out[right+j+4])
      }
    }
  }
}
export function refitPeople(texture,range,start,actors,limit,extra=[]){
  const data=texture.image.data;
  let end=start,items=[];
  for(const actor of actors){
    if(items.length>=limit)break;
    const model=prepare(actor.visitor.asset);
    if(!model||!model.count)continue;
    items.push({actor,model});end+=model.size
  }
  const people=items.length;
  for(const piece of extra){
    if(piece.model.count>faceBudget)throw Error('Rigid ray geometry exceeds motion budget');
    items.push(piece);end+=piece.model.size
  }
  range.set(0,0);
  if(!items.length)return {people:0,faces:0,rows:0};
  let first=0,node=start;
  for(const {actor,model,matrix} of items){
    appendObject(data,node,end,first,actor,model,matrix);
    node+=model.size;first+=model.count
  }
  const rows=Math.ceil((end+4*first-start)/textureWidth);
  range.set(start,end);
  return {people,faces:first,rows,rigid:extra.length}
}

export class MovingField{
  constructor(){
    this.source=new T.DataTexture(null,textureWidth,1,T.RGBAFormat,T.FloatType);
    this.offset=new T.Vector2()
  }
  upload(renderer,atlas,first,rows){
    // The initial atlas upload already includes the motion data. Later,
    // submit its contiguous rows in one call instead of one call per row.
    if(!rows||!atlas.userData.ready)return;
    const image=this.source.image;
    image.height=rows;
    image.data=atlas.image.data.subarray(4*first,4*(first+rows*textureWidth));
    this.offset.set(0,first/textureWidth);
    try{renderer.copyTextureToTexture(this.source,atlas,null,this.offset)}
    finally{image.data=null}
  }
  update(game,first,limit,extra=[]){
    const u=game.light.u;
    if(!u.rayHeader.value.x||(!limit&&!extra.length)||!first){u.rayMoving.value.set(0,0);return}
    const map=game.life.people.active,near=[],eye=game.camera.position;
    for(const actor of map.values()){
      if(actor.mesh.visible&&actor.visitor?.asset?.distant&&actor.u.alpha.value>.51&&
        actor.mesh.position.distanceToSquared(eye)<14*14)near.push(actor)
    }
    near.sort((a,b)=>a.mesh.position.distanceToSquared(eye)-b.mesh.position.distanceToSquared(eye));
    const t=performance.now();
    const stats=refitPeople(u.rayAtlas.value,u.rayMoving.value,first,near,limit,extra);
    stats.refitMs=performance.now()-t;
    this.upload(game.renderer,u.rayAtlas.value,first,stats.rows);
    this.stats=stats
  }
}

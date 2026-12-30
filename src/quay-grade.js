import {west,flights,lowerFlight,lowerStart,deckLevel,pierEnd} from './waterfront.js';

// The ground is cut away under the Terrace. Its boundary belongs to
// the park and trail on the outside, even though a point precisely on
// that line belongs to a stair in the walkable height function.
export const parkStart=10.22;
const park=new Map([[10,parkStart]]);
for(const {z,n,run} of [{...lowerFlight,z:lowerStart(64)},...flights]){
  // Match both endpoints of the continuous ramps in waterfrontHeight.
  for(const end of [z-run*.5,z+(n-.5)*run])park.set(2*Math.round(end/2),end)
}
const trail=new Map([[-4,west.north],[4,west.north+9.5]]);
const boundaries=[[west.edge,-14,8],[64,10,40],[144,0,10]];

function node(w,x,row){
  if(x===west.edge){
    const z=trail.get(row)??row;
    return [x,w.altitude(x-.000001,z),z]
  }
  // Share the submerged seam with the tile north of Goodspeed. The
  // rest of the bank follows the graded path under the pier landing.
  if(x===144&&row===0)return [x,w.altitude(x,row),row];
  if(row===10)return [x,deckLevel,parkStart];
  const z=x===64?park.get(row)??row:row;
  return [x,w.altitude(x+.000001,z),z]
}

// Both the terrain and the vertical faces use these same straight edges.
export function landingEdges(w){
  return boundaries.map(([x,first,last])=>{
    const vertices=[];
    for(let row=first;row<=last;row+=2){
      if(x===west.edge&&row===-10){
        const toe=pierEnd(x);
        vertices.push([x,-.52,toe],[x,deckLevel,toe+.011])
      }
      vertices.push(node(w,x,row))
    }
    return vertices
  })
}

export function fitLandings(w,x,z,step,points,normals,uv,indices,scale){
  if(x< -128||x>128||z!==0)return;
  const skirt=(128/step+1)**2,span=128*scale+4;
  const put=(i,X,y,Z)=>{
    const a=w.altitude(X-1.5,Z)-w.altitude(X+1.5,Z);
    const b=w.altitude(X,Z-1.5)-w.altitude(X,Z+1.5);
    const d=Math.hypot(a,3,b);
    points[3*i]=X;points[3*i+1]=y;points[3*i+2]=Z;
    normals[3*i]=a/d;normals[3*i+1]=3/d;normals[3*i+2]=b/d;
    uv[2*i]=((X-x)*scale+2)/span;uv[2*i+1]=((Z-z)*scale+2)/span
  };
  const parkRow=Math.max(step,Math.floor(parkStart/step)*step);
  for(let i=0;i<points.length/3;i++){
    let X=points[3*i],row=points[3*i+2],p;
    // Only the coarsest grid lacks a column at the end of the west stairs.
    if(step===16&&X===-16&&Math.abs(row)<=16)X=west.edge;
    if(X>=64&&X<=144&&row===parkRow)p=[X,deckLevel,parkStart];
    else if((X===west.edge&&row>=-14&&row<=8)||(X===144&&row>=0&&row<=8)||
      (X===64&&row>=12&&row<=40))p=node(w,X,row);
    else if(X!==points[3*i])p=[X,w.altitude(X,row),row];
    // Carry the ramp breaks across the approach without moving the
    // original survey rows elsewhere on the trail or in Alumni Park.
    else if((X<west.edge&&X>=-32&&trail.has(row))||(X>64&&X<=72&&park.has(row))){
      const Z=(X<west.edge?trail:park).get(row);
      p=[X,w.altitude(X,Z),Z]
    }
    if(p)put(i,p[0],p[1]-(i>=skirt?Math.min(7,step*.65):0),p[2])
  }
  if(step===2)return;

  // Retain the short boundary segments in coarser terrain tiles. Split
  // just the triangles touching the line, sharing each inserted vertex.
  const lines=landingEdges(w);
  for(let i=0,count=indices.length;i<count;i+=3){
    if(indices[i]>=skirt||indices[i+1]>=skirt||indices[i+2]>=skirt)continue;
    for(let j=0;j<3;j++){
      const a=indices[i+j],b=indices[i+(j+1)%3],c=indices[i+(j+2)%3];
      const X=points[a*3];
      if(X!==points[b*3])continue;
      const line=X===west.edge?lines[0]:X===64?lines[1]:X===144?lines[2]:null;
      if(!line)break;
      const A=points[a*3+2],B=points[b*3+2];
      let prior=a;
      for(let k=0;k<line.length;k++){
        const p=line[A<B?k:line.length-k-1];
        if(p[2]<=Math.min(A,B)||p[2]>=Math.max(A,B))continue;
        if(p.index==null){p.index=points.length/3;put(p.index,...p)}
        indices.push(prior,p.index,c);prior=p.index
      }
      indices[i+j]=prior;
      break
    }
  }
}

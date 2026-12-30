import {dist,clamp,Grid} from './geo.js';

// The Capitol has its own permanent mesh across the water.
const indices=new WeakMap();
export const blockRanges=[115,328];
export const buildingRadius=q=>q===0?580:q===1?875:1190;
export function blocksFor(world){
  let index=indices.get(world);
  if(!index){
    const blocks=new Grid(128),permanent=[];
    for(const b of world.buildings){
      if(b.sharedFacade)continue;
      if(b[0]===26720999)permanent.push(b);
      else blocks.insert(b,b.x,b.z)
    }
    indices.set(world,index={blocks,permanent})
  }
  return index
}

// The title prediction and live stream must agree even at cell edges,
// including equal-distance ties and the exact transition between levels.
export function visitCells(px,pz,size,max,grid,visit){
  const left=Math.floor((px-max)/size),right=Math.floor((px+max)/size);
  const north=Math.floor((pz-max)/size),south=Math.floor((pz+max)/size);
  for(let i=left;i<=right;i++){
    const x=i*size,u=clamp(px,x,x+size);
    for(let j=north;j<=south;j++){
      const z=j*size,items=grid?.get(x,z);
      if(grid&&!items.length)continue;
      const d=dist(px,pz,u,clamp(pz,z,z+size));
      if(d<=max)visit(i,j,x,z,d,items)
    }
  }
}
export function detailLevel(d,ranges){
  let level=0;
  while(level<ranges.length&&d>=ranges[level])level++;
  return level
}

// A known quality lets the title worker use any remaining budget on the
// skyline. Keep the detailed rings first regardless of the view direction.
export function arrivalBlocks(world,{x,z},quality){
  const {blocks}=blocksFor(world),list=[];
  const radius=quality===undefined?blockRanges[1]:buildingRadius(quality);
  visitCells(x,z,blocks.step,radius,blocks,(i,j,x,z,d,items)=>{
    const lod=detailLevel(d,blockRanges);
    if(lod<2||quality!==undefined)list.push({id:'b'+i+'_'+j,kind:'b',items,x,z,d,lod})
  });
  return list.sort((a,b)=>a.d-b.d)
}

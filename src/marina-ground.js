import {marinaEdge,pathLevel,wallZ,stations,wallStart,bankEnd} from './marina-grade.js';

// This tile contains just the marina and the submerged base of the Terrace.
// Link corresponding edges before filling the lawn between them. Fanning
// across a height break would reintroduce a ramp at the quay or on the dock.
export function marinaGround(w,step,scale){
  const positions=[],normals=[],uv=[],indices=[];
  const span=128*scale+4,drop=Math.min(7,step*.65);
  function vertex(x,z,y,nx=0,nz=0){
    const h=Math.hypot(nx,1,nz);
    positions.push(x,y,z);normals.push(nx/h,1/h,nz/h);
    uv.push(((x+128)*scale+2)/span,((z+128)*scale+2)/span);
    return positions.length/3-1
  }
  const zip=(left,right)=>{
    let i=0,j=0;
    while(i+1<left.length||j+1<right.length){
      const a=left[i],b=right[j];
      if(j+1===right.length||i+1<left.length&&positions[3*left[i+1]+2]<=positions[3*right[j+1]+2])
        indices.push(a,left[++i],b);
      else indices.push(a,right[++j],b)
    }
  };
  let last;
  for(const x of stations){
    const X=x===-24?x-.000001:x;
    const edge=marinaEdge(x),end=wallZ(x),level=pathLevel(x);
    const ground=z=>vertex(x,z,w.altitude(X,z),w.altitude(X-.5,z)-w.altitude(X+.5,z),
      w.altitude(X,z-.5)-w.altitude(X,z+.5));
    const water=[];
    if(x< -114.4)for(let z=-40;z<edge-.12;z+=2)water.push(ground(z));
    if(x===-24)water.push(ground(-14),ground(-12));
    const toe=vertex(x,edge-.011,x< -114.4?w.altitude(X,edge-.011):-.52);
    const lip=vertex(x,edge,x< -114.4?w.altitude(X,edge):level);
    water.push(toe);
    const walk=[lip];
    if(x===-24)for(const z of [-10,-8,-6])walk.push(vertex(x,z,level));
    if(x<=bankEnd){
      walk.push(vertex(x,edge+4.15,w.altitude(X,edge+4.15)));
      const spacing=x>=wallStart||x< -114.4?1:2;
      for(let z=Math.ceil((edge+4.16)/spacing)*spacing;z<end;z+=spacing)walk.push(ground(z))
    }
    const lo=vertex(x,end,x>=bankEnd?level:w.altitude(X,end-.000001));
    const hi=x<wallStart?lo:vertex(x,end,w.altitude(X,end+.000001));
    walk.push(lo);
    const bank=[hi];
    const spacing=x>=wallStart&&x<=bankEnd||x>=-34&&x<=-28?1:2;
    for(let z=Math.ceil((end+.001)/spacing)*spacing;z<0;z+=spacing)bank.push(ground(z));
    bank.push(ground(0));
    const skirt=vertex(x,0,w.altitude(X,0)-drop);
    if(last){
      zip(last.water,water);
      // Connect both sides of the level path before the irregular lawn.
      // Their z order alone can pull a sliver of the hill into the path.
      if(x<=bankEnd){
        indices.push(last.lip,last.walk[1],lip,last.walk[1],walk[1],lip);
        zip(last.walk.slice(1),walk.slice(1))
      }else zip(last.walk,walk);
      zip(last.bank,bank);
      indices.push(last.toe,last.lip,toe,last.lip,lip,toe);
      if(hi!==lo||last.hi!==last.lo)indices.push(last.lo,last.hi,lo,last.hi,hi,lo);
      indices.push(last.bank.at(-1),last.skirt,skirt,skirt,bank.at(-1),last.bank.at(-1))
    }else{
      let prev;
      for(const i of [...water,...walk,...bank.slice(1)]){
        const j=vertex(x,positions[i*3+2],positions[i*3+1]-drop);
        if(prev)indices.push(prev.i,prev.j,i,i,prev.j,j);
        prev={i,j}
      }
    }
    last={water,walk,lo,hi,bank,skirt,toe,lip}
  }
  return {positions,normals,uv,indices}
}

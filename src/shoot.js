// Botanical model shared by the close 3D twig meshes and their distant
// orthographic renders. The stem begins at the origin and grows towards +Y.
// Model units are the length of the shoot including its outermost foliage.
import {insertion} from './petiole.js';
import {random,clamp,unit,cross,plus,vec} from './math.js';

const maples=[
  [52,52,52,52,52,53,53,53,56,55,60,48],
  [53,54,54,54,56,56,56,57,57,57,49,49],
  [55,55,58,58,58,58,58,58,58,59,59,60]
];
const shade=(rng)=>.77+.411*rng();
export function makeShoot(species,variant,flat=false){
  const r=random(796137+species*431+variant*1751);
  const wood=[],leaves=[],colors=maples[species];
  const leaf=(p,axis,side,scale,tone)=>{
    const j=colors[Math.floor(colors.length*r())];
    // The orthographic sprays are viewed across a larger footprint
    // than a close 3D shoot. Pack smaller leaflets into those branches
    // instead of enlarging every blade with the projected card.
    const length=(flat?.084+.045*r():.106+.058*r())*scale;
    const width=length*(j===58||j===59?.65:j===60?.76:.97)*(.85+r()*.25);
    const direction=unit(axis);
    let right=unit(cross(direction,Math.abs(direction[2])>.96?[0,1,0]:[0,0,1]));
    const front=unit(cross(right,direction));
    const phi=(r()-.5)*(flat?1.8:2.52);
    right=plus(right.map(d=>d*Math.cos(phi)),front,Math.sin(phi));
    const normal=unit(cross(right,direction));
    const [u,v]=insertion(j);
    const half=right.map(n=>n*width*.5);
    // 'p' remains on the supporting twig. The photograph's lower and
    // upper edge centres are derived from the actual cut end of its stem.
    const origin=plus(plus(p,half,1-2*u),direction,-v*length);
    const blade=plus(origin,direction,length);
    const light=shade(r)*tone;
    const ripeness=.856+.168*clamp(p[1]*1.29);
    leaves.push({p,origin,blade,half,normal,tile:j,curl:(r()-.62)*length*.369,
      color:[light*(species===2?.921:1.)*ripeness,light*(.861+r()*.226),light*(.847+r()*.269)]});
  };
  const trunk=[[0,.008,0]];
  const direction=(r()-.5)*.11;
  const branches=flat?(variant===1?15:14):variant===1?9:10;
  const bend=(r()-.5)*.069;
  for(let i=1;i<=branches;i++){
    const t=i/branches;
    const prev=trunk[i-1];
    const p=[direction*t+Math.sin(t*5.8)*bend+(r()-.5)*.039,.804*t+(r()-.5)*.038,.039*Math.sin(t*4.7)+(r()-.5)*.053];
    trunk.push(p);
    wood.push({p:prev,q:p,radius:.0068-.0048*t});
  }
  const tilt=r()>.5?1:-1;
  for(let i=1;i<=branches;i++){
    const t=i/branches;
    const base=trunk[i],sign=tilt*(i%2===0?1:-1);
    const depth=(r()-.5)*(flat?.237:.431);
    const extent=(flat?.218+.168*r():.207+.154*r())*(1.-.57*t*t);
    const crownHeight=(.161+.165*r())*(1.-.841*t*t);
    const n=(i>branches-2?2:3)+(flat?1:0);
    const arc=(r()-.43)*.13;
    let a=base;
    for(let k=1;k<=n;k++){
      const f=k/n;
      const b=plus(base,[sign*extent,crownHeight,depth],f);
      b[0]+=(r()-.5)*.037;
      b[1]+=arc*Math.sin(Math.PI*f)+(r()-.5)*.049;
      b[2]+=(r()-.5)*.053;
      const dir=unit(vec(a,b));
      wood.push({p:a,q:b,radius:.00391-.00255*f});
      const howMany=k===n?3:r()>(flat?.172:.288)?2:1;
      const size=.879+r()*.154;
      for(let m=0;m<howMany;m++){
        const side=(m===0?-1:m===1?1:0)*sign;
        const axis=[dir[0]+side*dir[1]*1.43+(r()-.5)*.7,dir[1]-side*dir[0]*1.62+(r()-.5)*.81,(flat?.44:1.)*(.49*dir[2]+(r()-.5)*2.72)];
        const origin=plus(b,vec(b,a),m===2?0:r()*.43);
        leaf(origin,axis,side,size*(m===2?.891:1),.821+.21*f+.081*t);
      }
      a=b;
    }
    if(i%2||i>branches-2)leaf(base,[-sign*.48,.76,r()-.5],sign,1.,.88)
  }
  leaf(trunk[branches],[direction,1,.25],0,1,1);
  // Fit the botanical envelope within one isolated mipmapped layer.
  let sx=1,sy=1;
  for(const {origin:p,blade,half} of leaves){
    sx=Math.max(sx,(Math.abs(half[0])+Math.max(Math.abs(p[0]),Math.abs(blade[0])))*2.058);
    sy=Math.max(sy,(Math.abs(half[1])+Math.max(p[1],blade[1]))*1.026);
  }
  // Dry spurs shed in groups. Keep the same leaf-by-leaf decisions in
  // the projected optical field and in the matching near branches.
  if(flat){
    const age=random(80437+(3*species+variant)*397);
    const buds=Array.from({length:22},()=>age());
    for(const leaf of leaves.sort((a,b)=>a.blade[2]-b.blade[2])){
      const [x,y]=leaf.origin;
      const branch=Math.floor(clamp(y)*10)+(x<0?11:0);
      leaf.kept=.63*age()+.37*buds[branch]>.59
    }
  }
  return {leaves,wood,scale:[1/sx,1/sy]};
}

// Both sides of a projected shoot must agree on its viewing angle. A
// deeply twisted corner can otherwise turn edge-on while its neighbour
// still shows a whole blade. Fit the margins to a shallow, known slope
// of about six degrees so the shader can recover the common plane.
export const shootSlope=.104;
function fitAxis(pos,k,j,r,bend,left,right){
  const root=pos[k+3],tip=pos[k+6],axis=tip-root;
  const lo=-r-bend,hi=r-bend;
  pos[k]=root+lo;pos[j]=root+hi;
  pos[k+9]=tip+.963*lo+left*axis;
  pos[j+3]=tip+.963*hi+right*axis
}
export function fitProjections({pos:p,tile,sharedRib},first=0){
  for(let i=first;i<tile.length;i+=4){
    const id=tile[i];
    if(id<=60.5||id>=69.5||id%1===0)continue;
    // Both layouts keep the root and leader at 1 and 2. The
    // right margin starts at 5 in a matched close shoot, otherwise 4.
    const k=i*3,j=k+(sharedRib?12:15);
    const a=p[k+6]-p[k+3],b=p[k+7]-p[k+4],c=p[k+8]-p[k+5];
    const x=(p[j]-p[k])*.5,y=(p[j+1]-p[k+1])*.5,z=(p[j+2]-p[k+2])*.5;
    const inv=1/(a*a+b*b+c*c||1),depth=shootSlope*Math.sqrt(inv);
    // Retain some of each tip's droop along the stem. Lateral taper
    // approaches the orthographic width of the paired three-dimensional shoot.
    const left=.38*inv*((p[k+9]-p[k+6])*a+(p[k+10]-p[k+7])*b+(p[k+11]-p[k+8])*c);
    const right=.38*inv*((p[j+3]-p[k+6])*a+(p[j+4]-p[k+7])*b+(p[j+5]-p[k+8])*c);
    fitAxis(p,k,j,x,(y*c-z*b)*depth,left,right);
    fitAxis(p,k+1,j+1,y,(z*a-x*c)*depth,left,right);
    fitAxis(p,k+2,j+2,z,(x*b-y*a)*depth,left,right);
    i+=sharedRib?2:4
  }
}

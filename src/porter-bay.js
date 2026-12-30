// A glimpse into the boathouse, seen through one of the raised panels.
// Original hull profiles, folding supports and blade shapes. Reference
// https://www.vjaa.com/porter-boathouse/ collection images 3, 6 and 8
// https://news.wisc.edu/content/uploads/2023/10/Fall_campus_2023-10-17JM_3640.jpg
import {shade,unit} from './mesh.js';
import {ENAMEL,MILK_GLASS,CUT_STONE} from './landmark-surfaces.js';

const red=0xb52a29,steel=0x73736a,carbon=0x242729;
const wall=2.465,depth=10.69,height=4.107;

// The surveyed height field continues to rise inside the closed footprint.
// Compress the last few metres of the view, keeping all of the visible
// rack ends above that surface. The long stern sections disappear in shade.
function storage(m,x,z){
  const scale=d=>1-.043*d;
  const point=(u,h,d)=>[x+u*scale(d),-2.661+d*.153+h*scale(d),z-d];
  const fade=d=>1.044-.072*d;
  const rod=(a,b,r,co,n=4)=>m.tube(point(...a),point(...b),r*scale(a[2]),r*scale(b[2]),
    shade(co,fade((a[2]+b[2])/2)),n,ENAMEL);
  const box=(u,h,d,w,t,len,co,mat=ENAMEL)=>{
    const f=scale(d);
    m.box(...point(u,h,d),w*f,t*f,len,shade(co,fade(d)),mat)
  };
  return {point,rod,box,fade,scale}
}

function shell(m,room,offset,level,front,paint,upturned){
  const {point,rod,scale,fade}=room;
  const s=upturned?1:-1;
  const p=(u,h,d)=>point(offset+u,level+s*h,front+d);
  const width=[0,.71,.959,1,1,.945,.652,0,-.652,-.945,-1,-1,-.959,-.71];
  const y=[-.015,-.015,-.011,.061,.201,.518,.83,1,.83,.518,.201,.061,-.011,-.015];
  const sections=[[0,.026,.049],[.196,.046,.091],[1.125,.107,.171],[2.314,.184,.204],
    [3.187,.241,.224],[4.957,.273,.237],[7.79,.277,.239],[depth-front+.008,.273,.239]];
  const start=m.tile.length,n=width.length;
  for(let j=0;j<sections.length;j++){
    const [d,a,b]=sections[j],light=fade(d+front);
    for(let i=0;i<n;i++){
      const k=(i+n-1)%n,l=(i+1)%n;
      const normal=unit([(y[l]-y[k])*b,s*(width[k]-width[l])*a,j<4?.104:.012]);
      const trim=i<=2||i>=12;
      const co=trim?(d>3?carbon:0xa92f2c):paint;
      m.v(p(a*width[i],b*y[i],d),normal,shade(co,light),i/n,d,ENAMEL);
      if(!j)continue;
      const q=start+n*j+i,r=start+n*j+l;
      if(s>0)m.idx.push(q-n,q,r,r,r-n,q-n);
      else m.idx.push(q-n,r,q,r,q-n,r-n)
    }
  }
  const ball=p(0,.012,0),radius=.044*scale(front);
  m.tube([ball[0],ball[1],ball[2]-.08],ball,radius,.013,0xede4cd,6,ENAMEL,1,true);
  // Blade riggers sit alternately to port and starboard on sweep shells.
  // A narrow brace, main arm and oarlock are visible past the bow.
  for(let j=0;j<3;j++){
    const side=(j%2===0?1:-1)*(offset>0?-1:1);
    const d=front+3.424+1.39*j;
    const gate=[offset+side*.887,level-s*.209,d];
    for(const shift of [-.497,.404]){
      rod([offset+side*.247,level+s*.068,d+shift],gate,shift<0?.023:.014,carbon)
    }
    rod(gate,[gate[0],level-s*.332,d],.026,steel);
    if(!upturned)room.box(offset,level+.023,d-.274,.298,.05,.244,carbon);
  }
}

function rack(m,room,s){
  const {rod,box}=room;
  for(const d of [2.989,6.584,9.804]){
    box(1.84*s,2.033,d,.104,4.057,.102,0x973728);
    box(1.84*s,.058,d,.39,.212,.286,steel);
    for(const h of [.665,1.58,2.529]){
      box(1.298*s,h-.046,d,1.188,.098,.094,0x9c3325);
      const cradle=d<3.1&&((s>0&&h<1)||(s<0&&h>2));
      box(1.21*s,h+(cradle?.051:.021),d,.82,cradle?.106:.044,.113,carbon);
      rod([1.79*s,h-.402,d],[1.17*s,h-.065,d],.036,red)
    }
  }
}

function oars(m,room,s){
  const {point,box,rod}=room;
  for(let i=0;i<4;i++){
    const d=1.301+.361*i;
    const x=2.241*s;
    rod([x,.234,d],[x,3.043,d],.024,carbon);
    rod([x,.045,d],[x,.417,d],.032,0xb18a54);
    rod([x,1.147,d],[x,1.406,d],.039,0xb0ac67);
    const blade=(k,h)=>point(x-.084*s*k,h,d+k*.156);
    m.quad(blade(-.143,2.872),blade(.131,2.872),blade(.797,3.516),blade(-.956,3.414),
      i%2?0xb6291e:0xd24227,ENAMEL,1,1,0,0,unit([-s,.06,.135]))
  }
  box(2.237*s,1.043,1.843,.086,.129,1.607,red);
  rod([2.237*s,.047,.978],[2.237*s,.047,2.648],.086,steel);
  for(const d of [1.147,2.537]){
    rod([2.237*s,1.043,d],[wall*s,1.043,d],.055,red);
    box(2.237*s,.073,d,.295,.195,.221,steel)
  }
}

function enclosure(m,room){
  const {point,rod,box}=room;
  // Shadow falloff follows the jamb and overhead lintel. Use vertex
  // data for the falloff so this adds no lights or extra draw calls.
  const span=(a,b,c,d,near,far,mat=CUT_STONE)=>{
    const p=point(...a),q=point(...b),r=point(...c),s=point(...d);
    m.quad(p,q,r,s,near,mat);
    const tint=shade(far,1),colors=m.col;
    for(let i=0;i<6;i++)colors[colors.length-6+i]=tint[i%3]
  };
  // The racks and the pipes on each side shade the polished center aisle.
  const aisle=[-wall,-1.85,-.733,-.339,.339,.733,1.85,wall];
  const floorTint=[.517,.663,.766,.949,1,.824,.661,.517];
  for(let i=0;i<aisle.length-1;i++){
    const start=m.tile.length;
    for(const [j,d] of [[i,0],[i+1,0],[i+1,depth],[i,depth]]){
      const color=d===0?0xada28b:0x392e25;
      m.v(point(aisle[j],0,d),unit([0,1,.153]),shade(color,floorTint[j]),aisle[j],d,CUT_STONE)
    }
    m.idx.push(start,start+1,start+2,start,start+2,start+3)
  }
  span([wall,height,0],[-wall,height,0],[-wall,height,depth],[wall,height,depth],0x807365,0x2a211b);
  for(const s of [-1,1]){
    span([s*wall,s===1?0:height,0],[s*wall,s===1?height:0,0],[s*wall,s===1?height:0,depth],
      [s*wall,s===1?0:height,depth],0xbca98e,0x3a301f)
  }
  m.quad(point(-wall,0,depth),point(wall,0,depth),point(wall,height,depth),point(-wall,height,depth),0x292316);
  for(const d of [2.607,6.294,9.836]){
    box(0,height-.064,d,2*wall,.131,.185,0x737064,CUT_STONE);
    box(0,height-.264,d,1.966,.093,.179,0x989688);
    box(0,height-.297,d,1.886,.063,.188,0xffefc9,MILK_GLASS);
    for(const s of [-1,1])rod([s*.727,height-.225,d],[s*.727,height,d],.018,steel)
  }
  for(const s of [-1,1]){
    rod([s*1.53,3.197,.102],[s*1.53,3.197,3.735],.052,steel);
    rod([s*.935,height-.133,.101],[s*.935,height-.133,depth],.028,steel)
  }
}

export function boatRoom(m,x,b,t,z,lod){
  if(lod){
    m.panel(x,(b+t)*.5,z,3.09,t-b,0x31281e);
    if(lod===1){
      for(const h of [-1.81,-.982,-.186])for(const side of [-1,1])
        m.panel(x+side*1.26,h,z+.024,.485,.166,side<0?0xb0a995:0x918575)
    }
    return
  }
  const room=storage(m,x,z);
  // Complete the threshold, lintel, side rebates and the inside of the
  // concrete face around the open bay.
  m.quad([x-1.545,b,z],[x+1.545,b,z],room.point(1.545,0,0),room.point(-1.545,0,0),0x968573,CUT_STONE);
  for(const s of [-1,1]){
    m.panel(x+s*(wall+1.545)/2,-.607,z,wall-1.545,4.11,0x635c4f);
    m.box(x+s*1.517,(b+t)*.5,z-.042,.076,t-b,.101,steel,ENAMEL)
  }
  m.panel(x,t+.568,z,3.094,1.136,0x584e41);
  m.box(x,t-.048,z-.006,3.001,.107,.145,0xbcb9aa,ENAMEL);
  m.box(x,t-.106,z-.006,2.991,.024,.131,carbon);
  enclosure(m,room);
  for(const side of [-1,1])rack(m,room,side);
  oars(m,room,-1);
  shell(m,room,-1.167,.709,.748,0xf7f1df,true);
  shell(m,room,-1.167,1.624,.271,0xebe7dd,true);
  shell(m,room,-1.167,2.801,1.227,red,false);
  shell(m,room,1.167,.941,1.297,0x263843,false);
  shell(m,room,1.167,1.624,.94,0xeeeae4,true);
  shell(m,room,1.167,2.573,.454,0xfcf9ec,true)
}

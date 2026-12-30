import {closeSurface} from './closeup.js';
import {physicallyBased} from './surface.js';
import {Batch,shade,unit,vec,plus,cross,rgb} from './mesh.js';
import {random,PI,TAU} from './geo.js';
import {waterline,deckLevel,topOfStairs,lowerStart,lowerFlight,seats,stepRun,
  flights,center,stageRadius,arc,west,pierEnd,sideStairs} from './waterfront.js';
import {common,relief,material,objVert} from './light.js';
import {landingEdges,parkStart} from './quay-grade.js';
import {marina} from './marina.js';

// Lake-facing stone darkens where it is regularly wet. Give the cut blocks
// independent end joints, beveled nosing and a narrow shadow at the rear.
const paving=common+relief+physicallyBased+closeSurface+`
varying vec3 vP,vN,vColor;
varying vec2 vUv;
varying float vTile;
float crack(float x,float w){
  float span=fwidth(x)*.63+.0001;
  return 1.-smoothstep(w-span,w+span,abs(fract(x-.5)-.5));
}
void main(){
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP);
  vec2 p=vP.xz;
  float id=floor(vTile+.5);
  // The cut ends run north-south, perpendicular to the long risers.
  float tile=id==4.&&abs(N.z)<.0001?p.y:dot(p,vec2(.98116,.19318));
  float ripple=tex(31.,p*.159+vP.y*.077).r-.5;
  float value=1.;
  vec3 col;
  float grain=0.,wet=0.;
  vec2 matUV=vec2(0.),castUV=p/1.469;
  vec2 slabUV=castUV;
  bool face=id==1.||id==4.;
  if(id==3.){
    vec2 grid=mat2(.99982,-.018,.018,.99982)*p/1.817;
    vec3 sand=tex(37.,grid).rgb;
    matUV=grid;
    vec3 fine=tex(2.,p*.726).rgb;
    vec4 slab=closeSample(5.,slabUV,vP,N,.0032);
    fine=mix(fine,slab.rgb,.841);
    float j=max(crack(grid.x,.0037),crack(grid.y,.0037));
    float grout=max(crack(grid.x,.0118),crack(grid.y,.0118));
    col=mix(vec3(.73,.718,.663),mix(sand,fine,.483),.885)*vec3(1.047,1.039,1.021);
    // Evaluate cavities and roughness from the scan at the displaced
    // position. Colour variation is not a height map. Differentiating
    // fine aggregate at high magnification used to leave 2 px speckles.
    grain=-j*.42-grout*.24;
    value=(.962+.068*hash12(floor(grid))+.08*ripple)*(1.-.32*j-.082*grout);
  }else{
    vec2 uv=face?vec2(tile*.475,vP.y*.61):p*.514;
    vec3 worn=tex(37.,uv+.019*ripple).rgb;
    matUV=uv*.87+.181;
    vec3 rough=tex(5.,uv*.87+.181).rgb;
    vec3 fine=tex(10.,uv*.469).rgb;
    bool shore=id<=2.;
    col=mix(worn,mix(rough,fine,.53),shore?.52:.33);
    col*=shore?vec3(.918,.913,.893):vec3(1.048,1.044,1.028);
    grain=worn.g+rough.r*.62;
    float crest=min(vUv.x,1.-vUv.x);
    float edge=smoothstep(.0007,.0037+fwidth(vUv.x)*.53,crest);
    float cavity=smoothstep(-.015,.072,vUv.y);
    value=(.68+.32*edge)*(.84+.16*cavity);
    if(!face)value*=.821+.179*smoothstep(.0,.148,1.-vUv.y);
    if(shore){
      float wetLine=.238+(.38-col.g)*.427+.133*ripple;
      wet=1.-smoothstep(wetLine-.198,wetLine+.125,vP.y);
      float stain=(1.-smoothstep(.45,.675,col.g+.18*ripple))*.57+.08;
      col=mix(col,vec3(.31,.305,.29)*(.731+grain*.418),stain*(face?.82:.43));
      col=mix(col,col*vec3(.571,.694,.487),wet);
      float lichen=smoothstep(.52,.785,grain*.617+ripple*.99)*(.15+.65*wet);
      col=mix(col,vec3(.264,.337,.094),lichen);
    }
  }
  col*=value*vColor;
  float d=length(cameraPosition-vP);
  float sh=visibility(vP,N);
  float nearStone=1.-smoothstep(8.,31.,d);
  vec4 micro=properties(id==3.?0.:5.,matUV);
  float gloss=mix(.481,.977,wet);
  float rough=mix(min(.86,micro.b),.313,wet);
  N=texturedNormal(vP,N,matUV,micro.xy,nearStone*(id==3.?.934:.65));
  if(id==3.&&nearStone>.0){
    vec4 grainProperties=textureGrad(reliefMap,vec3(slabUV,21.),dFdx(castUV),dFdy(castUV));
    N=texturedNormal(vP,N,castUV,grainProperties.xy,nearStone*.839);
    rough=mix(rough,grainProperties.b,.674*nearStone);
    micro.a=mix(micro.a,grainProperties.a,.681*nearStone);
  }
  N=surfaceNormal(vP,N,grain,nearStone*.0098);
  vec3 result=daylight(col,N,vP,sh,rough,.421+micro.a*.579,gloss);
  vec3 reflected=reflect(-V,N);
  float fres=pow(1.-sat(dot(V,N)),4.);
  result+=fres*(.019+wet*.185)*skybox(reflected);
  result+=vec3(1.,.88,.704)*pow(sat(dot(reflected,sun)),43.)*sh*(.034+wet*.23);
  gl_FragColor=vec4(fogged(result,vP),1.);
}`;

const up=[0,1,0];
function horizontal(b,x,X,z,Z,c,C,y,k,kind=3){
  b.span([x,y,z],[X,y,Z],[X,y,C],[x,y,c],k,kind,1,1,0,0,up)
}
function face(b,x,X,z,Z,lo,hi,k,kind=4,u=0,width=1){
  const h=.011,zn=unit([Z-z,0,x-X]);
  b.quad([x,lo,z],[X,lo,Z],[X,hi-h,Z],[x,hi-h,z],k,kind,width,1,u,0,zn);
  b.span([x,hi-h,z],[X,hi-h,Z],[X,hi,Z+h],[x,hi,z+h],
    shade(k,1.097),kind,width,1,u,0,unit([zn[0],1.07,zn[2]]));
}
function stair(b,x,X,z,Z,y,top,count,run,k){
  for(let j=0;j<count;j++){
    const lo=y+(top-y)*j/count,hi=y+(top-y)*(j+1)/count;
    const a=z+j*run,c=Z+j*run;
    face(b,x,X,a,c,lo,hi,shade(k,.87));
    horizontal(b,x,X,a+.011,c+.011,a+run,c+run,hi,k,5)
  }
}
function seatWall(b,x,X,z,Z,k){
  // At the west dock the promenade reaches the end of the boards.
  // Keep the first tread and the part of the second under the deck.
  const dock=X<=west.pierEdge;
  let low=-.421;
  for(let i=0;i<(dock?2:3);i++){
    const a=z+i*stepRun,c=Z+i*stepRun;
    face(b,x,X,a,c,low,seats[i],shade(k,.898),1);
    const last=dock&&i===1;
    horizontal(b,x,X,a+.011,c+.011,last?pierEnd(x):a+stepRun,last?pierEnd(X):c+stepRun,seats[i],k,2);
    low=seats[i]
  }
  face(b,x,X,dock?pierEnd(x):z+3*stepRun,dock?pierEnd(X):Z+3*stepRun,low,deckLevel,k,1)
}
// Sample the rounded stage lip in angle space. Stop the fine subdivisions
// at the two landings so the straight seating and upper stairs can share
// the same broad stone joints as the rest of the promenade.
const arcSegments=40;
function stageApron(b,x,X){
  const angle=q=>Math.acos((center-q)/stageRadius);
  const start=angle(x),end=angle(X);
  const segment=t=>Math.round(arcSegments*t/PI);
  const left=start===0,right=end===PI;
  const n=segment(end)-segment(start)+(left||right?2:0);
  let a=x,z=arc(x);
  for(let i=1;i<=n;i++){
    // The first few centimetres at either end are almost vertical in
    // plan. Tighten those chords to match the analytic collision curve.
    const t=i/n;
    const fraction=left?t*t:right?t*(2-t):t;
    const c=i===n?X:center-stageRadius*Math.cos(start+(end-start)*fraction);
    const Z=arc(c),front=3*stepRun+.011;
    horizontal(b,a,c,waterline(a)+front,waterline(c)+front,z,Z,deckLevel,0xffffff);
    face(b,a,c,z,Z,deckLevel,topOfStairs,0xd1c6b5,4,(i-1)/n,1/n);
    horizontal(b,a,c,z+.011,Z+.011,flights[0].z,flights[0].z,topOfStairs,0xffffff);
    a=c;z=Z
  }
}
function pavingSection(b,x,X,r){
  const z=waterline(x),Z=waterline(X);
  const stone=shade(0xf8f7f5,.911+.153*r());
  seatWall(b,x,X,z,Z,stone);
  const mid=(x+X)*.5;
  const plaza=mid<64;
  if(mid<west.corner){
    const {north,upper,n,run,landing,top}=west;
    const dock=X<=west.pierEdge;
    horizontal(b,x,X,(dock?pierEnd(x):z+stepRun*3)+.011,(dock?pierEnd(X):Z+stepRun*3)+.011,north,north,deckLevel,0xffffff);
    stair(b,x,X,north,north,deckLevel,landing,n,run,stone);
    horizontal(b,x,X,north+n*run,north+n*run,upper,upper,landing,0xffffff);
    stair(b,x,X,upper,upper,landing,top,n,run,stone);
    horizontal(b,x,X,upper+n*run,upper+n*run,40,40,top,0xffffff);
    return
  }
  const curved=plaza&&Math.abs(mid-center)<stageRadius;
  const white=0xffffff;
  let y=topOfStairs,start=flights[0].z,end=start;
  if(curved)stageApron(b,x,X);
  else{
    const a=plaza?lowerStart(x):parkStart,c=plaza?lowerStart(X):parkStart;
    horizontal(b,x,X,z+stepRun*3+.011,Z+stepRun*3+.011,a,c,deckLevel,white);
    if(!plaza)return;
    const {n,run}=lowerFlight;
    stair(b,x,X,a,c,deckLevel,topOfStairs,n,run,stone);
    start=a+n*run;end=c+n*run
  }
  if(mid<west.join){
    // The west cross stair runs along X. Cut a genuine opening in the
    // central slab instead of putting another surface on top of it.
    horizontal(b,x,X,start,end,west.sideFirst,west.sideFirst,y,white);
    start=end=west.sideLast
  }
  for(const f of flights){
    if(start<f.z||end<f.z)horizontal(b,x,X,start,end,f.z,f.z,y,white);
    stair(b,x,X,f.z,f.z,y,f.top,f.n,f.run,stone);
    start=end=f.z+f.n*f.run;y=f.top
  }
  horizontal(b,x,X,start,end,40,40,4.26,white);
}
// Collect the actual ends of each tread, bevel and landing where they
// meet another flight or the sloping approach. The bandstand's curved
// edge in particular cannot be reconstructed by offset height samples.
class Quay extends Batch{
  joins=new Map([west.edge,west.pierEdge,west.corner,center-stageRadius,center+stageRadius,64,144]
    .map(x=>[x,{left:[],right:[]}]));
  span(a,b,c,d,...style){
    this.joins.get(a[0])?.right.push([a,d]);
    this.joins.get(b[0])?.left.push([b,c]);
    this.quad(a,b,c,d,...style)
  }
  close(w){
    for(const line of landingEdges(w)){
      const x=line[0][0],join=this.joins.get(x);
      const side=x===west.edge?join.left:join.right;
      for(let k=1;k<line.length;k++)side.push([line[k-1],line[k]])
    }
    const at=(a,b,z)=>a[1]+(b[1]-a[1])*(z-a[2])/(b[2]-a[2]);
    for(const [x,{left,right}] of this.joins){
      let i=0,j=0;
      while(i<left.length&&j<right.length){
        const [a,b]=left[i],[c,d]=right[j];
        const z=Math.max(a[2],c[2]),Z=Math.min(b[2],d[2]);
        if(Z>z+.000001)this.wall(x,z,Z,at(a,b,z),at(a,b,Z),at(c,d,z),at(c,d,Z));
        if(b[2]<=d[2])i++;
        if(d[2]<=b[2])j++
      }
    }
    this.joins.clear()
  }
  wall(x,z,Z,l,L,r,R){
    const a=l-r,b=L-R;
    if(Math.max(Math.abs(a),Math.abs(b))<.000001)return;
    // The approach crosses a step midway through each horizontal face.
    // Split there to keep the triangle on the exposed side in both halves.
    if(a*b<0){
      const t=a/(a-b),middle=z+t*(Z-z),y=l+t*(L-l);
      this.wall(x,z,middle,l,y,r,y);
      this.wall(x,middle,Z,y,L,y,R);
      return
    }
    const joint=Z-z>.05;
    this.quad([x,Math.min(l,r)-.004,z],[x,Math.min(L,R)-.004,Z],
      [x,Math.max(L,R),Z],[x,Math.max(l,r),z],
      0xddd9cc,4,joint?1:0,1,joint?0:.5,0,[a+b>0?1:-1,0,0])
  }
}
export function shorePaving(group,w,light){
  const b=new Quay(),r=random(8473);
  const xs=[west.edge,west.pierEdge,west.corner,west.join,8,center-stageRadius,center+stageRadius,55.7,64,66.4,83.4,95.1,114.5,124.9,140.8,144];
  for(let j=1;j<xs.length;j++){
    const a=xs[j-1],d=xs[j]-a;
    const count=Math.max(1,Math.round(d/(a>=55.7?1.38:2.08)));
    for(let i=0;i<count;i++)pavingSection(b,a+d*i/count,a+d*(i+1)/count,r);
    // Preserve the seed sequence for every block east of the bandstand.
    if(a===center-stageRadius)for(let i=count;i<arcSegments;i++)r()
  }
  b.close(w);
  const rails=new Batch();
  westAccess(b,rails,w);
  for(const x of [center-stageRadius,center+stageRadius]){
    // A crosswise jump through the stage cheek can span several risers.
    for(let z=lowerStart(x)+.04;z<arc(x)+.2;z+=.126)w.circle(x,z,.061,'railing')
  }
  const handrails=rails.mesh(light.solid);
  handrails.name='West landing and cross stair rails';group.add(handrails);
  const shader=material(light.u,objVert,paving);
  const m=b.mesh(shader);m.name='Granite seating steps and level promenades';
  group.add(m);
  marina(group,w,light)
}

// Bend the handrail into its end posts. Each elbow is tangent to both
// straight runs, including the turn from the top landing onto the side stair.
const steel=0x797a74;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function bentRail(m,path,r,sides){
  const start=m.tile.length,color=rgb(steel);
  let axis,side;
  function ring(p,t){
    // Parallel transport keeps the same seam around the horizontal turn.
    if(!side)side=unit(cross(t,Math.abs(t[2])>.9?[1,0,0]:[0,0,1]));
    else side=plus(side,plus(axis,t),-dot(side,t)/(1+dot(axis,t)));
    axis=t;
    const across=cross(t,side),k=m.tile.length;
    for(let i=0;i<sides;i++){
      const a=TAU*i/sides,c=Math.cos(a),n=plus(side.map(v=>v*c),across,Math.sin(a));
      m.v(plus(p,n,r),n,color,0,0,0);
      if(k>start){
        const j=k+i,l=k+(i+1)%sides;
        m.idx.push(j-sides,l-sides,l,j-sides,l,j)
      }
    }
  }
  ring(path[0],unit(vec(path[0],path[1])));
  for(let i=1;i<path.length-1;i++){
    const p=path[i],u=unit(vec(path[i-1],p)),v=unit(vec(p,path[i+1]));
    const theta=Math.acos(dot(u,v)),count=Math.ceil(theta/(sides===12?.28:.43)),radius=.094;
    const normal=unit(cross(cross(u,v),u));
    const a=plus(p,u,-radius*Math.tan(theta/2));
    for(let j=0;j<=count;j++){
      const c=Math.cos(theta*j/count),s=Math.sin(theta*j/count);
      ring(plus(plus(a,u,radius*s),normal,radius*(1-c)),plus(u.map(q=>q*c),normal,s))
    }
  }
  ring(path.at(-1),unit(vec(path.at(-2),path.at(-1))))
}

// Keep the painted shoe's lower rim inside the stone. A swept bevel catches
// light along the rolled edge without a second overlapping cylinder.
function railFoot(m,[x,y,z],dock){
  const sides=dock?12:8,k=m.tile.length,r=dock?.064:.043;
  const rim=[[r,-.004,0,0x373a37]];
  if(dock)rim.push([r,.017,.22,0x484d4b]);
  rim.push([r-.008,.025,.82,0x666b66],[.019,.025,1,0x494c48]);
  for(const [radius,h,t,c] of rim){
    const first=m.tile.length;
    for(let i=0;i<sides;i++){
      const a=i*TAU/sides,u=Math.cos(a),v=Math.sin(a);
      m.v([x+radius*u,y+h,z+radius*v],unit([u*(1-t),t,v*(1-t)]),rgb(c),0,0,0);
      if(first>k){
        const j=first+i,l=first+(i+1)%sides;
        m.idx.push(j-sides,j,l,j-sides,l,l-sides)
      }
    }
  }
}

// Connect the upper forecourt to the path beside the Brat Stand.
// Handrail posts and the retaining cheeks are also collision geometry.
function westAccess(b,m,w){
  const {corner,join,edge,sideCount:n,sideFirst:A,sideLast:B,top}=west;
  const run=(join-corner)/n;
  for(let j=0;j<n;j++){
    const x=join-j*run,X=x-run,y=sideStairs(x-run*.5);
    const lo=sideStairs(x+.002);
    const k=shade(0xe6e3da,.979+.034*Math.cos(j*7.3));
    for(let i=0;i<4;i++){
      const a=A+(B-A)*i/4,c=A+(B-A)*(i+1)/4;
      b.quad([x,lo,a],[x,lo,c],[x,y-.011,c],[x,y-.011,a],shade(k,.827),4,1,1,0,0,[1,0,0]);
      b.quad([x,y-.011,a],[x,y-.011,c],[x-.011,y,c],[x-.011,y,a],k,4,1,1,0,0,[.707,.707,0]);
      horizontal(b,X,x-.011,a,a,c,c,y,k,5)
    }
    for(const z of [A,B]){
      const dir=z===A?-1:1;
      b.quad([X,topOfStairs-.018,z],[x,topOfStairs-.018,z],[x,y,z],[X,y,z],
        0xddd9cc,4,1,1,0,0,[0,0,dir]);
      horizontal(b,X,x,z-.092,z-.092,z+.092,z+.092,y+.024,0xc9c4b5)
    }
  }
  // Keep the original continuous collision bands independent of post spacing.
  function barrier(x,z,X,Z){
    const dx=X-x,dz=Z-z,L=Math.hypot(dx,dz);
    for(let i=0;i<=Math.ceil(L/.145);i++){
      const t=Math.min(1,i*.145/L);
      w.circle(x+dx*t,z+dz*t,.068,'wall',{height:1})
    }
  }
  function rail(points,dock=false){
    const feet=[];
    for(let i=1;i<points.length;i++){
      const a=points[i-1],d=vec(a,points[i]);
      const n=Math.ceil(Math.hypot(d[0],d[2])/1.57);
      for(let j=0;j<n;j++){
        // Put side posts on tread centres, just beyond the top return.
        let t=j/n;
        if(d[0]){
          const x=corner+(.5+Math.floor(j*west.sideCount/n))*run;
          t=(x-a[0])/d[0]
        }
        const post=plus(a,d,t);
        if(!j&&a[2]===west.upper)post[2]-=.1;
        feet.push(post)
      }
    }
    feet.push(points.at(-1));
    const anchors=feet.map(([x,h,z],i)=>{
      const curb=z===A+.028||z===B-.028;
      const foot=[x,w.altitude(x,z)+(curb?.024:0),z];
      railFoot(m,foot,dock);
      if(i&&i<feet.length-1)m.tube(foot,[x,h+.968,z],.021,.021,steel,8);
      return foot
    });
    const line=h=>points.map(p=>plus(p,up,h));
    bentRail(m,[anchors[0],...line(.971),anchors.at(-1)],.026,dock?12:10);
    bentRail(m,line(.51),.017,8)
  }
  // Keep both the guard and its collision line on the raised apron,
  // clear of the cedar deck, the mooring post and the walking line.
  const guard=west.pierEdge-.092;
  const front=pierEnd(guard)+.105,back=waterline(guard)+3*stepRun-.06;
  barrier(guard,front,guard,back);
  rail([[guard,deckLevel,front],[guard,deckLevel,back]],true);
  const Z1=west.north+west.n*west.run,Z2=west.upper+west.n*west.run;
  const halfRise=(top-topOfStairs)/(2*n);
  const side=z=>[[corner+run/2,top-halfRise,z],[join-run/2,topOfStairs+halfRise,z]];
  for(const x of [edge+.024,-18,corner-.024]){
    barrier(x,west.north,x,Z1);
    barrier(x,Z1,x,west.upper);
    barrier(x,west.upper,x,Z2);
    const X=x===-18?x:x<-18?edge+.044:corner-.044;
    const points=[[X,deckLevel+.11*(west.landing-deckLevel)/(Z1-west.north),west.north+.11],
      [X,west.landing,Z1],[X,west.landing,west.upper],[X,top,Z2]];
    if(x>corner-.2){
      barrier(x,Z2,x,A);
      points.push([X,top,A+.028],side(A+.028)[1])
    }
    rail(points)
  }
  for(const z of [A+.028,(A+B)*.5,B-.028]){
    barrier(join,z,corner,z);
    if(z>A+.028)rail(side(z))
  }
  // Short screen between the back of the side stair and the building.
  for(let z=B;z<18.6;z+=.145)w.circle(corner,z,.063,'wall')
}

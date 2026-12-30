import {finish as buildNow} from './scenery-build.js';
import * as T from 'three';
import {Batch,shade,unit,rgb,vec,cross,plus} from './mesh.js';
import {dist,bbox,inPolygon,random,TAU,PI} from './geo.js';
import {swim,west} from './waterfront.js';
import {marinaEdge} from './marina-grade.js';
import {material,common,objVert,relief} from './light.js';
const white=[1.084,1.067,1.026],steel=0xaeb4b3,rope=0x5e6061,teak=0xc28c60;
const sides=[-1,1];
const line=(m,a,b,r,color=steel,mat=-1,n=5)=>m.tube(a,b,r,r,color,n,mat);
const frame=0xd2d3cf,porcelain=0xe4e2dc,gray=0x818687,charcoal=0x343938;
const metal=-1,glass=-2,gelcoat=-3,sailcloth=-4,aluminum=-5,panel=-6,
  plastic=-7,canvas=-8,weathered=-9,label=-10,brushed=-11;
const panelPitch=.147;
function notices(){
  if(typeof document==='undefined')return null;
  const c=document.createElement('canvas');
  c.width=1024;c.height=1024;
  const g=c.getContext('2d');
  const paper='#f3f2df',red='#a7182e';
  function fill(x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h)}
  function caption(msg,x,y,font,width,color){
    g.font=font+' sans-serif';g.fillStyle=color;
    g.textAlign='center';g.textBaseline='middle';g.fillText(msg,x,y,width)
  }
  fill(0,0,1024,512,red);
  caption('GOODSPEED FAMILY PIER',512,128,'600 150px',930,paper);
  fill(48,221,928,6,paper);
  caption('UNIVERSITY OF WISCONSIN–MADISON',512,298,'500 62px',898,paper);
  caption('Wisconsin Alumni Association',512,424,'600 46px',867,paper);
  fill(0,512,512,512,'#efeee2');
  fill(14,526,484,484,'#a53a24');fill(23,535,466,466,'#f3eee7');
  caption('NO',256,643,'800 143px',420,red);
  caption('DIVING',256,779,'800 123px',413,red);
  fill(56,862,400,5,red);
  caption('SHALLOW WATER',256,927,'700 49px',424,'#303739');
  fill(512,512,512,512,'#fcf9ec');
  caption('UW',768,771,'600 313px',413,'#242f43');
  const map=new T.CanvasTexture(c);map.anisotropy=4;return map
}

function marineFinish(light){
  const vertex=objVert.replace('vTile=tile;',`vTile=tile;
    if(abs(tile+14.)<.15){
      p.y+=.021*sin(2.8*time+.46*p.x+.32*p.z)+.018*cos(1.35*time+.174*p.x-.811*p.z);
    }`);
  return material({...light.u,notices:{value:notices()}},vertex,common+relief+`
  uniform sampler2D notices;
  varying vec3 vP,vN,vColor;
  varying vec2 vUv;
  varying float vTile;
  void main(){
    float id=floor(vTile+.5);
    vec3 n=normalize(vN),base=vColor;
    vec3 v=normalize(cameraPosition-vP);
    float rim=1.-clamp(abs(dot(n,v)),0.,1.);
    float sunlit=visibility(vP,n);
    float shoreLate=lowSun();
    float clear=.0,spec=.0,rough=32.;
    vec2 uv=vUv;
    vec2 local=vec2(vP.x+vP.z*.733,vP.y+vP.z*.827);
    if(id>0.){
      vec4 layer=tex(id,uv);
      if(layer.a<.44)discard;
      base*=layer.rgb;
      spec=.071;rough=26.;
    }else if(id==-10.){
      base*=texture2D(notices,uv).rgb;
      spec=.105;
    }else if(id==-6.){
      // Light deck extrusions with recessed screws and drainage grooves.
      float h=fwidth(uv.y);
      float span=abs(fract(uv.y+.5)-.5);
      // A pixel spanning a whole board should see the average tone.
      // Keep seams and per-board variation on the same distance fade.
      float detail=1.-smoothstep(.134,.68,h);
      float grout=(1.-smoothstep(.008,.024+h*.737,span))*detail;
      float dark=mix(.5,hash12(vec2(floor(uv.y),18.)),detail);
      float scratch=tex(31.,uv*vec2(.645,.126)).g;
      float weather=tex(44.,uv*vec2(.38,.038)).r;
      vec2 r=vec2((.5-abs(fract(uv.x)-.5))-.037,abs(fract(uv.y)-.5)-.218);
      r.x*=13.;
      float screw=(1.-smoothstep(.014,.043+min(.144,h),length(r)))*(1.-smoothstep(.08,.31,h));
      base*=.841+.115*dark+.125*scratch+.074*weather-.49*grout-.55*screw;
      if(highQuality>.5)n=surfaceNormal(vP,n,.15*scratch+.3*weather-grout-.47*screw,.00132);
      base*=.976+.043*scratch;
      spec=.176+grout*.12;rough=31.;
    }else if(id==-5.||id==-11.){
      vec3 specks=tex(31.,local*.793).rgb;
      base*=.908+.158*specks.g+.048*specks.b;
      base*=.54+.46*smoothstep(.025,.245,vP.y+specks.b*.064);
      clear=id==-11.?.26:.12;
      spec=id==-11.?.451:.247;rough=id==-11.?62.:34.;
    }else if(id==-9.){
      // Select a different plank in the cedar image for every course.
      // Keep derivatives continuous across joins in the randomized grain.
      float row=floor(uv.y);
      float f=hash12(vec2(row,23.)),section=floor(uv.x+f);
      float k=hash12(vec2(139.4+section,row));
      float plankY=(23.9+49.91*floor(k*9.)+42.*fract(uv.y))/512.;
      vec2 q=vec2(uv.x+f+hash12(vec2(row,section)),plankY),frequency=vec2(1.,42./512.);
      vec3 wood=textureGrad(palette,vec3(q,44.),dFdx(uv)*frequency,dFdy(uv)*frequency).rgb;
      float h=fwidth(uv.y),edge=abs(fract(uv.y+.5)-.5);
      float seam=(1.-smoothstep(.006,.021+h*.79,edge))*(1.-smoothstep(.04,.65,h));
      vec2 dotUV=vec2((fract(uv.x*5.61+.004*f)-.5)*4.,abs(fract(uv.y)-.5)-.283);
      float nail=(1.-smoothstep(.018,.038+.4*min(.2,h),length(dotUV)))*(1.-smoothstep(.026,.14,h));
      float cut=abs(fract(uv.x+f+.5)-.5);
      seam=max(seam,(1.-smoothstep(.0005,.0018+.76*fwidth(uv.x),cut))*(1.-smoothstep(.002,.021,fwidth(uv.x))));
      float tone=.879+.104*f+.165*tex(31.,uv*vec2(.471,.039)).g;
      base*=wood*(tone-.562*seam-.414*nail);
      if(highQuality>.5)n=surfaceNormal(vP,n,.914*wood.r-seam-.414*nail,.00179);
      spec=.088;rough=26.;
    }else if(id==-12.){
      float patina=tex(31.,local*2.13).g;
      base*=.81+.362*patina;
      base=mix(base*vec3(.423,.549,.394),base,smoothstep(.031,.348,vP.y+patina*.13));
      clear=.05;spec=.118;
    }else if(id==-17.){
      float grit=tex(37.,local*2.4).g;
      float breakLine=.096*tex(31.,local*3.11).b;
      float growth=smoothstep(.12,.189,vP.y+breakLine)*(1.-smoothstep(.212,.274,vP.y+breakLine));
      base=mix(base*vec3(.63,.718,.63),base,smoothstep(.061,.178,vP.y+breakLine));
      base+=vec3(.233,.223,.166)*growth*(grit+.184);
      base*=.535+.748*grit-.2*(1.-smoothstep(.01,.055,min(uv.x,1.-uv.x)));
      clear=.073;spec=.069;
    }else if(id==-13.){
      float stripeMask=smoothstep(.387,.414,abs(fract(uv.x*4.+.5)-.5));
      base=mix(base,vec3(.956,.909,.859),stripeMask);
      spec=.172;
    }else if(id==-8.||id==-7.){
      float grain=tex(31.,local*2.26).r;
      base*=.917+.163*grain;
      spec=id==-8.?.066:.184;rough=id==-8.?22.:38.;
    }else if(id==-19.){
      // Side ribs and joints between individual black dock floats.
      vec2 q=vec2(fract(uv.x),uv.y);
      float edge=min(q.x,1.-q.x);
      float contact=1.-smoothstep(.006,.025,edge);
      float rolled=smoothstep(.10,.184,q.y)*(1.-smoothstep(.766,.863,q.y));
      float d=abs(fract(uv.x*4.)-.5);
      float rib=smoothstep(.258,.329,d)*(1.-smoothstep(.376,.426,d));
      vec3 dirt=tex(31.,local*1.263).rgb;
      float shape=rib*rolled-contact;
      float stain=smoothstep(.065,.275,vP.y+dirt.g*.123);
      base*=.639+.189*stain+.224*dirt.r+.203*shape;
      base*=.741+.259*(1.-smoothstep(.641,1.,q.y));
      if(highQuality>.5)n=surfaceNormal(vP,n,shape,.009);
      clear=.126;spec=.216;rough=36.;
    }else if(id==-18.){
      // Worn non-skid gelcoat. The cabin casts a shallow occlusion line
      // along its footprint, kept in local deck UVs as vessels move.
      vec2 q=vec2(abs(uv.y)-.697,abs(uv.x-.557)-.177);
      float edge=length(max(q,0.));
      float patina=tex(31.,uv*vec2(2.17,.378)).g;
      base*=.71+.197*smoothstep(.0,.065,edge)+.116*patina;
      spec=.081;rough=34.;
    }else if(id==-1.||id==-2.||id==-3.){
      clear=id==-1.?.489:id==-2.?.567:.086;
      spec=id==-3.?.213:.725;
      rough=id==-3.?47.:111.;
      if(id==-3.){
        vec3 stain=tex(31.,local*.984).rgb;
        base*=.917+.083*stain.g+.038*stain.b;
        float water=smoothstep(.023,.387,vP.y+stain.r*.134);
        base=mix(vec3(.62,.697,.728)*base,base,water);
        spec*=.643+.34*stain.b;
      }
    }
    vec3 color=litAt(base,n,sunlit,vP);
    if(id==-15.){
      // Sun-faded acrylic sail cover with a stitched longitudinal seam.
      float t=uv.y,angle=uv.x;
      float f=tex(31.,uv*vec2(1.,4.)).g;
      float seam=smoothstep(.452,.482,angle)*(1.-smoothstep(.514,.532,angle));
      float grain=sin(t*42.+25.*angle+f*4.);
      float strap=1.-smoothstep(.017,.039+min(.2,fwidth(t)*2.),abs(fract(5.*t+.5)-.5));
      color*=.919+.137*f+.057*grain-.142*seam;
      color=mix(color,vec3(.117,.132,.155),strap*.693);
      color+=.063*rim;
    }
    if(id==-4.||id==-16.){
      float cloth=tex(31.,uv*vec2(2.1,1.26)).r;
      float nearest=abs(fract(uv.y+.5)-.5);
      float seam=1.-smoothstep(.0,.024+min(fwidth(uv.y)*.7,.237),nearest);
      float diffuse=abs(dot(n,sun));
      if(id==-16.){
        vec2 sig=vec2((uv.x-.235)*1.64,uv.y-3.88);
        if(!gl_FrontFacing)sig.x=1.-sig.x;
        float back=sig.y<0.?.317:.861;
        if(sig.y<0.)sig.x=1.-sig.x;
        if(sig.x>=0.&&sig.x<=1.&&abs(sig.y)<1.){
          vec3 ink=texture2D(notices,vec2(.507+.486*sig.x,.007+.486*fract(sig.y))).rgb;
          base*=mix(vec3(1.),ink,back);
        }
      }
      // Keep the backlit, translucent sails warm without bleaching out
      // the woven cloth or erasing seams and competition markings.
      vec3 sailLight=mix(vec3(.743+.367*diffuse),
        vec3(.584,.596,.637)+vec3(.478,.352,.187)*diffuse*(.22+.78*sunlit),shoreLate);
      color=base*sailLight*(.931+.128*cloth-.173*seam);
      color+=vec3(.088,.067,.049)*rim*sunlit;
    }
    vec3 r=reflect(-v,n);
    if(clear>.001){
      vec3 water=mix(vec3(.113,.213,.277),vec3(.099,.166,.204),shoreLate);
      vec3 sky=mix(water,skybox(r),smoothstep(-.19,.133,r.y));
      color=mix(color,sky,clear*(.644+.538*rim));
    }
    vec3 highlight=mix(vec3(1.,.93,.88),vec3(1.,.761,.514),shoreLate);
    color+=highlight*sunlit*spec*pow(max(0.,dot(sun,r)),rough);
    gl_FragColor=vec4(fogged(color,vP),1.);
  }`)
}
function beam(m,a,b,w,d=w,color=frame,tile=aluminum){
  // Rectangular sections in arbitrary orientations, including the angled
  // braces beneath the platform and the splayed legs of the guard stands.
  const forward=unit(vec(a,b));
  const right=unit(cross(forward,Math.abs(forward[2])<.74?[0,0,1]:[0,1,0]));
  const up=cross(right,forward);
  const p=(c,i,j)=>plus(plus(c,right,w*.5*i),up,d*.5*j);
  for(const i of sides){
    m.quad(p(a,i,-1),p(a,i,1),p(b,i,1),p(b,i,-1),color,tile,1,1,0,0,right.map(u=>i*u));
    m.quad(p(a,-1,i),p(a,1,i),p(b,1,i),p(b,-1,i),color,tile,1,1,0,0,up.map(u=>i*u));
    const c=i<0?a:b;
    m.quad(p(c,-1,-1),p(c,1,-1),p(c,1,1),p(c,-1,1),color,tile,1,1,0,0,forward.map(u=>i*u))
  }
}
function arcTube(m,points,r,color=steel,tile=metal,n=8){
  const first=m.tile.length,up=[1,0,0];
  for(let i=0;i<points.length;i++){
    const tangent=unit(vec(points[Math.max(0,i-1)],points[Math.min(i+1,points.length-1)]));
    const side=unit(cross(tangent,up));
    for(let j=0;j<=n;j++){
      const theta=TAU*j/n;
      const normal=plus([Math.cos(theta),0,0],side,Math.sin(theta));
      m.v(plus(points[i],normal,r),normal,rgb(color),j/n,i,tile);
      if(i&&j){
        const a=first+i*(n+1)+j;
        m.idx.push(a-n-2,a-n-1,a,a-n-2,a,a-1)
      }
    }
  }
}
function show(group,b,finish,name,range=412,shadow=true){
  if(!b.idx.length)return;
  const mesh=b.mesh(finish,shadow);
  mesh.name=name;mesh.userData.range=range;group.add(mesh);return mesh
}
// One 290 mm casting. Keep the two horns connected over the opening and
// share its smooth normals across the legs, crown and tapered tips.
const dockCleat=(()=>{
  const vertices=[],indices=[];
  const vertex=(x,y,z,nx,ny,nz,color)=>vertices.push([[x*.001,y*.001,z*.001],unit([nx,ny,nz]),rgb(color)]);
  const quad=(a,b,c,d)=>indices.push(a,b,c,c,d,a);
  // Chamfered foot. The lip and top share positions but have distinct normals.
  for(let i=0;i<3;i++){
    const x=i?97:102,z=i?37:42;
    for(const [a,b,n,m] of [[x-15,z,39,100],[x,z-15,100,39],[x,15-z,100,-39],[x-15,-z,39,-100],
        [15-x,-z,-39,-100],[-x,15-z,-100,-39],[-x,z-15,-100,39],[15-x,z,-39,100]]){
      if(i===2)vertex(a,20,b,0,1,0,0x969c9b);
      else vertex(a,i*20,b,n,i?63:5,m,i?0xa4a8a5:0x696d6d)
    }
  }
  for(let i=0;i<8;i++)quad(i,(i+1)%8,(i+1)%8+8,i+8);
  for(let i=1;i<7;i++)indices.push(16,16+i,17+i);
  for(const s of sides){
    const a=vertices.length;
    for(const t of sides){
      vertex(45*s,92,12*t,-4*s,96,38*t,0xbfc0bc);
      vertex(45*s,73,24*t,5*s,-3,100*t,0xafb5b4);
      vertex(23*s,53,16*t,-62*s,-39,74*t,0x858b8b);
      vertex(67*s,59,16*t,55*s,-31,82*t,0x9fa7a7);
      vertex(18*s,19,24*t,-66*s,16,80*t,0x727775);
      vertex(72*s,19,24*t,66*s,16,80*t,0x838885);
      vertex(139*s,90,10*t,46*s,-3,100*t,0xb0b5b4)
    }
    vertex(139*s,99.5,0,30*s,99,0,0xc2c4c0);
    vertex(139*s,80,0,47*s,-94,0,0xa8adab);
    vertex(145*s,90,0,99*s,9,0,0xbec1bf);
    const u=a+14,r=a+15,q=a+16;
    for(const t of sides){
      const j=t>0?a+7:a;
      const tri=(x,y,z)=>s*t>0?indices.push(x,y,z):indices.push(x,z,y);
      tri(j+1,j+2,j+3);tri(j+2,j+4,j+5);tri(j+5,j+3,j+2);
      tri(j,j+1,j+6);tri(j+6,u,j);tri(j+1,j+3,r);
      tri(r,j+6,j+1);tri(j+6,q,u);tri(j+6,r,q)
    }
    const face=(i,j,k)=>s<0?indices.push(a+i,a+j,a+k):indices.push(a+i,a+k,a+j);
    face(0,14,7);face(3,10,15);
    face(2,9,11);face(11,4,2);
    face(3,12,10);face(12,3,5)
  }
  for(const [a,b] of [[0,1],[1,2],[2,9],[9,8],[8,7],[7,0]])
    quad(24+a,41+a,41+b,24+b);
  return {vertices,indices,finish:metal}
})();
// Indexed cross sections from the dock guide study, in millimeters.
// The cap and its stem stay visible with the landing. The sleeve, collar
// and mooring hardware only draw with the near detail mesh.
function turned(n,rings,finish,crown){
  const vertices=[],indices=[];
  for(const [y,r,up,tint] of rings){
    const start=vertices.length,k=Math.sqrt(1-up*up);
    for(let i=0;i<n;i++){
      const a=TAU*i/n,x=Math.cos(a),z=-Math.sin(a);
      vertices.push([[x*r*.001,y*.001,z*r*.001],[x*k,up,z*k],rgb(tint)]);
      if(start){
        const u=start-n+i,v=start-n+(i+1)%n;
        indices.push(u,v,u+n,u+n,v,v+n)
      }
    }
  }
  if(crown){
    const c=vertices.length;
    vertices.push([[0,crown[0]*.001,0],[0,1,0],rgb(crown[1])]);
    for(let i=0;i<n;i++)indices.push(c-n+i,c-n+(i+1)%n,c)
  }
  return {vertices,indices,finish}
}
const guideStem=turned(7,[[-246,71,0,0x88847a],[1100,72,0,0x8a8a81]],brushed);
const guideCap=turned(8,[[1095,85,-.145,0xb4b7b6],[1148,82,.735,0xe2e0d8]],plastic,[1157,0xdfddd3]);
const guideSleeve=turned(7,[[-372.5,94,-.17,0x343a39],[-41.5,94,.38,0x484c4b]],plastic);
const guideCollar=turned(7,[[1041.2,72.6,-.35,0x535652],[1099.2,77,.11,0x676b69]],brushed);
function fitting(m,{vertices,indices,finish}){
  const first=m.tile.length;
  for(const [p,n,c] of vertices)m.v(p,n,c,0,0,finish);
  for(const i of indices)m.idx.push(first+i)
}
// A continuous lip over the fender. The cedar deck and float enclose
// its back, so there is no inside wall or pair of overlapping boxes.
function pierTrim(m,L){
  const h=L*.5;
  const edge=(z,y,Z,Y,tint,id)=>{
    m.quad([-h,y,z],[-h,Y,Z],[h,Y,Z],[h,y,z],tint,id)
  };
  edge(-.061,.001,.007,.002,0xb0aaa0,metal);
  edge(.007,.002,.007,-.022,0x97978f,metal);
  edge(.007,-.022,.022,-.022,0x666964,0);
  edge(.022,-.022,.022,-.076,0x4b4c4a,0);
  edge(.022,-.076,0,-.076,0x393b39,0);
  for(const s of sides){
    const x=s*h;
    const end=(lo,hi,z,color,id)=>{
      const a=s>0?0:z,b=z-a;
      m.quad([x,lo,a],[x,hi,a],[x,hi,b],[x,lo,b],color,id)
    };
    end(-.076,-.022,.022,0x474945,0);
    end(-.022,.002,.007,0x97978f,metal)
  }
}
function cleat(m){fitting(m,dockCleat)}
function ladder(m){
  for(const s of sides){
    const x=s*.297;
    m.cyl(x,.013,-.225,.068,.026,0x80817d,10,.063,-1);
    const pts=[[x,.017,-.225],[x,.599,-.225]];
    for(let i=1;i<=10;i++)pts.push([x,.599+.267*Math.sin(i*PI/10),.042-.267*Math.cos(i*PI/10)]);
    pts.push([x,-1.249,.309]);
    // Bend a continuous handrail so adjacent sections share a ring at each elbow.
    arcTube(m,pts,.024,0xc5cbc9);
    line(m,[x,-.271,.309],[x,-.271,-.039],.017);
    line(m,[x,-.659,.309],[x,-.659,-.039],.017)
  }
  for(let j=1;j<=4;j++){
    const y=-.279*j;
    m.box(0,y,.309,.586,.042,.108,steel,-1);
    m.box(0,y+.022,.309,.519,.006,.072,0x393c3c)
  }
}
function edges(poly){
  const p=poly[0],out=[];
  for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
    const x=p[j],z=p[j+1],a=p[i],c=p[i+1],L=dist(x,z,a,c);
    if(L<.01)continue;
    const u=(a-x)/L,v=(c-z)/L;
    const sign=inPolygon(poly,(x+a)*.5-v*.08,(z+c)*.5+u*.08)?-1:1;
    out.push({x,z,a,c,L,u,v,nx:-sign*v,nz:sign*u})
  }
  return out
}
function floatingEdge(m,edge,level){
  const {x,z,a,c,L,nx,nz}=edge,n=[nx,0,nz];
  const place=(X,Z,y,r)=>[X+nx*r,y,Z+nz*r];
  const face=(y,t,r,R,color,id,u,v)=>{
    m.quad(place(x,z,y,r),place(a,c,y,r),place(a,c,t,R),place(x,z,t,R),color,id,u,v,0,0,n)
  };
  // Closed molded floats sit back slightly from the aluminum fascia.
  const split=level-.302;
  face(-.065,split,0,0,0x464b49,-19,Math.max(1,Math.round(L/1.244)),1);
  face(split,split+.039,0,0,0x424542,plastic,1,1);
  face(split+.039,level-.075,0,0,0xbcb19f,44,L/2.487,.146);
  face(level-.075,level-.057,0,.005,0x696d6b,brushed,1,1);
  face(level-.057,level,.005,0,0xc8c1b9,44,L/2.47,.039)
}
function pier(group,poly,finish,w,index){
  const b=new Batch(),gear=new Batch(),segments=edges(poly);
  if(!segments.length)return;
  // Some floating sections overlap at a joint. Offset their surfaces slightly
  // and lay boards across the gangway, keeping the survey footprint intact.
  const top=.864+index%5*.0012;
  // Two metres out from the east marina steps. The long walkway and
  // its attached fingers share one footprint in both pier layouts.
  const tong=inPolygon(poly,-55.3,marinaEdge(-55.3)-2);
  b.flat(poly,top,tong?0xabb0b5:0xfffaf0,tong?panel:weathered);
  const long=segments.reduce((a,b)=>a.L>b.L?a:b);
  const {u,v}=segments.find(s=>s.L>long.L*.877&&Math.abs(s.u)>.873)||long;
  for(let i=0;i<b.tile.length;i++){
    const x=b.pos[3*i],z=b.pos[3*i+2];
    b.uv[2*i]=(-x*v+z*u)/3.231;
    b.uv[2*i+1]=(x*u+z*v)/(tong?panelPitch:.157)
  }
  for(const {x,z,a,c,L,u,v,nx,nz} of segments){
    const rot=Math.atan2(-nx,nz);
    const along=(d,r=0)=>[x+u*d+nx*r,top,z+v*d+nz*r];
    floatingEdge(b,{x,z,a,c,L,nx,nz},top);
    if(L<.67)continue;
    gear.at(...along(L*.5),rot);
    pierTrim(gear,L);
    const [lx,,lz]=along(L*.49,.61);
    const swim=((lx>-9&&lx<87&&lz<-12)||(lx> -28&&lx< -12&&lz< -27))&&
      ((Math.abs(v)<.7&&L>3.54&&nz<.5)||(L>22&&nx>.74))&&w.floor(lx,lz)<.11;
    if(swim){
      gear.at(...along(L*.49),rot);
      ladder(gear)
    }
    const count=Math.max(1,Math.round(L/5.13));
    if(L>1.49)for(let i=0;i<count;i++){
      const d=L*(i+.186)/count;
      if(swim&&Math.abs(d-L*.49)<.91)continue;
      const [X,,Z]=along(d,.034);
      if(w.deck(X,Z)>0||X>=-114.4&&X<west.pierEdge&&Math.abs(Z-marinaEdge(X))<.12)continue;
      b.at(X,0,Z);
      fitting(b,guideStem);
      fitting(b,guideCap);
      b.at();
      gear.at(X,0,Z);
      fitting(gear,guideCollar);
      gear.at(X,top,Z);
      fitting(gear,guideSleeve);
      if(L>=3&&d+.65<L){
        gear.at(...along(d+.463,-.147),rot);
        cleat(gear)
      }
    }
  }
  const base=b.mesh(finish);base.name=tong?'Tong Family Marina dock':'Cedar landing';group.add(base);
  if(gear.idx.length){
    const detail=gear.mesh(finish);detail.name='Pier hardware';
    detail.userData.range=108;group.add(detail)
  }
}
function ringBuoy(m,x,y,z,whiteRing=false){
  const start=m.tile.length;
  m.ring(x,y,z,.286,.064,whiteRing?0xebe9e2:0xe4501c,34,7);
  if(!whiteRing)m.tile.fill(-13,start);
  let prev;
  for(let i=0;i<=24;i++){
    const t=i*TAU/24,r=.363+.021*Math.sin(4*t);
    const p=[x+r*Math.sin(t),y+r*Math.cos(t)-.022,z];
    if(prev)line(m,prev,p,.006,whiteRing?0xecaa17:0xebe4c9,canvas,4);
    prev=p;
    if(i%6===0&&i<24)line(m,p,[x+.318*Math.sin(t),y+.318*Math.cos(t),z],.011,0xece5d6,canvas)
  }
}
function pierRail(m,length,sign=false){
  const n=Math.max(1,Math.round(length/1.37)),step=length/n,h=1.064;
  for(let i=0;i<=n;i++){
    const x=i*step;
    m.box(x,.025,0,.146,.047,.15,gray,brushed);
    m.box(x,h*.5,0,.069,h,.071,gray,brushed);
    m.box(x,h+.012,0,.074,.028,.075,0xa4a5a1,brushed);
    if(i===n)continue;
    const bars=Math.round(step/.114);
    for(let j=1;j<bars;j++){
      m.box(x+step*j/bars,h*.527,0,.022,h-.112,.023,0x797b78,brushed)
    }
  }
  m.box(length*.5,h,0,length,.065,.072,0x959894,brushed);
  m.box(length*.5,.086,0,length,.051,.049,0x777b78,brushed);
  if(sign){
    const x=length*.52,w=.534,y=.859;
    m.box(x,y,.048,w*2+.017,.443,.019,0x74222a,plastic);
    m.quad([x-w,y-.214,.06],[x+w,y-.214,.06],[x+w,y+.214,.06],[x-w,y+.214,.06],
      0xffffff,label,.991,.491,.004,.505)
  }
}
function piling(m,x,z){
  // Flared iron footings. Give each face a separate normal and keep the
  // rusted flanges above the green band of algae at the ordinary waterline.
  const n=10;
  for(let i=0;i<n;i++){
    const point=(j,y,r)=>[x+r*Math.cos(TAU*j/n),y,z+r*Math.sin(TAU*j/n)];
    const a=point(i,-.119,.317),b=point(i+1,-.119,.317);
    const c=point(i+1,.064,.294),d=point(i,.064,.294);
    const e=point(i+1,.327,.178),f=point(i,.327,.178);
    m.quad(b,a,d,c,0x584e41,-17);
    m.quad(c,d,f,e,0x625546,-17)
  }
  m.cyl(x,.333,z,.195,.051,0x38322d,10,.188,-12,false);
  m.box(x,.501,z,.292,.311,.291,0x4c4338,-12);
  m.box(x,.634,z,.414,.071,.387,0x43372f,-12);
  m.box(x,.588,z,.361,.036,.341,0x3e372e,-12)
}
function chain(m,x,z){
  let a,b;
  for(let i=0;i<=16;i++){
    const t=i/16,u=x-.116+t*.232,h=.691-.397*Math.sin(PI*t)**.54;
    const first=[u,h+.012*(i%2),z+.024*Math.sin(PI*t)];
    const last=[u-(i%2)*.023,h,z+.024*Math.sin(PI*t)+(i%2)*.008];
    if(i){
      line(m,a,first,.0067,0x433c32,-12,4);
      line(m,b,last,.0064,0x524b43,-12,3)
    }
    a=first;b=last
  }
}

// Permanent oak landing at Alumni Park, on flared piles and iron girders.
// Its seasonal finger slips come from the longer summer survey polygon.
function goodspeed(group,w,finish){
  const poly=w.goodspeed,b=new Batch(),gear=new Batch(),top=.864;
  const rot=Math.atan2(.2,7.3),cs=Math.cos(rot),sn=Math.sin(rot);
  b.flat(poly,top,0xfffbef,weathered);
  for(let i=0;i<b.tile.length;i++){
    const x=b.pos[i*3]-144.3,z=b.pos[i*3+2]+40.8;
    b.uv[2*i]=(x*cs+z*sn)/3.42;
    b.uv[2*i+1]=(z*cs-x*sn)/.149
  }
  b.at(144.3,0,-40.8,rot);gear.at(144.3,0,-40.8,rot);
  for(const x of [.281,2.437]){
    b.box(x,.715,20.091,.215,.182,39.827,0x634e3f,-12);
    for(let j=1;j<=9;j++){
      const z=8.021+j*3.45;
      piling(b,x,z);
      if(j%3===1)chain(gear,x,z+.208)
    }
  }
  for(const z of [.275,4.124,8.021]){
    b.box(3.65,.721,z,7.16,.161,.281,0x594636,-12);
    for(const x of [.27,3.64,7.027]){
      piling(b,x,z);
      if(x>3)chain(gear,x,z+.219)
    }
  }
  const place=(x,z,a=0)=>{
    gear.at(144.3+x*cs-z*sn,top,-40.8+x*sn+z*cs,rot+a)
  };
  // The unbroken east rail stops short of the lake end. Both openings
  // stay clear in October, when the floating docks have been disconnected.
  place(2.775,8.188);pierRail(gear,1.283);
  place(6.002,8.188);pierRail(gear,1.139);
  place(7.166,2.781,PI/2);pierRail(gear,5.321,true);
  place(5.017,8.26);
  gear.box(0,-.074,0,1.874,.103,.044,gray,brushed);
  for(let j=-3;j<=3;j++)line(gear,[j*.294,-.066,.017],[j*.294,-.066,.036],.017,steel,metal,6);
  b.at();gear.at();
  for(const {x,z,a,c,L,u,v,nx,nz} of edges(poly)){
    const mid=(x+a)*.5,rot=Math.atan2(v,u),radius=.064;
    const extension=mid>151.591&&w.summerPiers;
    if(extension)floatingEdge(b,{x,z,a,c,L,nx,nz},top);
    else b.quad([x,top-radius,z],[a,top-radius,c],[a,top,c],[x,top,z],0xe6ded2,44,L/2.46,.042,0,0,[nx,0,nz]);
    b.at(mid,0,(z+c)*.5,rot);
    if(!extension){
      b.box(0,.723,0,L,.143,.085,0x694935,-12);
      b.box(0,.657,0,L,.041,.137,0x5b4637,-12)
    }else{
      b.box(0,.806,0,L,.054,.068,0x929997,brushed);
      if(L>2.7){
        const count=Math.max(1,Math.round(L/6.73));
        for(let k=0;k<count;k++){
          const d=(k+.272)*L/count;
          gear.at(x+u*d-nx*.122,top,z+v*d-nz*.122,rot);
          cleat(gear)
        }
      }
    }
    b.at()
  }
  if(w.summerPiers){
    for(const [x,z] of [[153.714,-28.751],[173.209,-28.046],[192.604,-27.63],[212.679,-27.151]]){
      gear.at(x,top,z,rot);ladder(gear)
    }
    for(const [x,z] of [[155.3,-39.89],[182.14,-39.571],[209.25,-38.81]]){
      gear.at(x,top,z,rot);
      gear.box(0,.01,0,.203,.025,.21,gray,metal);
      gear.cyl(0,.61,0,.037,1.212,steel,8,.035,brushed);
      gear.box(0,.632,.046,.412,.043,.095,gray,brushed);
      ringBuoy(gear,0,.859,.133);
      gear.cyl(0,1.253,0,.051,.107,0xedece3,9,.055,plastic)
    }
  }
  show(group,b,finish,'Goodspeed Family Pier');
  show(group,gear,finish,'Goodspeed rails and safety equipment',159)
}

// Summer swimming pier. In its local frame +x is east along the shore,
// and -z points out into the lake. The full top follows the collision plane.
function swimDeck(m){
  const {half:h,length:L,head:H,width}=swim,end=width-h,join=L-H;
  const deck=0xc9c8be;
  m.quad([-h,0,0],[h,0,0],[h,0,-L],[-h,0,-L],deck,panel,1,Math.round(L/panelPitch),0,0,[0,1,0]);
  m.quad([h,0,-join],[h,0,-L],[end,0,-L],[end,0,-join],deck,panel,1,Math.round((width-2*h)/panelPitch),0,0,[0,1,0]);
  // A metal bridge plate covers the joint with the promenade.
  m.box(0,.005,-.111,h*2+.032,.012,.374,0xadaea9,brushed);
  for(const s of sides)for(let j=-4;j<=4;j++){
    m.cyl(j*.252,.011,-.111+s*.13,.015,.004,0x797a79,7,.015,metal)
  }
  // Shallow solid fascia over an open, braced framework.
  m.box(0,-.083,-L*.5,h*2,.101,L,frame,aluminum);
  m.box(width*.5,-.083,-L+H*.5,width-2*h,.101,H,frame,aluminum);
  for(const s of sides){
    m.box(s*(h-.22),-.152,-L*.5,.058,.07,L-.23,0x565655,brushed);
    m.box(width*.5,-.152,-L+H*.5+s*(H*.5-.22),width-2*h-.13,.074,.062,0x585954,brushed)
  }
  const band=(x,y,w,d)=>{
    m.box(x,-.039,-y,w,.077,d,0xdadbd6,aluminum);
    m.box(x,-.123,-y,w+.001,.012,d+.001,0x9c9e9c,brushed)
  };
  band(-h,L*.5,.037,L);band(h,join*.5,.037,join);
  band(width*.5,join,width-2*h,.037);band(end,L-H*.5,.037,H);
  band(width*.5-h,L,width+.013,.037);
  m.box(h,-.019,-L+H*.5,.023,.046,H,0xaead9d,brushed);
  const leg=(x,z)=>{
    m.box(x,-.737,z,.092,1.202,.094,0xb4b9b9,aluminum);
    m.box(x,-.179,z,.12,.125,.127,0x888783,brushed);
    m.box(x,-.251,z,.102,.027,.104,0x494745,brushed)
  };
  const brace=(x,z,u,v)=>beam(m,[x,-.626,z],[x+.487*u,-.129,z+.487*v],.048,.059,0xc1c6c4,aluminum);
  const stations=23;
  for(let i=0;i<=stations;i++){
    const z=-2.826-(L-2.947)*i/stations;
    m.box(0,-.153,z,2*h-.096,.064,.062,gray,brushed);
    for(const s of sides){
      const x=s*(h-.092);
      leg(x,z);
      if(i>0)brace(x,z,0,1);
      if(i<stations)brace(x,z,0,-1);
      brace(x,z,-s,0)
    }
  }
  for(let i=1;i<=7;i++){
    const x=h+(width-2*h-.104)*i/7;
    m.box(x,-.153,-L+H*.5,.067,.061,H-.087,gray,brushed);
    for(const s of sides){
      const z=-L+H*.5+s*(H*.5-.104);
      leg(x,z);
      brace(x,z,-1,0);
      if(i<7)brace(x,z,1,0);
      brace(x,z,0,-s)
    }
  }
}
function swimLadder(m,slanted){
  if(!slanted){
    ladder(m);return
  }
  // Galvanized aluminum ladders mounted at a slight rake on the swim side.
  for(const s of sides){
    const x=.327*s;
    beam(m,[x,.612,-.177],[x,-1.468,.398],.069,.071,0xd9d9d5,aluminum);
    m.box(x,.619,-.178,.073,.012,.074,porcelain,plastic);
    m.box(x,-.091,.039,.087,.116,.036,gray,brushed);
    line(m,[x,-.086,-.06],[x,-.086,.088],.023,steel,metal,8)
  }
  for(let i=1;i<=5;i++){
    const y=-.277*i,z=-.008-.276*y;
    m.box(0,y,z,.614,.05,.119,0xb8bbb6,aluminum);
    m.box(0,y+.028,z,.584,.007,.086,0x464949,canvas)
  }
}
function swimBench(m){
  for(const s of sides){
    const x=s*.594;
    for(const z of [-.21,.166]){
      m.box(x,.021,z,.095,.042,.094,0x686b69,brushed);
      beam(m,[x,.04,z],[x,.418,z*.87],.037,.041,0x848683,brushed)
    }
    beam(m,[x,.368,-.138],[x,.847,-.295],.041,.039,0x858784,brushed);
    m.box(x,.392,-.01,.041,.06,.513,gray,brushed);
    beam(m,[x,.101,-.196],[x,.395,.1],.022,.029,gray,brushed)
  }
  for(let i=0;i<4;i++)m.box(0,.446,.15-i*.109,1.69,.042,.104,0xd6d6ca,aluminum);
  for(let i=0;i<3;i++){
    const z=-.176-i*.037,y=.581+i*.113;
    m.box(0,y,z,1.692,.107,.032,0xc6c5ba,aluminum);
    for(const s of sides)line(m,[s*.594,y,z+.016],[s*.594,y,z+.024],.0071,gray,brushed,6)
  }
}
function swimLocker(m){
  // White fiberglass storage bench, flat lid, inset stainless hinges and vent.
  m.box(0,.229,0,2.29,.436,.652,0xd6d7d2,plastic);
  m.box(0,.454,0,2.316,.046,.678,0xc1c4bf,brushed);
  m.box(0,.495,0,2.366,.058,.703,0xe6e5dd,plastic);
  for(const s of sides){
    m.box(s*.853,.461,.347,.092,.064,.014,0x888986,metal);
    m.box(s*.852,.451,.357,.118,.017,.018,0x777b76,metal);
    m.box(s*.853,.081,-.332,.281,.106,.022,0xb3b4af,aluminum);
    for(let j=0;j<4;j++)m.box(s*.853,.058+j*.018,-.346,.243,.008,.008,0x787c79);
    m.box(s*1.152,.256,0,.021,.105,.177,0x9a9c95,brushed);
    for(let j=0;j<5;j++)m.box(s*1.166,.22+j*.018,0,.006,.009,.136,0x686d6a)
  }
  m.box(0,.411,-.338,.086,.097,.019,0x8b8f8e,metal);
  m.box(0,.416,-.351,.04,.061,.012,0x494d50,brushed)
}
function whiteChair(m){
  // Tall slatted guard chair with splayed legs, through bolts and two rungs
  // at the front. The backrest is angled independently of the side rails.
  const icy=0xe1e0db,cool=0xc9c8c1;
  const bolt=(s,y,z,x=.354)=>m.tube([s*x,y,z],[s*(x+.024),y,z],.013,.013,gray,7,metal,0,true);
  for(const s of sides){
    const toe=s*.426,knee=s*.317;
    beam(m,[toe,.019,-.604],[knee,1.689,-.218],.065,.094,icy);
    beam(m,[toe,.019,.662],[knee,1.739,.198],.065,.094,icy);
    m.box(toe,.017,-.604,.083,.033,.112,cool,plastic);
    m.box(toe,.017,.662,.083,.033,.112,cool,plastic);
    m.box(knee,1.556,.011,.072,.092,.578,icy,aluminum);
    beam(m,[knee,1.528,-.224],[knee,2.086,-.356],.071,.079,icy);
    beam(m,[knee,1.55,.244],[knee,1.826,.198],.048,.064,icy);
    m.box(knee,1.819,-.026,.11,.044,.664,icy,aluminum);
    m.box(toe*.923,.587,.017,.055,.077,1.01,cool,aluminum);
    beam(m,[toe*.97,.237,-.551],[knee,1.336,-.049],.036,.061,icy);
    bolt(s,1.603,.23);bolt(s,1.59,-.222);bolt(s,1.796,-.287);
    bolt(s,.587,.492,.413);bolt(s,.582,-.466,.412)
  }
  for(let j=0;j<6;j++){
    m.box(0,1.617,j*.085-.205,.634,.042,.076,icy,aluminum);
    m.box(0,1.674+j*.07,-.221-.0163*j,.644,.058,.033,icy,aluminum)
  }
  for(let i=1;i<=4;i++){
    const y=.294*i,z=.677-y*.263;
    m.box(0,y,z,.792-y*.094,.071,.131,icy,aluminum);
    m.box(0,y+.041,z,.698-y*.094,.009,.089,0xc4c6bf,plastic);
    m.box(0,y,-.613+y*.221,.786-y*.094,.067,.047,cool,aluminum)
  }
  beam(m,[-.404,.319,-.56],[.336,1.184,-.368],.042,.048,icy);
  beam(m,[.404,.319,-.521],[-.336,1.184,-.327],.042,.048,icy);
  // Foam rescue tube and its dark webbing strap.
  m.tube([.34,1.926,-.248],[.34,1.91,.32],.066,.064,0xce2e27,11,plastic,0,true);
  line(m,[.416,1.904,.259],[.416,1.531,.309],.012,charcoal,canvas);
  line(m,[.416,1.531,.309],[.409,1.418,.172],.012,charcoal,canvas);
  line(m,[.409,1.418,.172],[.419,1.872,-.038],.012,charcoal,canvas)
}
function guardTower(m){
  const bright=0xcaccca;
  for(const s of sides){
    const x=s*.47;
    // Bent tube frames on the two ends of the high aluminum stand.
    const path=[[x,.017,-.66],[x,1.087,-.399],[x,2.006,-.399]];
    for(let i=1;i<=6;i++){
      const a=i*PI/12;
      path.push([x,2.006+.151*Math.sin(a),-.248-.151*Math.cos(a)])
    }
    path.push([x,2.157,.277]);
    for(let i=1;i<=6;i++){
      const a=i*PI/12;
      path.push([x,2.006+.151*Math.cos(a),.277+.151*Math.sin(a)])
    }
    path.push([x,.016,.777]);
    arcTube(m,path,.023,bright,metal,10);
    m.box(x,.013,.026,.063,.027,1.543,0x9c9f99,brushed);
    for(let j=1;j<=4;j++){
      const y=j*.321,front=.781-.174*y,rear=Math.min(-.39,-.66+.252*y);
      m.box(x,y,(front+rear)*.5,.087,.041,front-rear,porcelain,aluminum);
      m.box(x*1.058,y+.002,front-.063,.017,.058,.062,0x60635f,brushed)
    }
  }
  m.box(0,1.304,.015,.974,.059,.905,bright,brushed);
  m.box(0,1.343,.037,.853,.019,.628,0xb3b5af,plastic);
  line(m,[-.47,.133,.763],[.47,.133,.763],.021);
  line(m,[-.47,.135,-.631],[.47,.135,-.631],.021);
  line(m,[-.47,2.157,-.198],[.47,2.157,-.198],.02);
  line(m,[0,1.323,.064],[0,1.818,-.057],.042);
  m.box(0,1.817,.024,.485,.047,.438,0xdeddd8,plastic);
  m.box(0,1.796,0,.314,.048,.303,0xbbbbb3,plastic);
  for(const s of sides)beam(m,[s*.198,1.797,-.119],[s*.198,2.097,-.238],.04,.03,porcelain);
  beam(m,[0,1.83,-.143],[0,2.097,-.238],.423,.041,porcelain,plastic);
  // A slotted rescue board hangs from a pair of striped restraints.
  const orange=0xf06223;
  m.box(.009,1.104,-.513,.342,1.729,.052,orange,plastic);
  for(const s of sides){
    m.box(.009+s*.237,1.104,-.513,.039,1.692,.045,orange,plastic);
    for(let j=0;j<7;j++){
      const y=.293+j*.268;
      m.box(.009+s*.194,y,-.513,.075,.112,.047,orange,plastic)
    }
    line(m,[s*.157,1.84,-.513],[s*.187,2.143,-.209],.014,0xdd3329,canvas);
    for(let j=1;j<=3;j++){
      const a=[s*.166,1.91+j*.052,-.444+j*.052];
      line(m,a,[a[0],a[1]+.021,a[2]+.021],.017,porcelain,canvas)
    }
  }
  m.box(0,1.54,-.542,.295,.319,.011,porcelain,plastic);
  m.quad([.143,1.386,-.551],[-.143,1.386,-.551],[-.143,1.693,-.551],[.143,1.693,-.551],
    0xffffff,label,.49,.491,.005,.005)
}
function swimmerGear(m){
  m.cyl(0,.625,0,.027,1.25,steel,8,.023,metal);
  m.box(0,.019,0,.238,.038,.257,0xa2a198,brushed);
  m.box(0,1.224,0,.283,.048,.054,gray,brushed);
  for(const s of sides){
    line(m,[0,1.224,.066],[s*.173,.997,.123],.009,0xe39919,canvas);
    line(m,[s*.173,.997,.123],[s*.291,.728,.152],.01,0xe39919,canvas)
  }
  ringBuoy(m,0,.704,.125,true);
  m.cyl(0,1.264,0,.042,.059,porcelain,9,.037,plastic)
}
function swimPier(group,finish){
  const structure=new Batch(),equipment=new Batch();
  const {point,level,half,length,width,head}=swim;
  const [x,z]=point(0,0),[x1,z1]=point(1,0);
  const rot=Math.atan2(z1-z,x1-x);
  const place=(u,v,angle=0)=>{
    const [X,Z]=point(u,v);
    equipment.at(X,level,Z,rot+angle)
  };
  structure.at(x,level,z,rot);
  swimDeck(structure);
  place(2.14,36.94,PI);guardTower(equipment);
  place(3.01,36.71);swimmerGear(equipment);
  place(4.56,36.43,PI);swimBench(equipment);
  place(6.98,36.43,PI);swimLocker(equipment);
  place(9.6,36.43,PI);swimBench(equipment);
  place(11.7,36.94,PI-.09);whiteChair(equipment);
  for(const [u,v,a,slope] of [
    [-half,length-1.13,PI/2,false],[-half,30.38,PI/2,false],
    [half,27.43,-PI/2,false],[width-half-1.927,length,PI,true],
    [width-half,length-head+2.412,-PI/2,true],[4.26,length,PI,true]
  ]){
    place(u,v,a);swimLadder(equipment,slope)
  }
  show(group,structure,finish,'Swimming pier');
  show(group,equipment,finish,'Terrace swim stations',223)
}
function swimFloats(group,finish){
  const m=new Batch(),{point}=swim;
  const zone=[[-16,23],[-16,66],[29,66],[29,23]];
  // Narrow swim lines use cylindrical red, white and black floats. The
  // taller perimeter markers carry an orange waterway warning diamond.
  for(let k=0;k<zone.length;k++){
    const [x,z]=point(...zone[k]);
    m.at(x,0,z,.15);
    m.cyl(0,.312,0,.137,1.143,0xf3ecdc,14,.127,-14);
    for(const y of [.144,.747])m.cyl(0,y,0,.141,.077,0xe96f21,14,.139,-14,false);
    m.oval(0,.88,0,.129,.037,.129,0xf3ece2,12,4,-14);
    for(let j=0;j<4;j++){
      m.at(x,0,z,j*PI/2+.15);
      for(const s of sides)for(const t of sides)line(m,[0,.428+t*.139,.146],[s*.088,.428,.114],.012,0xd53923,-14,4)
    }
    if(k===0)continue;
    const [a,b]=point(...zone[k-1]);
    const n=Math.ceil(dist(x,z,a,b)/2.4),s=(x-a)/n,t=(z-b)/n;
    m.at();
    for(let i=0;i<n;i++){
      const p=u=>[a+s*(i+u),.042,b+t*(i+u)];
      line(m,p(0),p(1),.008,0x343938,-14,3);
      m.tube(p(.38),p(.62),.061,.061,(i+k)%3?0xe7e6de:0xb74227,7,-14,0,true);
      for(const f of [.427,.547])line(m,p(f),p(f+.026),.064,0x333739,-14,7)
    }
  }
  show(group,m,finish,'Swim boundary',245,false)
}
function hull(m,L,accent,near=false,openDeck=false){
  const beam=t=>L*.17*Math.pow(Math.max(0,Math.sin(.678+t*(PI-.678))),.753)*(1.08-.307*t);
  const top=t=>.087+.056*(t-.36)**2;
  const deck=(t,z=0,dy=0)=>[(t-.5)*L,L*top(t)+dy,z*beam(t)];
  const n=near?16:10;
  const bands=[[-.147,.64,0x322834],[-.09,.854,0xeff1ec],[-.078,.898,accent],
    [-.026,.989,0xfaf8f0],[-.012,1,accent],[-.004,1,0xd5d7d7],[0,.991,0x545453]];
  for(const s of sides){
    for(let j=1;j<bands.length;j++){
      const start=m.tile.length;
      for(let i=0;i<=n;i++){
        const t=i/n;
        for(const k of [j-1,j]){
          const [rise,f]=bands[k];
          const nx=(beam(t-.005)-beam(t+.005))/(L*.01);
          const normal=unit([nx,k<2?-.49:k===2?-.242:k<5?-.071:.131,s]);
          m.v(deck(t,s*f,rise*L),normal,shade(bands[j][2],k<2?.774:1),t,k,-3)
        }
        if(i){
          const v=start+2*i;
          m.idx.push(v-2,v-1,v,v-1,v+1,v)
        }
      }
    }
    if(near&&!openDeck){
      let prev;
      for(const t of [.037,.207,.413,.66,.827,.927,.982]){
        const a=deck(t,s*.954),b=deck(t,s*.954,.36);
        line(m,a,b,.012);
        if(prev)line(m,prev,b,t<.22||t>.91?.013:.006);
        prev=b
      }
      const a=deck(.305,s,0);
      m.oval(a[0],a[1]-.19,a[2]+s*.079,.081,.219,.082,0xf3efe4,7,5,-3);
      const left=deck(.207,s*.954,.36),right=deck(.413,s*.954,.36);
      const pin=plus(left,vec(left,right),(.305-.207)/(.413-.207));
      line(m,pin,[a[0],a[1]-.043,a[2]+s*.079],.008,rope,canvas);
      m.cyl(a[0],a[1]-.031,a[2]+s*.079,.058,.061,0x203b6f,7,.046,-3)
    }
  }
  // The gunwales remain level across an inset cockpit. It runs forward
  // to the mast on the open daysailers, and to the companionway on sloops.
  const wellA=1/n,wellB=(openDeck?9:6)/n,width=openDeck?.12:.106;
  const board=(t,s,y)=>[(t-.5)*L,L*y,L*width*s];
  for(let i=0;i<n;i++){
    const a=i/n,b=(i+1)/n;
    if(near&&a>=wellA&&b<=wellB){
      for(const s of sides){
        const lo=board(a,s,top(a)),hi=board(b,s,top(b));
        m.quad(deck(a,s),deck(b,s),hi,lo,0xe6e2d8,gelcoat,1,1,0,0,[0,1,0]);
        m.quad(lo,hi,board(b,s,.042),board(a,s,.042),0xb5b4ac,gelcoat,1,1,0,0,[0,0,-s])
      }
    }else{
      m.quad(deck(a,1),deck(b,1),deck(b,-1),deck(a,-1),0xe3e0d8,
        openDeck?gelcoat:-18,b-a,2,a,-1,[0,1,0])
    }
    if(near)for(const s of sides){
      m.quad(deck(a,s*.926,.009),deck(b,s*.926,.009),deck(b,s*.987,.009),deck(a,s*.987,.009),
        openDeck?0xedeee8:0xd6af8c,openDeck?gelcoat:44,.25,.035,a,.362,[0,1,0])
    }
  }
  m.quad(deck(0,.68,-L*.139),deck(0,1),deck(0,-1),deck(0,-.68,-L*.139),0xdedbce,gelcoat,1,1,0,0,[-1,-.27,0]);
  const pad=(x,y,z,a,b,c,color,id=gelcoat)=>m.box(x*L,y*L,z*L,a*L,b*L,c*L,color,id);
  const p=(x,y,z=0)=>[x*L,y*L,z*L];
  if(near){
    for(const t of [wellA,wellB]){
      m.quad(board(t,-1,.042),board(t,1,.042),board(t,1,top(t)),board(t,-1,top(t)),
        0xbebcb1,gelcoat,1,1,0,0,[t===wellA?1:-1,0,0])
    }
    m.quad(board(wellA,-1,.042),board(wellB,-1,.042),board(wellB,1,.042),board(wellA,1,.042),
      0xb49672,44,1.13,.63,.141,.227,[0,1,0]);
    for(const s of sides){
      const x=(wellA+wellB-1)*.5,d=wellB-wellA;
      pad(x,.065,s*(width-.017),d,.042,.035,0xcccac1);
      pad(x,.087,s*(width-.017),d,.006,.037,openDeck?0xeadccb:teak,openDeck?gelcoat:44);
      for(let i=0;i<3;i++){
        const a=deck(wellA+.034+i*d*.411,s*.916,.016);
        m.cyl(a[0],a[1]-.008,a[2],.021,.022,0x696865,6,.018,brushed)
      }
    }
    line(m,p(-.493,.093),p(-.29,.126),.018,teak,canvas);
    m.cyl(-.466*L,.097*L,0,.039,.017*L,gray,8,.043,metal)
  }
  if(openDeck){
    // Mainsheet tackle, thwart, hiking straps and the centerboard case.
    pad(-.05,.066,0,.21,.049,.017,0xe7e6df);
    pad(-.019,.093,0,.038,.012,.224,0xf2efdf);
    pad(-.037,.094,0,.086,.008,.014,0x353531);
    for(const s of sides){
      line(m,p(-.423,.065,s*.04),p(.036,.069,s*.044),.014,0x1e2639,canvas);
      line(m,p(-.022,.104,s*.096),p(.074,.093,s*.025),.007,rope);
      const q=deck(.332,s*.967,.052);
      line(m,q,deck(.33,s*.967),.026,charcoal)
    }
    return
  }
  // A cambered cabin top is fitted to the narrowing foredeck. The port
  // glazing and the surrounding seals follow the slope of each section.
  const cabin=[[-.125,.091,.144,.113],[-.107,.089,.151,.112],
    [-.011,.084,.156,.109],[.086,.078,.152,.102],
    [.176,.066,.142,.089],[.221,.056,.117,.077],[.247,.049,.095,.069]];
  const roof=(i,s)=>p(cabin[i][0],cabin[i][2]+(s===0?.004:0),cabin[i][1]*s);
  const sill=(i,s)=>p(cabin[i][0],top(.5+cabin[i][0])-.003,s*cabin[i][3]);
  for(let i=1;i<cabin.length;i++){
    const a=cabin[i-1],b=cabin[i];
    for(const s of sides){
      const crown=unit([a[2]-b[2],b[0]-a[0],s*(b[0]-a[0])*.056]);
      m.quad(roof(i-1,0),roof(i,0),roof(i,s),roof(i-1,s),0xf1f0e8,gelcoat,1,1,0,0,crown);
      const normal=unit([s*(a[1]-b[1])/(b[0]-a[0]),s*(a[3]-a[1])/(a[2]-.084),1]).map(k=>s*k);
      m.quad(sill(i-1,s),sill(i,s),roof(i,s),roof(i-1,s),0xf4f2e9,gelcoat,1,1,0,0,normal);
      if(i<2||i>4)continue;
      const blend=(a,b,t)=>a.map((v,j)=>v+(b[j]-v)*t);
      const pane=(pad,col,style)=>{
        const vertex=(u,t)=>{
          const low=blend(sill(i-1,s),sill(i,s),u);
          const high=blend(roof(i-1,s),roof(i,s),u);
          return plus(blend(low,high,t),normal,(style===glass?.0033:.0019)*L)
        };
        m.quad(vertex(.051+pad,.254+pad),vertex(.949-pad,.254+pad),vertex(.883-pad,.713-pad),
          vertex(.117+pad,.713-pad),col,style,1,1,0,0,normal)
      };
      if(near)pane(0,0x23313b,plastic);
      pane(.044,0x203648,glass)
    }
  }
  for(const i of [0,cabin.length-1]){
    const end=[i===0?-1:1,0,0];
    m.quad(sill(i,-1),sill(i,1),roof(i,1),roof(i,-1),0xe8e4d7,gelcoat,1,1,0,0,end);
    m.tri(roof(i,-1),roof(i,1),roof(i,0),0xdddcd1,gelcoat)
  }
  pad(-.127,.104,0,.008,.073,.096,0x413832,canvas);
  pad(-.038,.156,0,.101,.017,.101,0x343837);
  pad(-.038,.166,0,.089,.004,.091,0x294263,glass);
  if(near){
    pad(-.132,.098,0,.007,.062,.079,0xd1a47c,44);
    pad(-.134,.126,0,.011,.012,.076,0x422f24,canvas);
    pad(-.144,.067,0,.034,.009,.089,teak,44);
    pad(.26,.096,0,.058,.011,.099,0xd9d6cc);
    pad(.26,.103,0,.049,.004,.088,0x343f41,glass);
    for(const s of sides){
      line(m,p(-.091,.163,s*.074),p(.117,.161,s*.061),.013,teak,canvas);
      for(const i of [0,.5,1]){
        const z=s*(.074-.013*i),x=-.091+i*.208;
        line(m,p(x,.139,z),p(x,.163-.002*i,z),.014,teak,canvas)
      }
      const x=-.197*L,z=.126*L*s;
      m.cyl(x,.098*L,z,.057,.024*L,steel,8,.046,metal,false);
      m.cyl(x,.109*L,z,.062,.021,0x414744,8,.055,brushed);
      line(m,p(-.188,.107,.118*s),p(.074,.161,.056*s),.005,0xf0e9cd,canvas);
      line(m,p(.074,.161,.056*s),p(.09,.177),.005,0xe1ddd4,canvas)
    }
  }else{
    pad(-.296,.096,0,.286,.013,.169,0x535757);
    pad(-.297,.103,0,.269,.008,.126,teak,44)
  }
}
function sail(m,L,side,accent){
  const main=side<0;
  const point=(u,t)=>{
    const loft=main?1.462:1.232;
    const cut=(main?.483:.365)*u+.014;
    const hem=main?.258+.019*u:.159+.022*u;
    const belly=.072*u+.075*Math.sin(PI*u);
    return [L*(.09+side*cut*(1.-t)),L*(loft*t+hem*(1.-t)),L*belly*(1.-t)]
  };
  const n=main?10:8,cloth=main&&Math.round(10*L)%5>1?-16:sailcloth;
  for(let j=0;j<n;j++){
    const a=j/n,b=(j+1)/n;
    const color=main&&j===5?accent:main&&j===6?shade(accent,1.235):white;
    for(let i=0;i<6;i++){
      const u=i/6,v=(i+1)/6;
      m.quad(point(u,a),point(v,a),point(v,b),point(u,b),shade(color,1.032-(i-2.5)**2*.013),cloth,1/6,1,u,j)
    }
    if(main&&j%2===1&&j<9)line(m,point(.687,a),point(1,a),.012,0xaaa79c,0,3)
  }
  line(m,point(0,0),point(1,0),main?.051:.016);
  line(m,point(1,0),point(0,1),.019,0xf4ede1,0,4);
  line(m,point(1,0),[L*(main?-.378:.462),.115*L,0],.009,rope,0,3)
}
function furled(m,L,accent,day){
  const n=day?10:15,rings=8,base=day?.194:.225;
  const p=t=>[L*(.09-t*.478),L*(base+.008*t-.004*Math.sin(PI*t)),0];
  const r=day?.104:.134;
  // A sail cover sags a little between its straps. The fabric hangs well
  // below the boom, with irregular pleats where it is tied underneath.
  const start=m.tile.length;
  for(let i=0;i<=n;i++){
    const t=i/n,center=p(t);
    const k=i===0?.79:i===n?.53:1.-.403*t-.049*Math.cos(8*PI*t);
    for(let j=0;j<=rings;j++){
      const a=j*TAU/rings,co=Math.cos(a),sn=Math.sin(a);
      const fold=1.+.082*Math.sin(4*a+28*t+L*4.15);
      const pos=plus(center,[0,co*1.22,sn*.79],r*k*fold);
      m.v(pos,unit([-.024,co*.79,sn*1.22]),shade(accent,.91+.166*co),j/rings,t,-15);
      if(i&&j){
        const id=start+i*(rings+1)+j;
        m.idx.push(id-rings-2,id-rings-1,id,id-rings-2,id,id-1)
      }
    }
  }
  const aft=p(1),fore=p(0);
  for(const [x,y,z] of [aft,fore]){
    const rod=x<0?.533:.805;
    m.tube([x-.014,y,z],[x+.016,y,z],r*rod,r*.86*rod,shade(accent,.776),8,canvas,0,true)
  }
  // The topping lift leads from the aft end to a masthead block, with
  // the doubled mainsheet returning to a centered cockpit cleat.
  const block=p(day?.61:.77);
  const y=day?.093:.061,x=day?-.039:-.292;
  m.cyl(x*L,y*L,0,.036,.039*L,0x393a37,6,.048,brushed,false);
  m.cyl(x*L,(y+.021)*L,0,.052,.023,steel,7,.049,metal);
  line(m,block,[x*L,(y+.021)*L,.017],.01,0xb9b5aa,canvas,4);
  line(m,plus(block,[-.031,0,0]),[x*L,(y+.021)*L,-.017],.01,0xe4dcce,canvas,4);
  return aft
}
function rig(m,L,accent,open,moored,day=false){
  const h=L*(day?1.132:moored?1.237:1.497),x=L*.09;
  const foot=L*(day?.089:.137);
  m.cyl(x,(h+foot)*.5,0,.043,h-foot,0xdde0dc,8,.027,metal);
  if(moored){
    m.cyl(x,foot+.027*L,0,.059,.034,0x4d5656,8,.062,brushed);
    line(m,[x,h-.113,0],[x-.071,foot+.072,.027],.005,0xc1bdb4,canvas,3)
  }
  for(const s of sides){
    const tip=[x,h*.513,s*.115*L];
    const shroud=[-.035*L,.09*L,s*.138*L];
    line(m,[x,h*.832,0],[.461*L*s,L*(s<0?.093:.105),0],.008,rope,0,3);
    line(m,[x,h*.513,0],tip,.015);
    line(m,tip,[x,h*.963,0],.005,rope,0,3);
    line(m,tip,shroud,.006,rope,0,3);
    if(!day)line(m,[x,h*.513,0],shroud,.005,rope,0,3)
  }
  if(open){
    sail(m,L,-1,accent);sail(m,L,1,white)
  }else{
    const aft=furled(m,L,accent,day);
    line(m,aft,[x,h-.12,0],.006,rope,0,3)
  }
  if(!moored)m.tri([x,h,0],[x,h-.262,0],[x-.611,h-.18,0],0xba271f)
}
// The stern faces the mainsheet, the bow points along local +x. A helmsman
// sits on the coaming, with a second sailor tending the sheet on larger boats.
// Dimensions of the crew are independent of the hull's waterline length.
function crew(m,L,accent){
  const hand=0xb37958,jacket=0x303d49;
  const helm=[-.361*L,.122*L,0];
  line(m,[-.491*L,.096*L,0],helm,.025,teak,canvas);
  line(m,[-.487*L,-.044*L,0],[-.481*L,.098*L,0],.025,gray);
  const pair=L>=7.55;
  for(const captain of pair?[true,false]:[true]){
    const side=captain?-1:1;
    const x=(captain?-.325:-.202)*L,z=.109*L*side,y=.091*L;
    const vest=captain?0xc64b29:0xe7b54b;
    const clothes=captain?jacket:0xd1d1c1;
    const boot=[x+.084,y-.035,z-side*.319];
    const hip=[x,y+.055,z],neck=[x+.057,y+.551,z-.094*side];
    const face=[x+.084,y+.693,z-.12*side];
    line(m,hip,boot,.106,jacket,canvas,5);
    m.tube(hip,neck,.133,.172,clothes,7,canvas,0,true);
    m.tube(plus(hip,[.012,.09,-side*.014]),plus(neck,[-.008,-.051,.011*side]),.178,.182,vest,7,canvas);
    const strap=plus(hip,vec(hip,neck),.462);
    m.tube(plus(strap,[-.002,-.019,0]),plus(strap,[.002,.018,0]),.184,.184,0x303234,7,plastic);
    m.oval(...face,.101,.133,.101,hand,7,4,canvas);
    const top=plus(face,[0,.084,0]);
    m.oval(...top,.112,.067,.109,captain?0xdddac9:accent,7,3,canvas);
    line(m,top,plus(top,[.122,-.019,-.026*side]),.027,captain?0xebe4d9:accent,canvas,5);
    for(const s of sides){
      const shoulder=plus(neck,[.115*s,-.064,.027*side]);
      const elbow=plus(shoulder,[s*.06,-.224,-.059*side]);
      const steering=captain&&s<0;
      const grip=steering?[x-.157,y+.233,z-.316*side]:[x+.092+.132*s,y+.148,z-.339*side];
      // A hinged tiller extension reaches an outboard helmsman's hand.
      if(steering)line(m,helm,grip,.014,gray,brushed,4);
      line(m,shoulder,elbow,.061,clothes,canvas,5);
      line(m,elbow,grip,.047,clothes,canvas,5);
      line(m,grip,plus(grip,[0,-.04,-.04*side]),.04,hand,canvas,4)
    }
  }
}
function sloop(finish,L,accent,open){
  const m=new Batch();
  hull(m,L,accent);rig(m,L,accent,open,false);
  if(open)crew(m,L,accent);
  const mesh=m.mesh(finish,false);
  mesh.name='Mendota sloop';
  mesh.rotation.order='YXZ';
  return mesh
}

// The two long reaches and rounded turns stay over open water. Advancing
// along a tangent prevents the vessels from sailing backwards on the return.
function underway(obj,t){
  const {x,z,a,phase,boat,radius,rate}=obj;
  const theta=t*rate+phase,s=Math.sin(theta),c=Math.cos(theta);
  const u=radius*s,v=.52*radius*c,ca=Math.cos(a),sa=Math.sin(a);
  boat.position.x=x+u*ca+v*sa;boat.position.z=z-u*sa+v*ca;
  boat.rotation.y=a+Math.atan2(.52*s,c);
  obj.speed=rate*radius*Math.hypot(c,.52*s)
}
// Preserve the white hull, spars and colored sail cover across the bay
// without rendering individual handrails, ties, ports and cleats at distance.
function distantKeelboat(m,L,color,day){
  const width=[.129,.16,.16,.13,.08,0];
  const pt=(j,y,s)=>[L*(j/5-.5),L*(.087+.056*(j/5-.36)**2+y),L*s*width[j]];
  for(let i=1;i<6;i++){
    m.quad(pt(i-1,-.002,1),pt(i,-.002,1),pt(i,-.002,-1),pt(i-1,-.002,-1),
      0xe0dbce,gelcoat,1,1,0,0,[0,1,0]);
    for(const s of sides){
      m.quad(pt(i-1,-.115,s*.8),pt(i,-.115,s*.8),pt(i,-.026,s*.961),pt(i-1,-.026,s*.961),
        0xf2eee6,gelcoat,1,1,0,0,[.09,0,s]);
      m.quad(pt(i-1,-.026,s*.961),pt(i,-.026,s*.961),pt(i,0,s),pt(i-1,0,s),
        color,gelcoat,1,1,0,0,[.09,0,s])
    }
  }
  m.quad(pt(0,-.115,.8),pt(0,0,1),pt(0,0,-1),pt(0,-.115,-.8),0xc6c4b7);
  if(!day){
    m.box(.032*L,.114*L,0,.331*L,.061*L,.174*L,0xe6e6df);
    m.box(.032*L,.119*L,0,.264*L,.021*L,.184*L,0x344052,glass)
  }
  const h=L*(day?1.132:1.237);
  line(m,[.09*L,.09*L,0],[.09*L,h,0],.037,steel,metal,4);
  const y=day?.194:.225;
  m.tube([.09*L,y*L,0],[-.388*L,(y+.008)*L,0],.149,.079,color,5,canvas);
  for(const s of sides)line(m,[.09*L,h*.832,0],[.461*L*s,.1*L,0],.009,rope,0,3)
}
function* marina(w,finish,group){
  const r=random(9636),taken=[],moored=[];
  const colors=[0x9c322b,0x264579,0xe1dccd,0x255965,0xbe792b,0x194777];
  for(const poly of w.piers){
    const [x,,X]=bbox(poly[0]);
    if(x> -13||x< -1200||X-x<9)continue;
    const m=new Batch(),shell=new Batch();
    for(const {x,z,L,u,v,nx,nz} of edges(poly)){
      if(L<5.36||Math.abs(u)<.711)continue;
      const n=Math.max(1,Math.floor(L/3.741));
      slots:for(let i=0;i<n;i++){
        if(r()<.39)continue;
        const d=(i+.5)*L/n,sx=x+d*u,sz=z+d*v;
        const len=Math.min(6.094,4.844+r()*1.42);
        const angle=Math.atan2(-nz,-nx);
        const cx=sx+nx*(len/2+.479),cz=sz+nz*(len/2+.479);
        if(cz>-12||cx>-27&&cx<121)continue;
        // Sample both gunwales from stern to bow. Reject a berth if a section
        // of dock, shore, or another boat intersects its clearance envelope.
        const points=[];
        for(let k=0;k<=10;k++){
          const X=cx+nx*len*(k/10-.5),Z=cz+nz*len*(k/10-.5);
          const room=k<2?.538:len*.196;
          for(const s of [-1,-.5,0,.5,1])if(w.floor(X+s*u*room,Z+s*v*room)>.06)continue slots;
          if(taken.some(p=>dist(p.x,p.z,X,Z)<room+p.r+.131))continue slots;
          points.push({x:X,z:Z,r:room})
        }
        taken.push(...points);
        const accent=colors[Math.floor(r()*colors.length)];
        const day=len<5.58||moored.length%7===3;
        shell.at(cx,.008,cz,angle);
        distantKeelboat(shell,len,accent,day);
        m.at(cx,.008,cz,angle);
        hull(m,len,accent,true,day);
        rig(m,len,accent,false,true,day);
        for(const s of sides){
          // Mooring ropes run through the bow fairleads. Their catenaries
          // end at low horn cleats on the surveyed edge of the dock.
          const a=[len*.426,len*.106+.031,.034*len*s],c=[len*.5+.624,.921,.714*s];
          const color=s>0?0xe1d7bd:0xb8b6ad;
          m.cyl(a[0],a[1]-.013,a[2],.036,.047,0x847e75,7,.042,brushed);
          let prev=a;
          for(let j=1;j<=4;j++){
            const t=j/4,p=plus(a,vec(a,c),t);
            p[1]-=.321*t*(1.-t);
            line(m,prev,p,.011,color,canvas,4);
            prev=p
          }
          m.box(c[0],.877,c[2],.081,.036,.196,0x666966,brushed);
          m.cyl(c[0],.914,c[2],.029,.051,gray,6,.038,metal,false);
          line(m,[c[0],.936,c[2]-.118],[c[0],.936,c[2]+.118],.016,steel,metal,6)
        }
        moored.push({x:cx,z:cz,L:len,a:-angle,phase:cx,open:false});
        if(moored.length%4===0)yield
      }
    }
    if(m.idx.length){
      const near=show(group,m,finish,'Moored keelboats',59);
      const far=show(group,shell,finish,'Distant moorings',268,false);
      far.nearRef=near;
      yield
    }
  }
  return moored
}

// The world reflection pass already captures masts and sails. These shallow
// patches add ripple rings, soft contact shading and two trailing wave bands.
class Wake{
  constructor(group,light,vessels){
    const n=vessels.length*4;
    this.vessels=vessels;
    const g=this.g=new T.BufferGeometry(),indices=[];
    this.p=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage);
    this.data=new T.BufferAttribute(new Float32Array(n*4),4).setUsage(T.DynamicDrawUsage);
    for(let i=0;i<n;i+=4)indices.push(i,i+2,i+1,i,i+3,i+2);
    g.setAttribute('position',this.p);g.setAttribute('trail',this.data);g.setIndex(indices);
    const shader=material(light.u,`
    attribute vec4 trail;
    varying vec4 v;
    varying vec3 p;
    void main(){
      v=trail;p=position;
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`,common+`
    varying vec4 v;
    varying vec3 p;
    void main(){
      if(cameraPosition.y<0.)discard;
      vec2 q=v.xy;
      float speed=abs(v.z);
      vec3 waves=tex(31.,p.xz*.58+vec2(time*.083,time*.061)).rgb;
      float swell=sin(53.*q.x+29.*q.y-3.9*time+waves.r*6.);
      float edge=length((q+vec2(.051,0.))*vec2(.279,1.))+.013*swell;
      float contact=1.-smoothstep(.122,.211,edge);
      float rings=smoothstep(.34,.97,sin(edge*209.-time*4.95+waves.b*6.17));
      float rim=(1.-smoothstep(.119,.323,edge))*rings*smoothstep(.31,.586,waves.g);
      float aft=max(.0,.42-q.x);
      float run=max(.0,aft-.72);
      float drift=.125*run*run;
      float spread=.036+.218*aft;
      float trail=abs(q.y+drift+.012*swell);
      float bow=1.-smoothstep(.016,.056,abs(trail-spread));
      float wake=1.-smoothstep(.022,.098,abs(trail-.105-.101*run));
      float churn=smoothstep(.31,.82,.5+.5*sin(run*49.-time*4.15+waves.b*5.));
      float wavy=.41+.34*waves.g+.19*swell;
      float foam=(.38*bow*wavy+.27*wake*churn*smoothstep(.0,.23,run))*
        smoothstep(.0,.39,aft)*(1.-smoothstep(.89,1.96,aft))*smoothstep(.09,1.82,speed);
      foam+=.327*rim;
      float weight=.534*contact+foam;
      float shoreLate=lowSun();
      vec3 c=mix(vec3(.024,.106,.153),mix(vec3(.884,.936,.991),vec3(.858,.817,.751),shoreLate),
        foam/max(.01,weight));
      gl_FragColor=vec4(c,v.w*min(.71,weight));
    }`,{depthWrite:false,transparent:true,side:T.FrontSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    const m=new T.Mesh(g,shader);m.name='Wake ripples';
    m.frustumCulled=false;m.renderOrder=47;group.add(m)
  }
  update(time,px,pz){
    let i=0;
    for(const obj of this.vessels){
      const {L,open}=obj,{x,z}=obj.boat?.position||obj;
      const a=obj.boat?.rotation.y??obj.a;
      const d=dist(px,pz,x,z);
      if(d>185)continue;
      const c=Math.cos(a)*L,s=Math.sin(a)*L;
      const speed=obj.speed||0;
      const w=open?1.613:.874,h=open?.681:.321;
      for(let j=0;j<4;j++){
        const u=j===0||j===3?-w:.876,v=j>=2?h:-h;
        this.p.setXYZ(i,x+c*u+s*v,.013,z-s*u+c*v);
        this.data.setXYZW(i++,u,v,speed,Math.min(1,(185-d)/64))
      }
    }
    this.g.setDrawRange(0,i*1.5);
    if(!i)return;
    for(const a of [this.p,this.data]){
      a.clearUpdateRanges();a.addUpdateRange(0,i*a.itemSize);a.needsUpdate=true
    }
  }
}
function breakwater(scene,w,light){
  for(let p of w.water){
    const ring=p[0],chunks=new Map(),r=random(1776);
    for(let j=0;j<ring.length-2;j+=2){
      const x=ring[j],z=ring[j+1],a=ring[j+2],b=ring[j+3],L=dist(x,z,a,b);
      if(z<-1685||x<-3210||x>500||L>160||L<.28)continue;
      // The path at the marina and the Terrace steps own the hard edge.
      if(x>=-98.4&&x<=140.8&&z> -30)continue;
      const id=Math.floor(x/100)+Math.floor(z/100)*1000;
      let m=chunks.get(id);if(!m){m=new Batch();chunks.set(id,m)}
      if(x>-48&&x<208&&z>-21&&z<12){
        m.quad([x,-.28,z],[a,-.28,b],[a,1.03,b],[x,1.03,z],0xcebfae,10,L/2,1);
        m.at((x+a)/2,.984,(z+b)/2,Math.atan2(b-z,a-x));
        m.box(0,0,0,L+.18,.181,.56,0xd1c5ad,9,2);m.at()
      }else if(x<206&&z> -1650){
        if(w.texturedShore&&x< -46&&z<178)continue;
        for(let i=.11;i<L;i+=.74+r()*.62){
          const u=x+(a-x)*i/L+(r()-.5)*.93,v=z+(b-z)*i/L+(r()-.5)*.94;
          const y=w.altitude(u,v);
          if(y>1.7||y<-.39)continue;
          const s=r()*.48+.24;
          m.oval(u,Math.max(0,y)*.39,v,s*1.51,s*.94,s*1.05,shade(0x9b9180,.61+r()*.52),5,3)
        }
      }
    }
    for(const m of chunks.values())if(m.idx.length)scene.add(m.mesh(light.solid))
  }
}
function skyline(scene,world,light){
  const rand=random(324),b=new Batch();
  for(const p of world.water[0]){
    for(let j=0;j<p.length-2;j+=2){
      const x=p[j],z=p[j+1],X=p[j+2],Z=p[j+3],L=dist(x,z,X,Z);
      if(L>145||x<-3060||z<-1560)continue;
      for(let k=0;k<L;k+=7){
        const a=x+(X-x)*k/L,c=z+(Z-z)*k/L;
        const h=7+rand()*10.36;
        const tint=.96+.08*rand(),co=[.79*tint,.82*tint,.85*tint];
        b.quad([a-8,-1,c-8],[a+8,-1,c+8],[a+8,h,c+8],[a-8,h,c-8],co,30,.248,.98,.25*(j%3)+.001,.01);
        b.quad([a-8,-1,c+8],[a+8,-1,c-8],[a+8,h,c-8],[a-8,h,c+8],co,30,.248,.98,.25*(j%3)+.001,.01);
      }
    }
  }
  const mat=new T.ShaderMaterial({
    uniforms:light.plants.uniforms,vertexShader:light.plants.vertexShader.replace('vP=pos;', 'pos.y-=24.*(1.-smoothstep(426.,514.,length(pos.xz-cameraPosition.xz)));vP=pos;'),
    fragmentShader:light.plants.fragmentShader.replace('bool distant=vTile>29.5;', 'if(vP.y<0.)discard;bool distant=vTile>29.5;').replace('d*haze','d*.00061'),side:T.DoubleSide
  });
  scene.add(b.mesh(mat,false))
}
export class Lake {
  constructor(scene,w,light){buildNow(this.assemble(scene,w,light))}
  *assemble(scene,w,light){
    this.fleet=[];
    const group=this.group=new T.Group();scene.add(group);
    this.shared=light.solid;
    const finish=marineFinish(light);
    for(const [i,p] of w.piers.entries()){
      if(p===w.goodspeed)goodspeed(group,w,finish);
      else if(p===w.swimPier){swimPier(group,finish);swimFloats(group,finish)}
      else pier(group,p,finish,w,i-(w.summerPiers?1:0))
      if(i%4===0)yield
    }
    this.moored=yield* marina(w,finish,group);
    this.pierModels=group.children.slice();
    const n=group.children.length;
    breakwater(group,w,light);
    this.stones=group.children.slice(n);
    // Piers, moorings and breakwater rocks are authored in world space.
    // Keep the near mooring before its distant partner in the same pass.
    this.staticModels=[...this.stones,...this.pierModels].map((mesh,j)=>{
      mesh.matrixAutoUpdate=false;
      const {center,radius}=mesh.geometry.boundingSphere;
      const range=mesh.userData.range||(j<this.stones.length?132:412);
      return {mesh,x:center.x,z:center.z,limit:(range+radius)**2,near:mesh.nearRef};
    });
    if(!w.backdrop)skyline(group,w,light);
    yield;
    const r=random(17461);
    const boats=[
      [-12,-89,7.8,.15,0xc2452c,true],[96,-146,8.45,2.98,0x2c7bbc,true],
      [29,-127,6.8,-.6,0xe1b452,true],[-104,-254,9.6,3.53,0xf0f4ff,true],
      [136,-74,6.6,4,0x215aa5,true],[-177,-106,6.5,.36,0xe9bd39,true],
      [200,-381,12,3.28,0xf9f5e8,true],[5,-53,6.7,.49,0x174779,false],
      [-44,-105,6.5,-.29,0x326668,false],[-82,-99,6.1,-.54,0x254a71,false],
      [21,-193,8.7,1.31,0xe35d47,true],[-130,-132,6.5,.4,0xa33d36,false],
      [-358,-110,8.7,2.8,0xdca224,true],[-610,-181,9.2,.24,0xfdede2,true],
      [-820,-254,7.9,.1,0xba3b2a,true],[-483,-373,8.6,3.01,0xeae7cc,true],
      [-1239,-469,9.2,-.89,0xd8c9bb,true],[-1625,-402,9.6,.81,0xf2a02a,true],
      [-1719,-805,7.6,.75,0xc74b2d,true],[-1309,-787,10,3.6,0x387671,true],
      [-910,-1315,8.2,1.3,0x3a81b3,true],[-1197,-1559,9,.6,0xdddcee,true]
    ];
    for(const [i,[x,z,L,a,c,open]] of boats.entries()){
      const radius=i===0?27:i===2?26:i===4?21:i<11?32:38;
      const boat=sloop(finish,L,c,open);boat.position.set(x,0,z);boat.rotation.y=a;
      const phase=r()*TAU,rate=(1.56+.139*(L-6)+.198*Math.cos(phase))/radius;
      this.fleet.push({boat,x,z,phase,a,open,L,radius,rate,speed:0});group.add(boat);
      if(this.fleet.length%4===0)yield
    }
    this.wake=new Wake(group,light,[...this.fleet,...this.moored]);
  }
  dispose(){
    this.group.removeFromParent();
    const materials=new Set();
    this.group.traverse(object=>{
      object.geometry?.dispose();
      if(object.material&&object.material!==this.shared)materials.add(object.material)
    });
    for(const m of materials){
      m.uniforms?.notices?.value?.dispose();
      m.dispose()
    }
    this.group.clear()
  }
  update(t,camera){
    const {x:px,z:pz}=camera.position;
    for(const {mesh,x,z,limit,near} of this.staticModels){
      mesh.visible=!near?.visible&&(px-x)**2+(pz-z)**2<limit
    }
    for(const obj of this.fleet){
      const {boat,x,z,phase,open}=obj;
      boat.visible=dist(px,pz,x,z)<1220;
      if(!boat.visible)continue;
      const t1=t+phase;
      if(open)underway(obj,t);
      const heel=open?.041+.036*obj.speed:0;
      boat.position.y=.033*Math.sin(t1*1.62)+.023*Math.sin(t1*2.71);
      boat.rotation.x=heel+.033*Math.sin(t1*1.07);
      boat.rotation.z=.018*Math.cos(t1*1.34)
    }
    this.wake.update(t,px,pz)
  }
}



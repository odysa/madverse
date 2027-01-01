// A serving and both hands share a single set of local poses. The depth
// pass takes the exact same branch for each portion and moving liquid.
export function writeSnack(r,data,k,m){
  const u=m.uniforms;
  if(!u.pantry){
    u.source.value.toArray(data,k+32);data[k+35]=u.hot.value;
    data[k+36]=u.elapsed.value;data[k+37]=u.progress.value;
    return true
  }
  if(r.bones+12>r.skin.length/16)return false;
  data.set([u.portions.value,u.drained.value,u.loaded.value,u.dressed.value,
    u.served.value,u.inside.value,u.late.value,u.variant.value,
    u.cuisine.value,u.meter.value,u.shadeStep.value,u.shadePitch.value,
    r.bones,m.transparent?1:0],k+32);
  const {skin}=r,at=16*r.bones;
  for(let i=0;i<4;i++){
    u.poses.value[i].toArray(skin,at+i*16);
    u.joints.value[i].toArray(skin,at+(4+i)*16)
  }
  u.snackVP.value.toArray(skin,at+128);
  u.eyePose.value.toArray(skin,at+144);
  u.liquid.value.toArray(skin,at+160);u.fridge.value.toArray(skin,at+164);
  u.wave.value.toArray(skin,at+168);u.floating.value.toArray(skin,at+172);
  u.notch.value.toArray(skin,at+176);u.lamp.value.toArray(skin,at+180);
  u.holdPoints.value[0].toArray(skin,at+184);u.holdPoints.value[1].toArray(skin,at+188);
  r.bones+=12;
  return true
}

// At snack draws the campus atlas remains bound. Only the lamp shadow
// slot is reused for the much smaller, camera-relative contact map.
export function snackMap(r,size,capacity){
  const texture=r.device.createTexture({label:'Meal shadow',size:[size,size],format:'depth24plus',
    usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
  const view=texture.createView();
  let atlas,group;
  return {
    get receiver(){
      if(atlas!==r.maps){atlas=r.maps;group=r.p.receivers(atlas,r.casterView,view)}
      return group
    },
    render(caster){
      const idx=r.count++,page=r.page(Math.floor(idx/capacity)),k=idx%capacity*64;
      if(!writeSnack(r,page.data,k,caster.material))return false;
      page.data[k+20]=64;
      const g=caster.geometry,mesh=r.cache.mesh(g,false,false);
      const pass=r.encoder.beginRenderPass({label:'Meal shadow',colorAttachments:[],
        depthStencilAttachment:{view,depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'store'}});
      pass.setPipeline(r.p.snackDepth);pass.setBindGroup(0,page.group,[0,k*4]);
      pass.setVertexBuffer(0,mesh.vertex);pass.setVertexBuffer(1,r.cache.instance(caster));
      const count=Math.min(g.drawRange.count,(g.index?.count??g.attributes.position.count)-g.drawRange.start);
      if(g.index){
        pass.setIndexBuffer(mesh.index,mesh.format);pass.drawIndexed(count,1,g.drawRange.start)
      }else pass.draw(count,1,g.drawRange.start);
      pass.end();
      r.info.render.calls++;r.info.render.triangles+=Math.floor(count/3);
      return true
    },
    dispose(){texture.destroy()}
  }
}

export const snackWGSL=`
fn snackVertex(v:Vertex,shadow:bool)->Vary{
  var hidden:Vary;
  hidden.pos=vec4f(2.,2.,2.,1.);
  let gate=v.hinge.w;
  let portions=obj.ride.x;
  let drained=obj.ride.y;
  let dressed=obj.ride.w>.5;
  let id=v.coat.w%64.;
  if((gate>6.5&&abs(gate-6.-portions)>.5)||(gate<6.5&&gate>portions)||(dressed&&id==10.)){return hidden;}
  let start=u32(obj.bend.x);
  var part=u32(v.coat.w/64.);
  var p=v.p;
  var n=v.n.xyz;
  var uv=v.uv;
  if(part==5u){
    if(obj.ride.z<.5){return hidden;}
    part=0u;
  }else if(part==6u){
    p.y-=.0398*drained;
    p.x*=1.-.226*drained;p.z*=1.-.226*drained;part=3u;
  }
  if(id==10.||id==11.){
    let fitted=fitSleeve(p,n,start+4u,dressed);
    p=fitted.p;n=fitted.n;
  }
  let notch=poses[start+11u][0];
  var cut=0.;
  if(part==0u&&notch.w<.5&&id!=1.&&id!=3.){
    let side=notch.y>.5;
    let tangent=select(vec3f(notch.z,0.,-notch.x),vec3f(1.,0.,0.),side);
    let lateral=dot(tangent,p);
    let taper=select(14.,6.,side)*lateral*lateral;
    let ripple=.00156*sin(533.*lateral)+.00081*cos(841.*lateral+1.21);
    cut=max(0.,dot(notch.xyz,p)-notch.w-taper-ripple);
    if(cut>0.){
      p-=notch.xyz*(cut*.969);
      let face=normalize(notch.xyz-tangent*(lateral*select(28.,12.,side)+.231*cos(533.*lateral)));
      n=normalize(mix(n,face,smoothstep(0.,.0034,cut)));
    }
  }
  if(part==4u||id==12.||id==14.){
    let state=poses[start+10u];
    let liquid=state[0];
    let lift=select(saturate((p.y-liquid.x)/(liquid.y-liquid.x)),1.,part==4u);
    let shift=select(vec3f(state[2].xy,-(liquid.y-liquid.x)*drained),state[3].xyz,part==4u);
    let change=lift*(dot(p.xz,shift.xy)+shift.z);
    let radius=liquid.z+liquid.w*(p.y-liquid.y);
    let scale=1.+liquid.w*change/max(.009,radius);
    p=vec3f(p.x*scale,p.y+change,p.z*scale);
    n-=vec3f(shift.x,0.,shift.y)*n.y*lift;
    part=0u;
    if((id==12.||id==14.)&&abs(v.n.y)<.67){uv.y=p.y*1000.;}
  }
  let pose=poses[start+part];
  let point=pose*vec4f(p,1.);
  let normal=normalize((pose*vec4f(n,0.)).xyz);
  var projected=project(point.xyz);
  if(shadow){
    let q=poses[start+8u]*point;
    projected=vec4f(q.xy,.5*(q.z+q.w),q.w);
  }
  // Cut is continuous across the exposed filling. Material indices remain
  // integral within each triangle. Keep enclosure independent of exposure.
  let local=vec3f(v.p.x+.83*v.p.z,v.p.y,v.n.w);
  return Vary(projected,point.xyz,normal,uv,v.coat.rgb,id+.4*saturate(cut/.004),local);
}
@vertex fn snackDepth(v:Vertex)->@builtin(position) vec4f{return snackVertex(v,true).pos;}
fn wispVertex(v:Vertex)->Vary{
  var p=obj.ride.xyz;
  let i=v.p.z;
  var tone=0.;
  if(obj.ride.w>0.){
    let y=v.p.y;
    let phase=obj.shape.x*1.327+3.79*i-4.117*y;
    p.x+=.012*(i-1.5)+sin(phase)*(.003+.017*y)+v.p.x*(.007+.018*y);
    p.y+=y*.123;p.z+=.011*cos(phase+.16*i);
    tone=.54+.46*sin(phase-.719*y);
  }else{
    let t=obj.shape.y*.337;
    let speed=.073+.097*fract(i*.761);
    let a=2.39996*i;
    p+=vec3f(t*(.124+speed*cos(a)),t*(.173+speed*sin(a)-t*4.905),-.033-t*speed);
    p+=vec3f(v.p.xy*(.00051+.00113*fract(.764*i)),0.);
    tone=.437+.551*fract(i*.313);
  }
  return Vary(project(p),p,vec3f(0.,0.,1.),v.p.xy,vec3f(tone),0.,vec3f(0.));
}
fn wispFinish(i:Vary)->vec4f{
  if(obj.ride.w>0.){
    let strand=pow(max(0.,1.-i.uv.x*i.uv.x),2.6);
    let fade=smoothstep(0.,.139,i.uv.y)*(1.-smoothstep(.21,1.,i.uv.y));
    return vec4f(.986,.895,.79,.109*obj.ride.w*i.tint.x*strand*fade);
  }
  let b=i.tint*vec3f(.996,.648,.277);
  return vec4f(b*b,.939*(1.-smoothstep(.34,.891,obj.shape.y)));
}
fn foodShadow(point:vec3f,n:vec3f,light:vec3f,start:u32)->f32{
  let texel=obj.coach.z;
  if(texel<=0.){return 1.;}
  let cosine=saturate(dot(n,light));
  let reach=select(1.107,1.591,frame.lawnInfo.w>.5)*obj.coach.w;
  let offset=.000151+reach*sqrt(max(0.,1.-cosine*cosine));
  let p=(poses[start+8u]*vec4f(point+offset*n,1.)).xyz*vec3f(.5,-.5,.5)+.5;
  if(any(abs(p.xy-.5)>vec2f(.496))||p.z<0.||p.z>1.){return 1.;}
  let z=p.z-.000149-.000451*(1.-cosine);
  if(frame.lawnInfo.w<.5){return textureSampleCompareLevel(lampDepth,pcf,p.xy,z);}
  let a=vec2f(.519,.313)*texel;
  let b=vec2f(a.y,-a.x);
  return .25*(textureSampleCompareLevel(lampDepth,pcf,p.xy+a,z)+textureSampleCompareLevel(lampDepth,pcf,p.xy-a,z)+
              textureSampleCompareLevel(lampDepth,pcf,p.xy+b,z)+textureSampleCompareLevel(lampDepth,pcf,p.xy-b,z));
}
fn handOcclusion(p:vec3f,center:vec4f)->f32{
  if(center.w<=0.){return 1.;}
  return .674+.326*smoothstep(-.022,.043,distance(p,center.xyz)-center.w);
}
fn latte(q:vec2f,pixel:f32,curl:f32)->f32{
  let x=q.x-.034*sin(q.y*5.+.32)+.014*curl;
  let y=q.y+.013*curl;
  var milk=0.;
  let count=select(9.,6.,obj.shape.w==2.);
  let span=select(.101,.134,obj.shape.w==2.);
  for(var j=0.;j<=count;j+=1.){
    let f=j/count;
    let w=.281+.371*pow(max(0.,sin(3.14159*(.129+.826*f))),.751);
    let t=abs(x)/w;
    let bow=.348+.098*cos(2.511*f);
    let line=-.622+f*.845+bow*pow(t,1.467)-.031*sin(6.*t+f*7.);
    let width=span*(1.-smoothstep(.521,1.,t))*(.41+.164*cos(f*4.121));
    let ribbon=1.-smoothstep(width,width+pixel,abs(y-line));
    milk=max(milk,ribbon*(1.-smoothstep(.81,1.017,t)));
  }
  let stem=.023+.022*(.68-y);
  milk=max(milk,(1.-smoothstep(stem,stem+pixel,abs(x)))*smoothstep(-.774,-.647,y)*(1.-smoothstep(.221,.428,y)));
  let heart=length(vec2f(x*.836,(y-.469)*.961-.237*sqrt(abs(x))));
  return max(milk,1.-smoothstep(.172,.172+pixel,heart));
}
fn snackFinish(i:Vary,id:i32,n:vec3f,v:vec3f,front:bool)->vec4f{
  let start=u32(obj.bend.x);
  let eye=poses[start+9u];
  let state=poses[start+10u];
  let liquid=state[0];
  let fridge=state[1];
  let props=poses[start+11u];
  let L=props[1].xyz;
  let inside=obj.shape.y>.5;
  let late=obj.shape.z;
  let drained=obj.ride.y;
  let world=(eye*vec4f(i.world,1.)).xyz;
  let N=(eye*vec4f(n,0.)).xyz;
  let r=reflect(-v,n);
  let ray=(eye*vec4f(r,0.)).xyz;
  let cosine=saturate(dot(n,v));
  let glint=saturate(dot(r,L));
  let grain=textureSample(detailSheet,repeating,i.uv*.0711);
  let fibre=grain.r-.5;
  let broad=textureSample(detailSheet,repeating,i.local.xy*6.4).r-.5;
  let lightStrip=1.-smoothstep(.018,.146,abs(dot(ray.xz,vec2f(.762,.647))));
  let window=lightStrip*smoothstep(-.878,-.291,ray.y)*(1.-smoothstep(.218,.627,ray.y));
  var environment=mix(vec3f(.246,.185,.121),campusSky(ray),smoothstep(-.08,.19,ray.y+.091*fibre));
  if(inside){environment=mix(vec3f(.221,.102,.044),vec3f(.884,.667,.401),smoothstep(.33,.482,ray.y+.107*ray.x));}
  if(obj.bend.y>.5){
    let cold=textureSample(detailSheet,repeating,i.uv*.0123);
    let beads=smoothstep(.289,.546,cold.a)*(1.-smoothstep(0.,.003,i.local.y-liquid.y-.016))*smoothstep(.001,.012,i.local.y-liquid.x);
    let rim=pow(1.-cosine,3.1);
    let sheen=pow(glint,191.);
    let panel=smoothstep(.722,.933,environment.r);
    let rib=n.y*n.y;
    var gloss=environment*(1.06+.41*panel)+vec3f(.91,.822,.716)*sheen;
    var alpha=.055+.484*rim+.177*rib+.269*beads+.211*panel+.514*sheen+.296*window;
    gloss=mix(gloss,vec3f(.991,.986,.973),saturate(.307*window+.31*rib+.217*rim));
    if(id>7){alpha=.262+.291*rim+.181*panel+.376*sheen+.173*window;}
    else if(fridge.w>0.&&drained>.01){
      let h=i.local.y-liquid.y-fridge.w;
      let edge=h+.0032*(cold.g-.431)+.0017*(cold.r-.5);
      let wall=smoothstep(0.,.007,h+(liquid.y-liquid.x)*drained)*(1.-smoothstep(-.001,.001,edge));
      let ring=1.-smoothstep(.00028,.00189,abs(edge+.00313));
      let lace=wall*saturate(.361*ring+.239*cold.r+.139*cold.b)*smoothstep(0.,.13,drained);
      gloss=mix(gloss,vec3f(.971,.901,.719)*(.871+.17*cold.b),lace*1.61);
      alpha+=lace*.741;
    }
    return vec4f(gloss*gloss,min(.883,alpha*select(.41,1.,front)));
  }
  var base=i.tint;
  var rough=.623;
  var spec=.113;
  var metal=0.;
  var scatter=.127;
  var ao=handOcclusion(i.world,props[2])*handOcclusion(i.world,props[3]);
  if((id>=9&&id<=11)||(id>=15&&id<=17)){
    let fabric=textureSample(roomLight,repeating,i.uv*select(.03125,.039,id==15));
    base=riderFabric(base,id,i.uv,fabric,false);
    rough=.822;spec=.065;scatter=.057;ao=1.;
  }else if(id<=3||id==49){
    rough=.872;spec=.038;scatter=.179;
    base*=.984+.109*fibre+.103*broad;
    if(id==2){base*=.986+.061*cos(3.711*i.uv.x+.037*i.uv.y+.369*fibre);}
    if(id==3){
      let tile=floor(i.uv*.037);
      let checks=abs((tile.x+tile.y)%2.);
      base=mix(vec3f(.978,.921,.831)*(.973+.173*broad),base,.092+.837*checks);
    }
  }else if(id>=4&&id<=6){
    if(id==6){base*=.832+.481*broad+.136*fibre;rough=.588;spec=.137;}
    else{metal=select(0.,.961,id==5);rough=.125;spec=select(.614,.876,id==5);}
  }else if(id==12||id==14){
    let h=saturate((i.local.y-liquid.x)/(liquid.y-liquid.x));
    let field=textureSample(detailSheet,repeating,i.uv*.0121).r-.491;
    let cell=vec2f(i.uv.x,i.uv.y-obj.shape.x*17.)*.17;
    let bubble=abs(length(fract(cell)-.5)-.121);
    let fizz=(1.-smoothstep(.016,.016+clamp(length(fwidth(cell))*.383,.016,.167),bubble))*smoothstep(.583,.947,grain.g);
    base*=.736+.266*sin(h*3.18)+.083*h+.194*field;
    base+=vec3f(1.,.722,.323)*pow(1.-cosine,3.)*.29+vec3f(.29,.238,.187)*fizz;
    rough=.224;spec=.25;scatter=.511;
  }else if(id==13||id==43){
    let body=smoothstep(liquid.y-.004,liquid.y+.003,i.local.y+.002*fibre);
    base=mix(base*vec3f(.751,.562,.374),base,body)*(.91+.18*grain.b+.184*fibre+.151*broad);
    rough=.494;spec=.157;scatter=.39;
  }else if(id==18||id==19){
    let uv=coachTurn(vec2f(i.uv.x,-i.uv.y),.3215);
    let swirl=textureSample(detailSheet,repeating,uv*.662+vec2f(.317,-.21)).r-.5;
    let peel=grain.b-.514;
    let radius=length(uv);
    let crown=smoothstep(.71,.966,radius+.084*swirl+.037*peel);
    let iris=sin(64.*radius+swirl*12.6+fibre);
    if(id==19){
      let px=clamp(.642*length(fwidth(uv)),.004,.057);
      let pull=uv+drained*vec2f(.31*swirl+.079*uv.y,.383-.21*uv.y+.658*swirl);
      var cream=latte(pull*.911,px*(1.+drained*3.1),swirl)*(1.-smoothstep(.021,.914,drained+.227*drained*peel));
      if(obj.shape.w==1.){cream=0.;}
      if(obj.shape.w==3.||obj.shape.w==4.){cream*=.617;}
      let white=saturate(.637+swirl*1.148+.137*fibre+.277*(.476*crown+.143*iris+.187*peel));
      base=mix(base*vec3f(.681,.516,.38),base*vec3f(1.179,1.283,1.341),white);
      base=mix(base,vec3f(1.,.951,.839)*(1.+.137*peel+.123*swirl),saturate(cream*.934+.059*swirl));
    }else{
      base=mix(base*(.821+.268*swirl),vec3f(.839,.579,.281),saturate(crown*(.321+.312*swirl+.177*iris+.167*peel)));
    }
    rough=.22;spec=.32;
  }else if(id==20||id==41){
    if(id==20){base=mix(base,mix(fridge.rgb,vec3f(.996,.974,.853),.392+.34*fibre),.473+.415*(1.-smoothstep(-.004,.011,i.local.y-liquid.y)));}
    rough=.124;spec=.788;scatter=.72;
  }else{
    let crisp=id==21||id==22||id==23||id==24||id==36;
    let oily=id==25||id==26||id==27||id==29||id==32;
    if(crisp){base*=.86+.26*grain.b+.24*broad+.15*fibre;scatter=.287;}
    if(oily){rough=.266;spec=.331;base*=.875+.24*grain.a+.18*fibre;}
    if(id==25&&obj.coach.x==1.){base*=1.-.38*smoothstep(.61,.88,cos(.42*i.uv.y+2.7*broad));}
    if(id==29&&obj.coach.x==2.){base=mix(base,vec3f(.696,.223,.046),.41*smoothstep(.571,.775,grain.g));}
    if(id==30||id==35||id==39||id==40||id==45||id==48){rough=.27;spec=.31;scatter=.27;}
    let exposed=smoothstep(.011,.381,fract(i.tile));
    if(exposed>0.){
      var flesh=base;
      if(id==23||id==24||id==38){flesh=vec3f(.93,.81,.587);}
      if(id==21){flesh=vec3f(.863,.681,.348);}
      if(id==25){flesh=vec3f(.742,.403,.303);}
      if(id==36){flesh=vec3f(.561,.317,.182);}
      base=mix(base,flesh*(.861+.263*grain.b+.297*broad+.187*fibre),exposed);
      spec*=1.-.463*exposed;
    }
  }
  let contact=foodShadow(i.world,n,L,start);
  var sun=1.;
  if(!inside){sun=sliceShadow(0u,world,N)*frame.sun.w;}
  let incident=dot(n,L);
  let diffuse=pow(saturate((incident+scatter)/(1.+scatter)),.81);
  let up=select(N.y,n.y,inside);
  var ambient=mix(vec3f(.612,.654,.719),vec3f(.608,.627,.673),late)*(.901+.119*up);
  var key=mix(vec3f(.631,.549,.433),vec3f(.753,.539,.318),late);
  if(inside){ambient=vec3f(.618,.583,.55)*(.951+.12*up);key=vec3f(.621,.538,.449);}
  else{ambient*=1.-.76*frame.climate.w;}
  ambient+=vec3f(.134,.082,.038)*saturate(.42-up);
  ambient*=1.-.439*i.local.z;
  var source=sun*mix(contact,1.,scatter*.26)*(1.-.157*i.local.z);
  var crease=.767+.233*contact;
  if(id>=12&&id<=14){
    let through=select(.769,.271,id==13);
    crease=mix(crease,1.,through);source=mix(source,sun*(.774+.184*contact),through);
  }
  var color=base*(ambient*crease+key*source*diffuse);
  let sm=1.-rough;
  let glow=spec*(.19+.79*sm)*pow(glint,mix(5.,234.,sm*sm))*source;
  color+=glow*mix(vec3f(1.,.941,.872),vec3f(1.,.816,.62),late);
  if(spec>.141||metal>.1){
    let F=spec*mix(.022,.251,sm)+pow(1.-cosine,4.)*.37*sm;
    color=mix(color,environment,clamp(F+.53*metal,0.,.92));
    if(id==4){color=mix(color,vec3f(.949,.922,.895),saturate(.427*window));}
  }
  color*=ao*mix(1.,obj.coach.y,.519);
  return vec4f(color*color,1.);
}
fn roomSnackRidge(uv:vec2f)->f32{
  let q=abs(fract(uv)-.5);
  let line=1.-smoothstep(vec2f(.28),vec2f(.49),q);
  return 1.-line.x*line.y;
}
fn roomSnackFinish(i:Vary,n:vec3f,v:vec3f)->vec4f{
  let surface=i.tile;
  var albedo=i.tint;
  let edge=pow(1.-saturate(dot(v,n)),3.);
  var gloss=.049;
  let reflection=reflect(-v,n);
  let pitch=length(fwidth(i.local));
  let detail=1.-smoothstep(.001,.007,pitch);
  if(surface>.5&&surface<2.5){
    gloss=.84;
    if(surface>1.5){
      albedo=mix(vec3f(.612,.173,.024),albedo,smoothstep(.006,.553,i.uv.y));
      albedo+=vec3f(.192,.208,.028)*pow(abs(dot(v,n)),3.);
      albedo+=vec3f(.12,.19,.137)*smoothstep(.911,1.,i.uv.y);
      let uv=i.uv*vec2f(51.,28.);
      let fleck=1.-smoothstep(.054,.206,length(fract(uv)-.5));
      albedo+=.344*detail*fleck*step(.889,campusHash(floor(uv)));
    }
  }else if(surface>2.5&&surface<4.5){
    let uv=i.uv*vec2f(16.,11.);
    let cells=select(roomSnackRidge(uv),roomSnackRidge(vec2f(uv.x+uv.y,uv.x-uv.y)),surface<3.5);
    albedo*=1.+select(-.39,.34,surface<3.5)*(cells-.41)*(.28+.72*detail);
  }else if(surface>4.5&&surface<5.5){
    let s=floor(i.uv*vec2f(21.,7.));
    let odd=abs((s.x+s.y)%2.);
    albedo=mix(albedo,vec3f(.863,.198,.126),odd*.89);
  }else if(surface>5.5){
    let p=i.local.xy+vec2f(.58,.85)*i.local.z;
    let crumb=campusHash(floor(p*577.));
    albedo*=1.+detail*(crumb-.42)*select(.134,.331,surface>6.5);
  }
  let inside=obj.extra.x>.5||frame.counts.w==1.;
  let panes=pow(abs(reflection.z),19.)*(.33+.67*smoothstep(-.52,.57,reflection.y));
  let glint=smoothstep(.947,.997,abs(dot(reflection.xz,vec2f(-.798,.603))));
  if(inside){
    let key=normalize(vec3f(.47,.83,.32));
    let fill=normalize(vec3f(-.22,.31,-1.));
    var color=albedo*(vec3f(.687,.601,.527)*(.724+.276*smoothstep(-.817,.361,n.y))
      +vec3f(.427,.344,.266)*saturate(dot(n,key))+vec3f(.273,.311,.357)*saturate(dot(n,fill)));
    let gleam=.41*pow(saturate(dot(reflection,key)),21.);
    let sky=vec3f(.986,.904,.741);
    color=mix(color,sky,gloss*(.64*edge+.279*panes+.419*glint))+gloss*gleam;
    return vec4f(color*color,1.);
  }
  let sunDir=frame.dir.xyz;
  let night=frame.climate.w;
  let cloud=frame.climate.x;
  let day=1.-night;
  var sh=1.;
  if(frame.sun.w>0.){sh=visibility(i.world,n);}
  let lin=albedo*albedo;
  let towards=dot(n,sunDir);
  let key=keyRadiance()*vec3f(1.083,.962,.834)*sh;
  let overcast=mix(vec3f(1.),vec3f(1.46,1.51,1.56),cloud);
  let fill=mix(vec3f(.277,.317,.388)*overcast,vec3f(.009,.017,.043),night)*(.72+.33*saturate(n.y)+.11*towards);
  var lit=lin*(fill*indirect(i.world,n)+key*pow(saturate(towards),.74)+localLights(i.world,n));
  if(abs(surface-2.)<.5||abs(surface-6.)<.5){
    lit+=lin*vec3f(.146,.102,.063)*(1.-sh)*day;
  }
  let sky=campusSky(reflection);
  let skyLin=sky*sky*(day+.067);
  let gleam=.77*sh*pow(saturate(dot(reflection,sunDir)),34.)*keyRadiance();
  lit=mix(lit,skyLin,gloss*(.64*edge+.279*panes+.419*glint))+gloss*gleam;
  let dist=length(frame.eyeTime.xyz-i.world);
  let clearAir=mix(vec3f(.75,.83,.91),vec3f(.104,.153,.248),night);
  let haze=1.-exp(-max(0.,dist-7.)*(.00114+frame.weather.z));
  let fogged=mix(sqrt(max(lit,vec3f(0.))),clearAir,haze);
  return vec4f(fogged*fogged,1.);
}
`;

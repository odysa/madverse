// Per-person facial controls share the model's four vehicle slots. Dye,
// racing stripes, hand grip and seated/cup adjustments follow the bones.
export function writeVisitor(renderer,data,k,m){
  const u=m.uniforms;
  const slot=renderer.bones;
  const records=u.cockpit?4:3;
  if(slot+records>renderer.skin.length/16)return false;
  const skin=renderer.skin,offset=slot*16;
  const dye=u.coat.value.elements;
  skin.fill(0,offset,offset+48);
  for(let j=0;j<3;j++){
    for(let i=0;i<3;i++)skin[offset+j*4+i]=dye[j*3+i];
    u.jacket?.value[j]?.toArray(skin,offset+16+j*4)
  }
  u.knuckle.value.toArray(skin,offset+32);
  u.grasp.value.toArray(skin,offset+36);
  skin[offset+38]=u.seatedScale.value;skin[offset+39]=u.seatHeight.value;
  u.cup.value.toArray(skin,offset+40);
  u.gear.value.toArray(skin,offset+44);
  u.cuff?.value.toArray(skin,offset+46);
  u.cockpit?.value.toArray(skin,offset+48);
  data[k+27]=+!!u.cockpit;
  data[k+24]=slot;data[k+25]=+!!u.jacket;data[k+26]=+!!m.defines?.LEGACY_VISITOR;
  u.focus.value.toArray(data,k+32);
  u.eye.value.toArray(data,k+36);data[k+39]=u.hipY.value;
  u.expression.value.toArray(data,k+40);
  data[k+42]=u.alpha.value;data[k+43]=+!!m.defines?.INDOOR_VISITOR;
  data[k+44]=u.coatY.value;data[k+45]=u.apron.value;
  data[k+46]=u.motion.value.y;data[k+47]=u.motion.value.z;
  renderer.bones+=records;
  return true
}

export const visitorWGSL=`
fn visitorTurn(p:vec3f,a:vec3f,angle:f32)->vec3f{
  return cos(angle)*p+sin(angle)*cross(a,p)+(1.-cos(angle))*dot(a,p)*a;
}
fn visitorVertex(v:Vertex,model:mat4x4f)->Vary{
  let pair=vec2u(v.hinge.xy);
  let index=u32(obj.fade.y)-1u;
  let joint=pair.x%16u;
  let rig=poses[index+joint]*v.coat.r+poses[index+pair.x/16u]*v.coat.g+
          poses[index+pair.y%16u]*v.coat.b+poses[index+pair.y/16u]*v.hinge.z;
  let fitting=poses[u32(obj.extra.x)+2u];
  let eye=obj.shape.xyz;
  let hip=obj.shape.w;
  let focus=obj.ride;
  let expression=obj.coach.xy;
  let motion=obj.bend.zw;
  let detail=1.-smoothstep(5.81,10.84,distance(model[3].xyz,frame.eyeTime.xyz));
  let packed=vec2f(v.n.w,v.hinge.w);
  let mimic=vec4f(packed.x%32.,floor(packed.x/32.),packed.y%32.,floor(packed.y/32.))/31.;
  var p=v.p;
  var n=v.n.xyz;
  var piece=v.coat.w;
  var tint=vec3f(1.,1.,0.);
  var st=v.uv;
  if(joint==13u||joint==14u){
    let grip=select(fitting[1].y,fitting[1].x,joint==13u);
    let bend=grip*max(detail,smoothstep(.42,.78,grip));
    let help=vec3f(-sign(p.x),1.,1.);
    let pivot=fitting[0].xyz;
    var q=p*help-pivot;
    let hinge=normalize(vec3f(.068,.175,.982));
    let along=normalize(vec3f(-.511,-.827,.224));
    let reach=dot(q,along);
    let a=smoothstep(-.004,.019,reach)*bend;
    let b=smoothstep(.031,.051,reach)*bend*.62;
    q=visitorTurn(q-along*.033,hinge,b)+along*.033;
    p=(pivot+visitorTurn(q,hinge,a))*help;
    n=visitorTurn(n*help,hinge,a+b)*help;
  }
  if(piece<-.5){
    tint=mimic.rgb;
    if(obj.bend.y>1.5){
      if(piece< -4.5){var hidden:Vary;hidden.pos=vec4f(2.,2.,2.,1.);return hidden;}
      p=vec3f(.846*p.x,p.y-.006,.848*p.z-.006);
      piece=-1.;
      tint=vec3f(.662,.609,.526)*(.361+2.26*mimic.g);
    }
  }else if(piece<.5){
    st=vec2f(st.x,(1.+2.*st.y)/3.);
    var dye=mimic.x;
    tint.z=saturate(mimic.w*2.65625);
    if(obj.extra.z>.5){
      let hem=select(fitting[3].w,fitting[3].z,p.x<0.);
      let arm=smoothstep(.273,.342,abs(p.x))*(1.-smoothstep(hem-.012,hem+.012,p.y));
      let neck=smoothstep(eye.y-.246,eye.y-.19,p.y)*(1.-smoothstep(.092,.117,abs(p.x)));
      tint.z=max(max(arm,neck),select(0.,1.,joint==13u||joint==14u));
      dye=1.-tint.z;
    }
    tint.x=dye*smoothstep(-.08,.022,p.y-obj.bend.x);
    let strap=fitting[3].y;
    if(strap>0.&&joint==1u){
      let band=strap+.029*(1.-smoothstep(.26,.401,p.y-hip));
      tint.y-=.219*(1.-smoothstep(.013,.057,abs(abs(p.x)-band)))*smoothstep(.22,.302,p.y-hip)*detail;
    }
  }else{
    let tile=clamp(st,vec2f(.001),vec2f(.999));
    st=vec2f((piece-1.+tile.x)*.5,tile.y/3.);
    let iris=sign(p.x);
    let center=vec3f(iris*eye.x,eye.yz);
    let delta=p-center;
    if(piece<1.5&&detail>0.){
      let restLid=clamp(.122-.315*focus.y+.047*expression.y+.017*motion.y,.052,.253);
      let blink=mix(restLid,1.,expression.x)*detail;
      let cornea=select(mimic.z>.99&&mimic.w>.99,v.uv.y<.36&&length(delta)<.022,obj.extra.z>.5);
      if(cornea){
        tint.z=1.;
        let angle=(focus.xy*vec2f(.737,.827)+vec2f(-iris*(.012+.012*expression.y),.023))*detail;
        let axis=normalize(vec3f(-angle.y,angle.x,.00001));
        p=center+visitorTurn(delta,axis,length(angle));
        p.z-=.000169+.00117*blink;
        n=visitorTurn(n,axis,length(angle));
      }else if(delta.y>=-.022){
        p.y+=blink*dot(mimic.xy,vec2f(-.0145,.0052));
        p.z+=blink*.00161*mimic.x;
        p.y+=mimic.w*(.00186*focus.z+.00137*motion.y*iris)*detail;
      }else{
        let smile=expression.y*detail;
        let talk=focus.z*detail;
        let wide=mimic.x*(1.+.102*motion.y*iris)*smile;
        p.x+=iris*(.00458*wide+.00152*mimic.w*smile-.00112*mimic.x*talk);
        p.y+=.00814*wide+.00351*mimic.w*smile+(.00117*mimic.y-.00393*mimic.z)*talk;
        p.z+=-.00163*wide+.00254*mimic.w*smile+(.00183*mimic.y-.00114*mimic.z)*talk;
      }
    }
    if(piece>1.5){
      let mass=normalize((p-vec3f(0.,eye.y+.022,eye.z-.068))*vec3f(1.,.776,1.));
      n=normalize(mass+v.n.xyz*select(.163,-.163,dot(n,mass)<0.));
      p.x+=detail*(motion.x*.00107+motion.y*.00079);
    }
  }
  if(joint==1u&&p.y>hip+.113&&abs(p.x)<.28){
    let breath=smoothstep(.118,.422,p.y-hip)*(1.-smoothstep(.177,.29,abs(p.x)))*motion.x*detail;
    p.y+=.0031*breath;p.z+=.0051*breath*smoothstep(-.061,.082,p.z);
    p.x*=1.+.009*breath;
  }
  var posed=rig*vec4f(p,1.);
  // Half-precision weights add up to a little less than one. Left in w, the
  // rest would pull each vertex toward the map's origin, far more than its share.
  posed/=posed.w;
  let cup=fitting[2].xyz;
  if(cup.y>0.&&joint==13u){
    let d=posed.xz-cup.xz;
    let q=cup.xz+d*max(1.,(.039+.087*(posed.y-cup.y))/max(.001,length(d)));
    posed.x=q.x;posed.z=q.y;
  }
  let scale=fitting[1].z;
  if(scale>0.&&v.p.y>hip-.402&&v.p.y<hip+.112){
    posed.y+=max(0.,(fitting[1].w-.002)/scale-posed.y)*(1.-smoothstep(.183,.266,length(posed.xz)*scale));
  }
  let world=(model*posed).xyz;
  let normal=normalize((model*rig*vec4f(n,0.)).xyz);
  if(obj.extra.w>.5){
    // The cockpit camera positions sleeves relative to the eye. Keep that
    // projection and reconstruct world space for surface light and shade.
    let camera=poses[u32(obj.extra.x)+3u];
    return Vary(project(world),(camera*vec4f(world,1.)).xyz,(camera*vec4f(normal,0.)).xyz,st,tint,piece,v.p);
  }
  return Vary(project(world),world,normal,st,tint,piece,v.p);
}
fn visitorColor(i:Vary)->vec3f{
  let albedo=textureSample(detailSheet,clamped,i.uv);
  if((i.tile>1.5&&albedo.a<.426)||(obj.coach.z<.998&&campusHash(floor(i.pos.xy))>obj.coach.z)){discard;}
  let p=i.local;
  var color=albedo.rgb;
  let body=abs(i.tile)<.5;
  let coat=select(select(0.,1.,i.tile>=-3.5),i.tint.x,body);
  if(i.tile<-.5){
    let kind=-i.tile;
    if(kind>3.5&&kind<4.5&&p.y>obj.shape.y-.032){return i.tint;}
    if(kind>5.5){return i.tint;}
    let knit=kind<1.5;
    let tooth=select(0.,1.,kind>4.5);
    let q=i.uv*1000.;
    let textile=select(select(1.16,1.731,kind<2.5),.714,knit);
    let line=mix(q.x,q.y,tooth)*textile;
    let resolve=1.-smoothstep(1.782,4.661,fwidth(line));
    let stitch=cos(line+.283*sin(q.y*.755));
    let pull=sin(line*.5+.263);
    let fleck=cos(line*1.89+q.y*1.08);
    let ridge=stitch*select(.026,.093,knit)+.033*pull+.043*fleck;
    color=i.tint*(1.+resolve*(ridge+.221*tooth*stitch));
  }else if(body){
    let dye=poses[u32(obj.extra.x)];
    color=mix(color,(dye*vec4f(color,0.)).xyz,i.tint.x)*i.tint.y;
    if(obj.bend.y>.5){
      let x=abs(p.x);
      let y=obj.shape.y-p.y;
      let front=smoothstep(.011,.046,p.z-obj.shape.z+.053)*(1.-smoothstep(.175,.192,x));
      let high=.314+.011*cos(17.*x);
      let edge=.123+.048*smoothstep(.34,.506,y);
      let panel=smoothstep(high-.002,high+.002,y)*(1.-smoothstep(edge-.002,edge+.002,x));
      let strap=abs(x-(.084+.021*smoothstep(.079,.31,y)));
      let strapWeight=(1.-smoothstep(.009,.011,strap))*smoothstep(.095,.147,y)*(1.-smoothstep(.332,.344,y));
      let stock=select(vec3f(.162,.195,.206),vec3f(.252,.148,.132),obj.bend.y>1.5);
      let cloth=mix(stock,vec3f(.381,.241,.146),strapWeight);
      color=mix(color,cloth,front*max(panel,strapWeight));
    }
  }
  if(obj.extra.y>.5&&i.tile<.5){
    let dyes=poses[u32(obj.extra.x)+1u];
    let q=vec2f(abs(p.x),obj.shape.y-p.y);
    let along=dot(q,vec2f(.74,.67));
    let arm=smoothstep(-.14,-.13,dot(q,vec2f(.67,-.74)));
    let wrist=1.47*obj.shape.y-1.637;
    let e=clamp((along-vec4f(.405,.45,.458,.468))/max(fwidth(along),.001)+.5,vec4f(0.),vec4f(1.));
    let cloth=dyes[0].xyz+.1*dot(color,vec3f(.30,.55,.15));
    let band=mix(mix(cloth,dyes[1].xyz,arm*(e.x-e.y)),dyes[2].xyz,arm*(e.z-e.w));
    color=mix(color,band,max(coat,arm*step(.36,along)*step(along,wrist)));
    if(body&&along>wrist){color=mix(color,vec3f(.036),arm);}
  }
  let neckline=(1.-smoothstep(.092,.178,abs(p.x)))*(1.-smoothstep(.001,.048,abs(p.y-obj.shape.y+.164)));
  return color*(.755+.245*smoothstep(-.012,.057,p.y))*(1.-.081*neckline);
}
fn visitorSurface(i:Vary,n:vec3f,range:f32)->vec4f{
  let detail=1.-smoothstep(1.73,10.813,range);
  if(i.tile<-.5){
    let kind=-i.tile;
    if(kind>5.5){return vec4f(n,.284);}
    if(kind>3.5&&kind<4.5&&i.local.y>obj.shape.y-.032){return vec4f(n,.408);}
    return vec4f(n,select(.846,.362,kind>4.5));
  }
  if(detail<=0.){return vec4f(n,.81);}
  let info=textureSample(roomLight,clamped,i.uv).rgb;
  let stx=dpdx(i.uv);
  let sty=dpdy(i.uv);
  let dx=dpdx(i.world);
  let dy=dpdy(i.world);
  var t=dx*sty.y-dy*stx.y;
  var b=dy*stx.x-dx*sty.x;
  let ori=sign(stx.x*sty.y-stx.y*stx.x);
  t-=n*dot(t,n);
  b-=n*dot(b,n);
  t*=ori*inverseSqrt(max(1e-17,dot(t,t)));
  b*=ori*inverseSqrt(max(1e-17,dot(b,b)));
  let strength=mix(.241,.839,detail)*select(1.,.09,i.tile>1.5)*select(1.,1.-i.tint.z,i.tile>.5);
  let offset=2.*info.xy-1.;
  let z=sqrt(max(.157,1.-dot(offset,offset)));
  return vec4f(normalize(n*z+(t*offset.x+b*offset.y)*strength),max(.316,info.b));
}
fn visitorOutdoorGlow(i:Vary,base:vec3f,lin:vec3f,n:vec3f,v:vec3f,sunDir:vec3f,sh:f32,range:f32)->vec3f{
  let detail=1.-smoothstep(2.2,11.5,range);
  let day=1.-frame.climate.w;
  if(detail<=0.||day<=.001){return vec3f(0.);}
  let head=select(0.,1.,i.tile>.5);
  let cutout=select(0.,1.,i.tile>1.5);
  let face=head-cutout;
  let cornea=face*i.tint.z;
  let eyeWet=cornea*(1.-obj.coach.x);
  let cheek=face*(1.-cornea)*smoothstep(obj.shape.z-.108,obj.shape.z-.042,i.local.z);
  let pigment=smoothstep(.024,.124,base.r-base.b)*smoothstep(-.014,.032,base.g-base.b);
  let exposed=select(0.,i.tint.z,abs(i.tile)<.5);
  let skin=max(cheek,exposed)*pigment*smoothstep(.124,.291,base.r);
  let fringe=smoothstep(obj.shape.y+.047,obj.shape.y+.084,i.local.y);
  let hair=max(cutout,face*max(fringe,(1.-pigment)*(1.-cheek)*(1.-cornea)));
  let faceLight=face*(1.-hair);
  let facing=dot(n,sunDir);
  let front=saturate(facing);
  let opposite=saturate(-facing);
  let sunPower=keyRadiance();
  let soft=1.-sh*smoothstep(-.203,.597,facing);
  let rim=pow(1.-saturate(dot(n,v)),3.);
  let refl=reflect(-v,n);
  let skylight=smoothstep(.016,.94,refl.y);
  // Warm linear-space skin subsurface bounce + facial shadow lift so faces
  // stay lifelike and dimensional under sunlight and tree shade.
  let bounce=mix(vec3f(.135,.105,.082),vec3f(.085,.062,.048),head);
  var out=lin*skin*soft*bounce*(.92-.12*n.y)*day;
  out+=lin*vec3f(.135,.102,.078)*faceLight*(1.-sh)*(.42+.58*rim)*day;
  out+=lin*vec3f(.125,.068,.042)*faceLight*sh*(1.-front)*(.48+.52*rim)*sunPower;
  out+=vec3f(.038,.013,.006)*skin*opposite*sh*rim*sunPower;
  // Grazing fabric/hair warmth and anisotropic hair sheen.
  let coatWeight=select(0.,i.tint.x,abs(i.tile)<.5);
  let edge=(.014*coatWeight+.052*hair)*rim;
  out+=vec3f(1.,.817,.61)*edge*(.22+.36*sh)*sunPower*day;
  if(head>.5){
    let sheen=pow(saturate(dot(refl,sunDir)),13.);
    out+=lin*hair*(.11*sheen*sh*sunPower+.036*skylight*day);
    if(eyeWet>0.){
      let horizon=saturate(dot(refl,normalize(vec3f(-.26,.69,-.54))));
      let window=saturate(dot(refl,normalize(vec3f(-.28,.317,.793))));
      out+=eyeWet*(vec3f(.55,.49,.42)*pow(sheen,4.)*sh*sunPower+
        vec3f(.09,.12,.15)*pow(horizon,36.)*day+vec3f(.045,.06,.075)*skylight*day+
        vec3f(.16,.18,.19)*pow(window,44.)*soft*day);
    }
  }
  return out*detail;
}
fn portrait(i:Vary,base:vec3f,n:vec3f,v:vec3f,rough:f32)->vec3f{
  let key=normalize(vec3f(.47,.83,.32));
  let fill=normalize(vec3f(-.22,.31,-1.));
  let diffuse=saturate(dot(n,key));
  let reflected=saturate(dot(n,fill));
  let under=.724+.276*smoothstep(-.817,.361,n.y);
  let light=vec3f(.687,.601,.527)*under+vec3f(.427,.344,.266)*diffuse+vec3f(.273,.311,.357)*reflected;
  let highlight=pow(saturate(dot(n,normalize(v+fill))),mix(61.,17.,rough));
  let sheen=pow(saturate(dot(n,normalize(v+key))),36.);
  let face=select(0.,1.,i.tile>.5&&i.tile<1.5);
  let iris=face*i.tint.z;
  let cheek=face*(1.-iris)*smoothstep(obj.shape.z-.108,obj.shape.z-.042,i.local.z);
  let pigment=smoothstep(.024,.124,base.r-base.b)*smoothstep(-.014,.032,base.g-base.b);
  let exposed=select(0.,i.tint.z,abs(i.tile)<.5);
  let skin=max(cheek,exposed)*pigment*smoothstep(.124,.291,base.r);
  let hair=max(step(1.5,i.tile),face*smoothstep(obj.shape.y+.047,obj.shape.y+.084,i.local.y));
  let rim=pow(1.-saturate(dot(n,v)),3.);
  let gloss=mix(.062+.064*face,.154,skin);
  var color=base*(light+vec3f(.064,.036,.018)*skin);
  color+=gloss*(.34*highlight+.16*sheen)+vec3f(.066,.043,.03)*rim*hair;
  if(iris>0.){
    let ray=reflect(-v,n);
    let window=saturate(dot(ray,normalize(vec3f(-.28,.317,.793))));
    let sky=smoothstep(.016,.94,ray.y);
    let wet=iris*(1.-obj.coach.x);
    let shade=smoothstep(-.004,.006,i.local.y-obj.shape.y+obj.ride.y*.012);
    color*=1.-.213*wet*shade;
    color+=wet*(vec3f(.43,.394,.326)*pow(window,38.)+.219*highlight+vec3f(.077,.096,.108)*sky);
  }
  return color*color;
}
`;

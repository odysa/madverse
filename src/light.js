import * as T from 'three';
import {followSun} from './light-grid.js';
import {writeBlocker,readBlocker} from './penumbra.js';
import {physicallyBased} from './surface.js';
import {closeSurface} from './closeup.js';
import {loadLighting,readLighting,radiance} from './irradiance.js';
import {DistantShadow} from './distant-shadow.js';
import {clamp} from './geo.js';
import {webp} from './game-assets.js';
import {loadSheets} from './texture-loader.js';

export async function getImage(path,compact=false){
  return webp((compact?'art/compact/':'art/')+path+'.webp')
}
function layers(bytes,width,depth){
  const t=new T.DataArrayTexture(bytes,width,width,depth);
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
  t.anisotropy=4;t.generateMipmaps=true;t.needsUpdate=true;
  return t
}
function surfaceLayers(side,{relief,close}){
  return {reliefMap:layers(relief,side,24),closeTex:layers(close,side*2,8)}
}
export async function loadPalette(compact=false,afternoon=false,worker=null,colorsOnly=false){
  const side=compact?256:512;
  const [sheets,sky]=await Promise.all([
    loadSheets(compact,worker,colorsOnly?'colors':'all'),getImage(afternoon?'afternoon':'daylight',compact)
  ]);
  const palette=layers(sheets.pixels,side,76);
  const skies=new T.Texture(sky);skies.wrapS=T.RepeatWrapping;skies.needsUpdate=true;
  palette.userData={compact,afternoon,skies,threaded:sheets.threaded};
  if(sheets.shoots)Object.assign(palette.userData,{shoots:sheets.shoots,tissue:sheets.tissue});
  if(!colorsOnly)Object.assign(palette.userData,surfaceLayers(side,sheets));
  return palette
}
export async function loadDetails(compact,worker){
  return surfaceLayers(compact?256:512,await loadSheets(compact,worker,'details'))
}

// Color is authored in display space. Ambient sky fill, direct sun, distance
// haze and the warm highlights are kept consistent across all world surfaces.
export const common=radiance+`
precision highp sampler2DArray;
precision highp sampler2DShadow;
uniform sampler2DArray palette;
uniform sampler2D skyDome;
uniform mat4 sunVP,outsideVP;
uniform sampler2DShadow outsideMap;
uniform float farPixel;
uniform sampler2DShadow shadows;
uniform sampler2D blockers;
${readBlocker}
uniform vec3 sun;
uniform float texel;
uniform float time;
uniform float shadeOn;
uniform float haze;
uniform float highQuality;
vec4 tex(float id,vec2 uv){return texture(palette,vec3(uv,id));}
float hash12(vec2 p){
  vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
}
float sat(float v){return clamp(v,0.,1.);}
float lowSun(){return 1.-smoothstep(.275637,.601815,sun.y);}
// Rotate the environment so its sun, the directional light and all the
// reflected highlights agree. Stretch only elevation to a Wisconsin fall sun.
vec3 skybox(vec3 ray){
  float late=lowSun();
  // Both HDR fields are oriented from the measured brightest pixel.
  float u=mix(.247748,-.07816840,late)+atan(ray.x,-ray.z)*.1591549431;
  float v=atan(max(0.,ray.y)*mix(1.469,.7159,late),max(.000001,length(ray.xz)))*.63661977;
  float drift=.0043*sin(time*.0048)*(1.-smoothstep(.48,.941,dot(ray,sun)));
  vec3 a=textureLod(skyDome,vec2(u+drift,v),.02).rgb;
  float vivid=1.-smoothstep(.54,.89,a.r);
  a*=mix(vec3(1.,1.013,1.),vec3(.879,1.014,1.058),vivid);
  if(late>.01){
    float horizon=1.-smoothstep(.0,.36,ray.y);
    float side=sat(dot(ray,sun));
    float disc=smoothstep(.999947,.999993,side);
    a*=mix(vec3(.96,.995,1.026),vec3(1.21,1.001,.817),horizon*(.49+.51*side));
    a=mix(a,vec3(1.,.936,.781),.164*pow(side,15.));
    a+=vec3(.64,.49,.33)*disc
      +vec3(.138,.097,.044)*pow(side,487.);
    a=mix(a,vec3(.974,.814,.663),horizon*.213);
  }
  return mix(a,mix(vec3(.812,.864,.916),vec3(.991,.821,.659),late),.327*(1.-smoothstep(.0,.14,v)));
}
vec3 fogged(vec3 c,vec3 pos){
  vec3 ray=pos-cameraPosition;
  float d=max(0.,length(ray)-7.);
  float sunSide=pow(max(0.,dot(normalize(ray),sun)),5.);
  vec3 sky=mix(vec3(.805,.867,.918),vec3(1.,.92,.77),sunSide*.72);
  sky=mix(sky,mix(vec3(.746,.779,.801),vec3(.988,.782,.579),.25+.75*sunSide),lowSun());
  return mix(c,sky,sat(1.-exp(-d*haze)));
}
float outsideShadow(vec3 pos,vec3 normal){
  vec3 q=(outsideVP*vec4(pos+normal*.154,1.)).xyz*.5+.5;
  float fade=smoothstep(.377,.498,max(abs(q.x-.5),abs(q.y-.5)));
  if(fade>=1.||q.z<0.||q.z>1.)return 1.;
  q.z-=.00029+.00052*(1.-max(0.,dot(normal,sun)));
  float cover=texture(outsideMap,q);
  if(highQuality>.5){
    vec2 v=vec2(farPixel*.95,farPixel*.34);
    cover=(cover+texture(outsideMap,q+vec3(v,0.))+
      texture(outsideMap,q-vec3(v,0.)))*.333333;
  }
  return mix(.13+.87*cover,1.,fade);
}
float visibility(vec3 pos,vec3 normal){
  if(shadeOn<.5)return 1.;
  vec3 q=(sunVP*vec4(pos+normal*.023,1.)).xyz*.5+.5;
  float fade=smoothstep(.338,.483,max(abs(q.x-.5),abs(q.y-.5)));
  if(fade>=1. || q.z<0.||q.z>1.)return outsideShadow(pos,normal);
  float distant=fade>0.?outsideShadow(pos,normal):1.;
  float bias=.000109+.000241*(1.-max(0.,dot(normal,sun)));
  q.z-=bias;
  if(highQuality<.5)return mix(texture(shadows,q),distant,fade);
  // The two packed channels in the local cascade record the distance to
  // the casting surface and whether wind affects it. The sun subtends
  // about half a degree, so a leaf 10 m up has a 9 cm penumbra.
  vec2 search=vec2(1.51,.587)*texel;
  float a=caster(q.xy);
  float b=caster(q.xy+search);
  float c=caster(q.xy-search);
  vec3 values=vec3(a,b,c);
  vec3 plant=step(.5,values);
  vec3 distTo=clamp((vec3(q.z)+plant-2.*values)*269.,vec3(0.),vec3(19.));
  distTo*=step(vec3(.001),values);
  float gap=max(distTo.x,max(distTo.y,distTo.z));
  float leafWeight=dot(plant,smoothstep(vec3(.91),vec3(4.),distTo))*.33333;
  if(leafWeight>.01){
    float phase=dot(pos.xz,vec2(.67,.39))+time*1.51;
    float stir=sin(phase)+.54*cos(time*1.89+pos.z*1.17);
    q.xy+=vec2(.000372*stir,.000189*sin(phase*1.61))*leafWeight;
  }
  float spread=.00465*max(0.,gap-.106)/72.;
  float base=highQuality>1.5?.861:.743;
  float r=texel*base+spread*(highQuality>1.5?.631:.827);
  vec2 v=vec2(.813,.309)*r;
  float k=texture(shadows,q+vec3(v,0.))+texture(shadows,q-vec3(v,0.))+
      texture(shadows,q+vec3(v.y,-v.x,0.))+texture(shadows,q+vec3(-v.y,v.x,0.));
  if(highQuality>1.5){
    v=vec2(-.571,1.388)*r;
    k=(k+texture(shadows,q+vec3(v,0.))+texture(shadows,q-vec3(v,0.))+
      texture(shadows,q+vec3(v.y,-v.x,0.))+texture(shadows,q+vec3(-v.y,v.x,0.)))*.5;
  }
  return mix(k*.25,distant,fade);
}
vec3 lit(vec3 col,vec3 n,float sh){
  float face=dot(n,sun);
  vec3 fill=mix(vec3(.505,.554,.64),vec3(.481,.518,.578),lowSun())*(.91+.131*n.y+.061*face);
  vec3 direct=mix(vec3(.68,.59,.475),vec3(.795,.589,.354),lowSun())*pow(max(0.,face),.683)*sh;
  return col*(fill+direct);
}
vec3 litAt(vec3 col,vec3 n,float sh,vec3 p){
  float face=dot(n,sun);
  vec3 fill=mix(vec3(.505,.554,.64),vec3(.481,.518,.578),lowSun())*(.91+.131*n.y+.061*face);
  vec3 direct=mix(vec3(.68,.59,.475),vec3(.795,.589,.354),lowSun())*pow(max(0.,face),.683)*sh;
  return col*(fill*sqrt(indirectLight(p,n))+direct);
}
`;
export const relief=`// Surface gradient from the texture height signal in real-world units.
vec3 surfaceNormal(vec3 pos,vec3 n,float h,float strength){
  vec3 dx=dFdx(pos),dy=dFdy(pos);
  vec3 a=cross(dy,n),b=cross(n,dx);
  float determinant=dot(a,dx);
  vec3 displacement=(dFdx(h)*a+dFdy(h)*b)*strength*sign(determinant);
  return normalize(n-displacement/max(abs(determinant),.000001));
}
`;
export const objVert=`
attribute vec3 tint;
attribute float tile;
varying vec3 vP,vN,vColor;
varying vec2 vUv;
varying float vTile;
uniform float time;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  vTile=tile;
  if(abs(tile-21.)<.2){
    p.z+=sin(time*3.-uv.x*8.)*.16*uv.x;p.y+=.091*uv.x*sin(time*4.-uv.x*6.+uv.y);
  }
  vUv=uv;vP=p.xyz;vN=mat3(modelMatrix)*normal;
  vColor=tint;gl_Position=projectionMatrix*viewMatrix*p;
}`;
const objFrag=common+physicallyBased+closeSurface+relief+`
varying vec3 vP,vN,vColor;
varying vec2 vUv;
varying float vTile;
void main(){
  float id=floor(vTile+.5);
  vec3 n=normalize(vN),base=vColor;
  float glossy=0.;
  float roughLayer=-1.,strength=.864,gloss=.454;
  vec2 matUV=vUv;
  if(id>=100.){
    // Repeat a continuous masonry surface behind individually inset bays.
    float style=mod(id-100.,4.);
    float wall=floor((id-100.)/4.);
    vec2 m=vec2(dot(vP.xz,vec2(n.z,-n.x)),vP.y);
    vec2 uv=vUv;
    vec2 wallUV=m/(wall==7.?1.04:3.3);
    vec3 masonry=tex(wall,wallUV).rgb;
    roughLayer=wall;
    matUV=wallUV;
    if(wall==7.)masonry=mix(masonry,tex(39.,wallUV).rgb,.21);
    if(wall==7.)masonry=masonry*vec3(.906,.862,.841)+.023;
    if(wall==8.||wall==9.)masonry=mix(masonry,tex(46.,wallUV*1.36).rgb,wall==8.?.59:.78);
    masonry*=.917+.146*tex(31.,wallUV*.15).g;
    base*=masonry;
    vec4 win=tex(16.+style,uv);
    vec2 f=fract(uv);
    float r=hash12(floor(uv)+floor(n.xz*6.));
    vec3 view=normalize(cameraPosition-vP);
    vec3 ref=reflect(-view,n);
    vec2 rv=vec2(dot(ref.xz,vec2(n.z,-n.x)),ref.y);
    vec3 glass=win.rgb;
    float panes=(1.-smoothstep(.38,.64,glass.g))*smoothstep(.08,.18,glass.g);
    float tree=tex(31.,rv*.44+.05*uv).r;
    vec3 sky=mix(vec3(.221,.194,.124),skybox(ref)*.82,smoothstep(-.27,.33,rv.y+tree*.59-.434));
    float fres=1.-clamp(abs(dot(view,n)),0.,1.);
    glass=mix(glass*(.82+.31*r),sky,panes*(.18+.39*fres));
    if(r>.91 && f.y>.33 && f.y<.73)glass=mix(glass,vec3(.95,.76,.48),panes*.26);
    glossy=win.a*panes;strength*=1.-win.a;
    base=mix(base,glass,win.a);
    base*=.9+.1*smoothstep(0.,.21,uv.y);
  }else if(id>0.){
    vec4 tile=tex(id,vUv);
    if(id<=15.){
      roughLayer=id;
      if(id==7.){
        matUV=vUv*1.31;
        tile.rgb=mix(tex(7.,matUV).rgb,tex(39.,matUV).rgb,.237);
      }
      if(id==8.||id==9.||id==15.)strength=.624;
      if(id==11.){
        float variant=vTile>11.15?1.:0.;
        float chamfer=1.-smoothstep(12.,27.,length(cameraPosition-vP));
        if(vTile>11.05&&chamfer>0.){
          vec4 bark=closeSample(variant,matUV,vP,n,variant<.5?.017:.014);
          tile.rgb=mix(tile.rgb,bark.rgb*(.833+.257*bark.a),chamfer);
          roughLayer=16.+variant;strength=.977;gloss=.278;
        }else{
          vec3 second=tex(11.,mat2(2.88,.11,-.13,2.44)*vUv).rgb;
          tile.rgb*=.814+second*.515;
          strength=1.31;gloss=.246;
        }
      }
      if(id==12.){strength=.78;gloss=.862;}
    }
    if(id==7.)tile.rgb*=vec3(.935,.828,.798);
    if(id==3.)tile.rgb=mix(tile.rgb,tex(45.,vUv*1.62).rgb,.39);
    if(id==8.||id==9.)tile.rgb=mix(tile.rgb,tex(46.,vUv*1.1).rgb,id==8.?.547:.66);
    if(id==12.)tile.rgb=mix(tile.rgb,tex(44.,vUv).rgb*vec3(1.073,.987,.89),.79);
    if(id==15.)tile.rgb=mix(tile.rgb,tex(46.,vUv*.89).rgb,.71);
    if(id==10.)tile.rgb*=.68+tex(37.,vUv*1.12).rgb*.463;
    if(tile.a<.4)discard;
    if(id==27.||id==30.||id>=48.)tile.rgb/=max(.4,tile.a);
    if(id==27.)tile.rgb*=1.15;
    if(id>=48.)tile.rgb*=.946;
    base*=tile.rgb;
    if(id==11.)base*=.809+.265*smoothstep(.02,.42,vUv.y);
  }
  float shadow=visibility(vP,n);
  vec3 result=litAt(base,n,shadow,vP);
  if(roughLayer>=0.&&roughLayer<24.)result=surfaceShading(base,n,vP,shadow,matUV,roughLayer,strength,gloss);
  else if(id>=48.&&id<=60.){
    vec3 vein=surfaceNormal(vP,n,dot(base,vec3(.3,.56,.14)),.00185);
    result=daylight(base,vein,vP,shadow,.631,.925,.216);
  }
  result=mix(result,base,.52*glossy);
  gl_FragColor=vec4(fogged(result,vP),1.);
}`;

export function material(uniforms,vertexShader,fragmentShader,more={}){
  return new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,side:T.DoubleSide,...more})
}
// In the multisampled main pass, convert texture transparency into
// geometric coverage at the edges of leaves. Mirrors, shadows and the
// performance profile keep their original alpha cutoffs.
export function cutoutMaterial(u,v,f){
  const coverage={value:0};
  const shader=`
  uniform float coverageOn;
  float maskEdge(float opacity,float cut){
    if(coverageOn<.5)return step(cut,opacity);
    float w=clamp(fwidth(opacity)*.461,.055,.32);
    return smoothstep(max(.018,cut-w),cut+w,opacity);
  }
  `;
  const m=material({...u,coverageOn:coverage},v,shader+f,{alphaToCoverage:true});
  m.onBeforeRender=renderer=>{
    const enabled=renderer.getRenderTarget()?.samples>1?1:0;
    if(enabled!==coverage.value){
      coverage.value=enabled;m.uniformsNeedUpdate=true
    }
  };
  return m
}
export class Light {
  constructor(renderer,palette,quality,world=null,bounce=null,options=palette.userData){
    this.renderer=renderer;this.compact=!!options.compact;
    this.world=world;this.states=[];
    this.afternoon=!!options.afternoon;
    this.sun=new T.Vector3();this.orient(this.afternoon);
    this.shadowCamera=new T.OrthographicCamera(-36,36,36,-36,1,270);
    this.shadowCamera.layers.set(1);
    const {field,rect}=loadLighting(world,bounce);
    this.u={
      rayReflection:{value:null},rayViewport:{value:new T.Vector4(0,0,0,0)},
      rayAtlas:{value:null},rayMoving:{value:new T.Vector2()},rayHeader:{value:new T.Vector4(0,0,0,0)},
      skyField:field,probeRect:rect,microContrast:{value:1},
      palette:{value:palette},closeTex:{value:options.closeTex},reliefMap:{value:options.reliefMap},skyDome:{value:options.skies},sun:{value:this.sun},time:{value:0},sunVP:{value:new T.Matrix4()},
      shadows:{value:null},blockers:{value:null},texel:{value:0},shadeOn:{value:1},haze:{value:.00114},highQuality:{value:1}
    };
    this.distant=new DistantShadow(world,this.u);
    this.solid=material(this.u,objVert,objFrag);
    this.depth=material({},`
      void main(){
        vec4 p=vec4(position,1.);
        #ifdef USE_INSTANCING
          p=instanceMatrix*p;
        #endif
        gl_Position=projectionMatrix*modelViewMatrix*p;
      }`,writeBlocker+`void main(){gl_FragColor=blockerDepth(0.);}`);
    this.setQuality(quality);
  }
  // Materials share these wrappers, so geometry can be built while the
  // texture worker is still packing the image arrays.
  install(palette){
    this.u.palette.value=palette;
    this.u.skyDome.value=palette.userData.skies;
    this.surfaces(palette.userData)
  }
  surfaces({reliefMap,closeTex}){
    if(!reliefMap||!closeTex)return;
    if(this.software){reliefMap.anisotropy=1;closeTex.anisotropy=2}
    this.u.reliefMap.value=reliefMap;
    this.u.closeTex.value=closeTex;
    Object.assign(this.u.palette.value.userData,{reliefMap,closeTex})
  }
  orient(afternoon){
    if(afternoon)this.sun.set(-.86397629,.27563736,.42138939);
    else this.sun.set(.654203,.601815,.458079);
    this.sun.normalize()
  }
  // Swap all three resources together. Geometry, route, actor positions
  // and uniform wrappers stay live while a different environment loads.
  async setAfternoon(afternoon){
    const request=this.pending=(this.pending||0)+1;
    if(afternoon===this.afternoon)return;
    const u=this.u,crowns=this.crowns.uniforms.crowns;
    const prior=[u.skyDome.value,u.skyField.value,crowns.value];
    this.states[+this.afternoon]=prior;
    const slot=+afternoon;
    if(!this.states[slot]){
      const [env,illumination,atlas]=await Promise.all([
        getImage(afternoon?'afternoon':'daylight',this.compact),
        readLighting(this.world,afternoon),
        getImage(afternoon?'treeline-late':'treeline',this.compact)
      ]);
      const sky=new T.Texture(env);sky.wrapS=T.RepeatWrapping;
      const trees=new T.Texture(atlas);trees.premultiplyAlpha=true;
      this.states[slot]=[sky,loadLighting(this.world,illumination).field.value,trees]
    }
    if(this.pending!==request)return;
    this.afternoon=afternoon;this.orient(afternoon);
    [u.skyDome.value,u.skyField.value,crowns.value]=this.states[slot];
    for(const texture of this.states[slot])texture.needsUpdate=true;
    // Keep decoded images for a return visit but release the inactive
    // GPU copies. The opposite sun also invalidates both shadow maps.
    for(const t of prior)t?.dispose();
    this.distant.cell=null;this.last=null
  }
  setQuality(q){
    this.distant.setQuality(q);
    const s=q===2?3072:q===1?2048:1536;
    this.target?.dispose();
    const d=new T.DepthTexture(s,s,T.UnsignedIntType);
    d.magFilter=d.minFilter=T.LinearFilter;d.compareFunction=T.LessEqualCompare;
    this.target=new T.WebGLRenderTarget(s,s,{depthTexture:d,format:q>0?T.RGFormat:T.RedFormat,
      minFilter:T.NearestFilter,magFilter:T.NearestFilter});
    this.u.blockers.value=this.target.texture;
    this.u.shadows.value=d;this.u.texel.value=1/s;
    this.u.highQuality.value=q;this.u.haze.value=q===0?.000887:.000578;
    this.last=null
  }
  updateShadow(scene,pos,force=false){
    // The sun is stationary, so the depth map only needs redrawing when
    // the player travels. Anchoring its center avoids shivering edges.
    const x=Math.round(pos.x/9)*9,z=Math.round(pos.z/9)*9,y=Math.round(pos.y/6)*6;
    const key=x+','+y+','+z;
    if(this.last===key&&!force)return;
    this.last=key;
    const cam=this.shadowCamera;
    followSun(cam,this.target,this.sun,x,y,z,140);
    this.u.sunVP.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    this.distant.update(this.renderer,pos,this.sun,this.plants?.uniforms.trees.value);
    this.renderer.setRenderTarget(this.target);
    const touched=[];
    scene.traverseVisible(o=>{
      if(!o.isMesh||!cam.layers.test(o.layers))return;
      touched.push([o,o.material]);o.material=o.userData.depth||this.depth;
    });
    this.renderer.render(scene,cam);
    for(const [o,m] of touched)o.material=m;
    this.renderer.setRenderTarget(null)
  }
}


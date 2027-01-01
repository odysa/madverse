import * as T from 'three';
import {inflate} from './geo.js';
import {asset,imageFromBlob} from './game-assets.js';
import {CHARACTER_VARIANTS} from './characters.js';

// Diverse East/South/Southeast Asian character presets synthesized once on
// load from shared base meshes (0 extra archive bytes on disk), styled in
// authentic UW-Madison fall campus outfits (Bascom Hill / State St / Terrace).
const VARIANT_LOOKS={
  // East Asian female: warm fair-golden skin, silky jet-black bob,
  // Ivory/Cream campus puffer + Badger Cardinal knit scarf + light-wash denim + white sneakers
  f21:{
    skin:[1.01,.95,.84],gamma:1.03,hair:[.30,.28,.30],scalpMode:0,
    outfit:'cream-puffer',pants:'light-denim',shoes:'white',
    trim:{
      1:{target:[.60,.11,.15],ref:.58}, // Cream knit scarf -> Badger Cardinal knit scarf
      2:{target:[.86,.85,.82],ref:.53}, // Suede boot/trainer upper -> crisp off-white sneaker
      5:{target:[.38,.36,.34],ref:.31}  // Dark neutral zipper tape for cream puffer
    }
  },
  // East Asian male: warm light-golden skin, jet-black cropped hair,
  // Badger Cardinal Mendota collegiate hoodie + charcoal joggers + white sneakers
  m21:{
    skin:[1.00,.94,.82],gamma:1.04,hair:[.30,.28,.30],scalpMode:1,
    outfit:'hoodie-crimson',pants:'charcoal-joggers',shoes:'white',
    trim:{
      3:{target:[.93,.92,.90],ref:.80}  // Crisp white hoodie drawstrings
    }
  },
  // South Asian female: rich warm golden-brown complexion, espresso-black hair,
  // Warm Camel fall tailored coat + Badger Cardinal ribbed turtleneck + charcoal trousers
  f22:{
    skin:[.78,.60,.43],gamma:1.15,hair:[.28,.25,.26],scalpMode:1,
    outfit:'camel-coat',pants:'charcoal-trousers',shoes:'keep',
    trim:{
      1:{target:[.58,.11,.15],ref:.42}  // Mustard turtleneck cowl -> Badger Cardinal knit
    }
  },
  // Southeast Asian male: warm golden-tan complexion, dark hair,
  // Badger Cardinal knit beanie + Heather Gray waffle pullover + khaki chinos + white sneakers
  m22:{
    skin:[.85,.68,.49],gamma:1.12,hair:[.24,.22,.23],scalpMode:1,
    outfit:'heather-gray',pants:'khaki-chinos',shoes:'white',
    trim:{
      1:{target:[.60,.11,.15],ref:.22}  // Charcoal beanie -> Badger Cardinal knit beanie
    }
  }
};

const clampByte=v=>v<0?0:v>255?255:v|0;
const smoothstep=(e0,e1,x)=>{const t=Math.max(0,Math.min(1,(x-e0)/(e1-e0)));return t*t*(3-2*t)};

// Share all immutable vertex streams with the base mesh and clone only the
// small 4-byte-per-vertex `mimic` attribute when recoloring knit/beanie trim.
function recolorVariantGeometry(base,trimRules){
  if(!trimRules||!base?.geometry?.attributes?.mimic)return {geometry:base.geometry,distant:base.distant};
  const srcGeo=base.geometry,srcMimic=srcGeo.attributes.mimic,reg=srcGeo.attributes.region;
  const copy=new Uint8Array(srcMimic.array);
  for(let i=0;i<srcMimic.count;i++){
    if(reg.getX(i)!==0)continue;
    const wByte=copy[i*4+3];
    if(wByte<=127)continue;
    const kind=wByte-128,rule=trimRules[kind];
    if(!rule)continue;
    const r=copy[i*4]/255,g=copy[i*4+1]/255,b=copy[i*4+2]/255;
    const lum=r*.30+g*.55+b*.15;
    // Preserve knitted/ribbed shading contrast & subtle brim stripe modulation
    const shade=Math.max(.52,Math.min(1.48,lum/rule.ref));
    const [tr,tg,tb]=rule.target;
    copy[i*4]=clampByte(tr*shade*255);
    copy[i*4+1]=clampByte(tg*shade*255);
    copy[i*4+2]=clampByte(tb*shade*255)
  }
  const mimicAttr=new T.BufferAttribute(copy,4,true);
  const cloneGeo=(g,suffix)=>{
    if(!g)return undefined;
    const out=new T.BufferGeometry();
    for(const [name,attr] of Object.entries(g.attributes))out.setAttribute(name,name==='mimic'?mimicAttr:attr);
    out.setIndex(g.index);
    out.boundingSphere=g.boundingSphere;
    out.name=g.name+suffix;
    return out
  };
  return {geometry:cloneGeo(srcGeo,' variant'),distant:cloneGeo(base.distant,' variant')}
}

function gradeVariantImage(source,look,base){
  if(typeof document==='undefined')return source;
  const w=source.width,h=source.height;
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(source,0,0,w,h);
  const img=ctx.getImageData(0,0,w,h),d=img.data;
  const bodyCut=Math.floor(h*(2/3)),halfW=w>>1,headH=h-bodyCut;
  const [sr,sg,sb]=look.skin,[hr,hg,hb]=look.hair;
  const gamma=look.gamma,outfit=look.outfit,pants=look.pants,shoes=look.shoes;

  // Rasterize smooth 3D-mesh-derived masks directly from vertex attributes:
  // bodySkin (mimic.w), bodyCoat (mimic.x), bodyPants (lower body), bodyShoes (feet), scalpMask
  let bodySkin=null,bodyCoat=null,bodyPants=null,bodyShoes=null,scalpMask=null;
  if(base?.geometry?.attributes?.uv&&base.geometry.index){
    const attrs=base.geometry.attributes,{position,uv,region,mimic}=attrs;
    const ix=base.geometry.index.array;
    const makeCanvas=(cw,ch)=>{const c=document.createElement('canvas');c.width=cw;c.height=ch;return c};
    const blurRead=(src,radius)=>{
      const dst=makeCanvas(src.width,src.height),dctx=dst.getContext('2d');
      dctx.filter=`blur(${radius}px)`;dctx.drawImage(src,0,0);
      return dctx.getImageData(0,0,src.width,src.height).data
    };
    const skinC=makeCanvas(w,bodyCut),sctx=skinC.getContext('2d');
    const coatC=makeCanvas(w,bodyCut),cctx=coatC.getContext('2d');
    const pantsC=makeCanvas(w,bodyCut),pctx=pantsC.getContext('2d');
    const shoeC=makeCanvas(w,bodyCut),fctx=shoeC.getContext('2d');
    for(const c of [sctx,cctx,pctx,fctx]){c.fillStyle='#f00';c.beginPath()}
    for(let k=0;k<ix.length;k+=3){
      const a=ix[k],b=ix[k+1],c=ix[k+2];
      if(region.getX(a)!==0&&region.getX(b)!==0&&region.getX(c)!==0)continue;
      const ax=uv.getX(a)*w,ay=(1-uv.getY(a))*bodyCut;
      const bx=uv.getX(b)*w,by=(1-uv.getY(b))*bodyCut;
      const cx=uv.getX(c)*w,cy=(1-uv.getY(c))*bodyCut;
      const mw=(mimic.getW(a)+mimic.getW(b)+mimic.getW(c))/3;
      const mx=(mimic.getX(a)+mimic.getX(b)+mimic.getX(c))/3;
      const my=(position.getY(a)+position.getY(b)+position.getY(c))/3;
      if(mw>.5)continue;
      if(mw*2.65625>.25){
        sctx.moveTo(ax,ay);sctx.lineTo(bx,by);sctx.lineTo(cx,cy);sctx.closePath()
      }else if(mx>.25){
        cctx.moveTo(ax,ay);cctx.lineTo(bx,by);cctx.lineTo(cx,cy);cctx.closePath()
      }else if(my>.14&&my<.96){
        pctx.moveTo(ax,ay);pctx.lineTo(bx,by);pctx.lineTo(cx,cy);pctx.closePath()
      }else if(my<=.14){
        fctx.moveTo(ax,ay);fctx.lineTo(bx,by);fctx.lineTo(cx,cy);fctx.closePath()
      }
    }
    for(const c of [sctx,cctx,pctx,fctx])c.fill();
    bodySkin=blurRead(skinC,2);
    bodyCoat=blurRead(coatC,2);
    bodyPants=blurRead(pantsC,2);
    bodyShoes=blurRead(shoeC,2);

    if(look.scalpMode&&base.joints?.REye){
      const scalpC=makeCanvas(halfW,headH),mctx=scalpC.getContext('2d');
      const eyeY=base.joints.REye[1],eyeZ=base.joints.REye[2];
      mctx.fillStyle='#fff';
      mctx.beginPath();
      for(let k=0;k<ix.length;k+=3){
        const a=ix[k],b=ix[k+1],c=ix[k+2];
        if(region.getX(a)!==1||region.getX(b)!==1||region.getX(c)!==1)continue;
        const mx=(position.getX(a)+position.getX(b)+position.getX(c))/3;
        const my=(position.getY(a)+position.getY(b)+position.getY(c))/3;
        const mz=(position.getZ(a)+position.getZ(b)+position.getZ(c))/3;
        const dy=my-eyeY,dz=mz-eyeZ;
        const inZone=dy>.052||dz< -.018||(dy>.015&&Math.abs(mx)>.066&&dz<.01);
        if(!inZone)continue;
        const ax=uv.getX(a)*halfW,ay=(1-uv.getY(a))*headH;
        const bx=uv.getX(b)*halfW,by=(1-uv.getY(b))*headH;
        const cx=uv.getX(c)*halfW,cy=(1-uv.getY(c))*headH;
        mctx.moveTo(ax,ay);mctx.lineTo(bx,by);mctx.lineTo(cx,cy);mctx.closePath()
      }
      mctx.fill();
      scalpMask=blurRead(scalpC,3)
    }
  }

  for(let y=0;y<h;y++){
    const inHead=y>=bodyCut;
    const row=y*w;
    for(let x=0;x<w;x++){
      const p=(row+x)*4;
      const r=d[p],g=d[p+1],b=d[p+2],a=d[p+3];
      if(!a)continue;
      if(inHead&&x>=halfW){
        const lum=r*.299+g*.587+b*.114;
        d[p]=clampByte(lum*hr+5);
        d[p+1]=clampByte(lum*hg+4);
        d[p+2]=clampByte(lum*hb+5);
        continue
      }
      if(inHead){
        const localY=(y-bodyCut)/headH;
        const maxC=Math.max(r,g,b),minC=Math.min(r,g,b);
        const sat=(maxC-minC)/Math.max(1,maxC);
        const zoneW=scalpMask?scalpMask[((y-bodyCut)*halfW+x)*4]/255:0;
        const hairW=zoneW>.01?zoneW*smoothstep(128,80,r):0;
        const irisW=localY>.63?smoothstep(4,24,Math.max(b-r,g-r))*smoothstep(30,70,maxC):0;
        const rn=Math.pow(r/255,gamma)*255*sr;
        const gn=Math.pow(g/255,gamma)*255*sg;
        const bn=Math.pow(b/255,gamma)*255*sb;
        const scleraW=localY>.63?smoothstep(.18,.06,sat)*smoothstep(135,190,minC):0;
        let or=r+(rn-r)*(1-scleraW);
        let og=g+(gn-g)*(1-scleraW);
        let ob=b+(bn-b)*(1-scleraW);
        if(irisW>.01){
          const lum=r*.3+g*.5+b*.2;
          or=or+(lum*.30+12-or)*irisW;
          og=og+(lum*.21+8-og)*irisW;
          ob=ob+(lum*.15+6-ob)*irisW
        }
        if(hairW>.01){
          const lum=r*.299+g*.587+b*.114;
          const tr=lum*hr+5,tg=lum*hg+4,tb=lum*hb+5;
          or=or+(tr-or)*hairW;
          og=og+(tg-og)*hairW;
          ob=ob+(tb-ob)*hairW
        }
        d[p]=clampByte(or);d[p+1]=clampByte(og);d[p+2]=clampByte(ob);
        continue
      }
      // Body atlas (upper 2/3): exact mesh-derived skin, garment, pants & shoe masks
      const skinW=bodySkin?bodySkin[p]/255:0;
      const coatW=bodyCoat?bodyCoat[p]/255:0;
      const pantsW=bodyPants?bodyPants[p]/255:0;
      const shoeW=bodyShoes?bodyShoes[p]/255:0;
      let or=r,og=g,ob=b;
      if(skinW>.01){
        const rn=Math.pow(r/255,gamma)*255*sr;
        const gn=Math.pow(g/255,gamma)*255*sg;
        const bn=Math.pow(b/255,gamma)*255*sb;
        or=r+(rn-r)*skinW;og=g+(gn-g)*skinW;ob=b+(bn-b)*skinW
      }
      if(coatW>.01&&skinW<.5){
        const cw=coatW*(1-skinW);
        const lum=r*.30+g*.54+b*.16;
        if(outfit==='cream-puffer'){
          // Convert red puffer panels to soft Ivory/Cream campus puffer preserving quilted shading
          const redW=smoothstep(6,28,r-Math.max(g,b))*cw;
          const darkW=(1-redW)*cw;
          // Lift quilted red shell into warm ivory (#e8e1d3) with crisp seam shadows
          const shade=Math.min(1.22,(r*.68+g*.22+b*.10)/148);
          or=or+(232*shade+14-or)*redW;
          og=og+(224*shade+12-og)*redW;
          ob=ob+(208*shade+10-ob)*redW;
          if(darkW>.01){
            // Soften dark burgundy cuffs/piping into warm stone taupe
            const s=Math.min(1.1,lum/85);
            or=or+(158*s+18-or)*darkW*.65;
            og=og+(150*s+16-og)*darkW*.65;
            ob=ob+(140*s+14-ob)*darkW*.65
          }
        }else if(outfit==='hoodie-crimson'){
          // Shift Mendota teal hoodie to UW Badger Cardinal while preserving white lettering & logo
          const tealW=smoothstep(-2,12,g-r)*cw;
          if(tealW>.01){
            const hlum=g*.68+b*.32;
            or=or+(hlum*1.42+12-or)*tealW;
            og=og+(r*.42+6-og)*tealW;
            ob=ob+(b*.38+8-ob)*tealW
          }
        }else if(outfit==='camel-coat'){
          // Olive blazer -> Warm Camel/Oat fall campus coat; inner knit -> Badger Cardinal
          const blazerW=smoothstep(22,4,r-g)*cw;
          if(blazerW>.01){
            const s=Math.min(1.25,lum/94);
            or=or+(196*s+12-or)*blazerW;
            og=og+(162*s+10-og)*blazerW;
            ob=ob+(122*s+8-ob)*blazerW
          }
        }else if(outfit==='heather-gray'){
          // Red henley -> Heather Gray UW campus waffle knit pullover (keeping button placket dark)
          const fabricW=smoothstep(8,26,r-Math.max(g,b))*cw;
          if(fabricW>.01){
            const s=Math.min(1.24,(r*.64+g*.24+b*.12)/142);
            or=or+(198*s+14-or)*fabricW;
            og=og+(200*s+14-og)*fabricW;
            ob=ob+(206*s+16-ob)*fabricW
          }
        }
      }
      if(outfit==='camel-coat'&&skinW<.35&&pantsW<.35&&shoeW<.35){
        // Seamlessly match the textured lower-V inner sweater to the Badger Cardinal cowl
        const mustardW=smoothstep(24,52,r-b)*smoothstep(10,30,g-b)*smoothstep(4,24,r-g)*(1-Math.max(skinW,pantsW,shoeW));
        if(mustardW>.01){
          const s=Math.min(1.2,(r*.30+g*.54+b*.16)/112);
          or=or+(146*s+8-or)*mustardW;
          og=og+(26*s+4-og)*mustardW;
          ob=ob+(34*s+5-ob)*mustardW
        }
      }
      if(pantsW>.01&&skinW<.5&&coatW<.5){
        const pw=pantsW*(1-Math.max(skinW,coatW));
        const lum=r*.30+g*.54+b*.16;
        if(pants==='light-denim'){
          // Classic light-wash campus jeans (#8aa5c4)
          const s=Math.min(1.28,(lum+18)/78);
          or=or+(118*s+16-or)*pw;
          og=og+(142*s+18-og)*pw;
          ob=ob+(172*s+22-ob)*pw
        }else if(pants==='charcoal-joggers'){
          // Heather charcoal athletic joggers (#474b52)
          const s=Math.min(1.2,(lum+10)/62);
          or=or+(66*s+8-or)*pw;
          og=og+(69*s+8-og)*pw;
          ob=ob+(75*s+10-ob)*pw
        }else if(pants==='charcoal-trousers'){
          // Tailored dark charcoal campus trousers (#3b3e45)
          const s=Math.min(1.2,(lum+8)/64);
          or=or+(54*s+6-or)*pw;
          og=og+(57*s+6-og)*pw;
          ob=ob+(63*s+8-ob)*pw
        }else if(pants==='khaki-chinos'){
          // Warm khaki/sand campus chinos (#bca684)
          const s=Math.min(1.25,(lum+22)/78);
          or=or+(176*s+14-or)*pw;
          og=og+(154*s+12-og)*pw;
          ob=ob+(122*s+10-ob)*pw
        }
      }
      if(shoeW>.01&&shoes==='white'&&skinW<.5){
        const sw=shoeW*(1-skinW);
        const lum=r*.30+g*.54+b*.16;
        const s=Math.min(1.18,(lum+46)/96);
        or=or+(216*s+16-or)*sw;
        og=og+(215*s+16-og)*sw;
        ob=ob+(211*s+15-ob)*sw
      }
      d[p]=clampByte(or);d[p+1]=clampByte(og);d[p+2]=clampByte(ob)
    }
  }
  ctx.putImageData(img,0,0);
  return canvas
}

// Aligned streams are kept in one immutable array buffer. Per-visitor
// pose palettes live on the actor. This prevents a tessellated head or
// jacket from being duplicated for every instance of the same model.
export function decodeVisitors(bytes){
  const header=new DataView(bytes).getUint32(0,true);
  const list=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,header)));
  const models=new Map();
  let offset=4+header;
  const stream=(type,n,size,normalized=false)=>{
    const array=new type(bytes,offset,n*size);
    offset=(offset+array.byteLength+3)&~3;
    return new T.BufferAttribute(array,size,normalized)
  };
  for(const {id,joints,vertices:n,indices,opacity} of list){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',stream(Float32Array,n,3));
    geometry.setAttribute('normal',stream(Int8Array,n,3,true));
    geometry.setAttribute('uv',stream(Float32Array,n,2));
    geometry.setAttribute('region',stream(Uint8Array,n,1));
    geometry.setAttribute('jointIds',stream(Uint8Array,n,4));
    geometry.setAttribute('weights',stream(Uint8Array,n,4,true));
    geometry.setAttribute('mimic',stream(Uint8Array,n,4,true));
    geometry.setIndex(stream(Uint16Array,indices,1));
    geometry.boundingSphere=new T.Sphere(new T.Vector3(0,.94,0),1.43);
    geometry.name='Campus visitor '+id;
    models.set(id,{id,geometry,joints,opacity})
  }
  // Far and near refer to exactly the same vertices, UV seams and joint
  // influences. Upload only a second element buffer for the distant mesh.
  for(const {id,farIndices} of list)if(farIndices){
    const model=models.get(id),{geometry}=model;
    const distant=new T.BufferGeometry();
    for(const [name,attr] of Object.entries(geometry.attributes))distant.setAttribute(name,attr);
    distant.setIndex(stream(Uint16Array,farIndices,1));
    distant.boundingSphere=geometry.boundingSphere;
    distant.name=geometry.name+' distant';
    model.distant=distant
  }
  if(offset!==bytes.byteLength)throw new Error('Unexpected character library length');
  return models
}

function paint(image,compact){
  const map=new T.Texture(image);
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.anisotropy=compact?1:2;
  map.needsUpdate=true;
  return map
}
// Each WebP atlas is shared by all matching visitors. In UV coordinates
// the upper two thirds hold the body. The bottom row contains head and
// opacity, in that order. Detail maps include a corresponding roughness.
export function visitorTextures(buffer){
  const length=new DataView(buffer).getUint32(0,true);
  const index=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,length)));
  const files=new Map();
  let start=4+length;
  for(const [key,size] of index){
    if(files.has(key)||!Number.isSafeInteger(size)||size<12)throw Error('Invalid visitor texture index');
    const data=new Uint8Array(buffer,start,size);
    files.set(key,new Blob([data],{type:'image/webp'}));
    start+=size
  }
  if(start!==buffer.byteLength)throw Error('Unexpected visitor texture length');
  return files
}
// A partial transfer can still have HTTP status 200. Decode each stream
// inside its own retry boundary. Keep a successfully loaded rig or set of
// images while the other download recovers.
async function maps(response){
  const images=visitorTextures(await response.arrayBuffer());
  await Promise.all(Array.from(images,async ([id,blob])=>{
    images.set(id,await imageFromBlob(blob))
  }));
  return images
}

export async function loadVisitors(compact=false){
  // Change both hosted cache keys together when garment masks or UVs change.
  const revision='?v=fall2';
  const [models,files]=await Promise.all([
    asset('world/visitors.gz'+revision,async r=>decodeVisitors(await inflate(r))),
    asset((compact?'art/compact/':'art/')+'visitors.bin'+revision,maps)
  ]);
  for(const [id,actor] of models){
    const color=files.get(id),surface=files.get(id+'-surface');
    if(!color||!surface)throw Error('Missing textures for '+id);
    actor.map=paint(color,compact);
    actor.detail=paint(surface,compact)
  }
  for(const [id,baseId] of Object.entries(CHARACTER_VARIANTS)){
    const base=models.get(baseId),color=files.get(baseId),look=VARIANT_LOOKS[id];
    if(!base||!color||!look)continue;
    const {geometry,distant}=recolorVariantGeometry(base,look.trim);
    models.set(id,{
      id,base:baseId,geometry,distant,
      joints:base.joints,opacity:base.opacity,
      map:paint(gradeVariantImage(color,look,base),compact),
      detail:base.detail
    })
  }
  return models
}

import * as T from 'three';
import {clamp} from './math.js';
import {petioles} from './petiole.js';

// Recover a small vascular relief and optical map from each actual colour
// specimen. No maps are transferred or stored per tree. The colour atlas is
// premultiplied, so an alpha edge must not turn into a raised dark vein.
function relief(out,layer,side,src,work){
  const size=side>>1,base=(48+layer)*side*side*4;
  const {sample,ridge}=work;
  const stride=size+10;
  const off=stride*5+5,len=size*size;
  const [u0,v0]=petioles[layer];
  const mid=layer===1?.428:layer===2?.478:layer===12?.499:.502;
  sample.fill(-1);
  ridge.fill(0);
  // Average a 2 by 2 footprint, explicitly preserving tissue chroma.
  for(let y=0;y<size;y++){
    let j=base+y*side*8,k=off+y*stride;
    const next=4*side;
    for(let x=0;x<size;x++,k++,j+=8){
      const a=src[j+3]+src[j+7]+src[j+next+3]+src[j+next+7];
      if(a<217)continue;
      const r=src[j]+src[j+4]+src[j+next]+src[j+next+4];
      const g=src[j+1]+src[j+5]+src[j+next+1]+src[j+next+5];
      const b=src[j+2]+src[j+6]+src[j+next+2]+src[j+next+6];
      sample[k]=(.427*r+.53*g+.043*b)/a
    }
  }
  const wide=size>128?4:2,up=wide*stride;
  for(let y=0;y<size;y++){
    const t=(y+.5)/size;
    const stem=clamp((.21-t)*12);
    const vein=u0+(mid-u0)*clamp((t-v0)*3.48);
    const stop=(1-clamp((t-.29)*1.345))*.731+.269;
    let k=off+y*stride,pos=(layer*len+y*size)*4;
    for(let x=0;x<size;x++,k++,pos+=4){
      const y0=sample[k];
      // Neutral slope and scatter just outside the silhouette, so a mip
      // footprint on a lobe receives no spurious black or white outline.
      out[pos]=out[pos+1]=128;
      if(y0<0){out[pos+2]=168;out[pos+3]=119;continue}
      const u=(x+.5)/size;
      const center=Math.max(0,1-Math.abs(u-vein)*(97+61*t))*stop;
      const a=sample[k-1],b=sample[k+1],c=sample[k-stride],d=sample[k+stride];
      const e=sample[k-wide],f=sample[k+wide],g=sample[k-up],h=sample[k+up];
      const close=((a<0?y0:a)+(b<0?y0:b)+(c<0?y0:c)+(d<0?y0:d))*.25;
      const far=((e<0?y0:e)+(f<0?y0:f)+(g<0?y0:g)+(h<0?y0:h))*.25;
      // A pale rib and a dark one both have relief. Pigment variation on
      // scales above 2 mm is deliberately excluded from this estimate.
      const delta=(.61*y0+.39*close-far)/(.268+.71*far);
      const fiber=clamp(.192*center+Math.abs(delta)*1.96);
      const dim=clamp(-delta*2.437);
      const minor=clamp(Math.abs(y0-close)*4.49);
      ridge[k]=.193*center+.687*fiber+.154*minor;
      const cell=clamp(.671+.198*y0-.48*fiber-.192*dim-.331*stem-.091*center);
      out[pos+2]=Math.round(255*cell);
      // Dry, mottled tissue has a broader, weaker wax reflection.
      out[pos+3]=Math.round(255*clamp(.329+.246*minor+.35*fiber+.103*dim+.122*stem))
    }
  }
  const gain=size>128?69:53;
  for(let y=0;y<size;y++){
    let k=off+y*stride,pos=(layer*len+y*size)*4;
    for(let x=0;x<size;x++,k++,pos+=4){
      if(sample[k]<0)continue;
      const dx=(ridge[k-1]-ridge[k+1])+.33*(ridge[k-2]-ridge[k+2]);
      const dy=(ridge[k-stride]-ridge[k+stride])+.33*(ridge[k-2*stride]-ridge[k+2*stride]);
      out[pos]=clamp(Math.round(128+gain*dx),1,255);
      out[pos+1]=clamp(Math.round(128+gain*dy),1,255)
    }
  }
}

export function tissuePixels(data,width){
  const n=width>>1,depth=petioles.length;
  const out=new Uint8Array(n*n*4*depth);
  const count=(n+10)**2;
  const work={sample:new Float32Array(count),ridge:new Float32Array(count)};
  for(let layer=0;layer<depth;layer++)relief(out,layer,width,data,work);
  return out
}
export function leafOptics({image:{width,data},userData}){
  const out=userData?.tissue??tissuePixels(data,width),n=width>>1;
  const result=new T.DataArrayTexture(out,n,n,petioles.length);
  result.minFilter=T.LinearMipmapLinearFilter;
  result.magFilter=T.LinearFilter;
  result.generateMipmaps=true;
  result.needsUpdate=true;
  return result
}

// Leaves act like thin, partly transmitting sheets. The material is evaluated
// in approximately linear light and returns the display-referred input used
// by the camera. The vein map and the number of overlapping blades affect
// backlighting separately. Use the same GGX distribution as the built world.
export const leafModel=`
uniform sampler2DArray tissue;

// A thin, double-sided blade needs a light-facing receiver on both sides.
// Use the smooth blade normal, before the fine vein relief. At a tangent
// the bias follows the sun instead of jumping across the blade.
vec3 leafReceiver(vec3 n){
  float c=dot(n,sun);
  return n*c+sun*(1.-abs(c));
}

vec3 leafLight(vec3 pigment,vec3 n,vec3 p,vec3 eye,float sh,
    float clearPath,float transmission,float roughness,float reach,float season){
  // Fine corrugations and curled margins expose a mixture of both faces
  // near grazing incidence. Divide the same incoming flux between them
  // continuously. Preserve the original response on fully resolved faces.
  float toEye=dot(n,eye);
  float band=.119+.19*roughness;
  float side=2.*smoothstep(-band,band,toEye)-1.;
  float faceY=n.y*side;
  float nv=max(.023,abs(toEye));
  float nl=dot(n,sun),incidence=abs(nl);
  float front=.5*(incidence+nl*side);
  float back=incidence-front;
  float forward=sat(-dot(eye,sun));
  float late=lowSun();

  // Pigment varies by branch. Fade chlorophyll before darkening the
  // exposed side of a leaf to copper. Preserve the source's local markings.
  float chroma=dot(pigment,vec3(.316,.594,.09));
  float green=smoothstep(.632,1.121,pigment.g/(.051+pigment.r));
  float amber=smoothstep(.293,.714,pigment.g)*(1.-green);
  vec3 color=mix(vec3(chroma),pigment,.851+.066*amber);
  color*=vec3(.992,.944,.917)+green*vec3(-.129,-.096,.013);
  color*=vec3(1.+season*.042,.988-season*(.115-.037*green),1.-season*.061);
  color+=vec3(.008,.012,.019);
  // Preserve texture in bright yellow regions under full sunshine.
  color/=vec3(1.)+.54*max(vec3(0.),color-.868);
  vec3 albedo=color*color;

  // A leaf above another leaf reduces its sky aperture, including in
  // sun shadow. Sky fill and bounce are directional on either face.
  float open=clamp(.48+.42*clearPath+.168*reach,.33,1.);
  vec3 probe=indirectLight(p,n);
  float skyFactor=sat(.341+.246*faceY+.355*abs(n.y));
  vec3 sky=mix(vec3(.156,.177,.213),vec3(.297,.348,.459),skyFactor);
  sky*=mix(vec3(1.),vec3(.832,.843,.897),late);
  vec3 ambient=sky*probe*open*open;
  ambient+=vec3(.048,.037,.017)*(.871-.557*faceY)*open;
  vec3 source=mix(vec3(1.57,1.333,1.012),vec3(1.929,1.096,.519),late);
  float entry=sh*(.416+.643*clearPath);
  float edge=.083+.061*transmission;
  vec3 diffuse=albedo*(ambient+source*(edge+front*.806)*entry);

  // Optical thickness matters most between the camera and the sun.
  // The veins and the dry margins scatter less than thin tissue and
  // the cool side admits very little blue through a pigmented blade.
  float f2=forward*forward;
  float phase=.702+.421*f2+.819*f2*f2*f2*f2;
  float through=back*(.039+transmission*1.31)*phase;
  vec3 filterPigment=mix(albedo*color,albedo,.751);
  vec3 transmitted=filterPigment*vec3(1.191,1.064,.607)*source*(entry*through);
  transmitted+=source*albedo*(.059*forward*open*transmission);

  float rough=clamp(.279+.426*roughness,.366,.719);
  float a=rough*rough;
  vec3 h=eye+sun;
  h*=inversesqrt(max(.000001,dot(h,h)));
  float nh=sat(dot(n,h)*sign(nl)),vh=sat(dot(eye,h));
  float F=.027+.973*pow5(1.-vh);
  float spec=distribution(nh,a)*smith(nv,incidence,a)*F;
  float wax=(1.-.532*roughness)*open;
  vec3 direct=source*(entry*front*min(.33,spec*1.927)*wax);
  float reflected=smoothstep(-.22,.91,reflect(-eye,n).y);
  float fresnel=.021+.246*pow5(1.-nv);
  vec3 sheen=sky*probe*(.174+.651*reflected)*(wax*fresnel);
  return sqrt(max(vec3(0.),diffuse+transmitted+direct+sheen));
}
`;

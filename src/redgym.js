import * as T from 'three';
import {indoorTexture} from './indoor-texture.js';
import {spawn,exits,origin,angle,floor,upper,stair,roomPoint,redGymArea,redGymFloor} from './redgym-plan.js';
import {M,Armory} from './redgym-kit.js';
import {parts} from './redgym-room.js';
import {fanAxis} from './redgym-details.js';
import {blooms} from './redgym-fixtures.js';
import {roomMaterials} from './redgym-material.js';
import {sightlines} from './redgym-sight.js';
import {joinShell} from './redgym-seams.js';
import {cutMats} from './indoor-mat.js';

const sheets=['light','sun','probes','tiles','prints','yarn'];
const yieldFrame=()=>new Promise(resolve=>setTimeout(resolve,0));

async function furnish(){
  const room=new Armory();
  let start=performance.now();
  for(const part of parts){
    part(room);
    if(performance.now()-start>28){
      await yieldFrame();
      start=performance.now()
    }
  }
  const model=room.end();
  cutMats(model.pages,[2048,2048]);
  joinShell(model.pages);
  return model
}

async function loadSheet(loader,name,anisotropy){
  const stem=name==='tiles'?'rath-tiles':'redgym-'+name;
  const texture=await indoorTexture(loader,'inside/'+stem+'.webp');
  texture.name='Red Gym '+name;
  texture.flipY=false;
  texture.colorSpace=T.NoColorSpace;
  if(name==='light'||name==='sun'){
    texture.minFilter=texture.magFilter=T.LinearFilter;
    texture.generateMipmaps=false
  }else if(name!=='probes')texture.anisotropy=anisotropy;
  if(name==='yarn')texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.needsUpdate=true;
  return texture
}

function checkSheets(model,textures){
  for(const key of sheets){
    const {width,height}=textures[key].image;
    const [W,H]=key==='probes'?[1536,512]:key==='tiles'?[2048,1024]:key==='prints'?[2048,2048]:key==='yarn'?[512,512]:model.size;
    if(width!==W||height!==H)throw Error('Interior surface sheet is out of date: '+key)
  }
}


// Only the three pages with outside windows use the additional program.
// Partition indices once and share all five vertex attributes. Drawing the
// outdoor material after the walls keeps its work inside visible openings.
function addPage(group,page,materials){
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(page.xyz,3));
  geometry.setAttribute('normal',new T.BufferAttribute(page.norm,3,true));
  geometry.setAttribute('coat',new T.BufferAttribute(page.finish,4,true));
  geometry.setAttribute('uv',new T.BufferAttribute(page.tex,2));
  geometry.setAttribute('sampleAt',new T.BufferAttribute(page.light,2));
  geometry.computeBoundingBox();
  geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new T.Sphere());
  let count=0;
  const ids=page.idx;
  for(let i=0;i<ids.length;i+=3)if(page.finish[4*ids[i]+3]===M.window)count+=3;
  if(count){
    const exterior=new T.BufferGeometry();
    for(const [name,attr]of Object.entries(geometry.attributes))exterior.setAttribute(name,attr);
    const outside=new ids.constructor(count);
    let i=0,j=0;
    for(let k=0;k<ids.length;k+=3){
      if(page.finish[4*ids[k]+3]===M.window){
        outside[j++]=ids[k];outside[j++]=ids[k+1];outside[j++]=ids[k+2]
      }else{
        ids[i++]=ids[k];ids[i++]=ids[k+1];ids[i++]=ids[k+2]
      }
    }
    exterior.setIndex(new T.BufferAttribute(outside,1));
    exterior.boundingBox=geometry.boundingBox.clone();
    exterior.boundingSphere=geometry.boundingSphere.clone();
    const outlook=new T.Mesh(exterior,materials.outside);
    outlook.name=page.label+' outlook';
    outlook.userData.zone=page.label;
    outlook.renderOrder=1;
    group.add(outlook)
  }
  geometry.setIndex(new T.BufferAttribute(ids.subarray(0,ids.length-count),1));
  const glass=page.label==='Glass';
  const mesh=new T.Mesh(geometry,glass?materials.windows:materials.solid);
  mesh.name=page.label;
  if(glass)mesh.renderOrder=2;
  group.add(mesh)
}

// This visit owns its buffers, indoor maps and shaders. It only reads
// the shared outdoor sky and tree textures. Never dispose those uniforms.
function release(root,owned){
  root.removeFromParent();
  const shaders=new Set();
  root.traverse(node=>{
    if(node.geometry)node.geometry.dispose();
    if(node.material)shaders.add(node.material)
  });
  for(const shader of shaders)shader.dispose();
  for(const texture of owned)texture.dispose();
  root.clear();
  owned.length=0
}


function visit(root,owned,{stage,seats},uniforms,light){
  const group=root.children[0];
  const fan=group.getObjectByName('Fan');
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const {cull,visibleAt}=sightlines(group);
  let active=true;
  let prior=light?.afternoon;
  const first=(stair.north+stair.split)*.5,last=(stair.south+stair.split)*.5;
  const turn=stair.end+.88;
  return {
    stairs:[roomPoint(stair.start,first),roomPoint(turn,first),roomPoint(turn,last),roomPoint(stair.start,last)],
    floor,upper,seats,counters:[],staff:[],
    spawn:{...spawn},exits:exits.map(p=>({...p})),
    visibleAt:(x,z,foot)=>active&&visibleAt(x,z,foot),
    areaAt:redGymArea,floorAt:redGymFloor,
    blocked:(x,z,r=.34,foot)=>!active||stage.blocked(x,z,r,foot),
    tick(time,dt,camera){
      if(!active)return;
      cull(camera);
      uniforms.seconds.value=time;
      if(light&&light.afternoon!==prior){
        prior=light.afternoon;
        uniforms.late.value=prior?1:0
      }
      if(fan.visible){
        const a=reduced?.matches?0:time*.483;
        const c=Math.cos(a),s=Math.sin(a);
        const {x,z}=fanAxis;
        fan.position.set(x*(1-c)-z*s,0,z*(1-c)+x*s);
        fan.rotation.y=a
      }
    },
    dispose(){
      if(!active)return;
      active=false;
      release(root,owned)
    }
  }
}

/** Construct one continuous public visit over two floors. */
export async function createRedGym({scene,renderer,compact=false,afternoon,light}){
  const root=new T.Group(),hall=new T.Group();
  root.name='Red Gym';
  hall.name='Entrance Hall, Drill Hall and MSC Lounge';
  hall.position.set(origin.x,floor,origin.z);
  hall.rotation.y=-angle;
  root.add(hall);
  const loader=new T.TextureLoader(),owned=[];
  const anisotropy=compact||light?.software?1:Math.min(4,renderer?.capabilities?.getMaxAnisotropy?.()||1);
  try{
    // Decode the maps concurrently with laying out chairs and cabinetry.
    // Settle every load so a failed transfer cannot retain a later texture.
    const work=sheets.map(name=>loadSheet(loader,name,anisotropy));
    const [assembled,...images]=await Promise.allSettled([furnish(),...work]);
    for(const item of images)if(item.status==='fulfilled')owned.push(item.value);
    const failed=[assembled,...images].find(item=>item.status==='rejected');
    if(failed)throw failed.reason;
    const room=assembled.value;
    const textures=Object.fromEntries(sheets.map((key,i)=>[key,images[i].value]));
    checkSheets(room,textures);
    const materials=roomMaterials(room,textures,compact,afternoon??light?.afternoon,light);
    for(const p of room.pages)addPage(hall,p,materials);
    blooms(hall,room.spots);
    await yieldFrame();
    scene.add(root);
    return visit(root,owned,room,materials.uniforms,light)
  }catch(error){
    release(root,owned);
    throw error
  }
}

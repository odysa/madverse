import {gazeboId} from './botany-site.js';
import {botanyGarden} from './botany-garden.js';
import {capitolDetail} from './capitol-detail.js';
import {randallFront} from './district-randall.js';
import {csId} from './computer-sciences-site.js';
import {computerSciences} from './district-computer-sciences.js';
import {flattenToWall,wallCursor} from './building-morph.js';
import {ecbId,skywalkId} from './ecb-site.js';
import {warfId} from './warf-site.js';
import {warfTower} from './district-warf.js';
import {engineeringCenters,engineeringBridge} from './ecb-building.js';
import {highlandLink} from './highland-link.js';
import {highlandSkywalk} from './highland-skywalk.js';
import {hamel} from './landmark-hamel.js';
import {weeksId} from './weeks-site.js';
import {weeksHall} from './district-weeks.js';
import {loftsId} from './art-lofts-site.js';
import {artLofts} from './district-art-lofts.js';
import {educationId} from './education-site.js';
import {educationalSciences} from './district-education.js';
import {shade} from './mesh.js';
import {facadeBatch} from './panel-batch.js';
import {facadeMesh,CUT_STONE,ENAMEL} from './landmark-surfaces.js';
import {streetFrontages,streetWindows} from './building-reveals.js';
import {academicDoors} from './directory-doors.js';
import {districtStyles} from './district-materials.js';
import {childrensHospital} from './district-childrens.js';
import {childrensId} from './childrens-site.js';
import {sideLobby} from './district-kit.js';
import {medicalEntry} from './district-medical-center.js';
import {medicalId} from './medical-center-site.js';
import {rises} from './district-roofs.js';
import {upperFloors} from './district-rises.js';
import {decks,parking} from './district-parking.js';
import {pyleWall,pyleRoof,waterfrontHall} from './building-langdon.js';
import {reveals} from './landmark-openings.js';
import {bbox,dist,random} from './geo.js';
import {hasLandmark,specialBuilding} from './landmarks.js';
import {hipRoof,leafDoor} from './landmark-kit.js';
import {heightsId} from './district-heights-site.js';
import {middletonId} from './district-middleton-site.js';
import {middleton} from './district-middleton.js';
import {wendtCommons} from './district-wendt.js';
import {heightsCenter} from './district-heights.js';
import {stockPavilion} from './landmark-stock.js';
import {babcockHall} from './landmark-babcock.js';
import {veterinaryNorth} from './district-veterinary.js';
import {grainger} from './landmark-grainger.js';
import {morgridge} from './district-morgridge.js';
import {dejopeFront,dejopePodium} from './district-lakeshore.js';
import {apartments} from './district-apartments.js';
import {kronshage,holtCenter,slichter,lakeStone} from './district-houses.js';
import {leopold,elmHall} from './district-elm.js';
import {courts,carsonGulley} from './district-courts.js';
import {agriculture} from './district-agriculture.js';
import {chazen,elvehjem} from './district-chazen.js';
import {rennebohm} from './district-rennebohm.js';
import {rennebohmId} from './rennebohm-site.js';
import {hslc} from './district-hslc.js';
import {hslcId} from './hslc-site.js';
import {greenhouse} from './district-greenhouse.js';
import {athletic} from './district-athletics.js';
import {fieldHouse} from './district-field-house.js';
import {nielsenId} from './district-nielsen-site.js';
import {nielsen} from './district-nielsen.js';
import {kohl} from './district-kohl.js';
import {mcardle} from './district-mcardle.js';
import {lathrop} from './district-lathrop.js';
import {delucaLobby} from './district-deluca.js';
import {labId} from './deluca-site.js';
import {waters} from './district-waters.js';
import {waterScience} from './district-water-science.js';
import {hasler} from './district-hasler.js';
import {bakke} from './district-bakke.js';
import {nick,nickId} from './district-nick.js';
import {levy} from './district-levy.js';
import {chemistryId,shainDoor} from './chemistry-site.js';
import {chemistryLobby} from './district-chemistry.js';
import {engineeringFront,westPortal} from './district-engineering.js';
import {vilas,mosse} from './landmark-brutalist.js';
import {chadbourne,sellery} from './landmark-residence.js';
import {witte} from './landmark-witte.js';
import {universitySquare} from './landmark-university-square.js';

import {streetBuilding as dressed} from './street-kit.js';
import {slopeSurvey,slopeWindowBand} from './slope-windows.js';
import {streetSpec} from './street-specs.js';
import {libraryId} from './library-site.js';
import {ovation} from './landmark-ovation.js';
import {overture} from './landmark-overture.js';
import {markWindows} from './shop-windows.js';
import {dressWindows} from './window-programs.js';
import {frances,gritty} from './frances.js';
import {globe} from './landmark-globe.js';
import {luther} from './landmark-luther.js';
import {eastStop,eastCanopy} from './street-station.js';
import {lutherId} from './luther-site.js';
import {olive} from './landmark-oliv.js';
import {northModels} from './henry-north.js';
import {gorhamModels} from './henry-gorham.js';
import {stateStorefrontModels} from './street-storefronts.js';
import {state200100Models} from './state-200-100-blocks.js';
import {universityAveModels} from './street-university-ave.js';
import {hilldaleModels} from './hilldale-mall.js';
import {sheboyganModels} from './sheboygan-avenue.js';
import {fuguExterior} from './fugu-exterior.js';
import {luckysId} from './street-luckys-site.js';
import {luckys} from './street-luckys.js';
import {presHouseApartments,presHouseChapel} from './landmark-pres-house.js';
import {isGreekMansion,greekRowHouse,dressGreekRow} from './greek-row.js';

const streetLandmarks=new Map([
  [eastStop,eastCanopy],[lutherId,luther],
  ...northModels,...gorhamModels,...stateStorefrontModels,...state200100Models,...universityAveModels,...hilldaleModels,...sheboyganModels,[1059739111,olive],
  [338130757,presHouseApartments],[360719077,presHouseChapel],
  [880849781,ovation],[425416196,globe],[102378509,fuguExterior],
  [98799451,overture],[102744378,frances],[102737839,gritty],
  [39201161,lathrop],[39015616,mcardle],[49982700,kohl],[-18849422,elvehjem],
  [heightsId,heightsCenter],
  [37516017,stockPavilion],
  [38856035,babcockHall],
  [37749302,hasler],[37749299,waterScience],
  [1391651477,morgridge],[1531310168,levy],[916831421,bakke],[nickId,nick],
  [153060483,grainger],[153060489,vilas],[-2075103,mosse],
  [153630414,witte],[39201164,chadbourne],[153640713,sellery],[153063316,universitySquare],
]);

const mason=new Set([-17672451,37751913,39201168,37751914,37751417,158973590,37804099,-19355831,38855394,-18793475]);
const redBrick=new Set([37804098,37723611,39201163,37723613,412585896,37965202]);
const historicIds=id=>mason.has(id)||redBrick.has(id);
const custom=new Set([libraryId,565832280,565832283,38019748,153660065,-21128419,158973590,-19355831,37804098,26720999,37727228,37749300]);
const palette=[0xdec8b8,0xf3e9d3,0xf6f4ed,0xf1e4d8,0xd8cab5,0xede4db];
const houses=new Set(['house','detached','garage','garages','semidetached_house','shed','residential']);
const modest=new Set(['garage','garages','shed','service','utility']);

// Differentiated cornice and floor heights, measured against the 3DEP roof
// returns. The stamped elevations in the source data can include roof peaks.
const profile={
  '-17672451':[16.3,3,2.19,3.5],
  '-19576438':[4.55,1,-.26,3.477],
  '-18793475':[13.877,3,-.12,3.651],
  38855394:[22.172,5,.446,3.286],
  37751913:[13.94,4,.2,3.16],
  39201168:[13.94,4,.2,3.16],
  37723611:[18.5,4,-.72,3.09],
  39201163:[8.87,2,.59,3.15],
  37751417:[5.64,1,.15,3.16],
  37965202:[7.31,2,.4,3.52],
  38019748:[6.16,2,-1.23,4.2],
  153660065:[13.69,3,.35,4.35],
  37804099:[19.74,4,.46,4.27]
};

function design(b){
  const [id,name,kind,y,h,n,p,mat]=b,r=random(id);
  const historic=mason.has(id)||redBrick.has(id);
  const home=houses.has(kind);
  const small=modest.has(kind)||b.r<4.3;
  let tile=7,window=0,tint=0xffffff;
  if(mason.has(id)||mat==='limestone'||mat==='sandstone'||mat==='tan'){
    tile=[-17672451,37804099,-19355831,37751417].includes(id)?9:8;
    window=mason.has(id)?0:2;
    tint=id===-17672451?0xfcebd6:0xfaf3e4
  }else if(redBrick.has(id)||mat==='brick'||/red/.test(mat)){
    tile=7;window=historic?3:1;tint=historic?0xebcbc5:0xffe7e0;
  }else if(home){
    tile=r()<.27?7:9;window=0;tint=palette[Math.floor(r()*palette.length)]
  }else{
    tile=[7,8,9,10,7,10,7][Math.floor(r()*7)];
    if(mat==='concrete'||mat==='glass')tile=10;
    window=h>22||r()<.39?2:r()<.45?0:1;
    tint=tile===7?0xf9efea:palette[Math.floor(r()*palette.length)]
  }
  if(id===38019748||id===153660065){tile=8;window=2;tint=0xf8efe3}
  if(id===37965202){tile=7;window=0;tint=0xfdddc8}
  if(id===38855393){tile=7;window=1;tint=0xf4d4bc}
  if(id===37965574){tile=9;window=1;tint=0xf3e7d3}
  if(id===-18858953){tile=10;window=2;tint=0xe2dfd5}
  if(id===-19576438||id===-2075103||id===37749296){tile=10;window=2;tint=0xe6d8c6}
  if(id===295708135||id===-18849422){tile=9;window=1;tint=0xfaeede}
  if(id===39201158||id===39201159||id===38855397){tile=8;window=0;tint=0xf3e4cf}
  const finish=districtStyles.get(id);
  if(finish)return {...finish,home,small,historic};
  return {tile,window,tint,home,small,historic,unit:home?3.34:tile===10?4.62:3.79}
}

function doorWidth(len,t){
  return t==null?Math.min(3.39,len*.5):Math.min(3.28,2*Math.min(t,len-t)-1.1)
}

function frontDoor(m,where,w,home,flat,id){
  const [cx,cz,ang,len]=where;
  const y=w.altitude(cx,cz),width=home?1.33:doorWidth(len,where[4]),height=home?2.32:2.82;
  m.at(cx,y-.07,cz,ang);
  const jamb=flat?ENAMEL:CUT_STONE;
  m.box(0,height*.5,.087,width+.55,height+.47,.23,flat?0x5f5a53:0xb7a484,jamb);
  leafDoor(m,0,0,.215,width,height,home?1:width<2.6?2:3,home?0x694537:0x323733);
  m.box(0,height+.27,.48,width+.94,.219,1.42,flat?0x74756e:0xddd0b8,jamb);
  m.panel(0,height+.316,1.201,width+.969,.14,flat?0x525854:0x826a55,ENAMEL);
  m.panel(0,height+.204,1.202,width+.934,.044,0x514a3d);
  // For Agricultural Engineering, the Dairy Barn and Genetics the
  // sloping drive reaches the wall. Step up to the high edge, leaving
  // the existing road grade intact. Extend the footing below the low
  // edge, including where the next ground LOD meets the wall.
  const drive=id===38856046||id===38263368,genetics=id===39015620;
  const lip=.1145+(drive?.081:genetics?.013:0);
  const depth=drive?.265:genetics?.405:id===37749296?.237:.187;
  m.box(0,lip-depth*.5,.36,width+.94,depth,.81,0xbfb3a0,CUT_STONE);
  m.at()
}

function windowBand(m,a,b,lo,hi,co,material,count,levels){
  m.quad([a[0],lo,a[1]],[b[0],lo,b[1]],[b[0],hi,b[1]],[a[0],hi,a[1]],co,material,count,levels)
}
function useCustomFace(id,x,z){
  if(id===37804099){
    // Leave the rear wings and stack rooms to the traced OSM outline.
    // The original east, north and south facades are modeled together.
    const u=(x-27.926)*.01547-(z-177.593),d=x-27.926+(z-177.593)*.01547;
    return d>-.73||Math.abs(u)>31.32&&d>-34.27
  }
  if(id===-17672451){
    const u=(x+317.33)*.14726-(z-184.48)*.9891,v=(x+317.33)*.9891+(z-184.48)*.14726;
    return Math.abs(u)<44.136&&v>-11.343;
  }
  return false;
}

export function building(m,b,w,lod){
  if(b.capitolDetail){m.buildingLod=lod;return capitolDetail(m,lod,w)}
  const start=m.tile.length;
  const result=buildFacade(m,b,w,lod);
  // Custom buildings return early. Encode the surveyed room program on
  // their finished panes too, keeping the tenant's fractional tile tag.
  if(lod<2)dressWindows(m,b[0],start,b[3]);
  return result
}
function buildFacade(m,b,w,lod){
  const [id,name,kind,y,defaultH,defaultN,rings,,roof]=b;
  m.at();
  m.warmMasonry=redBrick.has(id);
  m.featureDoor=lod===0&&(id===-19355831||id===-17672451||id===37723611||id===37804098||id===37804099);
  m.buildingLod=lod;
  // UW residence and apartment groups have individually surveyed
  // footprints. Resolve them before any city street-house fallback.
  const district=districtStyles.get(id)?.name;
  const start=m.tile.length;
  if(district==='village'||district==='eagle'||district==='heights')return apartments(m,b,w,lod,district);
  if(id===gazeboId)return botanyGarden(m,b,w,lod);
  if(district==='greenhouse')return greenhouse(m,b,w,lod);
  if(district==='ashlar')return kronshage(m,b,w,lod);
  if(id===38226215&&rings[0].length===52)return holtCenter(m,b,w,lod);
  if(id===193571969&&rings[0].length===44)return leopold(m,b,w,lod);
  if(id===37970663||id===37550632||id===37862321||id===37862322)return elmHall(m,b,w,lod);
  const streetBuilding=streetLandmarks.get(id);
  if(id===middletonId&&rings[0].length===8)return middleton(m,b,w,lod);
  if(id===173710620&&rings[0].length===72||id===173710621&&rings[0].length===76)return courts(m,b,w,lod);
  if(id===38953112&&rings[0].length===32)return carsonGulley(m,b,w,lod);
  if(id===37257115&&rings[0].length===16)return wendtCommons(m,b,w,lod);
  if(id===1543013592&&rings[0].length===50)return athletic(m,b,w,lod);
  if(id===175346220&&rings[0].length===40)return fieldHouse(m,b,w,lod);
  if(id===nielsenId&&rings[0].length===32)return nielsen(m,b,w,lod);
  if(id===ecbId&&rings[0].length===40)return engineeringCenters(m,b,lod);
  if(randallFront(m,b,lod))return;
  if(id===csId&&rings[0].length===26)return computerSciences(m,b,w,lod);
  if(id===warfId&&rings[0].length===36)return warfTower(m,b,w,lod);
  if(id===skywalkId&&rings[0].length===8)return engineeringBridge(m,b,lod);
  if(id===highlandLink&&rings[0].length===8)return highlandSkywalk(m,lod);
  if(id===luckysId&&rings[0].length===80){
    luckys(m,b,w,lod);
    (m.street||=[]).push([start,m.tile.length]);
    return
  }
  if(id===484383229&&rings[0].length===52)return hamel(m,lod);
  if(id===weeksId&&rings[0].length===22&&rings[1]?.length===14)return weeksHall(m,b,w,lod);
  if(id===rennebohmId&&rings[0].length===58)return rennebohm(m,b,w,lod);
  if(id===hslcId&&rings[0].length===86)return hslc(m,b,w,lod);
  if(id===295708135&&rings[0].length===46)return chazen(m,b,w,lod);
  if(id===loftsId&&rings[0].length===26)return artLofts(m,b,lod);
  if(id===educationId&&rings[0].length===44)return educationalSciences(m,b,w,lod);
  if(id===38953076&&rings[0].length===68)return agriculture(m,b,w,lod);
  if(id===37751511&&rings[0].length===100)return waters(m,b,w,lod);
  if(id===-17899257&&rings[0].length===50&&rings[1])return veterinaryNorth(m,b,w,lod);
  if(id===childrensId&&rings[0].length===38)return childrensHospital(m,b,w,lod);
  if(decks[id])return parking(m,b,w,lod);
  if(streetBuilding){
    streetBuilding(m,b,w,lod);
    markWindows(m,id,start);
    m.at();return
  }
  if(id===-18858953&&defaultH>5){
    waterfrontHall(m,b,w,lod);return
  }
  if(id===37727228)sideLobby(m,w,lod);
  if(custom.has(id)){
    specialBuilding(m,b,w,lod);
    m.at();return
  }
  if(isGreekMansion(id)){
    const from=m.tile.length;
    greekRowHouse(m,b,w,lod);
    markWindows(m,id,start);
    (m.street||=[]).push([from,m.tile.length]);
    m.at();return
  }
  const spec=district||rises[id]||academicDoors[id]&&id!==101606150||hasLandmark(id)||historicIds(id)?null:streetSpec(b,w);
  if(spec){
    const from=m.tile.length;
    dressed(m,b,w,lod,spec);
    dressGreekRow(m,b,w,lod,spec);
    markWindows(m,id,start);
    (m.street||=[]).push([from,m.tile.length]);
    m.at();return
  }
  const style=design(b),{tint,tile,window,home,small,historic}=style;
  const rise=rises[id];
  const [h,n,offset,unit]=profile[id]||[rise?.[0]??defaultH,rise?.[1]??defaultN,.28,style.unit];
  const top=y+h,base=y+offset,simple=lod===2,near=lod===0;
  const modern=window===2,decorated=historic||hasLandmark(id);
  const graded=slopeSurvey(id);
  const baseTint=tile===7?0xd7bc9c:0xcac1b1;
  const roofColor=home?0x9a9289:0xc6bdb3;
  if(id===37965574)pyleRoof(m,b);
  else m.flat(rings,top,roofColor,home?13:10,4.25);
  const langdon=id===37965574?pyleWall:null;
  // Both sites have a modelled main entrance and a separate west
  // entrance in the standard wall. Keep the original Shain door.
  const deluca=id===labId&&rings[0].length===44;
  if(deluca)delucaLobby(m,b,w,lod,top);
  const medical=id===medicalId&&rings[0].length===88;
  const chemistry=id===chemistryId&&rings[0].length===176;
  if(chemistry)chemistryLobby(m,b,w,lod,top);
  const portal=near&&!hasLandmark(id)&&id!==101606150&&
    (id===56997838?westPortal:chemistry?shainDoor:academicDoors[id]);
  const frontage=near&&!deluca&&id!==37965212&&(!decorated||portal)&&!small&&!langdon?streetFrontages(rings[0],w,portal):null;
  if(id===173709889&&frontage?.entry>=28&&frontage.entry<=32)frontage.front=null;
  const site=frontage?.front;
  const entryCut=site?.[4]==null?null:{
    t:site[4],y:w.altitude(site[0],site[1])-base,pad:doorWidth(site[3],site[4])*.5+.415
  };
  const academic=/university|college|school|dormitory|museum|library/.test(kind);
  for(const p of rings){
    for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
      const x=p[i],z=p[i+1],X=p[j],Z=p[j+1],a=dist(x,z,X,Z);
      if(a<.012)continue;
      const dx=(X-x)/a,dz=(Z-z)/a,nx=-dz,nz=dx,midX=(x+X)*.5,midZ=(z+Z)*.5;
      if(medical&&p===rings[0]&&i===82){medicalEntry(m,lod);continue}
      if(deluca&&p===rings[0]&&i>=24&&i<=38)continue;
      if(chemistry&&p===rings[0]&&(i<=6||i>=156))continue;
      if(useCustomFace(id,midX,midZ))continue;
      if(id===56997838&&p===rings[0]&&i===10){engineeringFront(m,b,w,lod);continue}
      if(id===37965212&&p===rings[0]&&i===14){slichter(m,b,w,lod);continue}
      if(id===173709889&&p===rings[0]&&(dejopeFront(m,b,i/2,lod)||dejopePodium(m,b,w,i/2,lod)))continue;
      if(langdon&&p===rings[0]&&langdon(m,b,w,i/2))continue;
      let trimStart=wallCursor(m);
      let floor=Math.min(w.altitude(x,z),w.altitude(X,Z),w.altitude(midX,midZ),base)-.91;
      const wall=(lo,hi,co,mt,rep=3,out=0)=>{
        let u=x+nx*out,v=z+nz*out,U=X+nx*out,V=Z+nz*out;
        m.quad([u,lo,v],[U,lo,V],[U,hi,V],[u,hi,v],co,mt,a/rep,(hi-lo)/rep)
      };
      if(small||a<2.22||simple&&graded&&p.length>96&&a<4.62||(id===37751417&&midZ>98.9)){
        wall(floor,top,tint,tile,tile===7?2.22:3.4);
      }else{
        const count=Math.max(1,Math.round(a/unit)),A=[x,z],B=[X,Z];
        const material=100+tile*4+window;
        if(graded&&simple&&p.length>96&&base-floor<=4.1){
          slopeWindowBand(m,w,A,B,base,top,tint,material,count,n,0,null,null,floor);
          continue;
        }
        if(!graded&&simple&&!decorated){
          windowBand(m,A,B,floor,top,tint,material,count,n);
          continue;
        }
        if(base-floor>4.1&&a>5.31){
          const lower=Math.max(1,Math.round((base-floor)/3.89));
          if(graded)slopeWindowBand(m,w,A,B,floor,base,shade(tint,.76),100+tile*4,count,lower);
          else windowBand(m,A,B,floor,base,shade(tint,.76),100+tile*4,count,lower);
        }else wall(floor,base,baseTint,9,3.15);
        const entry=p===rings[0]&&frontage?.entry===i;
        const cut=entry&&entryCut;
        const byStreet=frontage?.near.has(i);
        const inset=near&&!historic&&p===rings[0]&&a>4.5&&window<3&&n>0&&(h-offset)/n>2.33&&
          (academic&&a>=6.2||!home&&byStreet&&Math.abs(midX+570)<865&&midZ<713||
            entry&&a>=7.5&&kind!=='apartments'&&!home);
        if(inset||cut){
          const clear=cut?Math.ceil((cut.y+3.48)*n/(top-base)):0;
          const rows=Math.min(n,Math.max(clear,academic&&(byStreet||entry||a>17)?2:1));
          if(graded)slopeWindowBand(m,w,A,B,base,top,tint,material,count,n,rows,cut||entry,streetWindows);
          else streetWindows(m,x,z,Math.atan2(dz,dx),a,base,top,tint,tile,window===3?0:window,count,n,rows,cut||entry)
        }else if(graded)slopeWindowBand(m,w,A,B,base,top,tint,material,count,n);
        else if(redBrick.has(id)&&n>1&&window===3){
          const div=top-(top-base)/n;
          windowBand(m,A,B,base,div,tint,128,count,n-1);
          windowBand(m,A,B,div,top,tint,131,count,1)
        }else windowBand(m,A,B,base,top,tint,material,count,n);
        trimStart=wallCursor(m);
        if(near&&!cut&&a>3.88&&historic&&n>0){
          // Extruded jambs and projecting sills on the historic low floors.
          const rows=Math.min(n,3),H=(top-base)/n;
          m.at(x,base,z,Math.atan2(dz,dx));
          const countRows=window===3&&n>1?Math.min(rows,n-1):rows;
          const detailed=(id===-17672451||id===37723611)&&nx>.8||
            id===37751417||id===37751913&&nz>.78||id===39201168&&nz<-.78;
          reveals(m,a/2,0,.014,a,H*countRows,window===3&&n>1?16:16+window,count,countRows,!detailed);
          m.at()
        }
        if(near&&modern&&a>6.2&&!home){
          for(let k=1;k<n;k++){
            const Y=base+(top-base)*k/n;
            wall(Y-.24,Y+.15,shade(baseTint,k%2?.9:.95),0,1,.085);
            wall(Y-.28,Y-.18,0x716f66,0,1,.073)
          }
          if(a>12)for(let k=0;k<=count;k+=2){
            const f=k/count,v=x+dx*a*f,V=z+dz*a*f;
            m.quad([v-.116*dx+nx*.102,base,V-.116*dz+nz*.102],[v+.116*dx+nx*.102,base,V+.116*dz+nz*.102],
              [v+.116*dx+nx*.102,top,V+.116*dz+nz*.102],[v-.116*dx+nx*.102,top,V-.116*dz+nz*.102],shade(baseTint,.91))
          }
        }
      }
      if(near)flattenToWall(m,trimStart,x,z,nx,nz);
      trimStart=wallCursor(m);
      if(a>1.1&&(near||decorated&&!simple)){
        wall(top-.46,top-.28,0x84776b,0,1,.048);
        wall(top-.28,top+.12,tile===7?0xb4866f:0xe4d9c7,0,1,.107);
        wall(top+.1,top+.23,historic?0x69615a:0x938b7e,0,1,.12);
        if(a>3&&h>7){
          wall(base-.08,base+.14,0xb8aa99,0,1,.066);
          if(historic&&n>1)wall(base+(top-base)/n-.11,base+(top-base)/n+.114,0xdbc6a9,0,1,.072);
        }
        if(!decorated||lod===1)flattenToWall(m,trimStart,x,z,nx,nz,top);
      }
    }
  }
  if(home&&roof!=='flat'&&!small&&rings[0].length<=22){
    const [x,z,X,Z]=bbox(rings[0]);
    const area=(X-x)*(Z-z),p=rings[0];let footprint=0;
    for(let i=0,j=p.length-2;i<p.length;j=i,i+=2)footprint+=p[j]*p[i+1]-p[j+1]*p[i];
    if(X-x>3&&Z-z>3&&Math.abs(footprint)>.69*area*2)
      hipRoof(m,(x+X)/2,top+.08,(z+Z)/2,X-x+.46,Z-z+.46,Math.min(4.4,Math.min(X-x,Z-z)*.32),0xe8dbcf);
  }
  if(!medical&&frontage?.front)frontDoor(m,frontage.front,w,home,modern,id);
  if(rise)upperFloors(m,b,rise,lod);
  if(decorated)specialBuilding(m,b,w,lod);
  if(id===37965212)lakeStone(m,start);
  m.at()
}
export function blockBatch(items,w,lod,wasm){
  return facadeBatch(items,w,lod,wasm,building)
}
export function cityBlock(items,w,light,lod,wasm){
  return facadeMesh(blockBatch(items,w,lod,wasm),w,light,lod,wasm)
}

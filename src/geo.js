import {gradePond,bridgeFloor,pondMaple} from './pond-site.js';
import {gradePergola,gardenFloor} from './garden-site.js';
import {ecbId,ecbFootprint,ecbTrees,skywalkId} from './ecb-site.js';
import {markCourts,gradeCourts} from './rec-courts.js';
import {prepareFields,reserveFields} from './lakeshore-fields.js';
import {weeksTrees} from './weeks-site.js';
import {loftsTrees} from './art-lofts-site.js';
import {hospitalTrees} from './veterinary-site.js';
import {clearHospital,childrensId} from './childrens-site.js';
import {selleryPaving} from './district-sellery.js';
import {courtPaving,courtFloor,courtBlock,courtEntrance} from './white-site.js';
import {finish,prepareScenery} from './scenery-build.js';
import {asset,inflate} from './game-assets.js';
import {packedHeight,unpackHeight} from './height-pack.js';
import {francesSidewalks,outdoorDining} from './frances-site.js';
import {eastStop,eastFrame,backScreen,markShopOverlap} from './street-station.js';
import {onStateMall} from './state-street.js';
import {addHenry,buildHenryHeight,henryFixtures,henryHeight,terrain} from './henry.js';
import {unionFloor,unionWall,summitGrade} from './landmark-floor.js';
import {gradePorticoes,porticoRings} from './portico-floor.js';
import {gradeDairy} from './babcock-steps.js';
import {labTrees} from './deluca-site.js';
import {libraryId,prepareLibrary,registerArcade} from './library-site.js';
import {creekLevel,reserveSpans,restoreSurfaces} from './campus-surfaces.js';
import groves from './groves.json' with {type:'json'};
import {restoreLinks} from './overpasses.js';
import {crossingTreatment} from './crossings.js';
import {hillWalks} from './hill-paths.js';
import {preparePiers,pierLayout,waterfrontHeight,swim,isShore} from './waterfront.js';
import {marinaWall} from './marina-grade.js';
import {WaterAccess,berthRadius,paddleRadius} from './water-access.js';
import {random,clamp} from './math.js';
export {random,clamp};
/** Local coordinates are meters east (x) and south (z) of 43.077 N, 89.4 W.
 * Heights are relative to Lake Mendota. Rings are flat [x,z,x,z,…] arrays. */
export const PI=Math.PI, TAU=PI*2, RAD=PI/180;
export const mix=(a,b,t)=>a+(b-a)*t;
export const dist=(x,z,X,Z)=>Math.hypot(X-x,Z-z);
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const coords=(x,z)=>[43.077-z/111100, -89.4+x/81440];
export function bbox(p){
  let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;
  for(let i=0;i<p.length;i+=2){a=Math.min(a,p[i]);b=Math.min(b,p[i+1]);c=Math.max(c,p[i]);d=Math.max(d,p[i+1])}
  return [a,b,c,d];
}
export function contains(p,x,z){
  let inside=false;
  for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
    if ((p[i+1]>z)!==(p[j+1]>z) && x<(p[j]-p[i])*(z-p[i+1])/(p[j+1]-p[i+1])+p[i])inside=!inside;
  }
  return inside;
}
export function inPolygon(poly,x,z){
  if(!contains(poly[0],x,z))return false;
  for(let k=1;k<poly.length;k++)if(contains(poly[k],x,z))return false;
  return true;
}
export function closest(p,x,z,closed=false){
  let dd=Infinity,u=0,v=0,angle=0;
  for(let i=closed?0:2,j=closed?p.length-2:0;i<p.length;j=i,i+=2){
    let a=p[j],b=p[j+1],dx=p[i]-a,dz=p[i+1]-b;
    let f=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1));
    let X=a+f*dx,Z=b+f*dz,k=(x-X)**2+(z-Z)**2;
    if(k<dd){u=X;v=Z;dd=k;angle=Math.atan2(dz,dx)}
  }
  return {x:u,z:v,dist:Math.sqrt(dd),angle}
}
export class Grid {
  constructor(step=128){this.step=step;this.cells=new Map()}
  key(x,z){return Math.floor(x/this.step)+Math.floor(z/this.step)*65536}
  get(x,z){return this.cells.get(this.key(x,z))||empty}
  insert(o,a,b,c=a,d=b){
    const s=this.step;
    for(let i=Math.floor(a/s);i<=Math.floor(c/s);i++)for(let j=Math.floor(b/s);j<=Math.floor(d/s);j++){
      let k=i+65536*j,v=this.cells.get(k);
      if(!v)this.cells.set(k,v=[]);v.push(o);
    }
  }
  extent(o,p,r=0){const [a,b,c,d]=bbox(p);this.insert(o,a-r,b-r,c+r,d+r)}
  near(x,z,r){
    const s=this.step,found=new Set();
    for(let i=Math.floor((x-r)/s);i<=Math.floor((x+r)/s);i++)for(let j=Math.floor((z-r)/s);j<=Math.floor((z+r)/s);j++){
      const arr=this.cells.get(i+65536*j);
      if(arr)for(const o of arr)found.add(o)
    }
    return found;
  }
}
const empty=[];
export {file,inflate} from './game-assets.js';
export function unpack(name,folder='world'){
  return asset(folder+'/'+name+'.gz',inflate)
}
async function heights(extent){
  async function check(words,cols){
    const bounds=await extent;
    if(!bounds)return words;
    const [x,z,X,Z]=bounds;
    const width=(X-x)/2+1;
    if((cols!==undefined&&cols!==width)||words.length!==width*((Z-z)/2+1))
      throw Error('The height grid and survey extents differ.');
    return words
  }
  if(!globalThis.MENDOTA_FILES&&globalThis.MENDOTA_ASSETS?.[packedHeight]){
    try{
      return await asset(packedHeight,async response=>{
        const {words,cols}=unpackHeight(await inflate(response));
        return check(words,cols)
      })
    }catch{/* An older host may still have only the original grid. */}
  }
  return asset('world/height.gz',async r=>check(new Int16Array(await inflate(r))))
}
// scripts/backdrop.py stores a fixed skyline raster followed by one byte
// per campus sample. Validate before the cached response leaves asset().
export const skylineGrid={cols:213,rows:225};
async function backdrop(extent){
  return asset('world/backdrop.gz',async response=>{
    const bytes=await inflate(response),bounds=await extent;
    if(bounds){
      const [x,z,X,Z]=bounds;
      if(bytes.byteLength!==skylineGrid.cols*skylineGrid.rows+((X-x)/2+1)*((Z-z)/2+1))
        throw Error('Invalid Lake Mendota shoreline grid')
    }
    return new Uint8Array(bytes)
  })
}
export async function readCampus(){
  const campus=asset('world/campus.gz',async r=>{
    const data=JSON.parse(new TextDecoder().decode(await inflate(r)));
    if(!Array.isArray(data?.bounds)||data.bounds.length!==4||!data.bounds.every(Number.isFinite))
      throw Error('Missing campus bounds');
    return data
  });
  // Keep all downloads parallel. A map failure must not trigger extra
  // downloads of otherwise healthy height, backdrop or light grids.
  const extent=campus.then(data=>data.bounds,()=>null);
  const [data,elevation,shore]=await Promise.all([campus,heights(extent),backdrop(extent)]);
  return prepareScenery(Campus,data,elevation,shore)
}
// District workers receive the assembled terrain and street grids. Share
// these queries without shipping the campus builder or its source data.
export class CampusSurface {
  altitude(x,z){
    if(this.east&&x>terrain.west&&x<=terrain.east&&z>=terrain.north&&z<=terrain.south)
      return henryHeight(this.henryField,x,z);
    const y=this.survey(x,z);
    if(x> -309&&x< -295&&z>177&&z<197)return summitGrade(x,z,y);
    return x>=-120&&x<=144&&z>=-40&&z<=60?waterfrontHeight(x,z,y):y;
  }
  survey(x,z){
    const [a,b,c,d]=this.bounds;
    const u=(clamp(x,a,c-.01)-a)*.5,v=(clamp(z,b,d-.01)-b)*.5;
    const i=u|0,j=v|0,f=u-i,g=v-j,w=this.cols,n=j*w+i,y=this.elevation;
    // The same diagonal as the triangulated ground.
    return .01*(f+g<=1?y[n]*(1-f-g)+y[n+1]*f+y[n+w]*g:
      y[n+w+1]*(f+g-1)+y[n+1]*(1-g)+y[n+w]*(1-f));
  }
  deck(x,z){
    for(const o of this.piersGrid.get(x,z))if(inPolygon(o,x,z))return o===this.swimPier?swim.level:.86;
    return 0;
  }
  floor(x,z){
    const y=this.altitude(x,z);
    if(x> -1127&&x< -1096&&z>23&&z<36)return bridgeFloor(x,z,y);
    if(x> -1121&&x< -1097&&z> -29&&z<13)return gardenFloor(x,z,y);
    if(x> -115&&x< -108&&z>44&&z<55)return courtFloor(x,z,y);
    if(x> -1790&&x< -1726&&z> -106&&z<178)return creekLevel(x,z,y);
    return unionFloor(x,z,driveFloor(x,z,Math.max(y,this.deck(x,z))));
  }
  roadway(x,z){
    for(const r of this.street.get(x,z))if(r[0]!==5&&closest(r[4],x,z).dist<=r[1]*.5+.06)return r;
  }
}

const FOOTHOLD=.03;
export class Campus extends CampusSurface {
  constructor(data,elevation,backdrop=null){super();finish(this.assemble(data,elevation,backdrop))}
  *assemble(data,elevation,backdrop=null){
    this.backdrop=backdrop;
    Object.assign(this,data);
    // Way 182888668 in the bundled survey repeats the 25 mph limit as
    // its lane count. Match both adjoining one-way carriageways before
    // constructing the spatial indices, including for older world packs.
    for(const road of this.roads)if(road[3]==='Observatory Drive'&&road[1]===78.8)road[1]=8;
    if(this.bounds[0]<-2753&&this.buildings.some(b=>b[0]===childrensId))clearHospital(this);
    // The detected peak above the Pyle Center falls on the entrance
    // canopy. Place its estimated trunk on the lawn beside the doors,
    // before indexing the tree for walking, shadows and reflections.
    const pyle=this.trees.find(t=>t[0]===165&&t[1]===110&&t[2]===15.2);
    if(pyle){pyle[0]=168.8;pyle[1]=112}
    // The centre of this crown was on the marina retaining wall. Keep
    // its trunk on the upper bank and out of both levels of the walk.
    const marina=this.trees.find(t=>t[0]===-40&&t[1]===-6&&t[2]===11.6);
    if(marina)marina[1]=-4.85;
    // UW Housing's 2024 entrance view places a small evergreen by
    // the Waters mailbox. Keep the eastern ramp clear of the crown.
    const waters=this.trees.find(t=>t[0]===-559&&t[1]===42&&t[2]===5.5);
    if(waters){waters[0]=-576.7;waters[1]=36.8;waters[3]=1}
    // The 2017 peak is on the projecting Middleton sill. Use the
    // nearby canopy in the lower south garden before indexing trees.
    const garden=this.trees.find(t=>t[0]===-665&&t[1]===260&&t[2]===6.7);
    if(garden){garden[0]=-665.15;garden[1]=264.62}
    // The high return over DeLuca's stair is at the entrance, not
    // a tree. Restore the young tree beside the north walk instead.
    const babcock=this.trees.find(t=>t[0]===-1011&&t[1]===324&&t[2]===20.7);
    if(babcock){babcock[0]=-1033.84;babcock[1]=292.84;babcock[2]=5.46}
    // The east entrance has the same roof-edge false positive. Restore
    // a young deciduous tree in the easternmost pit by Babcock Drive.
    const planter=this.trees.find(t=>t[0]===-951&&t[1]===349&&t[2]===20.7);
    if(planter){planter[0]=-968.92;planter[1]=353.38;planter[2]=5.46;planter[3]=0}
    // Two false spruce peaks on the stop approaches. The taller
    // return on West Dayton belongs to the wooden pole. Keep all
    // subsequent canopy seeds stable by restoring the missing second
    // deciduous tree south of Van Hise in the same record.
    const allen=this.trees.find(t=>t[0]===-1932&&t[1]===843&&t[2]===12.5&&t[3]===1);
    const dayton=this.trees.find(t=>t[0]===608&&t[1]===582&&t[2]===12.6&&t[3]===1);
    if(allen){
      allen.splice(0,4,-1930.62,844.16,4.07,0);
      allen.crownScale=.72
    }
    if(dayton&&allen){
      dayton.splice(0,4,-1930.88,854.27,7.31,0);
      dayton.raisedCrown=true;
      this.daytonPole=true
    }
    hospitalTrees(this.trees);
    weeksTrees(this.trees);
    loftsTrees(this.trees);
    ecbTrees(this.trees);
    yield;
    restoreLinks(this);
    this.hillWalks=hillWalks(this.roads);
    prepareLibrary(this);
    yield;
    addHenry(this);
    markShopOverlap(this.buildings);
    francesSidewalks(this);
    courtPaving(this);
    selleryPaving(this);
    prepareFields(this);
    markCourts(this);
    yield;
    const [a,b,c,d]=this.bounds,cols=this.cols=(c-a)/2+1;
    for(let i=0;i<elevation.length;i+=cols)for(let j=i+1;j<i+cols;j++)elevation[j]+=elevation[j-1];
    this.elevation=elevation;
    if(this.east)this.henryField=buildHenryHeight(this);
    for(const key of ['buildings','roads','areas','trees','props','walls','gardens']){
      yield;
      const grid=this[key+'Grid']=new Grid();
      for (const o of this[key]){
        if(key==='buildings'){
          if(!o.sharedFacade)grid.extent(o,o[6][0],3)
        }
        else if(key==='roads'){
          // Keep all pedestrian links in the routing graph. A crossing
          // with no paint or only edge lines gets no distant zebra mask.
          const style=o[0]===5?crossingTreatment(o[4]):'';
          if(!this.overhead.has(o[4])&&style!=='no'&&style!=='lines')grid.extent(o,o[4],o[1]/2+3);
        }
        else if(key==='areas')grid.extent(o,o[1][0],2);
        else if(key==='walls')grid.extent(o,o[1],1);
        else if(key==='gardens')grid.extent(o,o,1);
        else if(key==='trees')grid.insert(o,o[0]-1,o[1]-1,o[0]+1,o[1]+1);
        else grid.insert(o,o[1],o[2]);
      }
    }
    yield;
    this.solid=new Grid(12);
    if(this.east)henryFixtures(this);
    outdoorDining(this);
    courtEntrance(this);
    restoreSurfaces(this);
    yield;
    gradeDrive(this);
    preparePiers(this);
    this.setPiers(false);
    this.circle(-300.52,186.88,1.5,"monument");this.circle(81.55,178.69,4.8,"fountain");
    this.street=new Grid(40);
    this.paved=new Grid(40);
    for (const r of this.roads)this.street.extent(r,r[4],r[1]/2+2);
    for (const p of this.areas)if([1,2,3,4,7,9].includes(p[0]))this.paved.extent(p,p[1][0]);
    reserveSpans(this.paved);
    reserveFields(this);
    gradeCourts(this);
    gradePergola(this);
    gradePond(this);
    yield;
    gradePorticoes(this);
    gradeDairy(this);
    // OSM plaza outlines may contain landscaped traffic islands as separate
    // features. Preserve those islands without painting over smaller footpaths.
    this.islands=new Map();
    for(const a of this.areas)if(a[0]===0){
      const p=a[1][0],[x,z,X,Z]=bbox(p);
      for(const plaza of this.paved.get(x,z)){
        if(plaza[0]!==1)continue;
        const [u,v,U,V]=bbox(plaza[1][0]);
        if(u>x+.6||v>z+.6||U<X-.6||V<Z-.6)continue;
        let inside=0;
        for(let i=0;i<p.length;i+=2)if(inPolygon(plaza[1],p[i],p[i+1]))inside++;
        if(inside<p.length*.365)continue;
        if(!this.islands.has(plaza))this.islands.set(plaza,[]);
        this.islands.get(plaza).push(a[1])
      }
    }
    yield;
    let count=0;
    for (const b of this.buildings) {
      if(++count%1024===0)yield;
      const [x,z,X,Z]=bbox(b[6][0]);
      b.x=(x+X)/2;b.z=(z+Z)/2;b.r=Math.hypot(X-x,Z-z)*.5;
      if(b.sharedFacade)continue;
      // A fully elevated link still belongs in the drawing and roof
      // grids. An empty set of ground rings has no street contact.
      if(b[0]===skywalkId&&b[6][0].length===8)b.groundRings=[];
      if(b.groundRings?.length===0)continue;
      if(b[0]===ecbId&&b[6][0].length===40)b.groundRings=[ecbFootprint(b[6][0])];
      // At street level the canopy has only a glass back and open ends.
      // Street furniture supplies the posts, benches and waste bin.
      if(b[0]===eastStop)b.groundRings=[backScreen(eastFrame)];
      this.solid.extent({type:'building',rings:b.groundRings??porticoRings(b),b},b[6][0],.6);
      if(b[0]===libraryId&&b.groundRings)registerArcade(this,b);
    }
    yield;
    for (let i=0;i<this.trees.length;i++){
      if(i%4096===4095)yield;
      const t=this.trees[i];t.id=i;
      this.circle(t[0],t[1],.08+t[2]*.012,'tree');
    }
    this.minX=a+110;this.minZ=b+50;this.maxX=c-150;this.maxZ=d-128;
    yield;
    this.grovesGrid=new Grid(16);
    if(a===-3584&&b===-1792){
      this.addShoreGroves();
      labTrees(this);
      pondMaple(this)
    }
  }
  // Supplemental trees share the spatial and collision indices of
  // surveyed trees. Append in stable order to preserve canopy seeds.
  appendTree(t){
    const [x,z,h]=t;
    t.id=this.trees.length;
    this.trees.push(t);this.treesGrid.insert(t,x-1,z-1,x+1,z+1);
    this.circle(x,z,.08+h*.012,'tree')
  }
  // The city-scale peak detector can merge both sides of a wooded
  // trail. Supplemental shore returns are screened against the final
  // roads and obstructions before we turn them into playable trees.
  addShoreGroves(){
    this.trees=this.trees.slice();
    for(const [x,z,h] of groves.canopy){
      if(!this.onLawn(x,z)||this.collide(x,z,.71)||this.deck(x,z))continue;
      if([...this.street.near(x,z,6)].some(r=>closest(r[4],x,z).dist<r[1]*.5+.723))continue;
      if(this.altitude(x,z)<.51)continue;
      const t=[x,z,h,0];
      t.shore=true;this.appendTree(t)
    }
    for(const [x,z,h] of groves.brush){
      if(!this.onLawn(x,z)||this.deck(x,z))continue;
      const near=Array.from(this.street.near(x,z,5));
      if(near.some(r=>closest(r[4],x,z).dist<r[1]*.5+.427))continue;
      this.grovesGrid.insert([x,z,h],x,z)
    }
  }
  setPiers(summer=false){
    pierLayout(this,summer);
    this.moorings=this.waterAccess=null;
    this.piersGrid=new Grid();
    for(const p of this.piers)this.piersGrid.extent(p,p[0],2);
  }
  // The terrain renderer samples whole 2 m survey posts and the slopes
  // 1.5 m to either side. Clamped edges, the Henry extension, the summit
  // and the waterfront instead require the full altitude function below.
  regularTerrainTile(x,z,step){
    const [a,b,c,d]=this.bounds;
    if(this.altitude!==Campus.prototype.altitude||this.survey!==Campus.prototype.survey)return false;
    if((x-a)%2||(z-b)%2||step%2)return false;
    if(this.east&&x+130>terrain.west)return false;
    if(x<a+2||z<b+2||x+130>c||z+130>d)return false;
    if(x+130> -309&&x-2< -295&&z+130>177&&z-2<197)return false;
    if(x+130>=-120&&x-2<=144&&z+130>=-40&&z-2<=60)return false;
    return true
  }
  // A height above the ground, or an absolute top, lets a walker jump onto
  // or over an object. Without either it blocks at every height.
  circle(x,z,r,type='object',{height=Infinity,top}={}){
    const v=r+.46;this.solid.insert({x,z,r,type,height,top},x-v,z-v,x+v,z+v)
  }
  topOf(o){
    if(o.rings||o.height===Infinity&&o.top===undefined)return Infinity;
    return o.top??=this.floor(o.x,o.z)+o.height
  }
  // The highest object under a walker whose feet are already above it.
  support(x,z,r,foot){
    let top=-Infinity;
    for(const o of this.solid.get(x,z)){
      if(o.rings||o.type==='swimObject'&&!this.summerPiers||(x-o.x)**2+(z-o.z)**2>=(r+o.r)**2)continue;
      const y=this.topOf(o);
      if(y<=foot+FOOTHOLD&&y>top)top=y
    }
    return top
  }
  collide(x,z,r=.26,foot=-Infinity){
    if(x<this.minX||z<this.minZ||z>this.maxZ)return 'boundary';
    if(x>this.maxX&&(!this.east||z<this.east.north||z>this.east.south||x>this.east.east))return 'boundary';
    if(this.floor(x,z)<.14)return 'lake';
    if(x> -116&&x< -26&&z> -36&&z< -2&&marinaWall(x,z,r))return 'wall';
    if(unionWall(x,z,r)||x> -116&&x< -97&&z>37&&z<56&&courtBlock(x,z,r))return 'wall';
    for(const o of this.solid.get(x,z)){
      if(o.type==='swimObject'&&!this.summerPiers)continue;
      if(o.rings){
        if(inPolygon(o.rings,x,z))return o.type;
        for(const p of o.rings)if(closest(p,x,z,true).dist<r)return o.type;
      } else if((x-o.x)**2+(z-o.z)**2<(r+o.r)**2&&this.topOf(o)>foot+FOOTHOLD)return o.type;
    }
    return null;
  }
  onWater(x,z){
    if(!this.water?.length)return false;
    return inPolygon(this.water[0],x,z)&&this.altitude(x,z)<.08&&!this.deck(x,z)
  }
  // Lazy because walking and biking do not need the lake navigation index.
  get waterways(){
    if(!this.water?.length)return null;
    if(!this.waterAccess||this.waterAccess.moorings!==this.moorings)
      this.waterAccess=new WaterAccess(this,Grid,inPolygon);
    return this.waterAccess
  }
  collideWater(x,z,r=paddleRadius){
    const area=this.waterways;
    return area?area.blocked(x,z,r):'shore'
  }
  findWater(x,z,r=berthRadius){
    return this.waterways?.transfer(x,z,true,r)??null
  }
  findLand(x,z,r=.46){
    return this.waterways?.transfer(x,z,false,r)??null
  }
  onLawn(x,z){
    if(onStateMall(x,z)||isShore(x,z)||this.altitude(x,z)<.42||this.roadway(x,z)||this.collide(x,z,.06))return false;
    for(const a of this.paved.get(x,z))if(inPolygon(a[1],x,z)){
      if(!this.islands.get(a)?.some(p=>inPolygon(p,x,z)))return false
    }
    return true;
  }
}

// The surface survey records the floor of the sloped service drive between
// Alumni Park and the Red Gym. Resolve the narrow retaining walls explicitly.
const west=93.4,east=101.4;
const road=z=>.31+clamp((z-80)/36)*2.29;
function top(side,z){
  return side===0?mix(4.8,2.72,Math.pow(clamp((z-82)/34),1.35)):mix(3.17,2.64,clamp((z-76)/23))
}
export function gradeDrive(w){
  const [x0,z0]=w.bounds;
  for(let z=74;z<=116;z+=2){
    for(let x=92;x<=102;x+=2){
      const y=z<80?mix(top(0,z),top(1,z),clamp((x-92)/10)):x===92?top(0,z):x===102?top(1,z):road(z);
      w.elevation[(z-z0)*w.cols*.5+(x-x0)*.5]=Math.round(100*y)
    }
  }
  for(let i=0;i<2;i++){
    for(let z=79;z<115;z+=.48)w.circle(i?east:west,z,.194,'wall')
  }
  for(let x=west;x<east;x+=.5)w.circle(x,80,.22,'wall')
}
export function driveFloor(x,z,y){
  if(z<78||z>116||x<92||x>102)return y;
  if(z<80)return Math.max(y,mix(top(0,z),top(1,z),(x-92)/10));
  if(x<west||x>east)return top(x<west?0:1,z);
  return road(z)
}
export const driveGrade={road,west,east,top};

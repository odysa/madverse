// Node built-ins only: the planning job runs before npm ci. Keep each test's
// name here so a change to the test itself always runs that check.
import {execFileSync} from 'node:child_process';
import {appendFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const suites={
  perf:{node:'perf-probe perf-otel film-pacing film-models'},
  rooms:{node:'rooms friend-cars shared-cars hunt-props friends world-avatars world-binary room-profiles player-profile presence room-activities room-snack room-dropout voice-spatial voice-consent voice-range voice-keys voice-link team-voice team-bearings',browser:'voice-rtc'},
  walkSurface:{node:'walk-surface surface-wasm forest-wasm motion-wasm canopy-wasm partition-wasm ground-view-wasm specimens-wasm bus-wasm'},
  terrainWorker:{node:'temin-marina lakeshore-ride terrain-worker lake-wasm sprays-wasm terrain-lod terrain-transition'},
  rayCover:{node:'ray-kernel',browser:'ray-cover native-ray-kernel native-ray-receivers'},
  chat:{browser:'chat-bubbles'},
  gestures:{node:'room-dance room-wave room-stride dance-view',browser:'gestures'},
  fieldgoal:{node:'field-goal-sim field-goal-camera',browser:'field-goal-layout'},
  bowling:{node:'bowling-sim',browser:'bowling-layout'},
  badminton:{node:'badminton-score badminton-flight badminton-sim badminton-opponent badminton-entry',
    browser:'badminton-layout badminton-canvas'},
  bags:{node:'bags-sim bags-court bags-walk',browser:'bags-layout'},
  pool:{node:'activity-registry pool-sim pool-opponent',browser:'pool-view'},
  flock:{node:'flamingo-hunt flamingo-flock flamingo-map flamingo-trail',browser:'flamingo-layout'},
  bucky:{node:'bucky'},
  lake:{node:'regatta regatta-log regatta-marks sailing sailing-geometry sailing-traffic fishing-sim fishing-view fishing-water fishing-trip fishing-tactics native-shore-packets',
    browser:'regatta-map sailing-layout'},
  travel:{node:'jump drone third-person cars car-red-light bus-ride characters riding-speeds ride ride-fast street-guard guide kayak-guide launch-touch sound-recovery',
    browser:'launch-pad-dom vehicle-layout'},
  // A motorcycle at up to 200 mph needs people, cars, curbs and the street far ahead.
  fast:{node:'ride-fast'},
  rides:{node:'recumbent-fit paddler',browser:'recumbent'},
  hotdog:{node:'hotdog-cart hotdog-riders'},
  layout:{node:'launch-touch bug-report',browser:'madverse launch-pad-dom indoor-layout vehicle-layout sailing-layout flamingo-layout two-tabs'},
  directory:{browser:'directory-ui'},
  entry:{node:'asset-recovery renderer-option',browser:'release-recovery madverse'},
  campus:{node:'hagenah randall-fronts computer-sciences dayton-grade west-shore slope-windows stadium quay-west house-entries street-finishes university-ave greek-row arrival arrival-worker multipart roof-coverage horizon quay terrace-level terrace-botany terrace-sculpture landmarks landmark-banners stair-walk armory-exterior armory-shadow armory-ray ray-budget landmark-shadow jump drone building-morph district-buffers level-stream native-field-wire shadow-proxy terrain-lod terrain-transition window-programs parking-decks nick-exterior hslc',
    browser:'ray-shaders facade-fallback auto-quality native-windows native-trail'},
  point:{node:'progress-point'},
  alumni:{node:'alumni-steps alumni-park'},
  picnic:{node:'picnic-point'},
  paint:{browser:'crossing-mask'},
  roads:{node:'babcock-turning roadside roadside-signals railroad stops life-traffic ray-vehicles henry hilldale hilldale-mall sheboygan-avenue road-rules street-guard ride ride-traffic motorcycle-performance bus-clock bus-plan bus-late bus-held bus-street bus-coach bus-body bus-stops bus-board bus-ride cars native-traffic native-streaming-fade'},
  climate:{node:'climate night-lights night-crowd fireworks',browser:'native-climate'},
  shaders:{node:'shader-warmup lab-hooks native-contact-mask native-lawn native-shadow native-timing shadow-proxy',browser:'ray-shaders webgpu-precipitation renderer-parity'},
  native:{node:'building-morph district-buffers level-stream native-contact-mask native-depth native-field-wire native-garden native-lawn native-machine native-recovery native-shadow native-shore-packets native-snack-pose native-timing native-traffic native-vegetation-fade native-streaming-fade renderer-option shadow-proxy window-programs',
    browser:'webgpu-precipitation native-windows native-climate native-lens native-needles native-ray-kernel native-ray-receivers native-trail native-livery renderer-parity'},
  optics:{browser:'optics native-lens renderer-parity'},
  indoors:{node:'dining-doors indoor indoor-stairs college-upper college-stairs college-hours running snack-life bake-flags redgym rathskeller rathskeller-visit college-access snack-fit native-snack-pose bookstore venue-people venue-gear venue-kit bakke nick-inside',browser:'indoor-layout renderer-parity'},
  foliage:{node:'botany-garden garden-pond tree-view tree-swap street-canopy leaf-fall near-groundcover native-garden native-vegetation-fade native-streaming-fade',browser:'leaf-lighting lod-fade ray-shaders native-needles renderer-parity'},
  visitors:{node:'motorcycle motorcycle-garage motorcycle-sport motorcycle-tourer motorcycle-vfour motorcycle-racer motorcycle-cruiser motorcycle-cockpit motorcycle-mirrors human-gait night-crowd visitor-arrival visitor-wardrobe visitor-cast visitor-attention visitor-accessories visitor-reflections visitor-lens world-avatars characters native-machine',
    browser:'visitor-grip motorcycle-livery'}
};
// Keep the map directory and opt-in developer HUD out of broad client sweeps.
const client=Object.keys(suites).filter(name=>name!=='directory'&&name!=='perf').join(' ');
const full='world film portable directory perf '+client;

// First matching rule per path. Unclassified files (including new CI or
// configuration) run everything. A mixed PR gets the union, never just one.
const rules=[
  [/^devtool\/perf\/.*\.md$/, ''],
  [/^devtool\/perf\//, 'perf'],
  [/^(docs\/(watch\/|reels\.md$)|tests\/(watch|reel)[.-])/, 'film'],
  [/^(docs\/screenshots\/|\.github\/(ISSUE_TEMPLATE\/|pull_request_template\.md$))|^((docs|tests)\/)?[^/]+\.md$/, ''],
  [/^(server\/go\/|\.dockerignore$)/, 'world'],
  [/^(server\/(local\.mjs|meeting\.js|site\.js)$|drizzle\/|scripts\/build-rooms\.mjs$|vite\.rooms\.config\.js$)/, 'rooms'],
  // The Go world mirrors the profile, character, wire and floor definitions.
  [/^src\/(profile|presence)\.js$/, 'world rooms'],
  [/^src\/characters\.js$/, 'world rooms visitors travel rides'],
  [/^src\/world\.js$/, 'world rooms entry'],
  [/^src\/room-wire\.js$/, 'world rooms travel rides layout'],
  [/^src\/(indoor-level|redgym-plan)\.js$/, 'world rooms indoors campus travel film'],
  [/^src\/field-goal[.-]/, 'fieldgoal'],
  [/^src\/bowling[.-]/, 'bowling'],
  [/^src\/badminton[.-]/, 'badminton'],
  [/^src\/bags[.-]/, 'bags'],
  [/^src\/(room-ui\.|room-avatars\.)/, 'rooms chat layout gestures'],
  [/^src\/voice([.-]|$)/, 'world rooms chat layout'],
  [/^src\/(world-chat\.|chat-|player-profile\.)/, 'rooms chat layout'],
  [/^src\/(gestures\.|room-(dance|pose|stride)\.|dance-view\.|drone-pilot\.)/, 'gestures rooms travel'],
  [/^src\/(team-bearings\.|room-|friend-room\.)/, 'rooms'],
  [/^(scripts\/(package|standalone)\.mjs|tests\/portable\.mjs|public\/credits\.txt)$/, 'portable'],
  [/^index\.html$/, 'film '+client],
  [/^(package(-lock)?\.json|vite\.config\.js|scripts\/visitor-packs\.mjs)$/, 'portable '+client],
  [/^src\/(main|runtime|game-assets|texture-loader|[^/]+-worker)\.js$/, client],
  [/^src\/(climate|live-weather|madison-time|seasons\.js)/, 'climate shaders layout'],
  [/^src\/(precipitation|night-|lamp-field)/, 'climate shaders'],
  [/^src\/fireworks([.-]|$)/, 'climate shaders native'],
  [/^(src\/(road|street)-lamps\.js$|scripts\/street-lamps\.mjs$)/, 'climate roads campus travel'],
  [/^src\/shader-warmup\.js$/, 'shaders optics'],
  [/^src\/renderer-option\.js$/, 'entry native'],
  [/^src\/webgpu-/, 'native shaders climate'],
  [/^src\/native-field-goal\.js$/, 'native fieldgoal'],
  [/^src\/native-bowling\.js$/, 'native bowling'],
  [/^src\/native-bags\.js$/, 'native bags'],
  [/^src\/native-pool\.js$/, 'native pool'],
  [/^src\/native-activity\.js$/, 'native fieldgoal bowling bags pool'],
  [/^src\/native-(angling|water|waterfront|spray)\.js$/, 'native lake'],
  [/^src\/native-(motorcycle|motorcycle-dash|rider|machine|vehicles|traffic)\.js$/, 'native visitors roads'],
  [/^src\/native-(indoor|gym-view|outlook|snack)\.js$/, 'native indoors'],
  [/^src\/native-(ray-kernel|ray-light|rays)\.js$/, 'native rayCover optics'],
  [/^src\/native-(sky|environment)\.js$/, 'native climate shaders'],
  [/^src\/native-temporal\.js$/, 'native optics'],
  [/^src\/native-(lawn|pond|details)\.js$/, 'native foliage shaders'],
  [/^src\/native-(windows|architecture)\.js$/, 'native campus shaders'],
  [/^src\/native-visitors\.js$/, 'native visitors'],
  [/^src\/(native-livery|motorcycle-decals)\.js$/, 'native visitors'],
  [/^src\/native-bucky\.js$/, 'native bucky'],
  [/^src\/native-/, 'native shaders'],
  [/^src\/(cascades|shadow-proxy)\.js$/, 'native shaders campus'],
  [/^src\/cluster-light\.js$/, 'native shaders optics'],
  [/^src\/(lamp-gi|lamp-shadows|cloud-layers|particles|rain-cover)\.js$/, 'climate shaders native'],
  [/^src\/(window-programs|outdoor-materials|lakeshore-fixtures)\.js$/, 'campus native'],
  [/^src\/campus-rooms\.js$/, 'campus indoors'],
  [/^src\/hagenah-(site|water)\.js$/, 'campus lake'],
  [/^src\/lod-fade\.js$/, 'foliage campus native'],
  [/^src\/near-groundcover\.js$/, 'foliage'],
  [/^src\/wave-spectrum\.js$/, 'lake shaders native'],
  [/^src\/wind\.js$/, 'climate foliage lake native'],
  [/^tests\/gpu-runtime\.mjs$/, 'entry native'],
  [/^src\/activities\.js$/, 'entry layout flock'],
  [/^public\/art\/activities\/fieldgoal\.webp$/, 'fieldgoal'],
  [/^public\/art\/activities\/bowling\.webp$/, 'bowling'],
  [/^public\/art\/activities\/badminton\.webp$/, 'badminton'],
  [/^public\/art\/activities\/bags\.webp$/, 'bags'],
  [/^public\/art\/activities\/flock\.webp$/, 'flock'],
  [/^src\/flamingo[.-]/, 'flock'],
  [/^src\/bucky([.-]|$)/, 'bucky layout'],
  [/^public\/art\/bucky\.(?:gz|webp)$/, 'bucky layout'],
  [/^public\/(art\/characters\/|world\/visitors\.gz$)/, 'visitors rooms'],
  [/^public\/art\/windows\//, 'campus native'],
  [/^public\//, client],
  [/^src\/(geo|player|interface|stream|people|light|mesh|surface|frame-gate)\.js$/, client],
  [/^src\/(places|destinations|teaching-data|dining|indoor-sites|rathskeller-plan)\.js$/, 'film indoors travel rooms layout'],
  [/^(scripts\/(activities|menu-guide)\.mjs|tests\/(seasons|share)\.mjs)$/, 'entry travel layout'],
  [/^(scripts\/portraits\.mjs|tests\/friends-)/, 'rooms visitors'],
  [/^src\/character/, 'rooms travel rides visitors layout'],
  // How long, wide and quick each motorcycle is.
  [/^src\/motorcycle-(frame|garage|engine|sport|tourer|vfour|racer|cruiser)\.js$/, 'travel rides visitors roads'],
  [/^src\/cockpit-gloves\.js$/, 'travel rides visitors indoors'],
  [/^src\/motorcycle/, 'travel rides visitors'],
  [/^src\/(travel-speeds|bicycle|recumbent|commuter|cockpit-|ride-icons)/, 'travel rides'],
  [/^src\/hotdog-/, 'hotdog'],
  [/^src\/(kayak|lake\.)/, 'travel rides lake shaders'],
  [/^src\/vehicle-radio\./, 'travel layout'],
  [/^src\/third-person\./, 'travel'],
  [/^src\/(cars?[.-]|street-parking\.|bus-(ride|riders)\.|solid-traffic\.)/, 'travel roads rooms'],
  [/^src\/guide\./, 'travel flock'],
  [/^src\/(ride|riding|streets)[.-]/, 'travel roads'],
  [/^src\/life\.js$/, 'visitors rooms roads fast'],
  [/^src\/atlas/, 'travel layout flock directory'],
  [/^src\/(drone|wayfinding)/, 'travel layout'],
  [/^src\/pool[.-]/, 'pool indoors'],
  [/^src\/(sailing|regatta|fishing|water-|waterfront|paddle-|mendota-|ripples|shallows|creek|audio\.)/, 'lake travel layout'],
  [/^src\/indoor-visitors\.js$/, 'indoors layout rooms'],
  [/^(src|scripts)\/venue-[^/]+\.m?js$/, 'indoors'],
  [/^src\/(indoor|college-|redgym|bakke-|nick-|rathskeller|bookstore|snack|servings|counters|directory-)/, 'indoors layout'],
  [/^src\/life-(enamel|traffic-surface)\.js$/, 'roads shaders'],
  [/^src\/bus-board\./, 'roads layout'],
  [/^(src\/bus-|scripts\/(bus-(lines|plan)\.mjs|bus\/))/, 'roads'],
  [/^src\/(dayton-grade|stadium-rim|slope-windows|hslc-site)\.js$/, 'campus'],
  [/^src\/roadside\.js$/, 'roads fast paint'],
  [/^src\/ground\.js$/, 'roads campus travel paint terrainWorker'],
  [/^src\/lawn-ground\.js$/, 'foliage paint'],
  [/^(src\/(road|railroad|oneway|stops|signals|life-traffic|crossings)|scripts\/(oneway|stops|road-rules)\.mjs)/, 'roads fast'],
  [/^src\/(progress-point|progress-overlook)\.js$/, 'point campus travel'],
  [/^src\/(alumni-steps|terrace-steps)\.js$/, 'alumni campus travel'],
  [/^src\/alumni-park([.-]|$)/, 'alumni campus'],
  [/^src\/picnic-point([.-]|$)/, 'picnic campus'],
  [/^src\/(landmark-floor|terrace)\.js$/, 'alumni campus'],
  [/^src\/overpasses\.js$/, 'point roads campus travel'],
  [/^src\/campus-surfaces\.js$/, 'alumni roads campus travel'],
  [/^src\/(ground\.|temin-grade\.|marina-grade\.|terrain-|district-client\.)/, 'roads campus travel terrainWorker'],
  [/^src\/walk-/, 'roads campus travel walkSurface'],
  [/^src\/(street\.|henry|hilldale|sheboygan|district-|park-bridge|hill-paths|ramp|trail)/, 'roads campus travel'],
  [/^src\/life-shadows\.js$/, 'roads visitors rooms'],
  [/^src\/(life[.-]|visitor-)|^scripts\/visitor-/, 'visitors rooms'],
  [/^src\/(arbor|botany|foliage|leaf-|tree|twig-|grass-|lawn-|meadow|fescue|near-canopy|shoot\.|petiole|scaffolds|woodbine|woodland|landscape|groves|understory)/, 'foliage'],
  [/^src\/ray-vehicles\.js$/, 'campus foliage visitors optics roads'],
  [/^src\/ray-(world|worker|bvh|kernel|binary|bridge|selection)\.js$/, 'campus foliage visitors optics rayCover'],
  [/^src\/(ray-|light-|optics|temporal|irradiance|penumbra|distant-shadow|local-light|aperture|weather|closeup)/, 'campus foliage visitors optics'],
  [/^src\/(ground-view|stamp|wildlife)/, 'foliage'],
  [/^src\/(architect|armory-|arrival-|building-|greek-row|landmark|hall-steps|dead-end|terrace|quay|library-|portico-|horizon|porter-|union-|street-|monuments|shop-windows)/, 'campus'],
  [/^src\/(bandstand|temin-bridge|mall-furniture|enamel|frances|scenery-build|ashman|white-site|state-street|partitions)/, 'campus'],
  [/^src\/(bug-report|highlights|photo-session|pocket|[^/]+\.css$)/, 'layout'],
  [/^(survey\.html|src\/survey\.js)$/, 'travel rides campus']
];

const words=s=>s?s.split(' '):[];
for(const [,names] of rules)for(const name of words(names))
  if(!words(full).includes(name))throw Error('Unknown CI suite '+name);
const known=new Map();
for(const suite of Object.values(suites))
  for(const [kind,tests] of Object.entries(suite))
    for(const name of words(tests))known.set('tests/'+name+'.mjs',{kind,name});

export function select(files){
  const run=new Set(),checks={node:new Set(),browser:new Set()};
  for(const path of files??['']){
    const test=known.get(path);
    if(test)checks[test.kind].add(test.name);
    else{
      // Non-CI helpers such as tests/recumbent-live.mjs exercise the
      // corresponding source family. Never run a path supplied by the diff.
      const source=path.replace(/^tests\/(.+)\.mjs$/,'src/$1.js');
      const match=rules.find(([pattern])=>pattern.test(path)||pattern.test(source));
      for(const lane of words(match?.[1]??full))run.add(lane)
    }
  }
  for(const [name,suite] of Object.entries(suites))if(run.has(name))
    for(const [kind,tests] of Object.entries(suite))
      for(const test of words(tests))checks[kind].add(test);
  return {world:run.has('world'),film:run.has('film'),portable:run.has('portable'),
    node:[...checks.node].join(' '),browser:[...checks.browser].join(' ')}
}

// Keep short selections together. For broad plans, isolate the offline
// walk and distribute the slow browser checks by runtime.
export function testJobs({node,browser,portable}){
  const tests=words(browser);
  if(!node&&!browser&&!portable)return [];
  const jobs=[];
  function lane(name,node='',browser='',portable=false){
    const job={name,node,browser,portable};
    jobs.push(job);
    return job
  }
  if(portable)lane('Offline package','','',true);
  if(tests.length<12)lane('E2E & Vehicle Tests',node,browser);
  else{
    if(node)lane('Node',node);
    const ui=lane('Campus UI'),road=lane('Road and rendering'),lake=lane('Lake and controls');
    for(const test of tests){
      const group=['voice-rtc','recumbent','ray-shaders','facade-fallback','optics','leaf-lighting','visitor-grip','ray-cover','flamingo-layout','indoor-layout','motorcycle-livery','renderer-parity'].includes(test)?road:
        ['vehicle-layout','regatta-map','sailing-layout','launch-pad-dom','directory-ui','two-tabs','webgpu-precipitation','native-windows','native-climate','native-lens','native-needles','native-ray-kernel','native-ray-receivers','native-trail','native-livery'].includes(test)?lake:ui;
      group.browser+=(group.browser?' ':'')+test
    }
  }
  return jobs.filter(j=>j.node||j.browser||j.portable)
}

const git=(...args)=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']});
export function changed(event,before,run=git){
  try{
    let base;
    if(event==='pull_request'){
      run('rev-parse','--verify','HEAD^2'); // require GitHub's synthetic merge
      base='HEAD^1'
    }else if(event==='push'&&/^[a-f0-9]{40}$/.test(before)&&!/^0+$/.test(before)){
      run('merge-base','--is-ancestor',before,'HEAD');
      base=before
    }else return null;
    // Treat a rename as deletion + addition, including unusual filenames.
    return run('diff','--name-only','--no-renames','-z',base,'HEAD','--').split('\0').filter(Boolean)
  }catch{
    // A shallow checkout can lack the old tip of a multi-commit push.
    return null
  }
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const files=changed(process.env.GITHUB_EVENT_NAME,process.env.BEFORE);
  const plan=select(files);
  console.log(files?files.length+' changed paths':'Full verification',plan);
  const jobs=JSON.stringify({include:testJobs(plan)});
  if(process.env.GITHUB_OUTPUT)for(const [key,value] of Object.entries({...plan,jobs}))
    appendFileSync(process.env.GITHUB_OUTPUT,key+'='+value+'\n')
}

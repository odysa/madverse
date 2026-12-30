// Node built-ins only: the planning job runs before npm ci. Keep each test's
// name here so a change to the test itself always runs that check.
import {execFileSync} from 'node:child_process';
import {appendFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const suites={
  perf:{node:'perf-probe',browser:'perf-hud'},
  rooms:{node:'rooms friends world-avatars room-profiles player-profile presence room-activities room-snack room-dropout'},
  rayCover:{browser:'ray-cover'},
  chat:{browser:'chat-bubbles'},
  gestures:{node:'room-dance dance-view',browser:'gestures'},
  fieldgoal:{node:'field-goal-sim field-goal-camera',browser:'field-goal-layout'},
  bowling:{node:'bowling-sim',browser:'bowling-layout'},
  bags:{node:'bags-sim bags-court bags-walk',browser:'bags-layout'},
  pool:{node:'pool-sim pool-opponent',browser:'pool-view'},
  flock:{node:'flamingo-hunt flamingo-flock flamingo-map flamingo-trail',browser:'flamingo-layout'},
  lake:{node:'regatta regatta-log regatta-marks sailing sailing-geometry sailing-traffic fishing-sim fishing-view fishing-water fishing-trip fishing-tactics',
    browser:'regatta-map sailing-layout'},
  travel:{node:'jump drone characters riding-speeds guide kayak-guide launch-touch sound-recovery',
    browser:'launch-pad-dom vehicle-layout'},
  rides:{node:'recumbent-fit paddler',browser:'recumbent kayak'},
  layout:{node:'launch-touch',browser:'madverse launch-pad-dom indoor-layout vehicle-layout sailing-layout flamingo-layout two-tabs'},
  directory:{browser:'directory-ui'},
  entry:{node:'asset-recovery',browser:'release-recovery madverse'},
  assets:{node:'height-pack atlas-pixels'},
  shore:{node:'marina terrain-stream terrace-cache lake-audit'},
  lawn:{node:'lawn-ground'},
  campus:{node:'arrival arrival-worker multipart roof-coverage horizon quay terrace-level terrace-botany terrace-sculpture landmarks stair-walk armory-exterior armory-shadow armory-ray ray-budget landmark-shadow jump drone',
    browser:'ray-shaders facade-fallback auto-quality'},
  point:{node:'progress-point'},
  alumni:{node:'alumni-steps'},
  roads:{node:'roadside roadside-signals stops life-traffic henry'},
  shaders:{node:'shader-warmup',browser:'ray-shaders'},
  optics:{browser:'optics'},
  indoors:{node:'dining-doors indoor indoor-stairs running snack-life bake-flags redgym rathskeller rathskeller-visit college-access snack-fit',browser:'indoor-layout'},
  foliage:{node:'tree-view street-canopy',browser:'leaf-lighting ray-shaders'},
  visitors:{node:'human-gait visitor-arrival visitor-wardrobe visitor-cast visitor-attention visitor-accessories visitor-reflections visitor-lens world-avatars characters',
    browser:'visitor-grip'}
};
// These checks have narrow inputs. Include them in full verification only
// or when their own rules match.
const focused=['directory','perf','lawn'];
const client=Object.keys(suites).filter(name=>!focused.includes(name)).join(' ');
const full='world film portable '+focused.join(' ')+' '+client;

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
  [/^src\/bags[.-]/, 'bags'],
  [/^src\/(room-ui\.|room-avatars\.)/, 'rooms chat layout gestures'],
  [/^src\/(world-chat\.|chat-|player-profile\.)/, 'rooms chat layout'],
  [/^src\/(gestures\.|room-dance\.|dance-view\.|drone-pilot\.)/, 'gestures rooms travel'],
  [/^src\/(room-|friend-room\.)/, 'rooms'],
  [/^(scripts\/(package|standalone)\.mjs|tests\/portable\.mjs|public\/credits\.txt)$/, 'portable'],
  [/^index\.html$/, 'film portable '+client],
  [/^tests\/streaming\.mjs$/, 'campus foliage assets entry'],
  [/^(scripts\/startup-assets\.mjs|src\/(height-pack|atlas-pixels)\.js|tests\/(startup-cache|texture-upload)\.mjs)$/, 'portable assets entry'],
  [/^(package(-lock)?\.json|vite\.config\.js|src\/(main|runtime|math|game-assets|texture-loader|[^/]+-worker)\.js|scripts\/visitor-packs\.mjs)$/, 'portable '+client],
  [/^src\/shader-warmup\.js$/, 'shaders optics'],
  [/^src\/activities\.js$/, 'portable entry layout flock'],
  [/^public\/art\/activities\/fieldgoal\.webp$/, 'portable fieldgoal'],
  [/^public\/art\/activities\/bowling\.webp$/, 'portable bowling'],
  [/^public\/art\/activities\/bags\.webp$/, 'portable bags'],
  [/^public\/art\/activities\/flock\.webp$/, 'portable flock'],
  [/^src\/flamingo[.-]/, 'flock'],
  [/^public\/(art\/characters\/|world\/visitors\.gz$)/, 'portable visitors rooms'],
  [/^public\/world\/(campus|height|backdrop)\.gz$/, 'portable lawn '+client],
  [/^public\//, 'portable '+client],
  [/^src\/geo\.js$/, 'lawn '+client],
  [/^src\/(player|interface|stream|people|light|mesh|surface|frame-gate)\.js$/, client],
  [/^src\/(places|destinations|teaching-data|dining|indoor-sites|rathskeller-plan)\.js$/, 'film indoors travel rooms layout'],
  [/^(scripts\/(activities|menu-guide)\.mjs|tests\/(seasons|share)\.mjs)$/, 'entry travel layout'],
  [/^(scripts\/portraits\.mjs|tests\/friends-)/, 'rooms visitors'],
  [/^src\/character/, 'rooms travel rides visitors layout'],
  [/^src\/(travel-speeds|bicycle|recumbent|commuter|cockpit-|ride-icons)/, 'travel rides'],
  [/^src\/lake\./, 'travel rides lake shaders shore'],
  [/^src\/kayak/, 'travel rides lake shaders'],
  [/^src\/guide\./, 'travel flock'],
  [/^src\/atlas/, 'travel layout flock directory'],
  [/^src\/(drone|wayfinding)/, 'travel layout'],
  [/^src\/pool[.-]/, 'pool indoors'],
  [/^src\/waterfront\.js$/, 'lake travel layout lawn'],
  [/^src\/(sailing|regatta|fishing|water-|waterfront|paddle-|mendota-|ripples|shallows|creek|audio\.)/, 'lake travel layout'],
  [/^src\/indoor-visitors\.js$/, 'indoors layout rooms'],
  [/^src\/(indoor|college-|redgym|rathskeller|snack|servings|counters|directory-)/, 'indoors layout'],
  [/^src\/life-(enamel|traffic-surface)\.js$/, 'roads shaders'],
  [/^(src\/(road|oneway|stops|signals|life-traffic|crossings)|scripts\/(oneway|stops)\.mjs|scripts\/crossings\.py$)/, 'roads'],
  [/^src\/(progress-point|progress-overlook)\.js$/, 'point campus travel'],
  [/^src\/(alumni-steps|terrace-steps)\.js$/, 'alumni campus travel'],
  [/^src\/(landmark-floor|terrace)\.js$/, 'alumni campus'],
  [/^src\/overpasses\.js$/, 'point roads campus travel'],
  [/^src\/campus-surfaces\.js$/, 'alumni roads campus travel'],
  [/^src\/marina-(grade|ground)\.js$/, 'shore campus travel lawn'],
  [/^src\/(marina[.-]|quay[.-]|terrace-seats\.)/, 'shore campus travel'],
  [/^src\/ground\./, 'shore roads campus travel lawn'],
  [/^src\/(street\.|henry|district-|walk-|park-bridge|hill-paths|ramp|trail)/, 'roads campus travel'],
  [/^src\/life-shadows\.js$/, 'roads visitors rooms'],
  [/^src\/(life[.-]|visitor-)|^scripts\/visitor-/, 'visitors rooms'],
  [/^src\/(lawn-ground|meadow|fescue|landscape)\.js$/, 'foliage lawn'],
  [/^src\/(arbor|botany|foliage|leaf-|tree|twig-|grass-|lawn-|meadow|fescue|near-canopy|shoot\.|petiole|scaffolds|woodbine|woodland|landscape|groves|understory)/, 'foliage'],
  [/^src\/ray-(world|light|people)\.js$/, 'campus foliage visitors optics rayCover'],
  [/^src\/(ray-|light-|optics|temporal|irradiance|penumbra|distant-shadow|local-light|aperture|weather|closeup)/, 'campus foliage visitors optics'],
  [/^src\/(ground-view|stamp|wildlife)/, 'foliage'],
  [/^src\/(architect|armory-|arrival-|building-|landmark|hall-steps|dead-end|terrace|quay|library-|portico-|horizon|porter-|union-|street-|monuments|shop-windows)/, 'campus'],
  [/^src\/(bandstand|temin-bridge|mall-furniture|enamel|frances|scenery-build|ashman|white-site|state-street|partitions)/, 'campus'],
  [/^src\/(highlights|photo-session|pocket|[^/]+\.css$)/, 'layout'],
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
  if(process.env.GITHUB_OUTPUT)for(const [key,value] of Object.entries(plan))
    appendFileSync(process.env.GITHUB_OUTPUT,key+'='+value+'\n')
}

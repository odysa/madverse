// Runs on the checkout itself with no npm installation or browser.
import assert from 'node:assert/strict';
import test from 'node:test';
import {changed,select,testJobs} from '../scripts/ci.mjs';

const none={world:false,film:false,portable:false,node:'',browser:''};
const full=select(null);
const includes=(list,tests)=>{
  for(const name of tests.split(' '))assert.ok(list.split(' ').includes(name),name)
};

test('manual runs, unclassified files and workflow edits run all checks',()=>{
  for(const files of [['scripts/ci.mjs'],['.github/workflows/ci.yml'],['docs/help.md','unknown.file'],
    ['src/new-feature.js'],changed('workflow_dispatch')])assert.deepEqual(select(files),full);
  assert.ok(full.world&&full.film&&full.portable);
  includes(full.node,'jump drone characters riding-speeds guide roadside roadside-signals life-traffic');
  includes(full.browser,'vehicle-layout recumbent indoor-layout leaf-lighting')
});

test('docs, films, Go, private rooms and packaging stay separate',()=>{
  assert.deepEqual(select(['README.md','docs/help.md','docs/screenshots/pool.jpg']),none);
  for(const file of ['docs/watch/index.html','tests/watch-share.mjs','tests/reel-path.mjs'])
    assert.deepEqual(select([file]),{...none,film:true});
  for(const file of ['server/go/chat_test.go','server/go/.dockerignore','.dockerignore'])
    assert.deepEqual(select([file]),{...none,world:true});
  for(const file of ['server/meeting.js','drizzle/0000_rooms.sql','src/friend-room.js','src/room-link.js']){
    const plan=select([file]);
    includes(plan.node,'rooms friends room-profiles player-profile presence room-activities room-snack room-dropout');
    assert.deepEqual({...plan,node:''},{...none,browser:'voice-rtc'})
  }
  for(const file of ['scripts/standalone.mjs','tests/portable.mjs','scripts/package.mjs'])
    assert.deepEqual(select([file]),{...none,portable:true})
});

test('shared paths select both sides; multiple inputs deduplicate work',()=>{
  for(const file of ['src/room-wire.js','src/indoor-level.js','src/profile.js','src/presence.js','src/redgym-plan.js','src/characters.js']){
    const plan=select([file]);
    assert.ok(plan.world,file);
    includes(plan.node,'rooms friends room-profiles')
  }
  for(const file of ['src/motorcycle-seat.js','src/cockpit-gloves.js','src/character-limbs.js'])
    includes(select([file]).node,'motorcycle motorcycle-garage motorcycle-sport motorcycle-cockpit motorcycle-mirrors');
  includes(select(['src/cockpit-gloves.js']).node,'snack-life snack-fit native-snack-pose');
  for(const file of ['src/motorcycle-sport.js','src/motorcycle-tourer.js','src/motorcycle-cruiser.js','src/motorcycle-engine.js','src/motorcycle-frame.js'])
    includes(select([file]).node,'motorcycle motorcycle-garage motorcycle-sport motorcycle-tourer ride ride-traffic');
  assert.ok(!select(['tests/motorcycles.mjs']).world);
  const plan=select(['src/travel-speeds.js','src/world-chat.js','src/hud.css','tests/jump.mjs']);
  includes(plan.node,'jump guide riding-speeds player-profile');
  includes(plan.browser,'launch-pad-dom vehicle-layout recumbent chat-bubbles');
  for(const list of [plan.node,plan.browser])assert.equal(new Set(list.split(' ')).size,list.split(' ').length);
  assert.ok(!plan.film&&!plan.world&&!plan.portable);
  for(const file of ['vite.config.js','package-lock.json','scripts/visitor-packs.mjs'])
    assert.ok(select([file]).portable,file);
  for(const file of ['src/ride.js','src/streets.js','src/life.js','src/life-traffic-flow.js','scripts/road-rules.mjs','tests/riding.mjs'])
    includes(select([file]).node,'street-guard ride ride-traffic');
  // What a rider at 200 mph needs far ahead.
  for(const file of ['src/ride-ahead.js','src/people.js','src/life.js','src/life-traffic.js','src/roadside.js','src/street.js','src/motorcycle-racer.js','src/motorcycle-cockpit.js'])
    includes(select([file]).node,'ride-fast');
  // A paddled route depends on the lake chart, the guide, the map and the boat.
  for(const file of ['src/water-access.js','src/water-route.js','src/guide.js','src/atlas.js','src/player.js','src/sailing-traffic.js','src/lake.js'])
    includes(select([file]).node,'kayak-guide');
  for(const file of ['src/kayak.js','src/mesh.js','src/character-limbs.js'])includes(select([file]).node,'paddler');
  for(const file of ['src/climate.js','src/live-weather.js','src/seasons.js','src/precipitation.js','src/street-lamps.js','src/night-lights.js','src/light.js','src/main.js']){
    includes(select([file]).node,'climate');
    includes(select([file]).browser,'ray-shaders')
  }
  // The list, placement and shader of the stop signs share one check.
  for(const file of ['src/stops.js','scripts/stops.mjs','src/street.js','src/life-enamel.js'])
    includes(select([file]).node,'stops');
  // The buses: stored days, driving, bodies, signs and the card at a stop.
  for(const file of ['src/bus-driver.js','src/bus-board.css','scripts/bus-plan.mjs','scripts/bus/times.json',
    'public/world/bus-class.gz','tests/bus-near.mjs','src/road-controls.js'])
    includes(select([file]).node,'bus-clock bus-plan bus-late bus-street bus-coach bus-body bus-stops bus-board');
  for(const file of ['src/bus-body.js','src/bus-paint.js'])includes(select([file]).node,'ray-vehicles');
  // The State and Henry block has its own street widths, curbs and routes.
  for(const file of ['src/henry.json','src/henry.js','public/world/henry.gz','src/roadside.js','tests/henry.mjs'])
    includes(select([file]).node,'henry');
  for(const file of ['src/hilldale.js','public/world/hilldale.gz','src/geo.js','src/crossings.js','src/oneway.js','tests/hilldale.mjs'])
    includes(select([file]).node,'hilldale');
  for(const file of ['src/sheboygan-avenue.js','public/world/hilldale.gz','tests/sheboygan-avenue.mjs'])
    includes(select([file]).node,'sheboygan-avenue');
  // Students keep their footing, step aside and hold still for a photo.
  for(const file of ['src/people.js','src/life-walk.js','tests/human-gait.mjs'])
    includes(select([file]).node,'human-gait');
  for(const file of ['src/people.js','src/life-promenade.js','src/climate.js','tests/night-crowd.mjs'])
    includes(select([file]).node,'night-crowd');
  // Friends indoors wear the same clothes as outdoors.
  includes(select(['src/indoor-visitors.js']).node,'friends indoor');
  // The three rooms share one light solver and its compiler flags.
  for(const name of ['rathskeller-bake','redgym-bake','redgym-rays','college-bake','college-upper-bake','college-sight'])
    includes(select(['tests/'+name+'.mjs']).node,'bake-flags');
  const trees=select(['src/foliage.js']);
  includes(trees.browser,'leaf-lighting lod-fade ray-shaders');
  includes(trees.node,'tree-swap');
  assert.ok(!trees.portable&&!trees.world&&!trees.film);
  // One file draws the shadows under people and under street furniture.
  includes(select(['src/life-shadows.js']).node,'roadside visitor-cast');
  // The shading passes are checked on level ground.
  for(const file of ['src/optics.js','src/local-light.js'])
    includes(select([file]).browser,'optics ray-shaders')
});

test('the far shore and skyline run their own check',()=>{
  includes(select(['src/horizon.js']).node,'horizon landmarks')
});

test('bug report source and styles run the bug-report and layout checks',()=>{
  for(const path of ['src/bug-report.js','src/bug-report.css']){
    const plan=select([path]);
    includes(plan.node,'bug-report');
    includes(plan.browser,'madverse vehicle-layout sailing-layout indoor-layout flamingo-layout');
    assert.ok(!plan.world&&!plan.film&&!plan.portable)
  }
  assert.deepEqual(select(['tests/bug-report.mjs']),{...none,node:'bug-report'})
});

test('the flock, map and HUD run the relevant hunt checks',()=>{
  for(const path of ['src/flamingo-model.js','src/flamingo.css','src/atlas.js','tests/flamingo-live.mjs']){
    const plan=select([path]);
    includes(plan.node,'flamingo-hunt flamingo-flock flamingo-map flamingo-trail');
    includes(plan.browser,'flamingo-layout');
    assert.ok(!plan.world&&!plan.film&&!plan.portable)
  }
  includes(select(['src/hud.css']).browser,'flamingo-layout');
  includes(select(['public/art/activities/flock.webp']).browser,'flamingo-layout')
});

test('Bucky Badger mascot files select the bucky and layout checks',()=>{
  for(const path of ['src/bucky.js','src/bucky-model.js','src/bucky-pose.js','src/bucky-ui.js','src/bucky.css',
    'public/art/bucky.gz','public/art/bucky.webp']){
    const plan=select([path]);
    includes(plan.node,'bucky');
    includes(plan.browser,'madverse');
    assert.ok(!plan.world&&!plan.film&&!plan.portable)
  }
  const nativePlan=select(['src/native-bucky.js']);
  includes(nativePlan.node,'bucky native-shadow');
  assert.deepEqual(select(['tests/bucky.mjs']),{...none,node:'bucky'})
});

test('only the map and its directory run the directory check',()=>{
  const runs=file=>select([file]).browser.split(' ').includes('directory-ui');
  for(const file of ['src/atlas.js','src/atlas-directory.js','src/atlas-sites.js','src/atlas.css','tests/atlas.mjs'])
    assert.ok(runs(file),file);
  for(const file of ['src/main.js','src/geo.js','src/interface.js','src/hud.css','src/guide.js','src/directory-doors.js',
    'index.html','package.json','public/world/henry.gz'])assert.ok(!runs(file),file);
  includes(full.browser,'directory-ui')
});

test('profile instrumentation has focused checks',()=>{
  assert.deepEqual(select(['devtool/perf/probe.js']),{...none,node:'perf-probe perf-otel film-pacing film-models'});
  assert.deepEqual(select(['devtool/perf/README.md']),none);
  assert(!select(['src/stream.js']).node.split(' ').includes('perf-probe'));
  includes(full.node,'perf-probe perf-otel film-pacing film-models')
});

test('every file behind the shared save runs the two-tab checks',()=>{
  for(const path of ['src/main.js','src/pocket.js','src/counters.js','src/servings.js','tests/counters-ui.mjs'])
    includes(select([path]).browser,'madverse two-tabs')
});

test('each configured check can run alone; output comes from the allowlist',()=>{
  for(const kind of ['node','browser'])for(const name of full[kind].split(' ')){
    assert.match(name,/^[\w-]+$/);
    assert.deepEqual(select(['tests/'+name+'.mjs']),{...none,[kind]:name})
  }
  assert.deepEqual(select(['tests/unknown\nname.mjs']),full)
});

test('PR diff uses merge parent one, both rename paths and deleted paths, NUL-delimited',()=>{
  const calls=[];
  const paths=['server/go/old.go','docs/new\nname.md','src/oneway.js'];
  const files=changed('pull_request',null,(...args)=>{
    calls.push(args);
    return args[0]==='diff'?paths.join('\0')+'\0':''
  });
  assert.deepEqual(calls,[['rev-parse','--verify','HEAD^2'],['diff','--name-only','--no-renames','-z','HEAD^1','HEAD','--']]);
  assert.deepEqual(files,paths);
  const plan=select(files);
  assert.ok(plan.world);
  includes(plan.node,'roadside roadside-signals life-traffic');
  assert.equal(plan.browser,'')
});

test('push verifies the old tip and falls back to full on missing history',()=>{
  const sha='a'.repeat(40),calls=[];
  assert.deepEqual(changed('push',sha,(...args)=>{calls.push(args);return 'README.md\0'}),['README.md']);
  assert.deepEqual(calls,[['merge-base','--is-ancestor',sha,'HEAD'],['diff','--name-only','--no-renames','-z',sha,'HEAD','--']]);
  for(const bad of [undefined,'','0'.repeat(40),'HEAD~1'])assert.equal(changed('push',bad,()=>''),null);
  const missing=()=>{throw Error('shallow history')};
  assert.equal(changed('push',sha,missing),null);
  assert.equal(changed('pull_request',null,missing),null)
});

test('parallel runners execute each selected check exactly once',()=>{
  assert.deepEqual(testJobs(none),[]);
  for(const plan of [full,select(['src/main.js']),select(['src/geo.js']),select(['src/room-ui.js']),
    select(['server/meeting.js']),select(['tests/portable.mjs']),select(['tests/recumbent.mjs']),
    {...none,browser:full.browser+' future-test'}]){
    const jobs=testJobs(plan);
    assert.ok(jobs.every(j=>j.node||j.browser||j.portable));
    assert.equal(new Set(jobs.map(j=>j.name)).size,jobs.length);
    assert.ok(jobs.every(j=>!j.portable||(!j.node&&!j.browser)));
    assert.equal(jobs.filter(j=>j.portable).length,Number(plan.portable));
    for(const kind of ['node','browser']){
      const names=s=>s.split(' ').filter(Boolean);
      assert.deepEqual(jobs.flatMap(j=>names(j[kind])).sort(),names(plan[kind]).sort())
    }
  }
  const jobs=testJobs(full);
  const ride=name=>jobs.find(job=>job.browser.split(' ').includes(name));
  assert.notEqual(ride('vehicle-layout'),ride('recumbent'));
  assert.notEqual(ride('recumbent'),ride('madverse'));
  assert.equal(jobs.filter(j=>j.node).length,1);
  assert.equal(testJobs(select(['tests/recumbent.mjs'])).length,1);
  assert.equal(testJobs(select(['tests/portable.mjs'])).length,1)
});

test('vehicle and climate changes retain simulation and layout coverage',()=>{
  const mixed=select(['src/vehicle-radio.js','src/climate.js','src/ride.js']);
  includes(mixed.node,'climate ride');
  includes(mixed.browser,'vehicle-layout ray-shaders');
  assert.ok(!mixed.portable)
});

test('ordinary client edits do not schedule a standalone release',()=>{
  const files=['src/main.js','src/runtime.js','index.html','public/art/background.webp','src/activities.js'];
  for(const path of files)assert.equal(select([path]).portable,false,path);
  assert.equal(select([...files,'scripts/package.mjs']).portable,true);
  assert.equal(testJobs(select(files)).length,4)
});

test('new regression checks follow the relevant changed paths and run once',()=>{
  for(const path of ['src/geo.js','src/street-house.js','src/street-kit.js'])
    includes(select([path]).node,'house-entries street-finishes');
  for(const path of ['src/geo.js','src/roadside.js','src/ground.js'])
    includes(select([path]).node,'babcock-turning roadside');
  for(const path of ['src/geo.js','src/lawn-ground.js','src/ground.js','src/roadside.js'])
    includes(select([path]).browser,'crossing-mask');
  for(const [kind,list] of Object.entries({node:['house-entries','street-finishes','babcock-turning','stadium','slope-windows','west-shore','quay-west'],browser:['crossing-mask','renderer-parity']})){
    for(const name of list){
      assert.deepEqual(select(['tests/'+name+'.mjs']),{...none,[kind]:name});
      const count=testJobs(full).flatMap(j=>j[kind].split(' ')).filter(t=>t===name).length;
      assert.equal(count,1)
    }
  }
});

test('renderer parity runs for native, lighting, optics, sky, water, foliage and indoor edits',()=>{
  for(const path of [
    'src/native-renderer.js','src/native-surface.js','src/native-sky.js','src/native-water.js',
    'src/native-indoor.js','src/light.js','src/optics.js','src/weather.js','src/lake.js',
    'src/foliage.js','src/rathskeller.js','src/college-visit.js','src/redgym.js','src/bookstore.js','src/indoor-sites.js'
  ]){
    includes(select([path]).browser,'renderer-parity')
  }
  assert.deepEqual(select(['tests/renderer-parity.mjs']),{...none,browser:'renderer-parity'})
});

test('both garden ponds run terrain checks and renderer parity',()=>{
  for(const path of ['src/botany-pool.js','src/pond-site.js','src/native-pond.js']){
    const plan=select([path]);
    includes(plan.node,'botany-garden');
    includes(plan.node,'garden-pond');
    includes(plan.browser,'renderer-parity')
  }
});

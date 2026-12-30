// Runs on the checkout itself with no npm installation or browser.
import assert from 'node:assert/strict';
import test from 'node:test';
import {changed,select} from '../scripts/ci.mjs';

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
  includes(full.browser,'vehicle-layout kayak recumbent indoor-layout leaf-lighting')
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
    assert.deepEqual({...plan,node:''},none)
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
  const plan=select(['src/travel-speeds.js','src/world-chat.js','src/hud.css','tests/jump.mjs']);
  includes(plan.node,'jump guide riding-speeds player-profile');
  includes(plan.browser,'launch-pad-dom vehicle-layout recumbent kayak chat-bubbles');
  for(const list of [plan.node,plan.browser])assert.equal(new Set(list.split(' ')).size,list.split(' ').length);
  assert.ok(!plan.film&&!plan.world&&!plan.portable);
  for(const file of ['src/main.js','src/runtime.js','index.html','vite.config.js','package-lock.json'])
    assert.ok(select([file]).portable,file);
  // A paddled route depends on the lake chart, the guide, the map and the boat.
  for(const file of ['src/water-access.js','src/water-route.js','src/guide.js','src/atlas.js','src/player.js','src/sailing-traffic.js','src/lake.js'])
    includes(select([file]).node,'kayak-guide');
  for(const file of ['src/kayak.js','src/mesh.js','src/character-limbs.js'])includes(select([file]).node,'paddler');
  // The list, placement and shader of the stop signs share one check.
  for(const file of ['src/stops.js','scripts/stops.mjs','src/street.js','src/life-enamel.js'])
    includes(select([file]).node,'stops');
  // The State and Henry block has its own street widths, curbs and routes.
  for(const file of ['src/henry.json','src/henry.js','public/world/henry.gz','src/roadside.js','tests/henry.mjs'])
    includes(select([file]).node,'henry');
  // Students keep their footing, step aside and hold still for a photo.
  for(const file of ['src/people.js','src/life-walk.js','tests/human-gait.mjs'])
    includes(select([file]).node,'human-gait');
  // Friends indoors wear the same clothes as outdoors.
  includes(select(['src/indoor-visitors.js']).node,'friends indoor');
  // The three rooms share one light solver and its compiler flags.
  for(const name of ['rathskeller-bake','redgym-bake','redgym-rays','college-bake','college-sight'])
    includes(select(['tests/'+name+'.mjs']).node,'bake-flags');
  const trees=select(['src/foliage.js']);
  includes(trees.browser,'leaf-lighting ray-shaders');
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

test('startup data and waterfront changes stay on the client',()=>{
  const stream=select(['tests/streaming.mjs']);
  includes(stream.node,'atlas-pixels asset-recovery');
  includes(stream.browser,'release-recovery facade-fallback leaf-lighting');
  assert.ok(!stream.world&&!stream.film&&!stream.portable);
  for(const file of ['src/atlas-pixels.js','scripts/startup-assets.mjs','src/height-pack.js']){
    const plan=select([file]);
    includes(plan.node,'height-pack atlas-pixels asset-recovery');
    includes(plan.browser,'release-recovery');
    assert.ok(plan.portable&&!plan.world&&!plan.film)
  }
  for(const file of ['src/marina-grade.js','src/marina.js','src/quay.js','src/ground.js','src/lake.js','src/terrace-seats.js']){
    const plan=select([file]);
    includes(plan.node,'marina terrain-stream lake-audit terrace-cache');
    assert.ok(!plan.world&&!plan.film)
  }
});

test('grass contact follows the lawn and shoreline without widening unrelated checks',()=>{
  for(const file of ['lawn-ground','meadow','fescue','landscape']){
    const plan=select(['src/'+file+'.js']);
    includes(plan.node,'lawn-ground tree-view street-canopy');
    includes(plan.browser,'leaf-lighting ray-shaders')
  }
  for(const file of ['marina-grade','marina-ground','ground']){
    const plan=select(['src/'+file+'.js']);
    includes(plan.node,'lawn-ground marina terrain-stream');
    assert.ok(!plan.world&&!plan.film&&!plan.portable)
  }
  for(const file of ['src/geo.js','src/waterfront.js','public/world/height.gz'])
    includes(select([file]).node,'lawn-ground');
  for(const file of ['src/foliage.js','src/quay.js','src/stream.js','src/lake.js'])
    assert.ok(!select([file]).node.split(' ').includes('lawn-ground'),file);
  assert.deepEqual(select(['tests/lawn-ground.mjs']),{...none,node:'lawn-ground'})
});

test('ray field rebuilds, motion and lighting share the worker history check',()=>{
  for(const file of ['world','light','people','worker']){
    const plan=select(['src/ray-'+file+'.js']);
    includes(plan.browser,'ray-cover optics ray-shaders');
    includes(plan.node,'ray-budget')
  }
  const files=['src/ray-world.js','src/ray-light.js','tests/ray-cover.mjs'];
  assert.equal(select(files).browser.split(' ').filter(name=>name==='ray-cover').length,1);
  assert.ok(!select(['src/optics.js']).browser.split(' ').includes('ray-cover'))
});

test('the flock, map and HUD run the relevant hunt checks',()=>{
  for(const path of ['src/flamingo-model.js','src/flamingo.css','src/atlas.js','tests/flamingo-live.mjs']){
    const plan=select([path]);
    includes(plan.node,'flamingo-hunt flamingo-flock flamingo-map flamingo-trail');
    includes(plan.browser,'flamingo-layout');
    assert.ok(!plan.world&&!plan.film&&!plan.portable)
  }
  includes(select(['src/hud.css']).browser,'flamingo-layout');
  assert.ok(select(['public/art/activities/flock.webp']).portable)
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
  assert.deepEqual(select(['devtool/perf/probe.js']),{...none,node:'perf-probe',browser:'perf-hud'});
  assert.deepEqual(select(['devtool/perf/README.md']),none);
  assert(!select(['src/stream.js']).browser.split(' ').includes('perf-hud'));
  includes(full.browser,'perf-hud')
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

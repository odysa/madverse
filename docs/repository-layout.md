# Repository layout

**Proposal for review** · Based on [main at 6e8e6ba](https://github.com/odysa/madverse/tree/6e8e6baf977a812df8fef16ecad3c3f3e89c7e47). The checkout still uses `src/`, `public/`, `art-source/` and `devtool/`. This guide describes the target layout. Keep using the [current build commands](../README.md#run-the-source) until each move lands.

Open the [interactive guide](repository-layout.html) in a browser to search the tree, compare engine and game responsibilities, or trace seven examples in **Move map**. On GitHub, choose **Download raw file** on the HTML page, then open the saved file. It works offline without a build.

Start with **who owns the behavior**, then **where it runs**, then **what it does**. A shadow filter belongs to the engine. The shape of the shadow cast by the Engineering Centers Building belongs to Madison. The view that shows the shadow cascades belongs to the development build.

[Roots](#repository-roots) · [Engine](#engine-runtime) · [Rendering](#rendering) · [Madison](#madison-runtime) · [Places and activities](#places-and-activities) · [Assets](#assets-and-configuration) · [Editor and Lab](#editor-and-development-tools) · [Server](#server-and-shared-code) · [Build](#build-and-delivery) · [Tests](#tests-and-documentation) · [Migration](#moving-existing-files)

## Repository roots

| Path | Owner and purpose |
| --- | --- |
| `engine/` | Code and tools that can run against a small fixture without any Madison files. |
| `projects/madison/` | The game, its web entry, content, settings, services and tests. Each additional game would be a sibling. Madison is the only project today. |
| `build/` | Versioned rules for transforming, bundling and deploying the game. |
| `scripts/` | Commands that run builds, select tests and check the repository. |
| `docs/` | Architecture, contributor guides, evidence and published media. |
| `.github/` | Workflows and issue and pull request templates. |
| `dist*/` | Disposable outputs. Keep them out of Git. |

Keep `package.json`, the lockfile, contribution guides, environment examples and required tool entry points at the root. Keep one install and one set of npm commands. The game starts at `projects/madison/index.html` and composes its services in `code/runtime/bootstrap/`. No additional `app/` layer is needed.

### How to read the paths

Each table gives a parent directory. In the **Children** column, comma-separated names are siblings under the row's path. For example, `scene/` and `spatial` under `engine/code/runtime/` mean `engine/code/runtime/scene/spatial/`. Add a directory only when it has an owner and files. A single implementation can stay a file until related work needs its own folder. **Future** marks planned capabilities. No empty scaffolding is required.

## Engine runtime

Under `engine/code/runtime/`, organize by capability. Use the same boundary whether the implementation is JS, TS or Rust.

| Path | Children | Responsibility |
| --- | --- | --- |
| `core/` | `math`, `time`, `memory`, `jobs` | Scalar and vector math, deterministic random streams, clocks, reusable buffers and job scheduling. |
| `platform/` | `browser`, `input`, `storage`, `workers` | Canvas lifetime, visibility and focus, raw input, persistence primitives and Worker startup. |
| `assets/` | `loaders`, `codecs`, `cache` | Fetch, decompress, decode and evict resources. The project supplies asset IDs and a resolver for hosted or offline URLs. |
| `scene/` | `transforms`, `spatial`, `visibility`, `lod` | Transforms, spatial queries, culling and transitions between detail levels. |
| `geometry/` | `mesh`, `batching`, `collision` | Vertex and index construction, static batching and shape queries. Keep campus-specific builders in the project. |
| `streaming/` | `scheduler`, `residency`, `transfer` | Request priorities, memory budgets, cancellation, staged uploads and handoff between workers and the main thread. |
| `animation/` | `poses`, `sampling`, `blending` | Reusable pose operations. Madison chooses which gesture to play. |
| `audio/` | `context`, `mixer`, `spatial` | Audio device lifetime, channels and attenuation. Madison decides when a bus or radio is audible. |
| `render/` | `common`, `webgpu`, `webgl2` | Frame contracts, backend-specific resource management and drawing. See below. |
| `wasm/` | `loader`, `memory`, `bindings` | Generic Wasm instantiation, memory views and data exchange. Keep domain algorithms with their owning capability. |

**Where a frame crosses the boundary.** Madison selects the active district and weather. The engine schedules work and returns visibility results. Madison supplies the meshes, lights and material choices for its content. The selected backend draws them. A renderer should be usable with a test mesh and a light, without importing a room code, a snack model or a campus clock.

### Rendering

Under `engine/code/runtime/render/`, keep the two backend implementations independent. `common/` carries data and algorithms both can use without a graphics context. A backend can implement several passes in one pipeline. Folder names do not require additional GPU passes.

| Path | Children | Responsibility |
| --- | --- | --- |
| `common/` | `frame`, `resources`, `materials`, `lighting`, `shadows`, `temporal`, `rays` | Frame inputs, resource descriptors, material parameters, light bounds, cascade splits, history rules and CPU ray structures. |
| `webgpu/` | `device`, `resources`, `pipelines`, `passes`, `shaders` | Device and queue, buffers and textures, bind groups, pipeline variants, command encoding and WGSL. |
| `webgl2/` | `context`, `resources`, `programs`, `passes`, `shaders` | WebGL2 context and Three.js integration, render targets, uniforms, programs, drawing and GLSL. |
| `webgpu/passes/` | `shadows`, `opaque`, `lighting`, `sky`, `water`, `transparency`, `reflections`, `temporal`, `post` | Group code by the effect it implements. Use the same names under `webgl2/passes/` where that backend implements the effect. |
| `webgpu/shaders/` | `includes` and effect folders matching `passes/` | Reusable WGSL functions and pass-specific source. Follow the same pattern for GLSL. Keep a short shader beside its only caller. |

A universal surface lighting function fits here. A shader that depends on a particular window atlas, campus material number or building plan belongs to the project. Keep backend-specific project shaders under that feature or the project's render adapters.

## Madison runtime

Under `projects/madison/code/runtime/`, let the feature that changes own the files that change with it.

| Path | Children | Responsibility |
| --- | --- | --- |
| `bootstrap/` | `startup`, `session`, `settings` | Load the game, apply saved preferences, select a backend, wire services and coordinate the frame loop. |
| `world/` | `levels`, `environment`, `streaming`, `navigation` | Places, weather rules, campus load priorities and the routes that connect locations. |
| `world/environment/` | `clock`, `seasons`, `weather`, `vegetation`, `water` | Madison time and forecasts, seasonal cover, tree species and lake behavior. |
| `world/streaming/` | `districts`, `terrain`, `vegetation` | Construct district payloads, choose prefetch areas and supply placement data to the engine. |
| `world/navigation/` | `roads`, `paths`, `destinations` | Street graph, sidewalks, entrances and travel targets. |
| `gameplay/` | `player`, `activities`, `actors`, `vehicles`, `interactions` | Player rules, minigames, visitors, transport and interactions such as buying food. |
| `gameplay/player/` | `movement`, `camera`, `controls`, `progress` | Map input to actions, handle locomotion and viewpoints, and track game progress. |
| `gameplay/actors/` | `avatars`, `visitors`, `gestures`, `wildlife` | Character appearance, behavior, actions and animation choices. |
| `gameplay/vehicles/` | `bikes`, `motorcycles`, `buses`, `traffic`, `boats` | Each vehicle owns motion rules, models, sounds, controls and dedicated UI. |
| `gameplay/interactions/` | `food`, `shops`, `collectibles` | Interaction rules and their game state. Placement belongs to the level. |
| `network/` | `campus`, `rooms`, `voice`, `replication` | Public Campus connections, Friend Rooms, real-time voice and application of remote state. |
| `ui/` | `shell`, `hud`, `map`, `menus`, `components`, `styles` | Shared screens, map and design elements. Keep one-feature widgets and CSS beside their feature. |
| `render/` | `adapters`, `materials`, `effects` | Convert game state to draw data, map atlas slots and supply project effects used by several features. |
| `render/adapters/` | `architecture`, `actors`, `vehicles`, `environment` | Collect draw data by domain. Add `webgpu/` or `webgl2/` inside an adapter only for backend-specific work. |
| `audio/` | `ambience`, `radio`, `cues` | Environmental sound, radio policy and shared playback cues. Voice transport belongs to `network/voice/`. |

### Places and activities

Use one folder per place and one per activity. The examples show the repeatable pattern.

| Under `projects/madison/code/runtime/` | Children | Example |
| --- | --- | --- |
| `world/levels/campus/` | `districts`, `landmarks`, `interiors` | Assemble places in a stable order. Adjacent areas can load independently. |
| `world/levels/campus/districts/hilldale/` | `site`, `buildings`, `streets`, `props` | Grade, footprint, collision, mall geometry, street connections and local objects. |
| `world/levels/campus/interiors/nick/` | `plan`, `fixtures`, `lighting`, `entrances` | Nicholas Recreation Center floors, equipment, light bindings and doors. |
| `gameplay/activities/` | `registry`, `badminton`, `bowling`, `pool`, `bags`, `field-goal` | Small synchronous descriptors map venues to lazy imports. A visit to one venue must not load all the games. |
| `gameplay/activities/badminton/` | `session`, `simulation`, `input`, `view`, `ui`, `audio` | Session lifetime, shuttle flight, opponent and score, controls, court and player drawing, score display and sounds. |

**Example review.** Moving a doorway changes the Nicholas plan, collision and entrance data. Changing a serve changes the badminton simulation. Replacing the score display changes badminton UI. None of these should require a new branch in the global frame loop.

## Assets and configuration

Under `projects/madison/`, organize editable files by place or reuse. Keep published resource keys stable. Directory boundaries describe who edits the content. The streaming system decides how much to fetch.

| Path | Children | Contents |
| --- | --- | --- |
| `assets/levels/campus/` | `districts`, `landmarks`, `interiors` | Level manifest, provenance and authoring data. Match the place IDs used in `code/runtime/world/levels/`. |
| `assets/levels/campus/districts/hilldale/` | `survey`, `terrain`, `footprints`, `placements` | Local source measurements, ground edits, building outlines and placed object references. |
| `assets/levels/campus/interiors/nick/` | `plans`, `fixtures`, `lights` | Authored room data and bake inputs. Keep executable builders in code. |
| `assets/shared/` | `characters`, `vehicles`, `vegetation`, `architecture`, `materials`, `audio`, `ui` | Source art used at multiple sites. Place trees by ID without copying the tree model into each district. |
| `assets/public/` | `world`, `inside`, `art`, `lighting`, `sound` | The current `public/` tree, including credits and the site icon. Map its contents to the same published paths. |
| `config/` | `startup`, `quality`, `controls`, `environment`, `services` | Defaults for levels, graphics, input, time, weather and public service addresses. Keep local saves and credentials outside the tree. |

For example, a Hilldale bake still publishes `world/hilldale.gz`. A Nicholas light bake still publishes `inside/nick.bin`. Local paths, hosted URLs and keys in the offline file map are distinct. Never publish survey sources by copying the entire `assets/` directory. Retain checked-in outputs until a reproducible build replaces them.

Reusable engine content can live under `engine/assets/` (for example `defaults/` and `lookup-tables/`) when it has no campus dependency. Store tiny test scenes in `engine/tests/fixtures/`. Keep device capability detection in engine code and the player's quality choices in Madison.

## Editor and development tools

**Editor** creates or validates content. **Dev** inspects a running game. **Tools** are command-line entry points for automation. A headless bake and an interactive editor should call the same implementation. An interactive scene editor and MCP integration are future work.

| Parent | Children | Responsibilities |
| --- | --- | --- |
| `engine/code/editor/` | `import`, `bake`, `validation`, `preview`, `commands` | Reusable conversion, baking algorithms, schema checks and preview support. Future editing commands own undo and redo. |
| `engine/code/editor/bake/` | `textures`, `meshes`, `lighting`, `spatial` | Texture packing, mesh simplification, lighting and static acceleration data. Move only work that can be reproduced offline. |
| `projects/madison/code/editor/` | `import`, `levels`, `bake`, `validation`, `mcp` | Survey import, campus editing, game-specific recipes and checks. A future MCP adapter calls the same validated commands as the editor. |
| `projects/madison/code/editor/bake/` | `terrain`, `venues`, `vegetation`, `characters`, `transit` | Hilldale terrain, indoor lighting, vegetation placement, visitor packs and bus schedules. |
| `engine/code/dev/` | `console`, `views`, `profiling`, `capture` | Command registration, render channel inspection, CPU and GPU measurements and captures. |
| `projects/madison/code/dev/` | `lab`, `commands`, `survey`, `benchmarks` | Campus-specific Lab panel, time and weather overrides, saved viewpoints, camera routes and repeatable scenarios. |
| `engine/tools/` | `convert`, `bake`, `inspect` | Thin wrappers for reusable offline operations. |
| `projects/madison/tools/` | `survey`, `bake`, `verify` | Select project inputs and destinations, invoke the matching recipe, check output. |

**Nicholas lighting example.** Today [venue-bake.mjs](../scripts/venue-bake.mjs) assembles the room and writes lighting indexed by vertex. Keep the plan and the geometry order identical on both sides of a bake. After changing the room, regenerate the file and run [the indoor check](../tests/nick-inside.mjs). A future editor could preview the same result. Player movement, dynamic shadows and view-dependent LOD remain runtime work.

**Lighting Lab** is the existing developer build of the game. It lets a developer freeze a frame, visit a named camera and inspect albedo, shadows or post-processing. The [Lab guide](../devtool/lab/README.md) describes its commands. Put build-time instrumentation in `build/`, reusable diagnostics in engine `dev/` and campus commands in Madison `dev/`. A release must exclude the tooling even if nobody opens the panel.

## Server and shared code

Keep the two services independently deployable. A client can consume a protocol without importing a server implementation.

| Path | Children | Responsibility |
| --- | --- | --- |
| `projects/madison/code/server/rooms/` | `handlers`, `persistence`, `local` | Friend Room signaling, room records and the local server adapter. |
| `projects/madison/code/server/world/` | `cmd/load` and the existing Go package | Public Campus process, roster, movement, chat and voice. Keep the Go module, Docker configuration and Go tests together. |
| `projects/madison/code/server/migrations/` | Ordered SQL files | Current `drizzle/` migration history. Preserve ordering and deployment paths. |
| `projects/madison/code/shared/net/` | `rooms`, `campus`, `vehicles`, `presence`, `profiles` | Wire constants, validators, encoding and compatibility rules. Keep WebRTC sessions and UI on the client. |
| `projects/madison/code/shared/scene/` | `ids`, `formats` | Stable place identifiers and schemas consumed by both editor and runtime. |
| `engine/code/shared/` | `formats`, `contracts` | Engine-owned versioned asset layouts and host interfaces used across execution environments. |

Share protocol fixtures with Go tests. Do not create a dependency on JS from Go. Before moving `room-wire.js` or any service, coordinate the change under the [contribution rules](../CONTRIBUTING.md). Keep the initial handshake, fallback payloads and existing endpoints working.

## Build and delivery

| Path | Children | Responsibility |
| --- | --- | --- |
| `build/vite/` | `entries`, `plugins`, `modes` | Web entry points, Worker handling, feature constants and build selection. Keep small root config files when required by the tools. |
| `build/vite/plugins/` | `assets`, `shaders`, `lab`, `perf` | Asset transforms, shader compaction and opt-in instrumentation. |
| `build/wasm/` | `walk`, `terrain`, `atlas`, `ray` | Compiler settings and embedding recipes for the four production modules. |
| `build/package/` | `standalone`, `source`, `pages`, `rooms` | Offline HTML, source manifest, Pages asset history and room-host packaging. |
| `scripts/ci/` | `selection`, `jobs` | Select affected tests and split them into jobs. Keep unknown paths on full verification. |
| `scripts/checks/` | `imports`, `contracts`, `artifacts` | Check dependency boundaries, typed contracts, lazy loading and the contents of emitted bundles. |
| `scripts/release/` | `build`, `verify`, `deploy` | Call recipes, verify outputs and orchestrate release targets. Keep credentials out of source. |
| `.github/` | `workflows`, `ISSUE_TEMPLATE` and the PR template | Invoke the same commands contributors can run locally. |

The [current Vite configuration](../vite.config.js) has separate Pages and Lab behavior. Keep delivery format and developer capabilities independent. Use explicit build entries or compile-time flags to omit editor and developer modules. A URL switch should never expose them in a release. Verify emitted JS, Worker chunks, copied files and the offline bundle. The source ZIP intentionally includes development sources.

### Rust and Wasm

Today the compiler starts in `devtool/wasm/`. Trace the compiler inputs to identify production files. Preserve each module's imports, JS fallback and generated output during a path-only change.

| Rust entry | Generated file today | Use |
| --- | --- | --- |
| `client.rs` | `src/walk-binary.js` | Shared client kernels including walking, vegetation and drawing |
| `district.rs` | `src/terrain-binary.js` | District and terrain Worker |
| `atlas.rs` | `src/atlas-binary.js` | Texture sheet conversion |
| `bvh.rs` | `src/ray-binary.js` | Ray acceleration structure |

Keep an inseparable, game-specific kernel group under `projects/madison/code/runtime/kernels/` until it can be split. Within a kernel group, use `src/` for Rust, `bindings/` for the JS adapter and `generated/` for embedded output. A standalone generic implementation can move to its owning engine capability. Keep traces and replay data with tests. Changing the language or replacing a graphics backend is a separate decision.

## Tests and documentation

| Path | Children | Coverage |
| --- | --- | --- |
| `engine/tests/` | `unit`, `render`, `workers`, `wasm`, `fixtures` | Deterministic kernels, backend contracts, Worker transfers and a minimal scene with no Madison imports. |
| `projects/madison/tests/` | `world`, `gameplay`, `network`, `ui`, `visual`, `e2e`, `performance`, `fixtures` | Campus geometry, activity rules, protocols, browser flows, camera comparisons and repeatable workloads. |
| `projects/madison/tests/world/` | `districts`, `landmarks`, `interiors` | Match the place ID in code and assets. Keep the test and its camera notes together. |
| `projects/madison/tests/performance/` | `routes`, `replays`, `baselines` | Controlled inputs, repeatable runs and reviewed reference data. Local recordings stay untracked. |
| `build/tests/` | `ci`, `bundles`, `portable`, `pages` | Path routing, release exclusions, offline packaging and cross-release chunk loading. |
| `docs/` | `architecture`, `guides`, `rendering`, `benchmarks` | Shared design decisions, how-to guides, rendering references and measured results. Retain existing document URLs, `screenshots/` and `watch/`. |

For a new feature, mirror its owner and feature name in the appropriate test suite. Put platform-native tests such as Go's `*_test.go` beside the code when the toolchain expects it.

## Moving existing files

**Keep mixed modules with the game until the dependency is removed.** A path-only commit can preserve today's imports. A later refactor can extract a self-contained unit and move its callers. This keeps reviewers from having to find behavior changes inside renames.

| Current example | First owner | Boundary to extract later |
| --- | --- | --- |
| `src/main.js` and `src/runtime.js` | Madison `runtime/bootstrap/` | Browser lifecycle and scheduling can move to the engine. The game selects the initial scene and services. |
| `src/geo.js` | Madison `runtime/world/` | Extract pure math and spatial queries. Keep the campus constructor, coordinates and local grades together. |
| `src/stream.js` | Madison `runtime/world/streaming/` | Separate queue and residency logic from Hilldale, shop windows, plants and building assembly. |
| `src/native-renderer.js` | Madison `runtime/render/` | Extract device and draw execution once the renderer no longer imports room codes, snacks or Bucky. |
| `src/atlas.js` and `src/atlas-kernel.js` | Madison `runtime/ui/map/` and the texture kernel group, respectively | One draws a campus map. The other converts texture data. A shared prefix does not imply a shared owner. |
| `src/world.js` and `src/friend-room.js` | Madison `runtime/network/campus/` and `runtime/network/rooms/` | Move only pure protocol data and validation to `shared/net/`. |
| `src/badminton-*.js` and `src/badminton.css` | Madison `runtime/gameplay/activities/badminton/` | Keep the feature together. Its registration stays lazy and the venue keeps its own entrances. |

### Checks for each move

1. Check open work under the [contribution guide](../CONTRIBUTING.md). Record baseline failures separately. Move one coherent group at a time.
2. Teach [CI selection](../scripts/ci.mjs) and [import checks](../scripts/check-imports.mjs) both path layouts first. Compare selected tests. Prove a deliberate static import of a lazy activity still fails. Check direct paths in the [typed contract list](../tsconfig.contracts.json), tests and build plugins.
3. Preserve file names where possible. Change paths, entry points and manifests together. Check the [source archive](../scripts/package.mjs), dynamic imports and Worker URLs. Compare hosted asset URLs with offline file keys.
4. Run `npm run check:imports`, `npm run check:contracts`, `npm run build` and the affected tests. Follow the [Pages checks](pages-build.md) for loading changes. Check the relevant development targets and play through the affected route.
5. Review dependency direction before calling anything engine code. A small engine test must work with Madison absent. A release build must work with the editor and developer entries excluded.

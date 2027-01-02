# Changelog

All notable changes to Madverse are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Add new entries under **[Unreleased]** as part of your pull request.

## [Unreleased]

### Performance
- Compress campus downloads without changing decoded data and avoid re-uploading unchanged WebGPU ground leaves and lighting data when looking around campus (#548).
- Public Campus sends smaller movement updates when both sides support them. Distant players update less often, while nearby players and fast vehicles keep frequent updates (#444).
- Frame-budgeted incremental WebGL shader warmup (`src/shader-warmup.js`): compile 1–2 probes per slice with adaptive backoff, pause during active movement/turning, and yield between probe-building stages to eliminate main-thread CPU spikes.
- Outdoor starts can show the campus while player models and unused vehicles finish loading. Indoor visits, badminton and photo exports wait for the models they need (#504).
- Load five games near their venues or on launch, keeping them out of the initial Pages download (#339).
- On GitHub Pages, load interiors and motorcycle models when needed and keep recent versions available for open tabs (#339).
- Move campus geometry, street lookups, vegetation, lighting and WebGPU mesh preparation into browser-side Rust/WebAssembly with a JavaScript fallback (#438, #439).
- Publish [browser timing data and frame comparisons](devtool/wasm/measurements/README.md) for the Rust changes, with tools to replay startup and investigate slow updates (#438, #439).
- On desktop WebGL 2, Auto, Balanced and Performance can show smaller surface maps while full detail loads. High starts at full detail, and photo exports wait for the full maps (#506).
- Pack the same Lake Mendota depth readings into a smaller download for the browser and offline game (#339, #494).

### Added
- **Sheboygan Avenue:** The district west of campus continues 1.15 km past Segoe Road to North Whitney Way, with streets, ground, trees and building heights from the map and the 2017 lidar survey. 25 apartment buildings, offices, towers and ramps there follow street photographs: whitewashed brick gables, white porticos, mansards and the State Office Building. Shared rooms still end at the campus limit.
- **Hilldale on the map:** A pin marks the mall, and waits at the edge of the map while you look at campus. Search for Hilldale or one of its larger shops to set a route or travel there. In a shared room the card says to leave the room first.
- **Hilldale shop fronts:** See into the Apple Store from the green, look at the window displays of lululemon on the corner, and find Sur La Table, Macy's glass hall and the stone piers of The Plaza as in photographs. The lululemon front is an estimate.
- **Frozen Lake Mendota, Lady Liberty on ice & Winter Carnival:** In Winter, Lake Mendota freezes into a walkable and drivable snow-drifted blue ice sheet with pressure cracks, aurora reflections, and matching indoor window views on both WebGL 2 and WebGPU. Walk, bike, ride or drive out from Memorial Union Terrace to visit UW-Madison’s iconic Lady Liberty rising from the ice (with her torch warmly lit at dusk and night) alongside Winter Carnival kites, warming fire pits, canopy booths, bunting banners, and a cleared pond-hockey rink. Seasonal summer piers, boats, open-water fishing, swimming mallards, and lapping wave audio automatically clear for winter, and the redundant Settings → Summer piers toggle has been removed (#581).
- Automatically upload bug-report screenshots when clicking **Open GitHub Issue** (opt-out checkbox in the Report a bug dialog) so the image embeds directly in the pre-filled GitHub issue without manual copy/paste, falling back to clipboard copy or PNG download when offline, unchecked, or talking to an older server.
- Record campus footage with a 30 FPS Film preset, up to 4K, in Settings → Graphics (#570).
- See small groups of mallards and loose flocks of gulls along Lake Mendota (#575).
- Order at A8 China and Bassett Street Brunch Club, or try 四拼饭 at Hong Kong Station and the Caniac Combo at Raising Cane’s. Find The Towers on State and the Lark at Kohl entrance on the map (#543).
- Press 9 or tap Phone to open Canvas, enroll in WISC 101 and take a campus memories quiz. Your progress stays on this browser (#427).
- **University Avenue west to Hilldale:** Walk or bike past Shorewood and Midvale to the Hilldale mall, with its shops on Price Place and The Plaza, Target, both parking ramps and the hotel. The mall's south end and Target follow street photographs. Most other shop fronts are estimates. Motorcycles and shared rooms still stop at the old western edge (#560).
- Meet Bucky on the Memorial Union Terrace landing below the lake-facing doors, or visit him on Bascom Hill as before (#521).
- **Parked / unmanned vehicle radio PA playback:** Exiting a vehicle while Vehicle Radio PA is active now keeps music playing and broadcasting spatially from the parked vehicle's position — **Hot Dog Mobile (50 m)** on both Friend Rooms and Public Campus servers advertising `parkedRadio` (keeping its default jingle muted while stopping on takeover, idle return, or 5-minute expiry), and **cars & motorcycles (5 m)** in Friend Rooms (anchored to the parked vehicle center and stopping if a shared car is released; Public Campus cars/motorcycles and older `#514` servers return to private on exit). Local audio attenuates and pans by distance as the owner walks away, with a persistent PA button to control or stop playback on foot.
- Follow the planted paths through the Botany Garden, cross the pond on a wooden footbridge and step into the gazebo beside it (#532).
- Look into the Chazen lobby from East Campus Mall to see three original Lake Mendota studies (#547).
- See teammates on the campus map and compass even when far apart or muted (#555).
- **Vehicle radio** (#514) — Players can opt in to share audio within 5 m of a car or motorcycle and 50 m of the Hot Dog Mobile. Playback stays private on older Public Campus servers.
- Walk or bike along State Street to the Wisconsin State Capitol, follow the paths around the square and find the building on the map, with bespoke 200- and 100-block storefronts (Orpheum Theater marquee, Goodman's Jewelers clock and vertical neon, Comedy Club on State, Wisconsin Cheese Mart, Clary's Gourmet Popcorn, Teddywedgers, and the Commercial Bank Building / Ian's Pizza on State) and illuminated vertical blade signs along the 300–100 blocks (#563, #591).
- Spot Subway and the small QQ Express entrance at 1401 University Avenue from the bike lane (#519).
- **Winter night Aurora Borealis & Lake Mendota reflection:** Added animated 10-slice multi-hue northern-sky aurora curtains (neon pink-magenta lower fringe, emerald/aquamarine/ice-blue mid curtains, and violet/crimson upper plumes with fine vertical magnetic striations) and matching wave-rippled Lake Mendota reflections on both WebGL 2 and WebGPU when winter night conditions are active (currently available in dev/lab preview via `?season=winter&light=night` while production season controls remain paused under #418).
- **Inside the Nicholas Recreation Center (#459):** Walk in through either pair of doors on West Dayton Street and explore all five levels on foot or by elevator: the pool and its stands, fitness floors, eight courts, the turf and sprint ramp, studios, racquetball and the running track. Racks, machines, bikes and bleachers stand where photos and plans put them, people lift, ride, run, swim and play, and 243 seats are free. At the doors, **Enter** goes in and **L** starts badminton. Links like `?inside=nick&start=track` open a room directly.
- **University Avenue corridor realism pass:** Upgraded 20 buildings from Charter/Park St and University Square through Lake St, Frances St, Gilman St, and Bassett/Gorham with authentic stepped architecture, Prairie-style Fluno Center detailing, recessed mullioned storefronts with warm evening interior glow, unobstructed signage, and recognizable UW–Madison student venues (University Square / Fresh Madison Market, Varsity, Kung Fu Tea, Liquid, Estación Inka, Sushi Express, A8 China, Hair Forum, Wando's Bar & Grill, Vintage Spirits & Grill, The Eleanor / Poke It Up & Bill's Key Shop, Gilman Plaza, Cheba Hut, The James podium, The Crossing, and St. Francis House) on both WebGPU and WebGL 2.
- **Picnic Point Fire Circle #6 — Ebling Circle (#89):** Walk from the Picnic Point pin up the lake steps to sit along the curved stacked-limestone seating wall around the unlit stone fire pit, with two accessible openings, the hillside stone retaining wall, direct `?start=picnic&sit=1` seating, bag drinks, and photo mode on both WebGPU and WebGL 2.
- **Regent Street restaurants & shops (#123):** Added recognizable storefronts, awnings, patio seating, and warm night lighting along the Regent Street corridor (Jordan's Big 10 Pub, Wingstop, Budget Bicycle Center, Indie Coffee, The Red Zone & The Annex, Capital Lock, 1202 & 1325 Regent, and Mickies Dairy Bar) plus red-and-gold lanterns, end plaques, and warm window/soffit glow on Hong Kong Station.
- **Cinematic Lake Mendota fireworks:** Upgraded night fireworks with multi-segment curved weeping willow and brocade trails, double-break pistil and crossette split-star shells, sweeping V-fan salvos, illuminated burst smoke plumes and atmospheric sky halos, world-anchored wave-rippled lake reflection ribbons, and speed-of-sound delayed spatial boom/echo audio.
- **Lake Mendota night fireworks:** GPU-accelerated instanced fireworks over Lake Mendota visible at night from Memorial Union Terrace and across campus (WebGPU HDR + bloom and WebGL 2 parity), featuring rising rockets, multi-color chrysanthemum/willow/ring/brocade/palm shells, rippled water reflections, and spatial synthesized boom/crackle audio.
- `CHANGELOG.md` and coding-agent self-update instructions in `AGENTS.md`.
- **Hot Dog Mobile refinement & hidden horn dance:** Sealed the gullwing door seam with shared-loft geometry, upgraded exterior detail (chrome bumpers, 5-spoke rims with brake rotors/calipers, wheel-arch flares, dual exhaust, clearance lights), gated boarding on the gullwing door being open with a slow open-door driving speed cap, added a context-sensitive Door button for mobile & desktop, and added a hidden `jntm` dance gesture triggered on campus NPCs within 50 m when honking the Hot Dog Mobile horn.
- **Badminton at the Nick (#220):** Play the computer, a friend on the same device or a practice feeder on Court 7. Start from the Dayton Street doors, the map or the Games menu.
- **Inside the Bakke (#458):** Walk in from Observatory Drive and see all four floors: the lobby and its gates, the ice rink, eight courts, the weights, the pool, the white stair, Halo, Orbit, the climbing wall and the running track above the lake. The map finds it by name, or by what you can do there.
- **Stairs and the rest of the second floor at College Library (#460):** Walk up either staircase from the first floor. The corridor, the seats by the lake windows and the Media Lab are open, and you can sit in the pods, egg chairs and armchairs.
- All 13 character choices now have matching Meshy 4K close and compact models and daylight picker portraits, with upgraded grounded walking gait, subtle idle breathing, and twist-free waving and dancing (#529).
- Two Terrace students and the navy-jacket profile have new faces and outfits. Three profiles keep the same look at a distance and appear in ray-traced reflections (#480).

### Changed
- Keep voice chat and an already open mic live across tabs. Turn off Voice across tabs in Friends or Settings to pause voice while away (#579).
- Lower the background wind, waves and indoor ambience while keeping voice and gameplay sounds at their previous levels (#557).
- Keep local ambience and vehicle radio playing through tab switches, the campus phone and map while respecting mute and pause (#565).
- Waves fade out within 24 metres of shore and the outdoor wind bed is quieter inland (#553).
- **Hot Dog Mobile horn dance orientation & "Tie Shan Kao" pose:** All campus NPCs within 50 m who hear the Hot Dog Mobile horn now orient radially facing away from the vehicle (backs turned to the truck) and perform the iconic one-legged backward heel-tuck shoulder-drop pose during the hidden `jntm` dance.
- **Night at College Library (#460):** The windows, the sun on the floor and the view outside follow the hour. After dark the lamps stay on, the glass reflects the room, and street lamps and windows across the street are lit.
- Find Kwik Trip at 1421 Monroe Street and walk past the column beneath the corner of Lark at Randall (#516).
- **Live Madison clock default:** Time of day now defaults to live Madison time (`Auto`) so visitors immediately experience current campus daylight or night fireworks.

### Fixed
- Replace flat cartoon window interiors on Memorial Union, The Nick, College Library, and State Street & University Avenue storefronts with recessed 3D architectural interiors and realistic daylight reflections on both WebGPU and WebGL 2 (#583).
- Keep the Nick and other interiors available across eight campus updates in an open tab. If a room module expires, the game suggests refreshing (#562).
- Restore the developer Lighting Lab build and its WebGPU material and color grading views (#582).
- Friends shows the Public Campus total on the button and lists people outside the nearby area by name (#559).
- Public Campus shows everyone’s in-game position on the map. Tap a pin to find a player in Friends and invite them with **Team up** at any distance. Long lists keep your place when players join or leave. This needs the updated public server and clients (#576).
- Ground leaves stay put when walking or riding either bicycle, even after leaving a vehicle (#545).
- Match winter snow on the Botany Garden footbridge, pond and wooded banks between WebGPU and WebGL 2 (#536).
- Bucky poses with a hand W before lifting the sign, and his sweater stripes follow his sleeves during push-ups (#544).
- Smooth the Lakeshore Path at Goodspeed Pier, both Hasler Lab routes and the Willow Creek bridge, and clear low branches from the cycling lane (#533).
- Level the Temin Lakeshore Path beside Tong Family Marina so walkers and cyclists no longer drop into gaps along the wooden boardwalk (#520).
- **Production bus shader crash on teleport (`src/bus-paint.js`):** Replaced comment and indentation-sensitive shader patch anchors (`// The convex hull`, indented `gl_FragColor=`) that were stripped by Vite's `compactShaders()` plugin in production builds.
- On phones, opening and boarding the Hot Dog Mobile keeps the door and seat buttons visible. Drivers can see the open-door speed limit on the button (#508).
- Keep sleeves clear of the road when riding in first person. Bug reports now include the current avatar ID (#530).
- **WebGPU shadows (#497)** now start with a valid texture size before the browser reports the GPU limit.
- Match the buff brick, cream siding and paired brown-brick apartments on North Randall Avenue between Randall Court and Spring Street (#517).
- Removed the rippling grid on Camp Randall’s concrete and the houses and windows across North Breese Terrace on WebGPU (#527, #528).
- **College Library on WebGPU (#460):** The sofa pattern, striped carpet, blinds, shiny columns and plain painted walls look the same as on WebGL 2. Street trees outside the Media Lab are no longer blurred, and the stair doors on the first floor have their numbers. Every indoor place now keeps its brightness when the light outside changes.
- Computer Sciences now has a recessed entry beneath the glass link on North Orchard Street, a glazed Dayton entrance and distinct brick and concrete wings (#531).
- **Motorcycles, figures and the library on WebGPU:** The five motorcycles have their stripes, lettering and lamps again, riders and walkers no longer tear apart away from the middle of the map, and the second floor of College Library has its room signs, carpet, pierced chair backs and clear glass back.
- Ground walking foot contact, add subtle standing idle motion and head stabilization, smooth the wave arm chain and Side Step turn, open the elbows during Hands Up and Twist, and hold avatar detail steady during gestures (#529).
- Windows stay in front of their building walls as you turn along South Park Street in WebGPU (#526).

## 2027-01-01

### Added
- **Native WebGPU renderer (default) with WebGL 2 fallback (#445):** Defaults to native WebGPU where supported (`?renderer=webgpu|webgl2`), adding clustered lighting, contact shadows, short-range bounce light, TAA, optional local ray tracing, depth of field, four-exposure photos, Madison-time sky/water, and WebGPU parity across traffic, riders, wakes, fishing, and interiors.
- **In-game profiling & OpenTelemetry debug tooling (#447):** Added Settings controls (in dev/perf/lab modes) for the Performance HUD (`GPU`, `CPU`, `Tick & Latency`), automatic FPS drop/low-FPS logging, one-click Chrome Trace / Perfetto recording, and lightweight OTLP/HTTP JSON debug export.

## 2026-12-31

### Added
- **Rust SIMD browser workers (#431, #435, #437):** Moved static reflection BVH construction, reflection triangle selection, and predicted ground meshes into Rust WASM workers with JS fallback.
- **Madison Metro bus routes & railroad tracks (#354, #404, #425):** Real Madison bus routes running on their real timetable with clearer stop waiting and hill lamps, plus 3D campus railroad tracks and timber grade crossings.
- **Vehicle radio & audio mixers (#419, #422, #423):** Private playlists inside cars, motorcycles, and the Hot Dog Mobile, plus separate game-sound and voice-chat volume mixers.
- **Campus climate & time-of-day HUD (#389, #405, #409, #418):** Madison time-of-day lighting with a Sun/Moon HUD pill and Settings gear menu.
- **One-click HUD bug report (#407):** Captures a view screenshot and diagnostics directly from the HUD.
- **Public Campus shared cars & Prop Hunt (#395, #420):** Shared drivable cars and nearby Prop Hunt lobbies from the Games menu.
- **Traffic rules & driving polish (#411):** Car speed limits, red-light reactions, and bridge driving.
- **Analytics & CI improvements (#352, #383, #402, #429, #432):** Anonymous homepage/Play/start telemetry, parallel CI runners, and faster scoped PR checks.

### Changed
- **Proximity voice UX (#412):** Simplified proximity voice chat to a single `Mic on` / `Mic off` toggle.
- **Walking avatars & night crowds (#406, #421):** Avatars turn toward lateral/diagonal travel without rotating the camera, and outdoor pedestrian/Terrace density thins at night.
- **Water modes HUD:** Kayak and sailboat travel buttons appear only when near or on Lake Mendota.

### Fixed
- **Rendering & shaders (#408, #414, #416, #417):** Eliminated Allen Centennial Garden pavilion floor z-fighting, fixed cockpit fog/night shader regressions, batched ray-people texture uploads, pre-warmed railroad/bus/RT shaders, and added shader early-outs.
- **Mobile controls (#403):** Shifted the mobile virtual joystick into an ergonomic thumb zone.

## 2026-12-30

### Added
- **Five real motorcycles & drivable cars (#366, #368, #369):** Five motorcycles with real power, speed, and sound on public Madison streets (plus third-person exterior view), and drivable parked/traffic cars.
- **3D proximity voice chat (#388):** Spatial proximity voice chat for Friend Rooms and Public Campus.
- **Natural character locomotion & third-person view (#364, #386):** Third-person camera on foot, bikes, and kayak with natural walk, run, and jump animations.
- **College Library 2nd floor & campus landmarks (#338, #367):** Opened College Library second floor (room 2191), Pres House Apartments & Chapel, and McDonald's at Regent & Mills.
- **Foliage & environment detail:** 3D conifer boughs/needles, canopy gust waves, ground-leaf slipstream wake, and smoother shadow cascades & tree LOD transitions.

### Fixed
- **Hot Dog Mobile & chat polish (#378, #379, #382, #387):** Interpolated Hot Dog Mobile poses before sampling passenger/cabin transforms and pinned public chat alongside driving and indoor views.
- **Performance (#358, #370, #372, #380):** Reduced movement stalls, culled occluded reflection fragments, and reused color/depth samples in camera finish passes.

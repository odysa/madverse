# Profiling Madverse

Use the profiler to check frame pacing, shader compilation and uploads as campus scenery streams in. Normal production builds, hosted releases and the standalone HTML omit the profiler, its styles and its logging endpoints.

## Start the game

From the repository root, run `npm ci` once and then `npm run dev`. Open [the Terrace with the HUD](http://localhost:5173/?start=terrace&perf=1) or use the local URL Vite prints. Press **Play solo**.

To profile a compiled build instead, run these commands and open the preview URL, normally [localhost:4173](http://localhost:4173/?perf=1).

```sh
npx vite build --mode perf
npx vite preview --mode perf
```

Run `npm run build` again before packaging or publishing. The standalone packager rejects profiling builds.

## Inspect a frame

**Shift+P** cycles through full, compact and hidden. Plain **P** opens Photo Mode. The profiler is idle while hidden unless a capture or local logging is active. Shader counts only cover periods when profiling was active.

- The graph covers the most recent 120 rendered frames. Its guides mark 16.7 and 33.3 ms. Frame time measures the gap between draws. CPU phase timings measure work submitted in a frame.
- **Details** shows rendering passes, streaming queues, the ray-tracing scene and shader counts. GPU timing depends on browser support. ANGLE Metal uses one timer per frame. Per-pass timings appear on supported drivers. Delayed GPU samples are matched to their original frames. Unavailable results remain `null`.
- **Inspect view** estimates which scene groups contribute the most visible triangles. **Copy JSON** copies a snapshot. Check your device and location details before sharing it.
- Press **M** while the HUD is visible for a map of recent outdoor spikes and previously saved local samples. A badge shows the largest frame interval and the number of events in that cluster. **Hide** toggles the overlay.

## Capture a route

Leave the server running and use another terminal. The analyzer starts a fresh solo session for each destination. Its default server is `http://localhost:5173/`. Override it with `--url` or `URL`. Choose a Chromium executable with `--chrome` or `CHROME`.

```sh
node devtool/perf/analyze.mjs --spots terrace,lakeshore --duration 5 --walk 2
node devtool/perf/analyze.mjs --url http://localhost:4173/ --spots lakeshore --mode bike --quality high --rt on --duration 5 --walk 4
node devtool/perf/analyze.mjs --spots bascom --json --frames --out /tmp/madverse-profile.json
node devtool/perf/analyze.mjs --help
```

The default warmup is 1.5 seconds and the default capture is 3.5 seconds. The analyzer waits for at least two rendered frames on slow devices and reports the actual duration. `--walk` holds **W** in the chosen travel mode. `--pan` holds **E**. Use `--hud` to include the cost of drawing the overlay.

Check the final effective quality, ray-tracing state, device and GPU sample count before comparing runs. Indoor scenes use baked lighting, so the profiler reports ray tracing as off indoors. Software rendering and adaptive quality can change the result substantially.

Upload estimates cover buffers and 2D textures during measured frames. They exclude texture arrays and uploads before the first measured frame. Spike labels are diagnostic hints.

## Save local spikes

Disk logging is off by default. On a local dev server or perf preview, open [a session with recording enabled](http://localhost:5173/?perflog=1) to save qualifying spikes. Add `&perf=1` to show the HUD. Reload without `perflog=1` to stop recording. The local plugin accepts writes only from the same loopback origin. See [log contents and retention](logs/README.md).

```sh
node devtool/perf/analyze.mjs --logs
node devtool/perf/analyze.mjs --logs --json
```

## Browser API

After startup, use `window.__madversePerf` from the developer console. A capture also works with the HUD hidden.

```js
const perf = window.__madversePerf;
perf.startCapture('Terrace ride');
// Ride through the test area before running the next line.
const result = perf.stopCapture({includeFrames: true, inspect: true});
```

Use `snapshot()` for recent statistics, `inspectView(8)` for a one-time geometry estimate, and `setMode('full')`, `setMode('compact')` or `setMode('off')` for the display. `sessionLog()` returns a local session summary. `flushLog()` only sends pending entries when recording was enabled.

## Verify the profiler

Run `node tests/perf-probe.mjs` for deterministic checks. With the dev server running, use `URL=http://localhost:5173/ node tests/perf-hud.mjs` for the browser check.

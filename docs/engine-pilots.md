# WebGPU visibility and texture trials

Both GPU changes are opt-in. On a development server, start from
`/?renderer=webgpu&start=bascom&mode=walk&quality=balanced&rt=off&stats=1`.
Use the same viewport, route, light, weather and quality for each comparison.

| Add to the URL | What changes | Fallback |
| --- | --- | --- |
| `&gpuLawn=1` | Compute visibility and indirect indexed draws for short lawn patches | CPU packing for small, oversized or excess batches |
| `&ktx2=1` | Full-size close surfaces use a Basis Universal array and prefiltered mipmaps | WebP for unsupported devices, compact sheets, synchronous loading or failed transcoding |
| `&atlasWasm=scalar` | Use the scalar Rust texture sheet kernel | JS on compilation failure |
| `&atlasWasm=off` | Use JS for sheet conversion | No WASM needed for this step |

The default atlas loader tries SIMD, scalar and finally JS. All three paths
use the same layer order. Rebuild both binaries with Rust 1.101.0, the
wasm32-unknown-unknown target and `node scripts/build-atlas-wasm.mjs`.

## Texture costs

The eight 1024-square near-surface layers store height in alpha. The converter
splits the sheet in reading order and flips each layer vertically before
generating linear box-filtered mips. Rebuild with ImageMagick 6 and Basis
Universal 1.16.3 using `BASISU=/path/to/basisu node scripts/build-close-ktx.mjs`.
The worker uses the Three.js Basis transcoder. The order of preference is
BC7, ASTC 4×4, then ETC2 RGBA. Only one compression feature is requested.

| Full close array | Source bytes | GPU texel bytes including mips |
| --- | ---: | ---: |
| WebP to RGBA8 | 6,249,740 | 44,739,232 |
| KTX2 ETC1S to 16-byte blocks | 3,584,531 | 11,185,024 |

The KTX2 path also downloads a decoder chunk and about 515 KiB of WASM on
first use. Offline packaging embeds both paths. These are lossy materials.
Inspect oblique brick, concrete and path details in motion before enabling
the experiment by default.

## Measurements

Use the [performance capture guide](../devtool/perf/README.md). Compare
individual trials and the combination against a warm baseline. Record adapter,
resolution, CPU time, GPU frame span and p95. In the capture JSON,
`gpuMs.nativePasses` reports samples, mean and p95 per timestamp label,
including `lawnCull` when dispatched. Passes can overlap. Missing timestamps
mean no sample was available. Capture summaries include these byte estimates.

- `memory.surfaceBytes` counts live surface textures, layers and mip tails.
- `memory.meshBytes` counts cache buffers and the CPU-packed lawn buffer.
- `memory.lawnComputeBytes` counts the parameter, indirect and output buffers.

These counters exclude driver overhead, render targets and ray-tracing
resources. Physical residency depends on the driver. In development,
inspect `tour.game.renderer.info.render` for `indirectDraws` and
`lawnCandidates`. Triangle counts for indirect draws are upper bounds.
Only the test reads back the compacted buffer. One workgroup handles 64–256
roots, with up to 128 patches and 8192 roots per frame. This trial keeps one
draw per patch. It targets CPU packing and uploads, without assuming a frame
rate improvement.

## Compatibility policy

WebGPU is the first target for experimental visibility and compressed
materials. WebGL 2 keeps all game controls, travel, room behavior, offline
play and the existing visual effects. It retains the WebP upload path.
Keep renderer selection and recovery, the CPU reference and existing visual
parity tests working. New optional effects can differ when documented and
tested on both backends. Do not require compression or timestamp support
to start the game.

Run `node tests/atlas-wasm.mjs`, `node tests/native-lawn.mjs`,
`node tests/native-timing.mjs` and `node tests/perf-probe.mjs`. Against a Vite
server run `URL=http://127.0.0.1:5174/ node tests/native-lawn-compute.mjs`
and `URL=http://127.0.0.1:5174/ node tests/texture-upload.mjs`.

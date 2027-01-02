# Client builds and startup checks

Use `npm run build` for the single-entry client in `dist/`. Run `npm run package` after it for the offline HTML. The rooms host also uses this client because it replaces its entire deployment.

For GitHub Pages run these from the repository root after `npm ci`.

```sh
npm run check:imports
npm run check:contracts
npm run build:pages
npm run report:pages
CHROME=/usr/bin/chromium node tests/pages-build.mjs
```

The import check follows relative static imports and re-exports from main, and checks direct imports (including literal dynamic imports) into the application entry layer. Keep simulation and kernel modules independent of game orchestration. Add strict JS contracts to the files list in `tsconfig.contracts.json` as more modules become typed. Neither check emits game code.

## Baseline

Local production builds at ceb9cfd with Node 24.22, no analytics variables. Sizes in decimal MB, gzip per file using Node defaults.

| JS path | Raw | gzip |
| --- | ---: | ---: |
| Single entry | 6.527 | 2.514 |
| Pages static imports | 5.082 | 1.948 |
| Pages static imports plus WebGPU dependencies | 5.641 | 2.147 |
| Workers, counted separately | 1.721 | 0.673 |

Run the report before merging history. The WebGPU row includes the static entry once. The deferred total also includes WebGPU. Actual downloads depend on renderer, activities and worker startup. CI logs the time from navigation to visible title controls in a local Chromium session with idle work disabled. Compare repeat runs on the same machine. This timing excludes gameplay and cannot predict frame rate or time to a playable scene.

## Open tabs

Only Pages enables Vite chunk splitting. Deploy archives the current hashed JS, CSS and WASM in `dist-pages/assets` before adding those from the last two successful main deployments. Each archive expires after 30 days. Missing or expired archives warn and are skipped. Download failures and conflicting contents for a shared filename stop deployment. Public data files and HTML always come from the current build.

The first deployment starts without archives. Tabs older than the retention window may need a reload. To return to a single entry, set Pages code splitting to false and keep the history step during the transition so recent split clients can still fetch their chunks.

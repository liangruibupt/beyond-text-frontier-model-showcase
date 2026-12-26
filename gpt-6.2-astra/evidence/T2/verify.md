# T2 verification

From the repository root, re-run the automated checks with:

```sh
(cd copilot-fleet && npm ci && npm test && npm run verify:browser) && (cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser)
```

`commands.log` records the command output and exit codes. The fleet tests cover
seeded heights, hero heights, continuity, normals, mesh sampling, detail counts,
and absolute-time repeatability. The existing browser check covers the scaffold.
All commands above passed. CodeQL's JavaScript analysis was skipped because its
database was too large; no CodeQL security result is available.

`world.png` was captured from the file-URL scaffold using a temporary Playwright
harness: it loaded `terrain.js` and `scene.js` as classic scripts, checked the
showcase seek, repeated scene time, nonzero counts, render calls and browser
errors, then rendered with a temporary camera. It is not a screenshot of the
unmodified scaffold, which intentionally does not yet load or render the world.

For integration, load the RNG contract, then `terrain.js` and `scene.js`, and
call `CopilotFleet.createScene(THREE, seed)`. The result provides `scene`,
`terrainHeight`, `sampleAt`, `counts`, `update(t)` and `getState()`.
Camera, renderer, showcase wiring, audio, HUD, performance on physical GPUs,
and other browsers are outside this task and were not tested.

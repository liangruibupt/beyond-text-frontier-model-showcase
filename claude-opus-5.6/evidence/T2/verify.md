# T2 verification

Re-run from the repository root, after `npx playwright install chromium`:

```bash
cd claude-opus-5.6 && npm ci && npm test && npm run verify:browser
```

`commands.log` holds the output and exit code of these commands and of the repository-wide verify commands in `.pipeline/config.json`. Local paths are replaced with `<repo>`.

## Asserted

- Terrain: heights repeat for a seed and differ between seeds, and are finite for any finite input. The river and lake are water at y = 0.
- Hero peaks: all 12 match their authored positions and heights and are local summits, for two seeds. Each cliff drops over 45% of its height within 12 units somewhere on its face. Within 90–130 units of the spire, no ground reaches a third of its height.
- Props: placement repeats for a seed. Pines, houses and pavilions stand on dry ground. For all 180 seconds, boats stay afloat and cranes stay clear of the terrain. Both face the way they move.
- Scene: builds in Node without WebGL, under 500,000 triangles before the reflection pass. `update(t)` gives the same state whatever was shown before.
- Light: morning, day and dusk differ, with no jump at 55 or 135 seconds.
- Chromium over `file://`: shaders compile with no console errors, no remote requests, at most 30 draw calls per frame. Seeking away and back reproduces every pixel. Hiding the terrain changes the lake, so the reflection is live.

Screenshots, taken by `verify:browser`: `rushan-bridge.jpg`, `rushan-ridges.jpg`, `shenyou-cliffs.jpg`, `shenyou-spire.jpg`, `guiyin-lake.jpg`.

## Not covered

- `index.html` is still the placeholder. The browser check adds `terrain.js` and `scene.js` to the open page and drives them directly, not through `window.__showcase`; page integration is a separate task.
- The viewpoints are fixed ones chosen for the check, not the film's camera path.
- The T3 camera and this terrain do not share a layout. `camera.js` aims at its own `LANDMARKS` (spire at x 430, z -240), while the spire here stands at x 95, z -390; the bridge, cliffs, cottage and lake differ too. The camera tests pass on this terrain because they check clearance and smoothness, not whether the real landmarks are in view. This must be settled before the page is integrated.
- Frame rate was not measured. Only headless Chromium with software rendering was tested, not a real GPU.
- Whether the art looks right was judged by eye from the screenshots.

## Known failure outside this task

`cd gpt-6.2-astra && npm run verify:browser` exits 1 in the sandbox used for this task: `01-turbofan` times out after 30 seconds waiting for the camera to move (`browser.check.cjs:23`). It fails the same way on a clean checkout of the base commit `5b0ed21`, without these changes.

GitHub Actions is intermittent on the same check: on this branch it passed in run 51934820846 and failed with the same timeout in run 51939995592. The cause was not established; slow software rendering is a likely one. This task changes nothing in `gpt-6.2-astra/`.

CI now runs the checks of each changed model directory, so it covers `claude-opus-5.6` and no longer runs `gpt-6.2-astra` for this change. The last section of `commands.log` is the run after merging the T3 camera from `master`.

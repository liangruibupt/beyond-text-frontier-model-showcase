# T4 (Three.js edition) verification

Re-run from the repository root, after `npx playwright install chromium`:

```bash
cd claude-opus-5.6 && npm ci && node --test test/v2-props.test.cjs && npm test && node evidence/v2/T4/capture.cjs
```

`commands.log` holds the output and exit code of these commands, of the first edition's `verify:browser`, and of the repository-wide verify commands in `.pipeline/config.json`. Local paths are replaced with `<repo>`.

## Asserted

- Cranes: 24 on high and 8 on low, the low ones being the same birds. Over 0–180 s every pose is finite and every wing joint stays in `WING_LIMITS`; each crane both flaps and glides, flies forwards without jumps, and stays more than 12 units from the film camera. Shoulder, elbow and wrist form a chain mirrored left and right. Given a `heightFn`, flocks rise to clear higher ground.
- Determinism: cranes and boats give the same pose and matrices for the same time in any order, and from separate instances. Placements, pines and models repeat exactly.
- Placements, on a stub with cliffs and non-finite holes, the same stub with the water raised to 50, and the first edition's terrain: pavilions and pine clusters stand above the water on gentle slopes, the bridge joins two dry banks, and boats float clear of banks, bridge and each other. Terrain with no valid site leaves the prop out.
- Models: finite, of the expected size, and the pavilion's eaves turn up at the corners.
- `props.js` runs as a classic script and gives the same results as in Node. In Chromium on `file://` 16 views render with no errors or remote requests.

Screenshot: `props.jpg`, each prop close up, then placed on the first edition's terrain as `camera.js` sees it. Ground, water, colours and lights are stand-ins.

## Known failure outside this task

`cd gpt-6.2-astra && npm run verify:browser` exits 1 here: a 30 s timeout at `01-turbofan/test/browser.check.cjs:23`, waiting for the camera to move after a preset is clicked. It fails at the same line on a clean export of this branch's base commit without T4's files, so T4 does not cause it. The checks after that point did not run. The cause was not investigated.

## Not covered

- T2's `terrain.js` is not merged into this branch, so the committed tests do not use it. In a one-off check against its branch at 01aa5bb, all 5 pavilions, the bridge, 6 boats and 60 pine clusters (850 pines) found valid sites. The numbers are at the end of `commands.log`.
- `createCranes` needs that `heightFn`: without it the ridge flock passes about 5 units inside a peak of T2's terrain. With it, the least clearance measured was 19 units.
- "Above water" is applied to ground props. Boats sit exactly on `waterLevel`.
- The flock's clearance is sampled along its loop every 4 units, so a thinner spike could be missed.
- No `window.__showcase` checks: the page that will own the debug handle does not exist yet.
- Only headless Chromium with software rendering was tested, and frame rate was not measured.

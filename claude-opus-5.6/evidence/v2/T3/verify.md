# T3 (Three.js edition) verification

Re-run from the repository root, after `npx playwright install chromium`:

```bash
cd claude-opus-5.6 && npm ci && npm test && node evidence/v2/T3/capture.cjs
```

`commands.log` holds the output and exit code of these commands and of the repository-wide verify commands in `.pipeline/config.json`. Local paths are replaced with `<repo>`.

**One repository-wide command fails:** `cd gpt-6.2-astra && npm run verify:browser` exits 1, with a 30 s timeout in `01-turbofan/test/browser.check.cjs:23`. It fails the same way with the T3 files stashed, so this change does not cause it. The script stops there, so its `02-cloud-tram` check did not run. The reason for the timeout was not established.

## Asserted

- Unit tests (`test/v2-shaders.test.cjs`): sources are non-empty with balanced brackets and no `#version` line, uniforms and varyings match the GLSL, every factory returns a GLSL3 material with `uTime`, the quality profiles change the octaves and layers, `FEATURES` and `APPROXIMATIONS` have the required entries, and the file loads as a classic script.
- In Chromium on `file://`, at high and low quality, every program compiles, links and draws, with no shader warnings, GL errors, page errors or remote requests.
- Each of the five materials (pigment, water, clouds, sunbeams, vignette) is visible, changes when only `uTime` changes, and gives identical pixels for the same `uTime`.
- The derivative-based filtering cuts the shimmer of distant terrain under sub-pixel camera turns by at least 30%. The measured values are in `commands.log`.

Screenshot: `shaders.png`, 8 views. The terrain is the first edition's, as a stand-in.

## Not covered

- The T2 terrain was not available. The shaders assume `aSlope` runs from 0 (flat) to 1 (vertical), `aHeight` from 0 (water) to 1 (highest summit), `aStrata * uStrataScale` counts rock beds, and `aMask` is a vec3 with rock in x and forest in y.
- Only software rendering in headless Chromium was tested. There was no physical GPU, and the frame cost was not measured.
- Cloud layers meet the terrain in a visible line, without a soft depth fade.
- There is no sky material, as the issue does not ask for one. The page has to supply the background.

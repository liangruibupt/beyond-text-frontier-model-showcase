# T2 (Three.js edition) verification

Re-run from the repository root, after `npx playwright install chromium`:

```bash
cd claude-opus-5.6 && npm ci && npm test && node evidence/v2/T2/capture.cjs
```

`commands.log` holds the output and exit code of these commands, of the task's own test file, of the first edition's `verify:browser`, and of the repository-wide verify commands in `.pipeline/config.json`. Local paths are replaced with `<repo>`.

## Asserted

The tests build the geometry with the real Three.js from the case's `vendor/three-bundle.js`, not a stub.

- Heights are finite and within `bounds` on a 5-unit grid, and finite far outside it.
- The module gives identical heights and an identical low-quality geometry when loaded again as classic scripts with `Math.random` and `Date` made to throw.
- Every spire is at least 20 units higher than anything away from the spires. Cliffs drop over 45% of their height within 12 units. Several ridge lines overlap in depth on both sides of the valley.
- Ground is below `waterLevel` exactly where `shoreDistanceAt` is negative, along the whole river and lake. Building sites are level and dry.
- T1's camera path needs no lift over this terrain, and each of its passes is centred on a peak that exists here.
- Both geometries have the vertex and index counts that `describe` gives (high 394,497 vertices, low 55,777), no NaN, upward triangles, unit normals that agree with the surface, and pigment weights that add up to 1.
- In Chromium on `file://`, the scripts load with `<script src>` and both geometries build and draw with every attribute in use, with no errors or remote requests.

Screenshot: `terrain-views.jpg`, ten views along the camera path plus a plan. Its shader, light and flat water only show the attributes; the real ones are other tasks.

## Not covered

- The low mesh uses fewer octaves than `heightAt`. On gentle ground it is usually within 2 units, but on sheer walls it can be tens of units off, so props placed by `heightAt` may float or sink at low quality.
- It is a heightfield, so there are no overhangs or arches.
- Clearance was checked against the ground below the camera, not sideways against cliff faces. The views show no clipping.
- Only headless Chromium with software rendering was tested. Frame rate was not measured.

The first edition's `verify:browser` failed once in the log, while other work was loading the machine: its controls had hidden before the click on mute landed. Run again alone, at the end of the log, it passed. This task does not change that edition.

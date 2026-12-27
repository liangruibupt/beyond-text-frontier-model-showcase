# T1 (Three.js edition) verification

Re-run from the repository root, after `npx playwright install chromium`:

```bash
cd claude-opus-5.6 && npm ci && npm run build:vendor:v2 && npm test && node evidence/v2/T1/capture.cjs
```

`commands.log` holds the output and exit code of these commands, of the first edition's `verify:browser`, and of the repository-wide verify commands in `.pipeline/config.json`. Local paths are replaced with `<repo>`.

## Asserted

- Timeline: acts are 0–55, 55–135 and 135–180, switching exactly at 55 and 135. Times outside the film are clamped; bad times and act indexes throw.
- Camera, sampled 60 times a second over 180 s: finite, and at least 25 units above the ground directly below. This holds on flat ground, the first edition's terrain, hills that cut through the path in every act, and walls thinner than the path sampling.
- Continuity: position, target, view direction and field of view stay under speed limits on the first three of those terrains, and velocity carries through 55 and 135. On thin walls only the clearance is guaranteed, not smoothness.
- Determinism: the same time and terrain give the same pose in any order, in Node and as classic scripts.
- Flight: passes within 100 units of a ridge, a cliff and the spire with each in the middle of the frame, circles the spire once, and is still from 174 s.
- Bundle: a rebuild matches the committed file byte for byte (`sha256sum` in the log). In Chromium on `file://` it loads with `<script src>` and exposes `THREE_BUNDLE`; all five post-processing classes render, with no errors or remote requests.

Screenshot: `camera-path.png`, 12 views plus the path in plan and in height. The terrain and its plain colour are stand-ins.

## Not covered

- The new edition's own terrain does not exist yet. If it moves the peaks, the clearance still holds but `PASSES` and the path keys in `camera.js` need to follow.
- Clearance is height above the ground below, as specified. It is not a distance to cliff faces beside the camera.
- The `QUALITY` values are starting points; nothing uses them yet, so their cost has not been measured.
- Only headless Chromium with software rendering was tested.

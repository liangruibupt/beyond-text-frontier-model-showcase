# T3 verification

Re-run from the repository root, after `npx playwright install chromium`:

```bash
cd claude-opus-5.6 && npm ci && npm test && npm run verify:browser && node evidence/T3/capture.cjs
```

`commands.log` holds the output and exit code of these commands and of the repository-wide verify commands in `.pipeline/config.json`. Local paths are replaced with `<repo>`.

## Asserted

`test/camera.test.cjs` samples 0–180 s at 120 Hz over three stand-in terrains: flat, a landscape built around `LANDMARKS`, and a rugged one that rises above the authored path in every act.

- Position, look target, view direction, roll and fov stay within a per-second limit at every step. Around 55 s and 135 s this is repeated at 1000 Hz, and velocity must also carry across.
- The camera is at least `MARGIN` (3 units) above `sampleHeight` at every step.
- Roll stays within 9°, banks both ways and leans into the turn.
- Repeated, reversed and separately created calls return identical poses.
- Each reveal has its landmark within 5° of the frame centre at its `REVEALS` time.
- The camera circles the spire by at least 360°, and nothing but a residual roll moves after 172 s.
- `camera.js` gives the same poses as a classic script as it does in Node.

These tests were also run against deliberately broken copies (no lift, a 0.5-unit jump at 55 s, reversed roll), and each one failed.

Screenshot: `camera-path.png`, drawn in Chromium from the `file://` page with `camera.js` added. The terrain and red landmark markers are stand-ins.

## Not covered

- `terrain.js` (T2) had not landed. Once it exists, the same continuity and clearance tests run on it automatically.
- `LANDMARKS` is this module's own layout. T2 has to place its scenery there, or the path has to be adjusted; no test compares the two.
- Clearance is vertical only. Line of sight to a landmark, and props outside `sampleHeight` such as the bridge the camera flies over, are not checked.
- `index.html` does not load `camera.js` yet, so there is no `window.__showcase` check for it.

## Known failure

`cd gpt-6.2-astra && npm run verify:browser` exited with 1 in the sandbox. The software-rendered turbofan page ran at under 1 fps and its `page.screenshot` call passed the 30 s timeout. A retry failed the same way. This change touches nothing in `gpt-6.2-astra/`, but the command has not been seen to pass here, so rely on the CI run for it.

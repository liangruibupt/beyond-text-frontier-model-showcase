# T7 verification

Re-run from the repository root, with `ffmpeg` on PATH and after `npx playwright install chromium`:

```bash
cd claude-opus-5.6 && npm ci && npm test && npm run verify:browser && npm run render -- --seconds 3 && npm run probe -- --seconds 3
```

`commands.log` holds the output and exit code of these commands, the raw `ffprobe` output of the 3 s film, and the repository-wide verify commands in `.pipeline/config.json`. Local paths are replaced with `<repo>`.

## Asserted

T7 adds `test/browser/acts.cjs` to `npm run verify:browser`. In real Chromium over `file://`, at 20, 90 and 160 s (one moment per act):

- `getState()` has the right time and act and is paused; seeking away and back gives an identical state.
- Camera position, target, roll and field of view match `camera.js` run in Node, paused and while playing. Clearance matches `terrain.js` and is at least `MARGIN` (3).
- The score is at the film's time: exactly when paused, within 0.15 s while playing with audio running.
- Every control is visible and enabled, and shows the current time and act. Play/pause, volume, mute, the scrubber and the act's own jump button are clicked or moved and change the state.
- The screenshot has more than 200 colours above the controls, so a blank picture fails.

The ending: playback from 179 s stops by itself on exactly the frame `renderFrameAt(180)` draws. State and picture are unchanged 1.5 s later, and the controls fade out.

Already checked by the same command, before T7: acts change at exactly 55 and 135 s, `renderFrameAt` repeats pixel for pixel, no remote requests, and no page or console errors. The last two cover the new checks as well.

CI run 51966201835 (on `1a343ca`) failed because of a fault in the page, now fixed in `app.js` (`189b8e9`): after 2.5 s without input, controls kept visible by keyboard focus lost the first mouse click. `test/browser/cinema.cjs` now waits for that state before it clicks mute, and fails without the fix.

## Checked by hand

- Faults put into a scratch copy each made the command fail: a hidden canvas, a camera position off by 1, a wrong clearance, a wrong paused score time, a volume slider that does nothing, a last frame that is never drawn, and a remote request. The score fault was caught by the older `cinema.cjs`, which runs first.
- Three runs in a row passed and wrote byte-identical screenshots.

## Screenshots

`act-rushan.jpg`, `act-shenyou.jpg`, `act-guiyin.jpg` and `ending.jpg`, 960×540, are written by `npm run verify:browser` on every run. On another machine the fonts may differ, so a re-run can change these files. JPEG compression dulls the gold of the current act's label; a PNG of the same moment shows it.

## Not covered

- `gpt-6.2-astra`'s `verify:browser` is unreliable under software rendering. It passed in the logged run, but an earlier run on this task timed out after 30 s on the turbofan screenshot, as `evidence/T2/verify.md` also records. This change does not touch that directory.
- The full 180 s film (T8). CI does not install ffmpeg for this directory, so the 3 s render was only run here.
- Only headless Chromium with software rendering was tested. Score position comes from the audio clock, not from recorded sound.

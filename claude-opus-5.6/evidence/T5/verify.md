# T5 verification

Re-run from the repository root, after `npx playwright install chromium`:

```bash
cd claude-opus-5.6 && npm ci && npm test && npm run verify:browser
```

`commands.log` holds the output and exit code of these commands and of the repository-wide verify commands in `.pipeline/config.json`. Local paths are replaced with `<repo>`.

## Asserted

In `npm test`:

- `test/app.test.cjs`, with a hand-turned clock and a stand-in player: `seek(t)` gives the same state whatever came before; seek, pause, resume, end and replay move picture and score together; the score joins at the current time after the first gesture and restarts only when it strays; volume is clamped and independent of mute; the film keeps playing if sound cannot be opened; the title and seal appear in order after 172 s and hold.
- `test/camera.test.cjs`: the camera's landmarks match the layout in `terrain.js` and `scene.js`, and no other terrain hides them at their reveal.

In `npm run verify:browser` (`test/browser/cinema.cjs`), in real Chromium over `file://`:

- The stage is 16:9, centred and fills the window at 1000×1000, 1600×500 and 1280×720.
- Audio stays locked until the start overlay is clicked. After the start click, each act jump, scrubbing and replay, score and clock agree within 0.15 s.
- Space, mute, pause and HUD hiding work. The film stops at 180 s and stays there.
- `renderFrameAt(t)` returns `ready`, draws 1920×1080, hides the controls, and gives identical pixels and state when repeated.
- No remote requests and no console errors.

## Screenshots

- `page-start.jpg`, `page-hud.jpg`, `page-ending.jpg`: the page as checked.
- `film-frames.jpg`: frames from `renderFrameAt` across the film, labelled in seconds. Made by hand, not by the checks.

## Not covered

- Nobody has listened to the score with the picture. Sync was measured from the clocks, not from recorded sound.
- Frame rate on a real GPU is unknown. The sandbox renders in software at one to five seconds per frame. Live playback skips frames when the GPU is behind, so the picture should not fall behind the score.
- Only headless Chromium was tested, not Firefox, Safari or touch devices. WebGL context loss was not exercised.
- `gpt-6.2-astra`'s `verify:browser` fails here: its turbofan check times out after 30 s. This change does not touch that directory, and `evidence/T2/verify.md` records the same timeout on a clean base commit. It was not re-run on this task's base, so rely on CI for it.

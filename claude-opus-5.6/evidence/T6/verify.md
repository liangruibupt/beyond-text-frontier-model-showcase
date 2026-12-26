# T6 verification

Re-run from the repository root, with `ffmpeg` on PATH and after `npx playwright install chromium`:

```bash
cd claude-opus-5.6 && npm ci && npm test && npm run verify:browser && npm run render -- --seconds 3 && npm run probe -- --seconds 3
```

`commands.log` holds the output and exit code of these commands (with `--smoke`, which is the same 3 s) and of the repository-wide verify commands in `.pipeline/config.json`. Local paths are replaced with `<repo>`. Two entries exit with 1 on purpose: `npm run probe` expects 180 s and is given the 3 s film, and the render with an empty PATH shows the missing-ffmpeg message.

## Asserted

By every render, before the film is put in place (`tools/probe.cjs`): one H.264 yuv420p stream at 1920×1080 and 30 fps with the exact number of frames, one AAC stream, and video, audio and file durations within 0.1 s.

In `npm test` (`test/render.test.cjs`), with stand-in `ffmpeg` and `ffprobe` scripts, so it needs neither ffmpeg nor Chromium:

- Argument parsing, including rejected values.
- Missing ffmpeg, ffprobe or Chromium, a frame capture failure, an encoder that fails early or late, a mux failure and a failed probe are each reported. An earlier film is left alone and no partial files remain.
- Each property the probe checks.

In `npm run verify:browser` (`test/browser/capture.cjs`), in real Chromium with a stand-in page: a page error, a console error, a lost WebGL context, a wrong time, a wrong or empty picture and a missing page each stop the capture.

## Checked by hand

- Two separate 3 s renders on the same machine were byte-identical (same MD5).
- `smoke-frames.jpg`: frames 0, 45 and 89 of the 3 s film.
- Frame 0 of the film against the captured PNG: 40.5 dB PSNR, so the colour conversion does not shift the picture.
- The soundtrack is not silent: the first 3 s peak at -30.7 dB, the quiet opening of the score.

## Not covered

- The full 180 s film has not been rendered; that is T8. The first 3 s took 7 min 20 s on this 4-core sandbox while other checks ran part of the time, about 5 s per frame. Single frames sampled across the film took 1 to 6 s, so expect the full film to take several hours on a similar machine.
- Byte-identical output across different machines or ffmpeg versions was not tested.
- CI does not install ffmpeg for this directory, so it runs the tests above but no real render. Changing CI is outside this crew's scope.
- `gpt-6.2-astra`'s `verify:browser` fails here: its turbofan check times out after 30 s. This change does not touch that directory, and `evidence/T2/verify.md` records the same timeout on a clean base commit.

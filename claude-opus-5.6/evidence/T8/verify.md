# T8 verification

**The full 180 s film has not been rendered, so that acceptance item is incomplete.** Everything else below passed, except the `gpt-6.2-astra` browser check noted at the end.

Re-run from the repository root, with `ffmpeg` on PATH and after `npx playwright install chromium`:

```bash
cd claude-opus-5.6 && npm ci && npm test && npm run verify:browser && npm run render -- --smoke && npm run probe -- --seconds 3
```

`commands.log` holds the output, exit code and elapsed time of each command. Local paths are replaced with `<repo>`.

## Measured on a 4-core cloud sandbox

| Command | Elapsed | Exit | Result |
|---|---|---|---|
| `npm test` | 6.8 s | 0 | 71 of 71 pass; also passes after the README edits |
| `npm run verify:browser` | 109.8 s | 0 | `file://` checks pass, 0 remote requests |
| `npm run render -- --smoke` | 443.2 s | 0 | 90 frames, about 4.9 s per frame including start-up |
| `npm run probe -- --seconds 3` and raw `ffprobe` | under 1 s | 0 | 1920×1080, 30 fps, 90 frames, 3 s, h264 yuv420p + aac |
| `timeout --kill-after=10s 180s npm run render` | 180.0 s | 124 | stopped with 34 of 5400 frames captured |

## The full render attempt

- The limit was 180 s of wall clock, set for this task. The attempt used the full settings: 180 s, 1080p, 30 fps.
- 34 frames is taken from the error message: capture was stopped at frame 34, counting from 0. That message follows the exit line in the log because the renderer finished cleaning up just after `timeout` returned.
- There is no film, so there is no `ffprobe` result for one. The `ffprobe` entry with exit 1 shows that the partial video was already removed.
- The renderer deleted its temporary files, and no renderer, ffmpeg or Chromium process was left (`pgrep` counts 0 and so exits 1).
- At the smoke rate, 5400 frames would take about 7.4 hours. This extrapolates from the opening 3 s. T6 measured 1 to 6 s for single frames across the film, so the real time could differ a lot.

`README.md` in the model directory gives the commands for a long run on another machine. They have not been run to completion.

## Not covered

- The full film: its duration, its sync over 180 s in the MP4, and its file size.
- The macOS install command, and rendering on anything but this sandbox.
- Frame rate on a real GPU, browsers other than headless Chromium, and the ←/→ keys.
- How it looks was judged only by the coding agent from screenshots. Nobody has listened to the score.
- `gpt-6.2-astra`'s `verify:browser` exits 1 here: its turbofan check times out after 30 s. `evidence/T2/verify.md` records the same timeout on a clean base commit. This change does not touch that directory.

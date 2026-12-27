# T7 (Three.js edition) offline render

Re-run from the repository root. Needs `ffmpeg`/`ffprobe`, and Chromium from `npx playwright install chromium`:

```bash
cd claude-opus-5.6 && npm ci && npm test && npm run render:v2:smoke && npm run probe:v2
```

Full output and exit codes are in `T7/commands.log`. Local paths are replaced by `<repo>`. The machine is a 4-core
cloud sandbox without a GPU, so all rendering is software GL (SwiftShader).

## Smoke film

| Command (in `claude-opus-5.6`) | Result |
| --- | --- |
| `npm run render:v2:smoke` | exit 0, `complete`, 90 of 90 frames, 606.4 s wall-clock |
| `npm run probe:v2` | exit 0, no problems |

| ffprobe | Value |
| --- | --- |
| Picture | 1920x1080, `30/1` fps, h264, yuv420p |
| Frames | 90 decoded |
| Duration | file 3 s, video 3 s, audio 3 s |
| Sound | aac; mean -22.6 dB, peak -6.2 dB, so not silent |
| ffprobe exit code | 0 |

Capture throughput was **0.152 fps** (90 frames in 590.3 s, 6.6 s per frame).
The first and last frames were extracted and looked at: river, bridge, boats and peaks are drawn and the camera moves.

**The smoke render does not fit in 180 s here.** The tool's default cap is 180 s, also for `--full`; only the
`render:v2:smoke` script raises it, to 900 s.

## Wall-clock cap, SIGTERM and cleanup

Chrome and ffmpeg processes and the contents of `out/v2` were listed during and after each run.

| Run | Status | Exit | During | After |
| --- | --- | --- | --- | --- |
| `--full --max-wall-seconds 60` | `incomplete`, stopped at the cap after 60.06 s | 2 | 6 processes, temp directory present | 0 processes, no temp directory, no film |
| `kill -TERM` after 25 s | `incomplete`, `stopped by SIGTERM`, 2 of 90 frames | 2 | 6 processes, temp directory present | 0 processes, no temp directory, no film |

**The full 180 s film is not rendered.** The attempt above captured 0 of 5400 frames: the 180 s of sound are rendered
before the first frame and had not finished at the cap. At the smoke film's rate, 5400 frames would take about 10 hours;
this is an extrapolation, not a measurement.

## Determinism

The range 90 to 90.2 s was rendered twice, each time in a new browser.

- **Picture: identical.** All 6 decoded frames have equal MD5s, and so does the encoded H.264 stream.
- **Sound: not bit-identical, so the MP4 files have different SHA-256 hashes.** `T7/audio-repeat.cjs` rendered the first
  3 s four times in two browsers: the largest difference was 8.94e-8 of full scale, which moves at most 39 of 288000
  16-bit samples, by one step. It also occurs within one browser, so it comes from Chromium's audio rendering, not from
  the score. Compare picture streams, not whole files.

## Without ffmpeg

The sandbox had no ffmpeg at first. The render and the probe then exited 1 with `ffmpeg was not found. Install ffmpeg
(it includes ffprobe) and put it on PATH.` (`ffprobe` for the probe), and `npm test` passed. ffmpeg was installed with
apt afterwards.

## Other checks

| Command | Result |
| --- | --- |
| `claude-opus-5.6`: `npm test` | 188 of 188 pass, exit 0 |
| `claude-opus-5.6`: `npm run verify:browser` (baseline page) | exit 0 |
| `gpt-6.2-astra`: `npm ci`, `npm test` | exit 0 |
| `gpt-6.2-astra`: `npm run verify:browser` | **exit 1**: `page.screenshot` timed out after 30 s on the turbofan page. This change does not touch that directory; the likely cause is the slow software GL here (0.9 fps on that page), not confirmed |

`git status` showed no media after the runs, and this change adds none.

## Not verified

- A complete 180 s film, and disk use for one: frames stay on disk as PNG until they are encoded.
- The cap or SIGTERM while ffmpeg encodes, with the real ffmpeg. A unit test covers the cap with a stand-in process.
- SIGINT, and a signal sent to `npm` rather than to the tool.
- Nobody has listened to the film. Synchronization rests on picture and sound being rendered from the same absolute
  times and having equal durations.
- Physical GPUs, and systems other than Linux.

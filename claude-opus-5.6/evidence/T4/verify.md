# T4 verification

Re-run from the repository root, after `npx playwright install chromium`:

```bash
cd claude-opus-5.6 && npm ci && npm test && npm run verify:browser
```

`commands.log` holds the output and exit code of these commands and of the repository-wide verify commands in `.pipeline/config.json`. Local paths are replaced with `<repo>` and `<base>`.

## Asserted

In `npm test` (`test/audio.test.cjs`), with a fake audio context where the live player is involved:

- Schedule: repeatable, sorted, only D E F# A B, and every event ends by 180 s.
- Cues: the three acts and eight reveals sit at the expected times, and a voice enters exactly on each.
- Live: a full playback starts exactly the scheduled events, with matching start, stop, frequency and gain. A seek joins voices that are already sounding.
- Offline: the default render equals a render of the same schedule. The full 180 s render at 8 kHz is byte-identical when repeated, has duration × rate samples, is finite, and peaks below 0.8, where the limiter starts. An overloaded mix still stays below 1.0.
- 300 rapid seeks leave as many sources as one seek, and `stop` leaves none.
- Volume and mute do not move the score position. A suspended context creates no voices until it resumes.

In `npm run verify:browser`, in real Chromium:

- Each of the 8 voices, played through the live Web Audio graph, matches the offline render within 0.2% RMS (measured: see `commands.log`).
- With a real `AudioContext`: 100 seeks do not accumulate voices, muting does not stop the clock, and `stop` ends every voice.

`spectrogram.png` shows the full 180 s offline render at 48 kHz, which peaked at 0.718. That render is not part of the automated checks.

## Not covered

- Nobody has listened to the score. Levels and structure were judged from measurements and the spectrogram only.
- `score.js` is not loaded by `index.html` yet; the browser check injects it. T5 does the wiring.
- After a seek, oscillators restart at a new phase and the room starts empty, so only the level is compared with the offline render there.
- Only headless Chromium was tested, not Firefox or Safari.
- `gpt-6.2-astra`'s `verify:browser` result is in `commands.log`, together with the same command on the unmodified base commit.

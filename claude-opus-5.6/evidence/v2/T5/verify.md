# T5 (Three.js edition) verification

Re-run from the repository root, after `npx playwright install chromium`:

```bash
cd claude-opus-5.6 && npm ci && npm test && node evidence/v2/T5/capture.cjs
```

`commands.log` holds the output and exit codes, including the repository-wide verify commands.

## Asserted

- Events: deterministic, sorted, finite, inside 0–180 s, all pitches in G A B D E. Instruments, density and level differ per act; entries fall exactly on 0, 55 and 135; the pulse quickens and the pads swell in act 2; act 3 thins and fades, and its last note ends at 176.5 s.
- Player, with a stub context: play, pause, seek, volume, mute, lookahead, a suspended context, and joining notes already sounding.
- `renderOffline`: length and note placement for the whole score and for a range.
- Real Chromium on `file://` (`capture.cjs`): 180 s, finite, peak 0.66, RMS -24.2 / -21.0 / -33.3 dB for the three acts, last second silent, no console errors, and live play and pause.

Screenshot: `score.png`, the waveform and spectrogram of the rendered score.

## Not covered

- Nobody has listened to the music; only its structure and levels were checked.
- Only headless Chromium was tested. Rendering all 180 s took about 42 s there.
- An offline render starting after 0 lacks the echo of earlier notes, so segments should not be joined.
- `gpt-6.2-astra`'s `verify:browser` failed once with a screenshot timeout under software rendering, then passed unchanged. Both runs are in the log.

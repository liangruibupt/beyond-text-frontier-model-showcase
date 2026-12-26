# T1 verification

Re-run from the repository root, after `npx playwright install chromium`:

```bash
cd claude-opus-5.6 && npm ci && npm test && npm run verify:browser
```

`commands.log` holds the output and exit code of these commands, of a bundle rebuild compared byte for byte with the committed file, and of the repository-wide verify commands in `.pipeline/config.json`. Local paths are replaced with `<repo>`.

## Asserted

- RNG: the same seed replays the same sequence, generators do not share state, and Node and Chromium produce the same values.
- Timeline: acts are 0–55, 55–135 and 135–180, with switches exactly at 55 and 135.
- `window.__showcase`: `seek`, `getState`, `pause` and `play` work in seconds, and playback stops at 180.
- Bundle: loads as a classic script on `file://`, reports the pinned Three.js revision, and clears a WebGL canvas to the expected colour.
- Page: no module scripts, no remote requests, no console or page errors.

Screenshot: `placeholder.png`.

## Not covered

- The terrain and score contracts are interface descriptions. Nothing implements them yet, so nothing checks an implementation against them.
- `npm run render` is not implemented and exits with status 1.
- Only headless Chromium with software rendering was tested.

From the model directory, run:

```sh
npm ci && npm test && npm run verify:browser && (cd 02-cloud-tram && test "$(sed -n '3s/^!\[.*\](\(.*\))$/\1/p' README.md)" = docs/screenshot.png && cmp docs/screenshot.png ../evidence/G7/G3-sea-bridge.png && test "$(wc -c < docs/screenshot.png)" -lt 500000)
```

The browser suite opens the cases over file:// and exercises the tram controls, comfort, stations and workshop through window.__showcase. The final checks resolve the image reference under the heading, compare it with the original frame and enforce the size limit. Visual inspection confirmed the dusk bridge, speed, comfort and tips, with only the game viewport visible. Browser coverage is headless Chromium.

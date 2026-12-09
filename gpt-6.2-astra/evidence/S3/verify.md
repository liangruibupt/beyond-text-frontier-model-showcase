# S3 · Verify both case entries

The three pipeline commands ran against a fresh clone of master at `49db360`. The S3 branch adds the index entries and evidence. Run the following from the model directory on Linux with Node.js 22.14+, Python 3, curl, Xvfb and Mesa software rendering.

```sh
npm ci && npx playwright install --with-deps chromium firefox && npm test && npm run verify:browser && LIBGL_ALWAYS_SOFTWARE=1 xvfb-run -a node evidence/S3/open-cases.cjs && python3 evidence/S3/check-docs.py
```

- The Chromium suite opens the smoke page and both case pages over `file://`. It checks turbofan selection, disassembly, camera controls and airflow, plus tram driving, comfort, station stops and workshop upgrades.
- The additional Playwright check opens each case in Firefox and Chromium. It waits for `window.__showcase.ready`, allows a frame to render and captures the four browser-labelled JPEGs. The model index shows the Chromium suite’s exploded view (copied from `output/playwright/exploded.png`) and the Chromium tram departure.
- The documentation check resolves relative links and image paths from each README and requests the external links. It scans added text in the working-tree diff from bootstrap commit `cd0a617`, including tracked evidence logs, for common credential formats and infrastructure identifiers. A successful scan prints no matches.

Firefox coverage is limited to startup and rendering. Hardware frame rate, Safari, Edge and physical touch input were outside this check. The identifier scan uses patterns and does not inspect image pixels.

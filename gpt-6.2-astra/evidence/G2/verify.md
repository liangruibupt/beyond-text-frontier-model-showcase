# G2 · Cloud tram world

From the repository root, with the model directory’s Playwright Chromium installed, run

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser && node evidence/G2/check.cjs
```

The final check opens the tram over `file://`, finds the three named island meshes, sets `window.__showcase.world.timeOfDay` to dusk (0) and night (1), and renders a simulation tick. It checks that the sky shader changes colour, the window material emits more light, and stars become visible. It captures the same camera at both endpoints in `dusk.png` and `night.png` and checks for browser errors.

`commands.log` records all exit codes and the night frame rate over 30 animation frames at 1280 × 720 in headless Chromium with SwiftShader. Hardware GPU performance, other browsers, and a full three-minute unattended transition were not measured.

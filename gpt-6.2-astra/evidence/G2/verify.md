# G2 · Cloud tram world

From the repository root, with the model directory’s Playwright Chromium installed, run

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser && node evidence/G2/check.cjs
```

The final check opens the tram over `file://`, selects overview from the initial chase camera, finds the three named island meshes, sets `window.__showcase.world.timeOfDay` to dusk (0) and night (1), and renders a simulation tick. It checks that the sky shader changes colour, the window material emits more light, and stars become visible. It captures the same camera at both endpoints in `dusk.png` and `night.png` and checks for browser errors.

The standard browser check runs the G3 driving checks, reloads, selects overview, then scrolls out to the orbit limit at night and samples a full row of WebGL pixels 5% below the top edge. It found 856 scene-background pixels with the original far plane and requires zero. Its screenshot is `output/playwright/night-max-zoom.png`, copied here as `night-max-zoom.png`. The assertion samples the initial orbit direction.

Inspect both 1280 × 720 captures at the overview camera. The full Saltlight dock and both station islands fit inside the frame. The route label and driving controls have solid cream backgrounds at dusk and night. These framing and readability checks are visual.

`commands.log` records all exit codes and the night frame rate over 30 animation frames at 1280 × 720 in headless Chromium with SwiftShader. Hardware GPU performance, other browsers, and a full three-minute unattended transition were not measured.

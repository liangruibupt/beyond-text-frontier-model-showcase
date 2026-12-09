# Reproduce the turbofan FPS check

From `gpt-6.2-astra/` on a laptop with Chrome installed, run the following and keep the benchmark window in the foreground.

```sh
npm ci && npm test && npm run verify:browser && npm run perf:hardware
```

The hardware command prints the WebGL renderer to stderr and writes one JSON result per scenario and DPR to stdout. It checks the viewer’s explosion, principle and section state before sampling. Each average must reach 60 fps. The case caps its render pixel ratio at 1.75 on a DPR 2 display.

The worker exercised both paths with headed Playwright Chromium and SwiftShader on a virtual display. With the browser installed (`npx playwright install --with-deps chromium`), run these commands separately. The first should reject SwiftShader before sampling. The second should print ten results and exit 1 if any average falls below 60 fps.

```sh
xvfb-run -a node 01-turbofan/tools/perf-hardware.cjs --chromium --swiftshader
xvfb-run -a node 01-turbofan/tools/perf-hardware.cjs --chromium --swiftshader --allow-software
```

`commands.log` records the pipeline checks and both benchmark invocations. `assembled.png` shows the assembled scene from the browser suite. The software run exercises the measurement and failure paths. The lead’s earlier laptop measurements are in `../E7/verify.md`; this worker did not repeat them on hardware.

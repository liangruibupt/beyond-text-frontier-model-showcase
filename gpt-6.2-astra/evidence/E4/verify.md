# E4 turbofan viewer

From the repository root with Node 22.14 or later and Playwright Chromium installed, run:

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser
```

The Chromium check opens the assembled engine over `file://`. It compares the viewer's part IDs with the catalogue entries present in the embedded glTF. It checks the camera direction after each preset settles, projects the spinner into the front view and checks the hit and miss results. It also checks that the pointer shows the spinner's tooltip and that a miss clears it. In Side view it clicks the canvas, zooms with the mouse wheel, confirms that camera distance decreases, and checks the renderer’s clipping plane after each input. Selecting Rear clears the plane. The run saves `assembled.png`, `side-cutaway.png` and `spinner-hover.png` under `output/playwright/`.

The browser log records draw calls and frame rate on SwiftShader. Hardware frame rate, touch gestures, Firefox and Safari were not measured. The model includes all 18 catalogue assemblies. Exploded views, disassembly steps and principle mode belong to other issues.

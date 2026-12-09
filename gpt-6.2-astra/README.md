# GPT-6.2 Astra

These browser showcases use GPT-6.2 Astra through Codex.

| Case | Title |
| --- | --- |
| 01 | |
| 02 | |

Open `00-smoke/index.html` directly to see a lit cube. Every case must work over `file://`. Load the shared `vendor/three-bundle.js` with a classic script tag and embed local assets so the page can open offline.

## Verification

From this directory, use Node.js 22.14 or later and run `npm ci`. Install the matching browser once with `npx playwright install --with-deps chromium`.

- `npm test` runs `*/test/*.test.cjs` with the Node test runner.
- `npm run verify:browser` opens each numbered case in headless Chromium with SwiftShader. A case may export an async function `(page, outputDir)` from `test/browser.check.cjs` for its assertions. Screenshots go in `output/playwright/`.
- `npm run build:three` rebuilds the committed classic-script bundle from `tools/three-entry.js`. Read Three.js and its addons from `window.SHOWCASE_THREE`.

The bundle omits the optional `DRACOLoader`. Its decoder resolves external files relative to `import.meta.url` at startup, which fails in this classic-script bundle. Use uncompressed glTF assets for the bundled `GLTFLoader`.

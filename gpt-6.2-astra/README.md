# GPT-6.2 Astra

These browser showcases use GPT-6.2 Astra through Codex.

| 案例入口 | 内容 | 截图 | 说明 |
| --- | --- | --- | --- |
| 01 [涡扇发动机拆解](01-turbofan/index.html) | 拖动滑块展开整台发动机，点选部件查看材料和工作原理。 | ![涡扇发动机各组件沿轴向展开](evidence/S3/exploded.png) | [使用方法](01-turbofan/README.md#使用方法) |
| 02 [云端电车](02-cloud-tram/index.html) | 在盐光总站与芒果潮站之间驾驶电车，平稳停车赚取小费，往返后进工坊改装。 | ![云端电车在浮岛车站等待发车](evidence/S3/chromium-02-cloud-tram.jpg) | [玩法与操作](02-cloud-tram/README.md#玩法与操作) |

Open `00-smoke/index.html` directly to see a lit cube. Every case must work over `file://`. Load the shared `vendor/three-bundle.js` with a classic script tag and embed local assets so the page can open offline.

## Verification

From this directory, use Node.js 22.14 or later and run `npm ci`. Install the matching browser once with `npx playwright install --with-deps chromium`.

- `npm test` runs `*/test/*.test.cjs` with the Node test runner.
- `npm run verify:browser` opens each numbered case in headless Chromium with SwiftShader. A case may export an async function `(page, outputDir)` from `test/browser.check.cjs` for its assertions. Screenshots go in `output/playwright/`.
- `npm run build:three` rebuilds the committed classic-script bundle from `tools/three-entry.js`. Read Three.js and its addons from `window.SHOWCASE_THREE`.

The bundle omits the optional `DRACOLoader`. Its decoder resolves external files relative to `import.meta.url` at startup, which fails in this classic-script bundle. Use uncompressed glTF assets for the bundled `GLTFLoader`.

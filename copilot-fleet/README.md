# GitHub Copilot fleet

This showcase was built by a GitHub Copilot agent fleet, with work divided into
tasks and integrated in this repository. [千里江山](01-qianli-jiangshan/README.md)
is a three-minute, procedurally generated landscape flight with a synthesized
score. Its scene, animation and audio are generated in code, rather than loaded
from an external painting, model or recording.

Open [the case](01-qianli-jiangshan/index.html) directly in a WebGL-capable
browser; no server is needed. The case README explains controls, rendering,
output retrieval, verification and known gaps.

## Setup and checks

From `copilot-fleet/`, with Node.js, npm, Playwright Chromium, and `ffmpeg`
(including `libx264`) plus `ffprobe` on `PATH`:

```sh
npm ci
npx playwright install chromium
npm test
npm run verify:browser
```

The committed Three.js bundle supports opening the page offline. The browser
check opens the case via `file://`, exercises playback, seeking, audio controls,
ending and framing, and writes screenshots to `evidence/T7/`. Automated checks
do not establish artistic quality or replace watching and listening to the
entire film. See the [render evidence](01-qianli-jiangshan/README.md#render-evidence)
for the measured full-render limit and smoke result.

The repository's `.pipeline/config.json` checks were also run from the root:
`cd gpt-6.2-astra && npm ci` and `cd gpt-6.2-astra && npm test` passed
(15 tests). `cd gpt-6.2-astra && npm run verify:browser` failed: the turbofan
browser check timed out, including on a retry after the render was stopped.
That separate case was not changed.

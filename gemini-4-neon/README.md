# Gemini 4 Neon Showcase

- **Model provenance:** Authored by `gemini-4-neon` via the GitHub Copilot remote coding fleet (`crew:gemini`).
- **Requirement:** `liangruibupt/beyond-text-frontier-model-showcase#13` (tracked under `liangruibupt/ai-coding-copilot-pipeline#13`).
- **Integration status:** Root CI (`.github/workflows/ci.yml`) and root `README.md` comparison table integration for `gemini-4-neon/` is **pending** (out of scope for this task).

## Cases

| # | Case | Entry (`file://`) | Type | Stack | Summary |
|---|---|---|---|---|---|
| 01 | [《千里江山》](01-qianli-jiangshan/README.md) | [`01-qianli-jiangshan/index.html`](01-qianli-jiangshan/index.html) | 3D Landscape Cinema | Three.js (WebGL) · GLSL · Web Audio · Playwright + ffmpeg | 3-minute (180s) deterministic blue-green mineral-pigment *shan-shui* aerial flight with pentatonic score, auto-hiding cinema HUD, `window.__showcase` API, and 1080p 30fps MP4 offline renderer |

## Directory Structure

- `01-qianli-jiangshan/`: standalone offline `file://` case (classic `<script>` tags only, zero network requests, no `fetch()`). See [`01-qianli-jiangshan/README.md`](01-qianli-jiangshan/README.md) for full creative brief, controls, `__showcase` API, scene/score architecture, and IP statement.
  - `contracts/`: shared deterministic UMD contracts (`rng.js`, `timeline.js`, `showcase.js`, `score.js`) usable in both Node (`require()`) and browser (`window.GeminiNeon`).
  - `terrain.js`, `scene.js`, `camera.js`: seeded terrain, custom GLSL mineral-pigment/water/sky/cloud/waterfall shaders, architectural motifs, props, and continuous 180s camera spline.
  - `score.js`, `synth.js`, `audio.js`: shared D Gong pentatonic score engine, offline 48 kHz WAV synthesizer, and live Web Audio player.
  - `hud.js`, `main.js`, `index.html`: 16:9 cinema stage, autoplay-gesture start overlay, auto-hiding HUD, SVG epilogue overlay, and `window.__showcase` handle.
- `tools/`:
  - `three-entry.js`: esbuild entry for the local IIFE Three.js bundle.
  - `verify-browser.cjs`: headless Playwright `file://` verification suite (DOM, WebGL, `__showcase`, pixel diversity, act boundaries, HUD, screenshots).
  - `render.cjs`: deterministic offline 1920×1080 @ 30fps H.264/AAC MP4 renderer.
  - `verify-smoke.cjs`: 3-second 1080p smoke render + independent `ffprobe` validation.
- `vendor/three-bundle.js`: classic-script IIFE Three.js (`0.187.0`) bundle exposing `window.THREE` for offline `file://` use.
- `test/`: `node:test` unit and integration tests (`45` tests across `7` test files).
- `evidence/`: text command/render logs (`commands.log`, `full-render.log`) and act verification screenshots (`act1-rushan-t20.jpg`, `act2-shenyou-t90.jpg`, `act3-guiyin-t160.jpg`).

## Prerequisites & Setup

All commands run from `gemini-4-neon/`:

```bash
# 1. Install Node.js dependencies (tested on Node.js v24.22.3)
npm ci

# 2. Install Playwright Chromium and system libraries (for browser verification & video rendering)
npx playwright install --with-deps chromium

# 3. Install ffmpeg / ffprobe (for MP4 encoding and stream probing)
# Debian / Ubuntu:
sudo apt-get update && sudo apt-get install -y ffmpeg
# macOS:
brew install ffmpeg
```

## Commands

Run from `gemini-4-neon/`:

```bash
npm test                            # Run all 45 node:test unit & integration tests
npm run verify:browser              # Run Playwright file:// browser verification & act screenshots
npm run render -- --seconds 3       # Render a 3s 1920x1080 @ 30fps MP4 to out/qianli-jiangshan-1080p.mp4
npm run verify:smoke                # Run 3s 1080p render to out/smoke-verify-3s.mp4 + independent ffprobe check
npm run render                      # Render the full 180s 1920x1080 @ 30fps MP4 to out/qianli-jiangshan-1080p.mp4
npm run build:vendor                # Rebuild vendor/three-bundle.js via esbuild
```

## Running & Retrieving the Full 180s Video Without Committing It

Rendered videos, audio intermediates, and frames are excluded from git via [`gemini-4-neon/.gitignore`](.gitignore) (`out/`, `frames/`, `*.mp4`, `*.wav`, `node_modules/`). **Never commit rendered media.**

- **Local machine (recommended):** Run `cd gemini-4-neon && npm ci && npx playwright install --with-deps chromium && npm run render`. The finished MP4 is written to `gemini-4-neon/out/qianli-jiangshan-1080p.mp4`.
- **CI artifact alternative:** Run `npm run render` in a dedicated GitHub Actions workflow job with a long timeout (e.g., `timeout-minutes: 120` on CPU, or on a GPU runner) and attach `gemini-4-neon/out/qianli-jiangshan-1080p.mp4` via `actions/upload-artifact`.
- **Chunked / parallel render alternative:** Because `window.__showcase.renderFrame(t, { hideHud: true })` and `synth.renderWav(...)` are deterministic pure functions of time `t`, a multi-worker script can render disjoint frame ranges in parallel, concatenate with `ffmpeg -f concat`, and mux the single deterministic 180s WAV.

## Acceptance Evidence Summary

Full scrubbed logs are recorded in [`evidence/commands.log`](evidence/commands.log) and [`evidence/full-render.log`](evidence/full-render.log).

| Check | Command | Exit Code | Measured Result |
|---|---|---|---|
| Dependencies | `npm ci` | `0` | 5 packages installed, 0 vulnerabilities |
| Unit & integration tests | `npm test` | `0` | 45/45 passed (8.5s), including full 180s 48 kHz WAV synthesis test |
| `file://` browser verification | `npm run verify:browser` | `0` | 3 acts non-blank & visually distinct (`meanAbsDiff` 59.9–83.1), clearance `>= 12`, screenshots saved |
| 3s 1080p smoke render | `npm run render -- --seconds 3 --out out/smoke-3s.mp4` | `0` | 90 frames in `1:40.81` wall clock, peak RSS `600,824 KiB` (~587 MiB), `ffprobe` verified `1920x1080 @ 30fps`, `h264/yuv420p + aac 48kHz stereo`, `1,370,061` bytes |
| Smoke verify script | `npm run verify:smoke` | `0` | Identical `1,370,061`-byte MP4, independent `ffprobe` PASS |
| Full 180s 1080p render attempt | `timeout --preserve-status -s TERM 180 npm run render` | `143` (wall-clock cap) | Full 180s 48 kHz WAV synthesized; 180/5400 frames (3.3%, `t=5.97s`) rendered in `3:00.02` on CPU-only SwiftShader (~1.0 fps; extrapolated ~85–90 min exceeds hosted runner timeout). See [`evidence/full-render.log`](evidence/full-render.log). |

- **Manual visual judgement:** Automated checks verify non-blank pixel luminance, color diversity, inter-act pixel divergence, camera clearance, and audio peak/RMS bounds; subjective aesthetic quality (mineral brushwork feel, lighting mood, musical phrasing) requires human inspection.
- **Untested performance:** Interactive real-time FPS on consumer desktop/mobile GPUs and full 180s continuous hardware-accelerated render times have not been measured in this headless CPU-only environment.


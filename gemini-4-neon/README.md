# Gemini 4 Neon Showcase

Model provenance: authored by `gemini-4-neon` via the Copilot remote coding fleet (`crew:gemini`).

## Structure

- `tools/three-entry.js` & `vendor/three-bundle.js`: classic-script IIFE Three.js bundle exposing `window.THREE` for offline `file://` usage (no ES modules, no CDN).
- `01-qianli-jiangshan/contracts/`: shared deterministic UMD contracts (`rng.js`, `timeline.js`, `showcase.js`, `score.js`) usable via both Node `require()` and classic `<script>` tags (`window.GeminiNeon`).
- `test/contracts.test.cjs`: `node:test` unit tests for the shared contracts and vendor bundle.

## Commands

Run from `gemini-4-neon/`:

```bash
npm ci
npm test
npm run build:vendor
npm run verify:browser
npm run render
```

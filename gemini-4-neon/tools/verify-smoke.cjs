#!/usr/bin/env node
/**
 * Smoke-render verification script for 《千里江山》.
 *
 * Runs `npm run render -- --seconds 3 --out <tmp>` (or invokes tools/render.cjs)
 * and independently probes the output MP4 with `ffprobe`, asserting:
 *   - 1920x1080 video stream (yuv420p)
 *   - 30fps frame rate
 *   - ~3.0s duration
 *   - 1 video stream + 1 audio stream
 *
 * Usage (from gemini-4-neon/):
 *   npm run verify:smoke
 *
 * Prerequisites / install commands:
 *   Chromium (Playwright): npx playwright install --with-deps chromium
 *   ffmpeg / ffprobe:      sudo apt-get install -y ffmpeg   (Debian/Ubuntu)
 *                          brew install ffmpeg              (macOS)
 */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const render = require('./render.cjs');

const GROUP_DIR = path.resolve(__dirname, '..');
const RENDER_SCRIPT = path.join(__dirname, 'render.cjs');
const DEFAULT_SMOKE_OUT = path.join(GROUP_DIR, 'out', 'smoke-verify-3s.mp4');
const SMOKE_SECONDS = 3;
const EXPECTED_WIDTH = 1920;
const EXPECTED_HEIGHT = 1080;
const EXPECTED_FPS = 30;

function runSmokeVerify(options) {
  const opts = options || {};
  const outPath = opts.outPath || DEFAULT_SMOKE_OUT;
  const env = opts.env || process.env;
  const ffprobePath = env.FFPROBE_PATH || 'ffprobe';

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  if (fs.existsSync(outPath)) {
    fs.unlinkSync(outPath);
  }

  console.log(`[verify:smoke] Running 3s 1080p render -> ${path.relative(GROUP_DIR, outPath)} ...`);
  const renderRes = spawnSync(
    process.execPath,
    [RENDER_SCRIPT, '--seconds', String(SMOKE_SECONDS), '--out', outPath],
    {
      cwd: GROUP_DIR,
      env,
      stdio: 'inherit'
    }
  );

  if (renderRes.error) {
    throw new Error(`Failed to spawn render script: ${renderRes.error.message}`);
  }
  assert.equal(renderRes.status, 0, `3s smoke render exited with code ${renderRes.status}`);
  assert.ok(fs.existsSync(outPath), `Expected rendered MP4 to exist at ${outPath}`);

  const stat = fs.statSync(outPath);
  assert.ok(stat.size > 10000, `Rendered MP4 looks too small (${stat.size} bytes)`);

  const probeData = render.runFfprobe(outPath, ffprobePath);
  const validation = render.validateProbeData(probeData, {
    width: EXPECTED_WIDTH,
    height: EXPECTED_HEIGHT,
    fps: EXPECTED_FPS,
    duration: SMOKE_SECONDS,
    durationTolerance: 0.25,
    fpsTolerance: 0.1
  });

  assert.equal(
    validation.ok,
    true,
    `ffprobe verification failed: ${validation.errors.join('; ')}`
  );

  return {
    outPath,
    bytes: stat.size,
    summary: validation.summary
  };
}

if (require.main === module) {
  try {
    const res = runSmokeVerify();
    console.log(
      `[verify:smoke] PASS: ${res.summary.width}x${res.summary.height} @ ${res.summary.fps}fps, ` +
      `duration=${res.summary.duration}s, streams=${res.summary.videoStreams}v/${res.summary.audioStreams}a ` +
      `(${res.summary.videoCodec}/${res.summary.audioCodec}, ${res.summary.pixFmt}), size=${res.bytes} bytes`
    );
  } catch (err) {
    console.error('[verify:smoke] FAIL:', err && err.stack ? err.stack : err);
    process.exit(1);
  }
}

module.exports = {
  SMOKE_SECONDS,
  EXPECTED_WIDTH,
  EXPECTED_HEIGHT,
  EXPECTED_FPS,
  DEFAULT_SMOKE_OUT,
  runSmokeVerify
};

#!/usr/bin/env node
/**
 * Comprehensive Playwright `file://` browser verification suite for 《千里江山》.
 *
 * Usage (from gemini-4-neon/):
 *   npm run verify:browser
 *   node tools/verify-browser.cjs --screenshots-dir evidence
 *   node tools/verify-browser.cjs --no-screenshots
 *
 * Prerequisites / install commands:
 *   Chromium (Playwright): npx playwright install --with-deps chromium
 *   ffmpeg (for render):   sudo apt-get install -y ffmpeg   (Debian/Ubuntu)
 *                          brew install ffmpeg              (macOS)
 */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const showcaseContract = require('../01-qianli-jiangshan/contracts/showcase.js');

const GROUP_DIR = path.resolve(__dirname, '..');
const INDEX_PATH = path.join(GROUP_DIR, '01-qianli-jiangshan', 'index.html');
const DEFAULT_SCREENSHOTS_DIR = path.join(GROUP_DIR, 'evidence');
const MIN_TERRAIN_CLEARANCE = 12;
const MAX_SCREENSHOT_BYTES = 300 * 1024; // <= 300KB per evidence screenshot

const ACT_SAMPLES = Object.freeze([
  { t: 20, act: '入山', actIndex: 0, filename: 'act1-rushan-t20.jpg' },
  { t: 90, act: '神游', actIndex: 1, filename: 'act2-shenyou-t90.jpg' },
  { t: 160, act: '归隐', actIndex: 2, filename: 'act3-guiyin-t160.jpg' }
]);

const BOUNDARY_SAMPLES = Object.freeze([
  { t: 54.99, act: '入山', actIndex: 0 },
  { t: 55, act: '神游', actIndex: 1 },
  { t: 134.99, act: '神游', actIndex: 1 },
  { t: 135, act: '归隐', actIndex: 2 }
]);

function parseArgs(argv) {
  const args = Array.isArray(argv) ? argv : [];
  let screenshotsDir = DEFAULT_SCREENSHOTS_DIR;
  let saveScreenshots = true;
  let help = false;

  for (let i = 0; i < args.length; i += 1) {
    const raw = args[i];
    if (raw === '--') continue;
    if (raw === '--help' || raw === '-h') {
      help = true;
    } else if (raw === '--no-screenshots') {
      saveScreenshots = false;
    } else if (raw === '--screenshots-dir') {
      if (i + 1 >= args.length) {
        throw new Error('Missing value for --screenshots-dir');
      }
      i += 1;
      screenshotsDir = path.resolve(process.cwd(), args[i]);
    } else if (raw.startsWith('--screenshots-dir=')) {
      const val = raw.slice('--screenshots-dir='.length);
      if (!val.trim()) throw new Error('Invalid --screenshots-dir value');
      screenshotsDir = path.resolve(process.cwd(), val);
    } else {
      throw new Error(`Unknown argument: ${raw}`);
    }
  }

  return { help, saveScreenshots, screenshotsDir };
}

function assertFiniteCameraPose(camera, label) {
  assert.ok(camera && typeof camera === 'object', `${label}: camera pose must exist`);
  for (const vecKey of ['position', 'target', 'direction']) {
    const v = camera[vecKey];
    assert.ok(v && typeof v === 'object', `${label}: camera.${vecKey} must exist`);
    assert.ok(Number.isFinite(v.x), `${label}: camera.${vecKey}.x must be finite`);
    assert.ok(Number.isFinite(v.y), `${label}: camera.${vecKey}.y must be finite`);
    assert.ok(Number.isFinite(v.z), `${label}: camera.${vecKey}.z must be finite`);
  }
  assert.ok(Number.isFinite(camera.roll), `${label}: camera.roll must be finite`);
  assert.ok(Number.isFinite(camera.fov) && camera.fov > 10 && camera.fov < 120, `${label}: camera.fov must be valid`);
  assert.ok(Number.isFinite(camera.speed) && camera.speed >= 0, `${label}: camera.speed must be finite >= 0`);
  assert.ok(Number.isFinite(camera.clearance), `${label}: camera.clearance must be finite`);
}

/**
 * Analyze a flat RGBA pixel array (values 0..255) for non-blank & non-uniformity.
 */
function analyzeFramePixels(rgba) {
  if (!rgba || typeof rgba.length !== 'number' || rgba.length < 4 || rgba.length % 4 !== 0) {
    throw new TypeError('analyzeFramePixels expects a non-empty RGBA array with length divisible by 4');
  }
  const pixelCount = rgba.length / 4;
  let sumLum = 0;
  let sumLumSq = 0;
  let nonBlackCount = 0;
  let minLum = 255;
  let maxLum = 0;
  const colorBuckets = new Set();

  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sumLum += lum;
    sumLumSq += lum * lum;
    if (lum > 4) nonBlackCount += 1;
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
    // Quantize to 4-bit per channel buckets to count visual diversity
    const bucket = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    colorBuckets.add(bucket);
  }

  const meanLum = sumLum / pixelCount;
  const variance = Math.max(0, sumLumSq / pixelCount - meanLum * meanLum);
  const stdDevLum = Math.sqrt(variance);
  const nonBlackRatio = nonBlackCount / pixelCount;

  return {
    pixelCount,
    meanLum,
    stdDevLum,
    minLum,
    maxLum,
    nonBlackRatio,
    distinctColorBuckets: colorBuckets.size,
    isNonBlank: nonBlackRatio > 0.5 && meanLum > 8 && meanLum < 252,
    isNonUniform: stdDevLum > 5 && colorBuckets.size >= 8
  };
}

/**
 * Compute mean absolute RGB difference (0..255) between two equal-sized RGBA buffers.
 */
function computeFrameDiff(rgbaA, rgbaB) {
  if (!rgbaA || !rgbaB || rgbaA.length !== rgbaB.length || rgbaA.length === 0 || rgbaA.length % 4 !== 0) {
    throw new TypeError('computeFrameDiff expects two equal-length non-empty RGBA arrays');
  }
  const pixelCount = rgbaA.length / 4;
  let sumAbs = 0;
  for (let i = 0; i < rgbaA.length; i += 4) {
    sumAbs += Math.abs(rgbaA[i] - rgbaB[i]);
    sumAbs += Math.abs(rgbaA[i + 1] - rgbaB[i + 1]);
    sumAbs += Math.abs(rgbaA[i + 2] - rgbaB[i + 2]);
  }
  return sumAbs / (pixelCount * 3);
}

async function sampleCanvasRgba(page, sampleW, sampleH) {
  return page.evaluate(({ w, h }) => {
    const src = document.getElementById('cinema-canvas');
    if (!src) throw new Error('Missing #cinema-canvas');
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d');
    ctx.drawImage(src, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    return Array.from(data);
  }, { w: sampleW, h: sampleH });
}

async function runVerification(options) {
  const opts = Object.assign({
    saveScreenshots: true,
    screenshotsDir: DEFAULT_SCREENSHOTS_DIR
  }, options || {});

  const { chromium } = require('playwright');
  const indexUrl = pathToFileURL(INDEX_PATH).href;

  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist'
    ]
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1
    });
    const page = await context.newPage();

    const consoleErrors = [];
    const pageErrors = [];
    const networkRequests = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message || String(err));
    });
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('file://') && !url.startsWith('data:')) {
        networkRequests.push(url);
      }
    });

    // 1. Load file:// with zero network requests and zero errors
    await page.goto(indexUrl, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__showcase && window.__showcase.getState().ready), {
      timeout: 20000
    });

    const handleCheck = await page.evaluate(() => {
      const s = window.__showcase;
      return {
        methods: {
          seek: typeof s.seek === 'function',
          getState: typeof s.getState === 'function',
          pause: typeof s.pause === 'function',
          play: typeof s.play === 'function',
          renderFrame: typeof s.renderFrame === 'function'
        },
        state: s.getState()
      };
    });
    assert.deepEqual(handleCheck.methods, {
      seek: true,
      getState: true,
      pause: true,
      play: true,
      renderFrame: true
    }, '__showcase must expose seek, getState, pause, play, renderFrame');
    assert.equal(handleCheck.state.ready, true, 'initial state must be ready');
    assert.equal(handleCheck.state.webglAvailable, true, 'WebGL must be available');
    showcaseContract.assertShowcaseState(handleCheck.state);

    // Dismiss start overlay via user click then pause so HUD is visible and interactive
    await page.click('#btn-start');
    const afterStart = await page.evaluate(() => window.__showcase.getState());
    assert.equal(afterStart.playing, true, 'clicking #btn-start must start playback');
    await page.click('#btn-play-pause');
    const afterInitialPause = await page.evaluate(() => window.__showcase.getState());
    assert.equal(afterInitialPause.playing, false, 'clicking #btn-play-pause must pause playback');

    // 2. Verify Act 1 (t=20), Act 2 (t=90), Act 3 (t=160): state, camera, clearance, audio/score, pixels & screenshots
    if (opts.saveScreenshots) {
      fs.mkdirSync(opts.screenshotsDir, { recursive: true });
    }

    const actFrames = [];
    const savedScreenshots = [];

    for (const sample of ACT_SAMPLES) {
      const state = await page.evaluate((t) => {
        window.__showcase.pause();
        window.__showcase.seek(t);
        return window.__showcase.getState();
      }, sample.t);

      showcaseContract.assertShowcaseState(state);
      assert.equal(state.time, sample.t, `seek(${sample.t}) time mismatch`);
      assert.equal(state.act, sample.act, `seek(${sample.t}) act mismatch`);
      assert.equal(state.actIndex, sample.actIndex, `seek(${sample.t}) actIndex mismatch`);
      assertFiniteCameraPose(state.camera, `t=${sample.t}`);
      assert.ok(
        typeof state.terrainClearance === 'number' && state.terrainClearance >= MIN_TERRAIN_CLEARANCE,
        `t=${sample.t}: terrainClearance (${state.terrainClearance}) must be >= ${MIN_TERRAIN_CLEARANCE}`
      );
      assert.equal(state.score.position, sample.t, `t=${sample.t}: score.position must equal ${sample.t}`);
      assert.equal(state.audio.position, sample.t, `t=${sample.t}: audio.position must equal ${sample.t}`);

      // Sample rendered WebGL canvas pixels and verify non-blank & non-uniform
      const rgba = await sampleCanvasRgba(page, 64, 36);
      const stats = analyzeFramePixels(rgba);
      assert.equal(stats.isNonBlank, true, `t=${sample.t}: rendered frame appears blank (meanLum=${stats.meanLum.toFixed(2)}, nonBlack=${stats.nonBlackRatio.toFixed(2)})`);
      assert.equal(stats.isNonUniform, true, `t=${sample.t}: rendered frame appears uniform (stdDev=${stats.stdDevLum.toFixed(2)}, buckets=${stats.distinctColorBuckets})`);
      actFrames.push({ sample, rgba, stats });

      if (opts.saveScreenshots) {
        await page.evaluate((t) => window.__showcase.renderFrame(t, { hideHud: true }), sample.t);
        const outPath = path.join(opts.screenshotsDir, sample.filename);
        const buf = await page.screenshot({
          path: outPath,
          type: 'jpeg',
          quality: 82
        });
        assert.ok(
          buf.byteLength > 2048 && buf.byteLength <= MAX_SCREENSHOT_BYTES,
          `Screenshot ${sample.filename} size ${buf.byteLength} bytes must be in (2KB, ${MAX_SCREENSHOT_BYTES}B]`
        );
        savedScreenshots.push({ file: sample.filename, bytes: buf.byteLength });
        await page.evaluate((t) => window.__showcase.renderFrame(t, { hideHud: false }), sample.t);
      }
    }

    // Verify rendered pixels differ meaningfully between every pair of acts
    const diffPairs = [
      [0, 1],
      [1, 2],
      [0, 2]
    ];
    const diffs = [];
    for (const [i, j] of diffPairs) {
      const d = computeFrameDiff(actFrames[i].rgba, actFrames[j].rgba);
      assert.ok(
        d > 5.0,
        `Expected rendered pixels to differ between Act ${i + 1} (t=${actFrames[i].sample.t}) and Act ${j + 1} (t=${actFrames[j].sample.t}), got meanAbsDiff=${d.toFixed(2)}`
      );
      diffs.push({
        pair: `act${i + 1}-vs-act${j + 1}`,
        meanAbsDiff: Number(d.toFixed(2))
      });
    }

    // 3. Verify HUD elements are present, visible, and clickable
    const hudSelectors = [
      '#cinema-hud',
      '#btn-play-pause',
      '#timeline-scrubber',
      '[data-act-time="0"]',
      '[data-act-time="55"]',
      '[data-act-time="135"]',
      '#btn-mute',
      '#volume-slider'
    ];
    for (const sel of hudSelectors) {
      await page.waitForSelector(sel, { state: 'visible', timeout: 5000 });
    }

    // Play/pause toggle
    await page.click('#btn-play-pause');
    assert.equal((await page.evaluate(() => window.__showcase.getState())).playing, true, 'HUD play button must start playback');
    await page.click('#btn-play-pause');
    assert.equal((await page.evaluate(() => window.__showcase.getState())).playing, false, 'HUD pause button must pause playback');

    // Act jump buttons
    for (const jump of [
      { sel: '[data-act-time="55"]', t: 55, act: '神游', actIndex: 1 },
      { sel: '[data-act-time="135"]', t: 135, act: '归隐', actIndex: 2 },
      { sel: '[data-act-time="0"]', t: 0, act: '入山', actIndex: 0 }
    ]) {
      await page.click(jump.sel);
      const st = await page.evaluate(() => window.__showcase.getState());
      assert.equal(st.time, jump.t, `Act button ${jump.sel} must seek to ${jump.t}`);
      assert.equal(st.act, jump.act, `Act button ${jump.sel} must set act=${jump.act}`);
      assert.equal(st.actIndex, jump.actIndex, `Act button ${jump.sel} must set actIndex=${jump.actIndex}`);
    }

    // Scrubber
    await page.locator('#timeline-scrubber').evaluate((el) => {
      el.value = '75';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const afterScrub = await page.evaluate(() => window.__showcase.getState());
    assert.equal(afterScrub.time, 75, 'scrubber must seek to 75s');
    assert.equal(afterScrub.score.position, 75, 'scrubber must sync score.position');
    assert.equal(afterScrub.audio.position, 75, 'scrubber must sync audio.position');

    // Mute toggle & volume slider
    await page.click('#btn-mute');
    assert.equal((await page.evaluate(() => window.__showcase.getState())).audio.muted, true, 'mute button must mute');
    await page.click('#btn-mute');
    assert.equal((await page.evaluate(() => window.__showcase.getState())).audio.muted, false, 'second mute click must unmute');

    await page.locator('#volume-slider').evaluate((el) => {
      el.value = '0.42';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const afterVol = await page.evaluate(() => window.__showcase.getState());
    assert.ok(Math.abs(afterVol.audio.volume - 0.42) < 0.01, 'volume slider must update audio.volume to 0.42');

    // 4. Repeated seek reproduces identical state & pixels
    await page.evaluate(() => {
      window.__showcase.pause();
      window.__showcase.seek(90);
    });
    const firstState90 = await page.evaluate(() => window.__showcase.getState());
    const firstPixels90 = await sampleCanvasRgba(page, 32, 18);

    await page.evaluate(() => {
      window.__showcase.seek(15);
      window.__showcase.seek(90);
    });
    const secondState90 = await page.evaluate(() => window.__showcase.getState());
    const secondPixels90 = await sampleCanvasRgba(page, 32, 18);

    const renderedState90 = await page.evaluate(() => window.__showcase.renderFrame(90));

    assert.deepEqual(secondState90, firstState90, 'repeated seek(90) must reproduce identical getState()');
    assert.deepEqual(renderedState90.camera, firstState90.camera, 'renderFrame(90) must match seek(90) camera');
    assert.deepEqual(renderedState90.score, firstState90.score, 'renderFrame(90) must match seek(90) score');
    assert.equal(computeFrameDiff(firstPixels90, secondPixels90), 0, 'repeated seek(90) must reproduce identical canvas pixels');

    // 5. Act boundary precision: 54.99, 55, 134.99, 135
    for (const b of BOUNDARY_SAMPLES) {
      const st = await page.evaluate((t) => window.__showcase.seek(t), b.t);
      showcaseContract.assertShowcaseState(st);
      assert.equal(st.time, b.t, `boundary t=${b.t} time`);
      assert.equal(st.act, b.act, `boundary t=${b.t} act`);
      assert.equal(st.actIndex, b.actIndex, `boundary t=${b.t} actIndex`);
      assertFiniteCameraPose(st.camera, `boundary t=${b.t}`);
      assert.ok(st.terrainClearance >= MIN_TERRAIN_CLEARANCE, `boundary t=${b.t} clearance >= ${MIN_TERRAIN_CLEARANCE}`);
      assert.equal(st.score.position, b.t, `boundary t=${b.t} score.position`);
      assert.equal(st.audio.position, b.t, `boundary t=${b.t} audio.position`);
    }

    // 6. Ending settles: 179.9 and 180 are stable, no loop
    const st1799 = await page.evaluate(() => window.__showcase.seek(179.9));
    showcaseContract.assertShowcaseState(st1799);
    assert.equal(st1799.time, 179.9);
    assert.equal(st1799.act, '归隐');
    assert.equal(st1799.actIndex, 2);
    assert.equal(st1799.ended, false, 't=179.9 should not yet be ended');
    assert.equal(st1799.epilogueOpacity, 1, 'epilogue must be visible at 179.9s');
    assertFiniteCameraPose(st1799.camera, 't=179.9');
    assert.ok(st1799.terrainClearance >= MIN_TERRAIN_CLEARANCE);

    const st180 = await page.evaluate(() => window.__showcase.seek(180));
    showcaseContract.assertShowcaseState(st180);
    assert.equal(st180.time, 180);
    assert.equal(st180.act, '归隐');
    assert.equal(st180.actIndex, 2);
    assert.equal(st180.ended, true, 't=180 must settle in ended state');
    assert.equal(st180.playing, false, 't=180 must not keep playing/looping');
    assert.equal(st180.epilogueOpacity, 1, 'epilogue must remain visible at 180s');
    await page.waitForSelector('#btn-replay', { state: 'visible', timeout: 5000 });

    // Wait briefly and confirm state stays settled at 180 (no loop)
    await page.waitForTimeout(350);
    const st180Later = await page.evaluate(() => window.__showcase.getState());
    assert.equal(st180Later.time, 180, 'ending must stay at 180s without looping');
    assert.equal(st180Later.ended, true, 'ending must remain ended=true');
    assert.equal(st180Later.playing, false, 'ending must remain playing=false');
    assert.deepEqual(st180Later.camera, st180.camera, 'ending camera pose must remain stable');

    // Final error & network checks on main page
    assert.deepEqual(consoleErrors, [], `Expected zero console errors, got: ${consoleErrors.join('; ')}`);
    assert.deepEqual(pageErrors, [], `Expected zero page errors, got: ${pageErrors.join('; ')}`);
    assert.deepEqual(networkRequests, [], `Expected zero network requests, got: ${networkRequests.join(', ')}`);

    // 7. WebGL unavailable fallback page produces explicit error UI without uncaught errors
    const noGlPage = await context.newPage();
    const noGlPageErrors = [];
    noGlPage.on('pageerror', (err) => noGlPageErrors.push(err.message || String(err)));
    await noGlPage.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = function () { return null; };
    });
    await noGlPage.goto(indexUrl, { waitUntil: 'load' });
    await noGlPage.waitForSelector('#error-overlay.is-visible', { timeout: 5000 });
    const noGlState = await noGlPage.evaluate(() => window.__showcase.getState());
    assert.equal(noGlState.webglAvailable, false);
    assert.equal(noGlState.ready, false);
    assert.deepEqual(noGlPageErrors, [], 'WebGL fallback must not throw uncaught page errors');

    return {
      ok: true,
      acts: actFrames.map((f) => ({
        t: f.sample.t,
        act: f.sample.act,
        meanLum: Number(f.stats.meanLum.toFixed(1)),
        stdDevLum: Number(f.stats.stdDevLum.toFixed(1)),
        buckets: f.stats.distinctColorBuckets
      })),
      diffs,
      screenshots: savedScreenshots
    };
  } finally {
    await browser.close();
  }
}

async function main() {
  const cfg = parseArgs(process.argv.slice(2));
  if (cfg.help) {
    console.log('Usage: node tools/verify-browser.cjs [--screenshots-dir <dir>] [--no-screenshots]');
    return;
  }

  const result = await runVerification(cfg);
  console.log('[verify:browser] PASS: file:// browser verification succeeded.');
  console.log('[verify:browser] Acts:', JSON.stringify(result.acts));
  console.log('[verify:browser] Inter-act pixel diffs:', JSON.stringify(result.diffs));
  if (result.screenshots.length > 0) {
    console.log('[verify:browser] Screenshots:', JSON.stringify(result.screenshots));
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[verify:browser] FAIL:', err && err.stack ? err.stack : err);
    process.exit(1);
  });
}

module.exports = {
  ACT_SAMPLES,
  BOUNDARY_SAMPLES,
  MIN_TERRAIN_CLEARANCE,
  MAX_SCREENSHOT_BYTES,
  parseArgs,
  assertFiniteCameraPose,
  analyzeFramePixels,
  computeFrameDiff,
  runVerification
};

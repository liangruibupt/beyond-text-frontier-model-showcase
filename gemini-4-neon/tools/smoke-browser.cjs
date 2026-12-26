#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const showcaseContract = require('../01-qianli-jiangshan/contracts/showcase.js');

const INDEX_PATH = path.resolve(__dirname, '..', '01-qianli-jiangshan', 'index.html');
const INDEX_URL = pathToFileURL(INDEX_PATH).href;

async function main() {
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
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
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

    await page.goto(INDEX_URL, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__showcase && window.__showcase.getState().ready), {
      timeout: 15000
    });

    // 1. Validate __showcase handle & initial state against T1 contract
    const handleCheck = await page.evaluate(() => {
      const s = window.__showcase;
      return {
        hasSeek: typeof s.seek === 'function',
        hasGetState: typeof s.getState === 'function',
        hasPause: typeof s.pause === 'function',
        hasPlay: typeof s.play === 'function',
        hasRenderFrame: typeof s.renderFrame === 'function',
        state: s.getState()
      };
    });

    assert.equal(handleCheck.hasSeek, true, '__showcase.seek must be a function');
    assert.equal(handleCheck.hasGetState, true, '__showcase.getState must be a function');
    assert.equal(handleCheck.hasPause, true, '__showcase.pause must be a function');
    assert.equal(handleCheck.hasPlay, true, '__showcase.play must be a function');
    assert.equal(handleCheck.hasRenderFrame, true, '__showcase.renderFrame must be a function');
    assert.equal(handleCheck.state.ready, true, 'initial state must be ready');
    assert.equal(handleCheck.state.webglAvailable, true, 'WebGL must be available');
    showcaseContract.assertShowcaseState(handleCheck.state);

    // 2. Verify 16:9 framing & letterbox resize handling
    const box1080 = await page.locator('#stage').boundingBox();
    assert.ok(box1080 && Math.abs(box1080.width / box1080.height - 16 / 9) < 0.01, '1920x1080 stage must be 16:9');

    await page.setViewportSize({ width: 1280, height: 900 });
    const boxLetterbox = await page.locator('#stage').boundingBox();
    assert.ok(
      boxLetterbox && Math.abs(boxLetterbox.width / boxLetterbox.height - 16 / 9) < 0.01,
      'resized stage must preserve 16:9 letterboxing'
    );
    await page.setViewportSize({ width: 1920, height: 1080 });

    // 3. Verify __showcase.seek(0 | 55 | 135 | 179.9) acts & terrain clearance
    const expectedSeeks = [
      { t: 0, act: '入山', actIndex: 0 },
      { t: 55, act: '神游', actIndex: 1 },
      { t: 135, act: '归隐', actIndex: 2 },
      { t: 179.9, act: '归隐', actIndex: 2 }
    ];
    for (const item of expectedSeeks) {
      const st = await page.evaluate((sec) => {
        window.__showcase.pause();
        return window.__showcase.seek(sec);
      }, item.t);
      showcaseContract.assertShowcaseState(st);
      assert.equal(st.time, item.t, `seek(${item.t}) time`);
      assert.equal(st.act, item.act, `seek(${item.t}) act`);
      assert.equal(st.actIndex, item.actIndex, `seek(${item.t}) actIndex`);
      assert.ok(typeof st.terrainClearance === 'number' && st.terrainClearance >= 12, `seek(${item.t}) clearance >= 12`);
    }

    // 4. Verify determinism: repeated seeks & renderFrame to same time yield identical camera/score state
    const det = await page.evaluate(() => {
      window.__showcase.pause();
      const s1 = window.__showcase.seek(72.5);
      window.__showcase.seek(12.0);
      const s2 = window.__showcase.seek(72.5);
      const s3 = window.__showcase.renderFrame(72.5);
      return { s1, s2, s3 };
    });
    assert.deepEqual(det.s1.camera, det.s2.camera, 'two seeks to same t must give identical camera pose');
    assert.deepEqual(det.s1.score, det.s2.score, 'two seeks to same t must give identical score state');
    assert.deepEqual(det.s1.camera, det.s3.camera, 'renderFrame(t) must match seek(t) camera pose');
    assert.deepEqual(det.s1.score, det.s3.score, 'renderFrame(t) must match seek(t) score state');

    // 5. Verify HUD controls exist and respond
    await page.evaluate(() => window.__showcase.seek(0));
    await page.click('#btn-start');
    const afterStart = await page.evaluate(() => window.__showcase.getState());
    assert.equal(afterStart.playing, true, 'clicking #btn-start must start playback');

    // Play/Pause toggle
    await page.click('#btn-play-pause');
    const afterPause = await page.evaluate(() => window.__showcase.getState());
    assert.equal(afterPause.playing, false, 'clicking #btn-play-pause must pause');

    // Act-jump buttons
    await page.click('[data-act-time="55"]');
    const afterAct2 = await page.evaluate(() => window.__showcase.getState());
    assert.equal(afterAct2.time, 55, '神游 button must seek to 55s');
    assert.equal(afterAct2.act, '神游', '神游 button must activate 神游');

    await page.click('[data-act-time="135"]');
    const afterAct3 = await page.evaluate(() => window.__showcase.getState());
    assert.equal(afterAct3.time, 135, '归隐 button must seek to 135s');
    assert.equal(afterAct3.act, '归隐', '归隐 button must activate 归隐');

    await page.click('[data-act-time="0"]');
    const afterAct1 = await page.evaluate(() => window.__showcase.getState());
    assert.equal(afterAct1.time, 0, '入山 button must seek to 0s');
    assert.equal(afterAct1.act, '入山', '入山 button must activate 入山');

    // Scrubber input
    await page.locator('#timeline-scrubber').evaluate((el) => {
      el.value = '88';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const afterScrub = await page.evaluate(() => window.__showcase.getState());
    assert.equal(afterScrub.time, 88, 'scrubber must seek to 88s');

    // Mute toggle & volume slider
    await page.click('#btn-mute');
    const afterMute = await page.evaluate(() => window.__showcase.getState());
    assert.equal(afterMute.audio.muted, true, 'mute button must mute audio');

    await page.locator('#volume-slider').evaluate((el) => {
      el.value = '0.45';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const afterVol = await page.evaluate(() => window.__showcase.getState());
    assert.ok(Math.abs(afterVol.audio.volume - 0.45) < 0.01, 'volume slider must set volume to 0.45');
    assert.equal(afterVol.audio.muted, false, 'raising volume must unmute');

    // Ending settle + epilogue + replay button
    const atEnd = await page.evaluate(() => window.__showcase.seek(180));
    assert.equal(atEnd.ended, true, 'seeking to 180s must settle in ended state');
    assert.equal(atEnd.playing, false, 'ending must settle rather than looping');
    assert.equal(atEnd.epilogueOpacity, 1, 'epilogue must be fully visible at 180s');
    await page.waitForSelector('#btn-replay', { state: 'visible', timeout: 3000 });

    await page.click('#btn-replay');
    const afterReplay = await page.evaluate(() => window.__showcase.getState());
    assert.equal(afterReplay.playing, true, 'replay button must restart playback');
    assert.ok(afterReplay.time < 5, 'replay button must reset timeline to start');

    // Pause cleanly before checking errors
    await page.evaluate(() => window.__showcase.pause());

    assert.deepEqual(consoleErrors, [], `Expected zero console errors, got: ${consoleErrors.join('; ')}`);
    assert.deepEqual(pageErrors, [], `Expected zero page errors, got: ${pageErrors.join('; ')}`);
    assert.deepEqual(networkRequests, [], `Expected zero network requests, got: ${networkRequests.join(', ')}`);

    // 6. Verify explicit WebGL-unavailable error UI on a separate page
    const noGlPage = await context.newPage();
    const noGlPageErrors = [];
    noGlPage.on('pageerror', (err) => noGlPageErrors.push(err.message || String(err)));
    await noGlPage.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = function () { return null; };
    });
    await noGlPage.goto(INDEX_URL, { waitUntil: 'load' });
    await noGlPage.waitForSelector('#error-overlay.is-visible', { timeout: 5000 });
    const noGlState = await noGlPage.evaluate(() => window.__showcase.getState());
    assert.equal(noGlState.webglAvailable, false, 'fallback state must report webglAvailable=false');
    assert.equal(noGlState.ready, false, 'fallback state must report ready=false');
    assert.deepEqual(noGlPageErrors, [], 'WebGL fallback must not throw uncaught page errors');

    console.log('PASS: file:// cinema smoke check succeeded (zero console errors, zero network requests, deterministic __showcase, HUD + WebGL fallback verified).');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});

const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function main() {
  const outputDir = path.resolve('evidence/T7');
  await mkdir(outputDir, { recursive: true });
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader'] });

  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      window.audioProbe = { contexts: 0, sources: [], gains: [] };
      window.AudioContext = class {
        constructor() {
          window.audioProbe.contexts++;
          this.state = 'running';
          this.currentTime = 0;
          this.sampleRate = 1000;
          this.destination = {};
        }
        createGain() {
          const gain = { gain: { value: 1 }, connect() {} };
          window.audioProbe.gains.push(gain);
          return gain;
        }
        createBuffer(channels, length) {
          const samples = new Float32Array(length);
          return { getChannelData: () => samples };
        }
        createBufferSource() {
          const source = { connect() {}, disconnect() {}, start() {}, stop() { this.stopped = true; } };
          window.audioProbe.sources.push(source);
          return source;
        }
        resume() { return Promise.resolve(); }
        close() { return Promise.resolve(); }
      };
    });
    await page.goto(pathToFileURL(path.resolve('01-qianli-jiangshan/index.html')).href);
    const result = await page.evaluate(() => {
      const before = window.__showcase.getState();
      window.__showcase.play();
      const playing = window.__showcase.getState().playing;
      window.__showcase.pause();
      const first = window.__showcase.seek(55);
      window.__showcase.seek(135);
      const repeated = window.__showcase.seek(55);
      return {
        before,
        first,
        repeated,
        playing,
        paused: window.__showcase.getState().playing,
        hasThree: Boolean(window.SHOWCASE_THREE?.THREE),
        contexts: window.audioProbe.contexts
      };
    });

    assert.equal(new URL(page.url()).protocol, 'file:');
    assert.equal(result.before.time, 0);
    assert.equal(result.first.act, 'crossing');
    assert.deepEqual(result.first, result.repeated);
    assert.equal(result.first.audioPosition, 55);
    assert.ok(result.first.clearance >= 5 - 1e-8);
    assert.equal(result.first.camera.position.length, 3);
    assert.equal(result.playing, true);
    assert.equal(result.paused, false);
    assert.equal(result.hasThree, true);
    assert.equal(result.contexts, 0);
    assert.equal(await page.locator('#start').isVisible(), true);
    await page.locator('#begin').click();
    assert.equal(await page.locator('#start').isVisible(), false);
    assert.equal(await page.evaluate(() => window.audioProbe.contexts), 1);
    assert.ok(await page.evaluate(() => window.audioProbe.sources.length > 0));
    await page.locator('#toggle').click();
    assert.equal(await page.evaluate(() => window.__showcase.getState().playing), false);
    for (const [time, act, label] of [[20, 'opening', 'opening'], [90, 'crossing', 'crossing'], [150, 'arrival', 'arrival']]) {
      await page.locator('#scrub').fill(String(time));
      const state = await page.evaluate(() => window.__showcase.getState());
      assert.equal(state.time, time);
      assert.equal(state.act, act);
      assert.equal(state.audioPosition, time);
      assert.equal(state.audioEnabled, true);
      assert.equal(state.playing, false);
      assert.ok(state.clearance >= 5 - 1e-8);
      assert.ok([...state.camera.position, ...state.camera.target, ...state.camera.quaternion, state.camera.bank].every(Number.isFinite));
      assert.ok(Math.abs(Math.hypot(...state.camera.quaternion) - 1) < 1e-10);
      assert.equal(await page.locator('#scrub').inputValue(), String(time));
      assert.equal(await page.locator('#time').textContent(), `${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')} / 3:00`);
      await page.screenshot({ path: path.join(outputDir, `${label}.png`) });
    }
    await page.locator('#toggle').click();
    assert.equal(await page.evaluate(() => window.__showcase.getState().playing), true);
    await page.evaluate(() => window.__showcase.seek(135));
    assert.equal(await page.evaluate(() => window.__showcase.getState().act), 'arrival');
    assert.ok(await page.evaluate(() => window.audioProbe.sources.some(source => source.stopped)));
    await page.locator('#mute').click();
    assert.equal(await page.evaluate(() => window.audioProbe.gains[0].gain.value), 0);
    assert.equal(await page.evaluate(() => window.__showcase.getState().muted), true);
    await page.locator('#mute').click();
    await page.locator('#volume').fill('0.4');
    assert.equal(await page.evaluate(() => window.audioProbe.gains[0].gain.value), 0.4);
    assert.equal(await page.evaluate(() => window.__showcase.getState().volume), 0.4);
    await page.evaluate(() => window.__showcase.seek(180));
    assert.equal(await page.locator('#epilogue').isVisible(), true);
    assert.equal(await page.evaluate(() => window.__showcase.play().playing), false);
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => window.__showcase.getState().t), 180);
    await page.locator('[data-jump="0"]').click();
    assert.equal(await page.locator('#epilogue').isVisible(), false);
    assert.equal(await page.evaluate(() => window.__showcase.getState().t), 0);
    const framing = await page.locator('#film').boundingBox();
    assert.ok(Math.abs(framing.width / framing.height - 16 / 9) < 0.01);
    await page.setViewportSize({ width: 800, height: 900 });
    const resized = await page.locator('#film').boundingBox();
    assert.ok(Math.abs(resized.width / resized.height - 16 / 9) < 0.01);
    assert.deepEqual(errors, []);
    console.log('file:// cinema: deterministic seek, gesture audio, controls, ending and framing passed');
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

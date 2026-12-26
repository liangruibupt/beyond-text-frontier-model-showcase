const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { devDependencies } = require('../package.json');
const { createRng } = require('../01-qianli-jiangshan/contracts/rng.js');

// Plays each voice through the live Web Audio graph and compares it with the offline renderer.
async function checkScore(page) {
  const caseDir = path.resolve(__dirname, '../01-qianli-jiangshan');
  await page.addScriptTag({ path: path.join(caseDir, 'score.js') });
  const parity = await page.evaluate(async () => {
    const { createSchedule, createPlayer, renderWav } = Qianli.score;
    const rate = 48000;
    const seconds = 4;
    const lead = 0.05 * rate;
    const rms = samples => Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);

    async function playLive(schedule, from) {
      const context = new OfflineAudioContext(1, seconds * rate + lead, rate);
      // It reports 'suspended' until rendering starts, and the player waits for 'running'.
      Object.defineProperty(context, 'state', { value: 'running' });
      const player = createPlayer(context, schedule);
      player.scheduleFrom(from);
      const buffer = await context.startRendering();
      player.stop();
      return buffer.getChannelData(0).slice(lead);
    }

    const results = [];
    for (const voice of new Set(createSchedule().events.map(event => event.voice))) {
      const pitched = !['water', 'wind'].includes(voice);
      const schedule = { events: [{ time: 0, duration: 16, voice, frequency: pitched ? 440 : 0, gain: 0.3 }] };
      const offline = renderWav(6 + seconds, rate, schedule);
      const live = await playLive(schedule, 0);
      const difference = live.map((x, n) => x - offline[n]);
      const joined = await playLive(schedule, 6);
      results.push({
        voice,
        error: rms(difference) / rms(offline.slice(0, live.length)),
        joinedLevel: rms(joined),
        expectedLevel: rms(offline.slice(6 * rate))
      });
    }
    return results;
  });

  await page.mouse.click(10, 10);
  const live = await page.evaluate(async () => {
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const context = new AudioContext();
    const player = Qianli.score.createPlayer(context);
    player.setVolume(0.5);
    player.scheduleFrom(106);
    await player.resume();
    const single = player.getState().voices;
    for (let i = 0; i < 100; i++) { player.scheduleFrom(106); await wait(4); }
    await wait(300);
    const afterSeeks = player.getState();
    player.setMuted(true);
    await wait(500);
    const muted = player.getState();
    player.stop();
    await wait(300);
    const stopped = player.getState();
    await context.close();
    return { single, afterSeeks, muted, stopped };
  });

  for (const { voice, error, joinedLevel, expectedLevel } of parity) {
    assert.ok(error < 0.002, `${voice}: live differs from offline by ${error}`);
    // A seek starts oscillators at a new phase and the room empty, so only the level is comparable.
    if (expectedLevel > 1e-3) {
      const ratio = joinedLevel / expectedLevel;
      assert.ok(ratio > 0.7 && ratio < 1.1, `${voice}: level after a seek is ${ratio} of offline`);
    }
  }
  assert.equal(parity.length, 8);
  const { single, afterSeeks, muted, stopped } = live;
  assert.ok(single > 0 && afterSeeks.voices > 0 && afterSeeks.voices <= single + 5, `${afterSeeks.voices} voices after 100 seeks, ${single} after one`);
  assert.ok(muted.muted && muted.volume === 0.5 && muted.time > afterSeeks.time);
  assert.deepEqual([stopped.playing, stopped.voices], [false, 0]);
  const worst = Math.max(...parity.map(({ error }) => error));
  console.log(`score: ${parity.length} voices, live matches offline within ${(worst * 100).toFixed(3)}% RMS; ` +
    `${single} voices after one seek, ${afterSeeks.voices} after 100 more, 0 after stop`);
}

async function main() {
  const root = path.resolve(__dirname, '..');
  const output = path.join(root, 'out/verify');
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    const errors = [];
    const requests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('request', request => requests.push(request.url()));
    await page.goto(pathToFileURL(path.join(root, '01-qianli-jiangshan/index.html')).href);

    const result = await page.evaluate(() => {
      const renderer = new THREE.WebGLRenderer();
      renderer.setClearColor(0xff0000);
      renderer.clear();
      const gl = renderer.getContext();
      const pixel = new Uint8Array(4);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      renderer.dispose();

      const random = Qianli.rng.createRng('terrain');
      const acts = [0, 54.999, 55, 134.999, 135, 180].map(t => __showcase.seek(t).act);
      __showcase.seek(20);
      return {
        revision: THREE.REVISION,
        moduleScripts: document.querySelectorAll('script[type="module"]').length,
        pixel: [...pixel],
        random: Array.from({ length: 8 }, () => random()),
        acts,
        playing: __showcase.play().playing
      };
    });
    await page.waitForFunction(() => __showcase.getState().time > 20.1);
    const paused = await page.evaluate(() => __showcase.pause());

    assert.equal(result.revision, devDependencies.three.split('.')[1]);
    assert.equal(result.moduleScripts, 0);
    assert.deepEqual(result.pixel, [255, 0, 0, 255]);
    const random = createRng('terrain');
    assert.deepEqual(result.random, Array.from({ length: 8 }, () => random()));
    assert.deepEqual(result.acts, ['rushan', 'rushan', 'shenyou', 'shenyou', 'guiyin', 'guiyin']);
    assert.equal(result.playing, true);
    assert.equal(paused.playing, false);
    assert.deepEqual(await page.evaluate(() => __showcase.getState()), paused);
    await checkScore(page);
    assert.deepEqual(requests.filter(url => !url.startsWith('file:')), []);
    assert.deepEqual(errors, []);
    await page.screenshot({ path: path.join(output, '01-qianli-jiangshan.png') });
    console.log(`01-qianli-jiangshan: file:// checks passed, ${requests.length} local requests, 0 remote`);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

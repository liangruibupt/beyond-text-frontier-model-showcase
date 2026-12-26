const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { devDependencies } = require('../package.json');
const { createRng } = require('../01-qianli-jiangshan/contracts/rng.js');

// Fixed viewpoints that show each motif; the film's own camera is a separate module.
const VIEWS = [
  ['rushan-bridge', 10, [-45, 16, 690], [-30, 14, 540]],
  ['rushan-ridges', 45, [20, 110, 470], [10, 90, 150]],
  ['shenyou-cliffs', 80, [-10, 170, 90], [-20, 130, -120]],
  ['shenyou-spire', 106, [-60, 240, -160], [95, 190, -390]],
  ['guiyin-lake', 170, [10, 14, -800], [15, 40, -1050]]
];

// Uses the page as a viewer would: start overlay, controls, ending, then frame stepping.
async function checkCinema(page, output) {
  const state = () => page.evaluate(() => __showcase.getState());
  const inSync = () => page.waitForFunction(() => {
    const { time, score } = __showcase.getState();
    return score.playing && Math.abs(score.time - time) < 0.15;
  });

  for (const [width, height] of [[1000, 1000], [1600, 500], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    const box = await page.locator('.stage').boundingBox();
    assert.ok(Math.abs(box.width / box.height - 16 / 9) < 0.01, `16:9 at ${width}x${height}`);
    assert.ok(Math.abs(box.x * 2 + box.width - width) < 2 && Math.abs(box.y * 2 + box.height - height) < 2, 'centred');
    assert.ok(Math.abs(box.width - width) < 1 || Math.abs(box.height - height) < 1, 'fills the window');
  }

  await page.evaluate(() => { __showcase.pause(); __showcase.seek(0); });
  await page.waitForSelector('#start:not(.prompt)');
  await page.screenshot({ path: path.join(output, 'page-start.jpg'), quality: 88 });
  assert.equal((await state()).score.audio, 'locked');
  await page.click('#start');
  await inSync();
  assert.equal(await page.isVisible('#start'), false);

  for (const [name, act, start] of [['归隐', 'guiyin', 135], ['入山', 'rushan', 0], ['神游', 'shenyou', 55]]) {
    await page.click(`#acts button:text("${name}")`);
    await inSync();
    const { time, ...jumped } = await state();
    assert.equal(jumped.act, act);
    assert.ok(time >= start && time < start + 30, `${name} is at ${time}`);
  }
  await page.click('#mute');
  assert.equal((await state()).muted, true);
  await page.click('#mute');
  await page.locator('#scrubber').fill('100');
  await inSync();
  assert.ok((await state()).time >= 100);

  const hudOpacity = value => page.waitForFunction(value => getComputedStyle(hud).opacity === value, value);
  await hudOpacity('0');
  await page.mouse.move(300, 300);
  await hudOpacity('1');
  await page.click('#play');
  const paused = await state();
  assert.deepEqual([paused.playing, paused.score.playing, paused.score.time], [false, false, paused.time]);
  await page.screenshot({ path: path.join(output, 'page-hud.jpg'), quality: 88 });

  await page.evaluate(() => { __showcase.seek(179); __showcase.play(); });
  await page.waitForFunction(() => __showcase.getState().time === 180);
  await page.waitForTimeout(500);
  const ended = await state();
  assert.deepEqual([ended.time, ended.playing, ended.score.playing], [180, false, false]);
  await hudOpacity('0');
  await page.screenshot({ path: path.join(output, 'page-ending.jpg'), quality: 88 });
  await page.mouse.move(310, 310);
  await page.click('#play');
  await inSync();
  assert.ok((await state()).time < 60, 'replays from the start');

  const frames = await page.evaluate(() => {
    const canvas = document.getElementById('view');
    const frame = t => ({ state: __showcase.renderFrameAt(t), pixels: canvas.toDataURL() });
    const [first, other, again] = [frame(106), frame(180), frame(106)];
    return {
      state: first.state,
      size: [canvas.width, canvas.height],
      sameState: JSON.stringify(first.state) === JSON.stringify(again.state),
      samePixels: first.pixels === again.pixels,
      changed: first.pixels !== other.pixels,
      hud: getComputedStyle(document.getElementById('hud')).display
    };
  });
  const { ready, playing, time } = frames.state;
  assert.deepEqual([ready, playing, time], [true, false, 106]);
  assert.deepEqual(frames.size, [1920, 1080]);
  assert.deepEqual([frames.sameState, frames.samePixels, frames.changed, frames.hud], [true, true, true, 'none']);
  await page.evaluate(() => __showcase.seek(0));
  console.log('cinema: start gesture, act jumps, scrubbing, mute, HUD hiding, ending and replay work; stepped frames are pixel-identical');
}

async function verifyScene(page, output) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(() => {
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(1280, 720);
    renderer.info.autoReset = false;
    document.body.replaceChildren(renderer.domElement);
    document.body.style.display = 'block';
    const world = Qianli.scene.createScene();
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 1, 3000);
    window.sceneCheck = {
      world,
      draw(t, position, target) {
        world.update(t);
        camera.position.set(...position);
        camera.lookAt(...target);
        renderer.info.reset();
        renderer.render(world.scene, camera);
        const gl = renderer.getContext();
        const pixels = new Uint8Array(1280 * 720 * 4);
        gl.readPixels(0, 0, 1280, 720, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        const { calls, triangles } = renderer.info.render;
        return { pixels, calls, triangles };
      }
    };
  });

  for (const [name, ...view] of VIEWS) {
    const stats = await page.evaluate(view => {
      const { pixels, calls, triangles } = sceneCheck.draw(...view);
      const colours = new Set();
      for (let i = 0; i < pixels.length; i += 4) colours.add(pixels[i] >> 3 << 10 | pixels[i + 1] >> 3 << 5 | pixels[i + 2] >> 3);
      return { calls, triangles, colours: colours.size };
    }, view);
    assert.ok(stats.colours > 200, `${name} is not blank: ${stats.colours} colours`);
    assert.ok(stats.calls <= 30 && stats.triangles < 1000000, `${name}: ${JSON.stringify(stats)}`);
    await page.screenshot({ path: path.join(output, `${name}.jpg`), quality: 88 });
    console.log(`${name}: ${stats.calls} draw calls, ${stats.triangles} triangles including the reflection`);
  }

  const [, ...spire] = VIEWS[3];
  const [, ...lake] = VIEWS[4];
  const checks = await page.evaluate(({ spire, lake }) => {
    const differing = (a, b, rows) => {
      let count = 0;
      for (let i = 0; i < 1280 * rows * 4; i += 4) {
        if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) count++;
      }
      return count / (1280 * rows);
    };
    const first = sceneCheck.draw(...spire).pixels;
    const mirrored = sceneCheck.draw(...lake).pixels;
    const again = sceneCheck.draw(...spire).pixels;
    // The bottom rows of the lake view hold only water, so they change only through the reflection.
    const land = sceneCheck.world.scene.getObjectByName('terrain');
    land.visible = false;
    const unreflected = sceneCheck.draw(...lake).pixels;
    land.visible = true;
    return { repeatable: first.every((value, i) => value === again[i]), reflected: differing(mirrored, unreflected, 150) };
  }, { spire, lake });
  assert.equal(checks.repeatable, true, 'seeking back to a time reproduces every pixel');
  assert.ok(checks.reflected > 0.2, `terrain is reflected in ${checks.reflected} of the lake sample`);
  console.log(`scene: seek is pixel-identical, terrain reflected in ${(checks.reflected * 100).toFixed(0)}% of the lake sample`);
}

// Plays each voice through the live Web Audio graph and compares it with the offline renderer.
async function checkScore(page) {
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

    await page.waitForSelector('#start:enabled');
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
    await page.screenshot({ path: path.join(output, '01-qianli-jiangshan.png') });
    await checkCinema(page, output);
    await checkScore(page);
    await verifyScene(page, output);
    assert.deepEqual(requests.filter(url => !url.startsWith('file:')), []);
    assert.deepEqual(errors, []);
    console.log(`01-qianli-jiangshan: file:// checks passed, ${requests.length} local requests, 0 remote`);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

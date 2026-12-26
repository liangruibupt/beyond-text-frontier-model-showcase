const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { cameraAt } = require('../01-qianli-jiangshan/camera.js');
const { clearance } = require('../01-qianli-jiangshan/terrain.js');

function smokeRender() {
  const cwd = path.resolve(__dirname, '..');
  console.log('$ npm run render -- --seconds 3');
  execFileSync('npm', ['run', 'render', '--', '--seconds', '3'], { cwd, stdio: 'inherit' });
  console.log('exit 0');
  const args = ['-v', 'error', '-show_entries',
    'stream=codec_type,width,height,avg_frame_rate,duration,nb_frames:format=duration',
    '-of', 'json', 'out/qianli-jiangshan-1080p.mp4'];
  console.log('$ ffprobe', ...args);
  const result = execFileSync('ffprobe', args, { cwd, encoding: 'utf8' });
  console.log(result, 'exit 0');
  const { streams, format } = JSON.parse(result);
  const video = streams.find(s => s.codec_type === 'video');
  const audio = streams.find(s => s.codec_type === 'audio');
  assert.ok(video && audio, 'Expected both video and audio');
  assert.deepEqual([video.width, video.height, video.avg_frame_rate, Number(video.nb_frames)],
    [1920, 1080, '30/1', 90]);
  for (const stream of [video, audio, format]) {
    assert.ok(Math.abs(Number(stream.duration) - 3) < 1 / 30, `Duration: ${stream.duration}`);
  }
}

async function verify() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ offline: true, viewport: { width: 480, height: 240 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('request', request => {
      if (!request.url().startsWith('file:')) errors.push('Non-local request');
    });
    const entry = path.resolve(__dirname, '../01-qianli-jiangshan/index.html');
    await page.goto(pathToFileURL(entry).href);
    const state = () => page.evaluate(() => window.__showcase.getState());
    assert.ok(await page.evaluate(() => window.__showcase.ready));
    assert.ok(await page.isVisible('#start'));
    await page.click('#start');
    await page.waitForFunction(() => window.__showcase.getState().time > 0);
    await page.locator('#play').press('Enter');
    const paused = await state();
    assert.ok(!paused.playing && paused.time > 0);
    await page.mouse.move(60, 215);
    await page.locator('footer.visible').waitFor();
    await page.locator('#mute').press('Enter');
    await page.locator('#volume').fill('0.35');
    assert.deepEqual(await state(), {
      ...paused, audio: { position: paused.time, muted: true, volume: .35 },
    });
    await page.setViewportSize({ width: 640, height: 360 });
    for (const [index, [start, time, stamp]] of [[0, 20, '0:20'], [55, 90, '1:30'], [135, 160, '2:40']].entries()) {
      const button = page.locator('nav button').nth(index);
      await button.press('Enter');
      assert.equal((await state()).time, start);
      await page.locator('#play').press('Enter');
      await page.waitForFunction(t => {
        const current = window.__showcase.getState();
        return current.playing && current.time > t;
      }, start);
      await page.locator('#play').press('Enter');
      assert.ok((await state()).paused);
      await page.locator('#timeline').fill(String(time));
      const sample = await state();
      assert.equal(sample.time, time);
      assert.equal(sample.act.id, index + 1);
      assert.equal(sample.audio.position, time);
      const pose = cameraAt(time);
      assert.deepEqual(sample.camera, JSON.parse(JSON.stringify(pose)));
      assert.equal(sample.clearance, clearance(...pose.position));
      assert.ok(sample.clearance >= 5);
      assert.equal(await button.getAttribute('aria-current'), 'true');
      assert.equal(await page.locator('output').textContent(), `${stamp} / 3:00`);
      for (const selector of ['#play', '#timeline', 'output', 'nav button', '#mute', '#volume']) {
        assert.ok(await page.locator(selector).first().isVisible(), selector);
      }
      await page.locator('#mute').press('Enter');
      const volume = (index + 1) / 4;
      await page.locator('#volume').fill(String(volume));
      const adjusted = await state();
      assert.deepEqual(adjusted, { ...sample, audio: { position: time, muted: !sample.audio.muted, volume } });
      await page.evaluate(t => window.__showcase.seek(t), start);
      await page.evaluate(t => window.__showcase.seek(t), time);
      assert.deepEqual(await state(), adjusted);
      await page.screenshot({
        path: path.resolve(__dirname, `../evidence/T7/act-${index + 1}.jpg`),
        quality: 80, animations: 'disabled',
      });
      console.log(`Act ${index + 1} at ${time}s: controls, HUD, score, pose and seek passed; clearance ${sample.clearance}`);
    }
    await page.locator('#timeline').fill('92.75');
    const scrubbed = await state();
    assert.equal(scrubbed.time, 92.75);
    assert.ok(scrubbed.clearance >= 5 && scrubbed.camera.fov > 0);
    await page.evaluate(() => {
      window.__showcase.seek(10);
      window.__showcase.seek(92.75);
    });
    assert.deepEqual(await state(), scrubbed);
    await page.setViewportSize({ width: 640, height: 480 });
    assert.deepEqual(await page.locator('canvas').boundingBox(), { x: 0, y: 60, width: 640, height: 360 });
    await page.screenshot({ path: path.resolve(__dirname, '../out/controls.png') });
    const jumped = await page.evaluate(() => {
      window.__showcase.play();
      window.__showcase.seek(179.75);
      return window.__showcase.getState();
    });
    assert.ok(jumped.playing && jumped.audio.position === 179.75);
    await page.waitForFunction(() => window.__showcase.getState().time === 180);
    const held = await state();
    assert.ok(held.paused && held.camera.speed === 0);
    await page.evaluate(() => window.__showcase.renderFrame(180));
    const end = await state();
    assert.deepEqual(end, held);
    assert.deepEqual(await page.locator('canvas').evaluate(el => [el.width, el.height]), [1920, 1080]);
    assert.ok(await page.isHidden('footer'));
    assert.equal(await page.locator('aside b').evaluate(el => el.style.opacity), '1');
    await page.screenshot({ path: path.resolve(__dirname, '../out/epilogue.png') });
    assert.deepEqual(await state(), end);
    console.log('Cinema controls, repeatable seek, framing and hold passed', scrubbed.audio);
    const result = await page.evaluate(() => {
      const show = window.__showcase;
      show.play();
      const replay = show.getState();
      show.pause();
      show.seek(55);
      const { time, act, paused } = show.getState();
      return {
        time, act: act.id, paused, replay: replay.playing && replay.time === 0,
        curve: new window.THREE.CatmullRomCurve3().type,
        repeatable: window.ShowcaseRng.createRng(42)() === window.ShowcaseRng.createRng(42)(),
      };
    });
    assert.deepEqual(result, { time: 55, act: 2, paused: true, replay: true, curve: 'CatmullRomCurve3', repeatable: true });
    await page.screenshot({ path: path.resolve(__dirname, '../out/stub.png') });
    await page.setViewportSize({ width: 960, height: 540 });
    const stats = await page.evaluate(() => {
      const T = window.THREE;
      const renderer = new T.WebGLRenderer({ antialias: true });
      renderer.setSize(960, 540);
      document.body.style.margin = '0';
      document.body.replaceChildren(renderer.domElement);
      const camera = new T.PerspectiveCamera(55, 16 / 9, .2, 1000);
      const world = window.ShowcaseScene.buildScene(T, 42);
      window.__showcase.preview = (t, eye, target, roll = 0, fov = 55) => {
        window.__showcase.seek(t);
        world.update(window.__showcase.getState().time);
        camera.position.set(...eye);
        camera.lookAt(...target);
        camera.rotateZ(roll);
        camera.fov = fov;
        camera.updateProjectionMatrix();
        renderer.render(world.scene, camera);
        const { calls, triangles } = renderer.info.render;
        return { calls, triangles };
      };
      return window.__showcase.preview(25, [-10, 13, 209], [-10, 21, 135]);
    });
    assert.ok(stats.calls > 0 && stats.calls < 120);
    assert.ok(stats.triangles > 0 && stats.triangles < 400000);
    await page.screenshot({ path: path.resolve(__dirname, '../out/river.png') });
    await page.evaluate(() => window.__showcase.preview(94, [56, 103, 105], [-24, 55, -40]));
    await page.screenshot({ path: path.resolve(__dirname, '../out/peaks.png') });
    await page.evaluate(() => window.__showcase.preview(172, [56, 10, -158], [-28, 12, -196]));
    await page.screenshot({ path: path.resolve(__dirname, '../out/lake.png') });
    for (const t of [15, 105, 180]) {
      const clearance = await page.evaluate(seconds => {
        const { position, target, roll, fov } = window.ShowcaseCamera.cameraAt(seconds);
        window.__showcase.preview(seconds, position, target, roll, fov);
        return window.ShowcaseTerrain.clearance(...position);
      }, t);
      assert.ok(clearance >= 5);
      await page.screenshot({ path: path.resolve(__dirname, `../out/flight-${t}.png`) });
    }
    console.log('River view render budget', stats);
    assert.deepEqual(errors, []);
    console.log('Offline file:// contracts and Three.js passed', result);
  } finally {
    await browser.close();
  }
}

verify().then(() => {
  if (process.argv.includes('--smoke')) smokeRender();
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});

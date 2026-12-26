const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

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
    const result = await page.evaluate(() => {
      const show = window.__showcase;
      show.play();
      show.pause();
      show.seek(55);
      const { time, act, paused } = show.getState();
      return {
        time, act: act.id, paused,
        curve: new window.THREE.CatmullRomCurve3().type,
        repeatable: window.ShowcaseRng.createRng(42)() === window.ShowcaseRng.createRng(42)(),
      };
    });
    assert.deepEqual(result, { time: 55, act: 2, paused: true, curve: 'CatmullRomCurve3', repeatable: true });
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

verify().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

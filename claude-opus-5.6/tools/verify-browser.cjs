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

// index.html does not load the scene yet, so its scripts are added to the open page here.
async function verifyScene(page, root, output) {
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const file of ['terrain.js', 'scene.js']) {
    await page.addScriptTag({ url: pathToFileURL(path.join(root, '01-qianli-jiangshan', file)).href });
  }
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
    await page.screenshot({ path: path.join(output, '01-qianli-jiangshan.png') });
    await verifyScene(page, root, output);
    assert.deepEqual(requests.filter(url => !url.startsWith('file:')), []);
    assert.deepEqual(errors, []);
    console.log(`01-qianli-jiangshan: file:// checks passed, ${requests.length} local requests, 0 remote`);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

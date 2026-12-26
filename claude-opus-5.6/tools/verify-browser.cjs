const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { devDependencies } = require('../package.json');
const { createRng } = require('../01-qianli-jiangshan/contracts/rng.js');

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
    assert.deepEqual(requests.filter(url => !url.startsWith('file:')), []);
    assert.deepEqual(errors, []);
    await page.screenshot({ path: path.join(output, '01-qianli-jiangshan.png') });
    console.log(`01-qianli-jiangshan: file:// checks passed, ${requests.length} local requests, 0 remote`);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

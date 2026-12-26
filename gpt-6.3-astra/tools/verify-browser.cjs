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

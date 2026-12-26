const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function main() {
  const outputDir = path.resolve('out');
  await mkdir(outputDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.resolve('01-qianli-jiangshan/index.html')).href);
    const result = await page.evaluate(() => {
      const before = window.__showcase.getState();
      const sought = window.__showcase.seek(135);
      window.__showcase.play();
      const playing = window.__showcase.getState().playing;
      window.__showcase.pause();
      return {
        before,
        sought,
        playing,
        paused: window.__showcase.getState().playing,
        hasThree: Boolean(window.SHOWCASE_THREE?.THREE)
      };
    });

    assert.equal(new URL(page.url()).protocol, 'file:');
    assert.equal(result.before.time, 0);
    assert.equal(result.sought.act, 'arrival');
    assert.equal(result.playing, true);
    assert.equal(result.paused, false);
    assert.equal(result.hasThree, true);
    assert.deepEqual(errors, []);
    await page.screenshot({ path: path.join(outputDir, 'qianli-jiangshan.png') });
    console.log('file:// page loaded with Three.js and the __showcase contract');
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

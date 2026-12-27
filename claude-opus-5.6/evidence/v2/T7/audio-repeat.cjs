// Renders the first 3 s of the score twice in each of two browsers and compares every sample:
//   node evidence/v2/T7/audio-repeat.cjs
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const PAGE = pathToFileURL(path.resolve(__dirname, '../../../01-qianli-jiangshan-threejs/index.html')).href;

(async () => {
  let first;
  for (const browserName of ['A', 'B']) {
    const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
    await page.goto(PAGE);
    await page.waitForFunction(() => window.__qj, null, { timeout: 0 });
    for (const take of [1, 2]) {
      const samples = await page.evaluate(async () => {
        const buffer = await QJ.audio.renderOffline(OfflineAudioContext, 0, 3);
        return [0, 1].flatMap(channel => [...buffer.getChannelData(channel)]);
      });
      first ??= samples;
      const toInt = value => Math.round(value * 32767);
      const largest = samples.reduce((max, value, i) => Math.max(max, Math.abs(value - first[i])), 0);
      const changed = samples.filter((value, i) => toInt(value) !== toInt(first[i])).length;
      const step = samples.reduce((max, value, i) => Math.max(max, Math.abs(toInt(value) - toInt(first[i]))), 0);
      console.log(`browser ${browserName} take ${take}: largest difference ${largest.toExponential(2)}, `
        + `${changed} of ${samples.length} 16-bit samples differ, by at most ${step}`);
    }
    await browser.close();
  }
})();

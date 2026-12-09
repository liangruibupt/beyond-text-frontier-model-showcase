const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, firefox } = require('playwright');

async function check(browserType, options) {
  const browser = await browserType.launch(options);
  try {
    for (const name of ['01-turbofan', '02-cloud-tram']) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const url = pathToFileURL(path.resolve(__dirname, '../..', name, 'index.html'));
      await page.goto(url.href);
      await page.waitForFunction(() => window.__showcase?.ready);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const filename = browserType.name() + '-' + name + '.jpg';
      await page.screenshot({ path: path.join(__dirname, filename), quality: 82 });
      if (errors.length) throw new Error(errors.join('\n'));
      console.log(browserType.name(), name, 'ready over file://', filename);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

(async () => {
  await check(firefox, { headless: false, firefoxUserPrefs: { 'webgl.force-enabled': true } });
  await check(chromium, { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
})().catch(error => { console.error(error); process.exitCode = 1; });

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function main() {
  const root = path.resolve(__dirname, '..');
  const output = path.join(root, 'output/playwright');
  fs.mkdirSync(output, { recursive: true });
  const cases = fs.readdirSync(root).filter(name => /^\d{2}-/.test(name) &&
    fs.existsSync(path.join(root, name, 'index.html'))).sort();
  if (!cases.includes('00-smoke')) throw new Error('Missing smoke page');
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const name of cases) {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
      const url = pathToFileURL(path.join(root, name, 'index.html')).href;
      console.log(url);
      await page.goto(url);
      if (errors.length) throw new Error(`${name}: ${errors.join("\n")}`);
      const check = path.join(root, name, 'test/browser.check.cjs');
      if (fs.existsSync(check)) await require(check)(page, output);
      await page.screenshot({ path: path.join(output, `${name}.png`) });
      await page.close();
      if (errors.length) throw new Error(`${name}: ${errors.join('\n')}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

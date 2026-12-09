# E1 verification

From the repository root, with Chromium installed for the locked Playwright version, run `cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser`.

The unit checks load the classic script into a fresh window, check all required assembly IDs and panel fields, and verify the numeric fields, temperature interval, rotor row lengths and source URL format. Checking a URL's syntax does not re-audit the publication. The browser gate opens the existing smoke page over `file://` and asserts readiness and renderer type through `window.__showcase` (`00-smoke.png`).

`catalogue.png` shows a verification-only view of the published data. To reproduce from `gpt-6.2-astra`, run the following. The turbofan scene, picking and production panel belong to subsequent tasks.

```sh
node <<'JS'
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 820 } });
    const url = path => pathToFileURL(resolve(path)).href;
    await page.goto(url('01-turbofan/README.md'));
    await page.addScriptTag({ url: url('01-turbofan/data/engine-spec.js') });
    const names = await page.evaluate(() => {
      const { parts, bladesPerStage } = window.TURBOFAN_SPEC;
      document.body.replaceChildren();
      document.body.style.cssText = 'margin:40px;font:18px/1.5 sans-serif;color:#20354a';
      const add = (tag, text) => document.body.appendChild(document.createElement(tag)).textContent = text;
      add('h1', 'Turbofan reference catalogue');
      for (const [key, row] of Object.entries(bladesPerStage)) add('div', `${key.toUpperCase()} · ${row.value.join(' / ')}`);
      add('h2', 'Assemblies');
      for (const part of parts) add('div', `${part.en} · ${part.zh}`);
      return parts.map(part => part.id);
    });
    assert.equal(names.length, 18);
    assert.ok(names.includes('hpc'));
    await page.screenshot({ path: 'evidence/E1/catalogue.png', fullPage: true });
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
JS
```

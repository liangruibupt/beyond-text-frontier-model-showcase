const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.resolve(__dirname, '../../02-cloud-tram/index.html')).href);
    await page.keyboard.down('w');
    const result = await page.evaluate(() => {
      const { step, tram, comfort, track } = window.__showcase;
      const observed = {};
      let last = comfort.comfort;
      const detach = CloudTramGame.registerSystem(() => {
        const section = track.sectionAt(tram.distance);
        if (comfort.comfort < last) {
          if (section === 'banked-curve' && tram.speedKmh > track.safeSpeedAt(tram.distance)) observed.curve = true;
          if (section === 'sea-bridge' && comfort.road === 'Crosswind') observed.wind = true;
        }
        if (comfort.message && document.querySelector('#notice').textContent === comfort.message) observed.message = true;
        last = comfort.comfort;
      });
      for (let i = 0; i < 2400 && !observed.wind; i += 6) step(6);
      detach();
      return { ...observed, speed: tram.speedKmh, hud: document.querySelector('#speed').value,
        gauge: document.querySelector('#pace').value, road: document.querySelector('#road').textContent };
    });
    assert.ok(result.curve && result.wind && result.message, JSON.stringify(result));
    assert.equal(result.hud, Math.round(result.speed) + ' km/h');
    assert.equal(result.gauge, result.speed);
    assert.match(result.road, /Crosswind/);
    await page.screenshot({ path: path.join(__dirname, 'hud.png') });
    await page.reload();
    await page.keyboard.up('w');
    await page.keyboard.down('w');
    await page.evaluate(() => window.__showcase.step(130));
    await page.keyboard.up('w');
    await page.keyboard.down('s');
    const braking = await page.evaluate(() => {
      const { step, comfort, tram, track } = window.__showcase;
      step(22);
      const before = comfort.comfort;
      step(4);
      return tram.acceleration < -3 && comfort.comfort < before && track.sectionAt(tram.distance) === 'straight';
    });
    assert.ok(braking, 'hard braking on the departure straight lowers comfort');
    await page.keyboard.up('s');

    // Combined page after rebasing onto the island world (#116).
    await page.reload();
    await page.waitForFunction(() => window.__showcase?.ready);
    const scripts = await page.evaluate(() => [...document.scripts].map(s => s.getAttribute('src')));
    const at = name => scripts.indexOf(name);
    for (const name of ['world.js', 'comfort.js', 'hud.js']) assert.ok(at(name) > at('tram.js'), `${name} loads after tram.js`);
    assert.ok(await page.evaluate(() => typeof window.__showcase.world?.timeOfDay === 'function'), 'island world is present');

    // Overlay text contrast, composited over both a black and a white scene so it holds whatever is behind it.
    const contrast = () => page.evaluate(() => {
      const rgba = value => value.match(/[\d.]+/g).map(Number);
      const lum = ([r, g, b]) => [r, g, b].map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })
        .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
      const over = (fg, under) => [0, 1, 2].map(i => fg[i] * (fg[3] ?? 1) + under[i] * (1 - (fg[3] ?? 1)));
      const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
      const out = {};
      for (const [name, selector] of [['header', 'header h1'], ['ride', '#rating'], ['controls', '#speed']]) {
        const text = document.querySelector(selector);
        let box = text;
        while (rgba(getComputedStyle(box).backgroundColor)[3] === 0) box = box.parentElement;
        const bg = rgba(getComputedStyle(box).backgroundColor);
        const fg = rgba(getComputedStyle(text).color);
        out[name] = Math.min(...[[0, 0, 0], [255, 255, 255]].map(under => ratio(fg, over(bg, under))));
      }
      return out;
    });
    const legibility = {};
    for (const [label, t] of [['dusk', 0], ['night', 1]]) {
      await page.evaluate(value => { window.__showcase.world.timeOfDay(value); window.__showcase.step(1); }, t);
      legibility[label] = await contrast();
      for (const [name, value] of Object.entries(legibility[label])) assert.ok(value >= 4.5, `${label} ${name} contrast ${value.toFixed(2)} < 4.5`);
      await page.screenshot({ path: path.join(__dirname, `hud-${label}.png`) });
    }

    // On-screen Power and Brake still drive the tram on the combined page.
    const power = await page.locator('#power').boundingBox();
    await page.mouse.move(power.x + power.width / 2, power.y + power.height / 2);
    await page.mouse.down();
    const powered = await page.evaluate(() => { window.__showcase.step(240); return window.__showcase.tram.speedKmh; });
    await page.mouse.up();
    const brake = await page.locator('#brake').boundingBox();
    await page.mouse.move(brake.x + brake.width / 2, brake.y + brake.height / 2);
    await page.mouse.down();
    const braked = await page.evaluate(() => { window.__showcase.step(240); return window.__showcase.tram.speedKmh; });
    await page.mouse.up();
    assert.ok(powered > 5 && braked < powered, `Power ${powered} then Brake ${braked}`);
    console.log('Combined page:', JSON.stringify({ scripts, legibility, powered, braked }));
    console.log('G4 passed: overspeed curve, bridge crosswind, hard braking, streak notice, speed readout and gauge, script order, dusk/night HUD contrast, Power/Brake buttons.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

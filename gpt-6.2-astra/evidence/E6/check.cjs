const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function main() {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.resolve(__dirname, '../../01-turbofan/index.html')).href);
    await page.waitForFunction(() => window.__showcase?.ready);
    await page.evaluate(() => window.registerFeature(context => { window.viewer = context; }));
    const canvas = page.locator('canvas');
    await canvas.click();
    const selected = await page.evaluate(() => window.__showcase.selectedPart());
    assert.ok(selected);
    const panel = page.locator('#part-panel');
    for (const field of ['zh', 'en', 'function', 'material', 'principle']) {
      assert.ok(selected[field]?.trim());
      assert.ok((await panel.innerText()).includes(selected[field]));
    }
    const faded = () => page.evaluate(() => [...viewer.parts.values()].some(group =>
      group.children.some(mesh => mesh.material?.opacity < 1)));
    assert.equal(await faded(), true);
    const capture = name => page.screenshot({ path: path.join(__dirname, name + '.png') });
    await page.mouse.move(0, 0);
    await capture('panel');
    await page.keyboard.press('Escape');
    assert.equal(await panel.isVisible(), false);
    assert.equal(await faded(), false);
    await canvas.click();
    await canvas.click({ position: { x: 5, y: 5 } });
    assert.equal(await panel.isVisible(), false);
    await page.locator('#principle').click();
    const state = () => page.evaluate(() => window.__showcase.principle());
    const active = await state();
    assert.ok(active.lowRate > 0 && active.highRate > active.lowRate);
    assert.deepEqual(active.flowPaths, ['bypass', 'core']);
    await page.waitForFunction(() => viewer.parts.get('fan').getObjectByName('fan-rotor-1').rotation.x > 0);
    const angles = await page.evaluate(() => ['fan-rotor-1', 'hpc-rotor-1', 'hpc-stator-1']
      .map(name => viewer.scene.getObjectByName(name).rotation.x));
    assert.ok(Math.abs(angles[1] / angles[0] - active.highRate / active.lowRate) < 1e-5);
    assert.equal(Math.abs(angles[2]), 0);
    const firstX = await page.evaluate(() => ['core', 'bypass'].map(name =>
      viewer.scene.getObjectByName(name).geometry.attributes.position.getX(0)));
    await page.waitForFunction(previous => ['core', 'bypass'].every((name, index) =>
      viewer.scene.getObjectByName(name).geometry.attributes.position.getX(0) !== previous[index]),
    firstX);
    const streams = await page.evaluate(() => {
      const length = window.TURBOFAN_SPEC.facts.lengthM.value;
      return Object.fromEntries(['core', 'bypass'].map(name => {
        const positions = viewer.scene.getObjectByName(name).geometry.attributes.position;
        const samples = Array.from({ length: positions.count }, (_, i) => ({
          x: positions.getX(i) / length,
          radius: Math.hypot(positions.getY(i), positions.getZ(i))
        }));
        return [name, samples];
      }));
    });
    const radii = (stream, start, end) => {
      const samples = streams[stream].filter(p => p.x >= start && p.x <= end);
      assert.ok(samples.length, `no ${stream} samples between ${start} and ${end}`);
      return samples.map(p => p.radius);
    };
    // The streams share an intake radius, then pass on opposite sides of the booster.
    const intake = [...radii('core', -0.1, 0.12), ...radii('bypass', -0.1, 0.12)];
    assert.ok(Math.max(...intake) - Math.min(...intake) < 0.01);
    assert.ok(Math.max(...radii('core', 0.32, 0.40)) < Math.min(...intake));
    assert.ok(Math.min(...radii('bypass', 0.32, 0.40)) > Math.max(...intake));
    // build_engine.py: tightest inner skirt radius is 0.337 m, widest cone is 0.20 m.
    const passage = radii('core', 0.906, 0.99);
    assert.ok(passage.every(r => r > 0.20 && r < 0.337), 'core flow crosses nozzle geometry');
    assert.ok(Math.min(...radii('core', 1.12, 1.18)) > Math.max(...passage));
    await capture('principle');
    await page.locator('#principle').click();
    assert.equal((await state()).active, false);
    await page.locator('#section').click();
    assert.equal((await state()).sectionCut, true);
    await capture('section');
    await page.locator('#section').click();
    assert.equal((await state()).sectionCut, false);
    assert.deepEqual(errors, []);
    console.log('Panel fields, fading and dismissal, spool motion, stationary stator, moving flow split, nozzle clearance, downstream expansion and section cut passed.');
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

const assert = require('node:assert/strict');
const path = require('node:path');

module.exports = async function checkDriving(page, output) {
  const state = () => page.evaluate(() => {
    const { tram } = window.__showcase;
    return { speed: tram.speedKmh, acceleration: tram.acceleration, camera: tram.camera };
  });
  const step = ticks => page.evaluate(n => window.__showcase.step(n), ticks);
  await page.keyboard.down('w');
  await step(8);
  const first = await state();
  await step(45);
  const second = await state();
  assert.ok(first.speed > 0 && second.speed > first.speed && second.acceleration > first.acceleration);
  const powerButton = page.locator('#power');
  assert.equal(await powerButton.getAttribute('aria-pressed'), 'true');
  await page.keyboard.down('Control');
  await page.keyboard.up('w');
  await page.keyboard.up('Control');
  assert.equal(await powerButton.getAttribute('aria-pressed'), 'false');
  await step(12);
  const coast = await state();
  assert.ok(coast.acceleration < second.acceleration, 'traction drops after W is released');
  await page.keyboard.down('ArrowDown');
  await step(35);
  assert.ok((await state()).speed < coast.speed);
  await page.keyboard.up('ArrowDown');
  await page.keyboard.press('ArrowRight');
  assert.equal((await state()).camera, 'side');
  await page.keyboard.press('ArrowRight');
  assert.equal((await state()).camera, 'cab');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.down('ArrowUp');
  const sections = new Set();
  let bridge = false;
  for (let i = 0; i < 180; i++) {
    const sample = await page.evaluate(() => {
      const { tram, step, track } = window.__showcase;
      step(12);
      const point = window.CloudTramGame.track.curve.getPointAt(tram.distance / track.length);
      return { section: track.sectionAt(tram.distance), distance: tram.distance,
        end: tram.distance >= track.length, expected: point.toArray(), position: tram.position,
        speed: Math.round(tram.speedKmh), hud: document.querySelector('#speed').value };
    });
    assert.deepEqual(sample.position, sample.expected);
    assert.equal(sample.hud, sample.speed + ' km/h');
    sections.add(sample.section);
    if (sample.section === 'sea-bridge' && !bridge) {
      await step(25);
      await page.screenshot({ path: path.join(output, 'G3-sea-bridge.png') });
      bridge = true;
    }
    if (sample.end) break;
  }
  await page.keyboard.up('ArrowUp');
  assert.deepEqual([...sections].sort(), ['banked-curve', 'climb', 'descent', 'sea-bridge', 'straight']);
  assert.ok(bridge);
  const touch = await page.context().browser().newContext({ hasTouch: true, viewport: { width: 390, height: 844 } });
  try {
    const mobile = await touch.newPage();
    await mobile.goto(page.url());
    const cdp = await touch.newCDPSession(mobile);
    async function press(selector, ticks) {
      const { x, y, width, height } = await mobile.locator(selector).boundingBox();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart',
        touchPoints: [{ x: x + width / 2, y: y + height / 2 }] });
      const speed = await mobile.evaluate(n => {
        window.__showcase.step(n);
        return window.__showcase.tram.speedKmh;
      }, ticks);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      assert.equal(await mobile.locator(selector).getAttribute('aria-pressed'), 'false');
      return speed;
    }
    const power = await press('#power', 90);
    assert.ok(power > 0);
    assert.ok(await press('#brake', 60) < power);
  } finally {
    await touch.close();
  }
  console.log('G3 passed: gradual power, release under Control, braking, both touch pedals, camera cycling, HUD and rail position in all five sections.');
};

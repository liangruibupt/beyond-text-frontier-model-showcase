const assert = require('node:assert/strict');
const path = require('node:path');

module.exports = async (page, output) => {
  await page.reload();
  await page.keyboard.press('ArrowRight');
  const stop = await page.evaluate(() => {
    const { stations, comfort, tram, track, step } = window.__showcase;
    function pedal(code, down) {
      window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
    }
    let previousTips = comfort.tips;
    const detach = window.CloudTramGame.registerSystem(() => {
      if (stations.phase !== 'driving') return;
      const remaining = track.length - tram.distance;
      const speed = tram.speedKmh / 3.6;
      const desired = Math.min(7, Math.max(0.6, (remaining - 5) * 0.18));
      pedal('KeyW', remaining > 5 && speed < desired);
      pedal('KeyS', (remaining <= 5 || speed > desired + 0.3) && (remaining > 12 || tram.acceleration > -1.5));
      previousTips = comfort.tips;
    });
    for (let i = 0; i < 200 && stations.phase === 'driving'; i++) step(30);
    detach();
    pedal('KeyW', false);
    pedal('KeyS', false);
    return { phase: stations.phase, bonus: stations.bonus, gained: comfort.tips - previousTips,
      aboard: stations.aboard, caption: document.querySelector('#notice').textContent };
  });
  assert.deepEqual(stop, { phase: 'opening', bonus: 75, gained: 75, aboard: 8,
    caption: '开门 · Doors opening · Mango Tide　平稳到站 +75' });
  await page.keyboard.down('w');
  const boarding = await page.evaluate(() => {
    const { stations, tram, step } = window.__showcase;
    const stoppedAt = tram.distance;
    step(315);
    return { phase: stations.phase, aboard: stations.aboard, caption: stations.caption,
      openDoor: window.CloudTramGame.scene.getObjectByName('right sliding door').position.z > 1,
      hud: document.querySelector('#aboard').textContent, stationary: stoppedAt === tram.distance };
  });
  assert.equal(boarding.phase, 'boarding');
  assert.ok(boarding.aboard >= 6 && boarding.aboard < 12);
  assert.equal(boarding.hud, '乘客 ' + boarding.aboard + '/16');
  assert.match(boarding.caption, /Please wait…/);
  assert.ok(boarding.stationary && boarding.openDoor);
  await page.screenshot({ path: path.join(output, 'G5-mango-boarding.png') });
  const roundTrip = await page.evaluate(() => {
    const { step, tram, stations } = window.__showcase;
    for (let i = 0; i < 50 && stations.phase === 'boarding'; i++) step(6);
    const closing = { phase: stations.phase, aboard: stations.aboard };
    step(150);
    const start = tram.distance;
    step(60);
    const returning = tram.distance < start && stations.direction === -1;
    for (let i = 0; i < 300 && stations.phase === 'driving'; i++) step(12);
    const saltlight = { caption: stations.caption, bonus: stations.bonus };
    step(600);
    return { closing, returning, saltlight, aboard: stations.aboard, direction: stations.direction };
  });
  await page.keyboard.up('w');
  assert.deepEqual(roundTrip.closing, { phase: 'closing', aboard: 12 });
  assert.ok(roundTrip.returning);
  assert.match(roundTrip.saltlight.caption, /Doors opening · Saltlight Terminus/);
  assert.equal(roundTrip.saltlight.bonus, 15);
  assert.equal(roundTrip.aboard, 8);
  assert.equal(roundTrip.direction, 1);
  console.log('G5 passed: smooth arrival +75, boarding HUD and captions, door interlock, return leg and Saltlight overrun +15.');
};

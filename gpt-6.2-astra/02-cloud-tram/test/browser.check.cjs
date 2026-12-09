const assert = require('node:assert/strict');

module.exports = async (page, output) => {
  assert.equal(new URL(page.url()).protocol, 'file:');
  await page.waitForFunction(() => window.__showcase?.ready);
  const result = await page.evaluate(() => {
    const { step, track } = window.__showcase;
    const ticks = [];
    const detach = window.CloudTramGame.registerSystem(dt => ticks.push(dt));
    step(4);
    detach();
    step(1);
    const sections = new Set();
    for (let d = 0; d < track.length; d++) sections.add(track.sectionAt(d));
    return { ticks, sections: [...sections], startSpeed: track.safeSpeedAt(0) };
  });
  assert.deepEqual(result.ticks, Array(4).fill(1 / 60));
  assert.equal(result.sections.length, 5);
  assert.ok(result.startSpeed > 0);
  await require("./drive.check.cjs")(page, output);
};

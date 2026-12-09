const assert = require('node:assert/strict');
const path = require('node:path');

module.exports = async (page, output) => {
  // The station check just completed both legs using the driving controls.
  const panel = page.locator('#cloudworks');
  assert.equal(await panel.isVisible(), true);
  assert.equal(await panel.locator('[data-part]').count(), 4);
  await page.screenshot({ path: path.join(output, 'G6-workshop.png') });
  const before = await page.evaluate(() => window.__showcase.comfort.tips);
  await panel.locator('[data-part="rack"]').click();
  assert.match(await panel.innerText(), /Hearth leaves · Lifting the old part/);
  const install = await page.evaluate(() => {
    const { step, comfort, workshop } = window.__showcase;
    step(125);
    return { tips: comfort.tips, caption: workshop.caption, progress: document.querySelector('#cloudworks progress').value };
  });
  assert.equal(before - install.tips, 25);
  assert.match(install.caption, /Little Companion · Preparing the tram/);
  assert.ok(install.progress > .5 && install.progress < 1);
  await page.evaluate(() => window.__showcase.step(120));
  assert.match(await panel.innerText(), /All aboard\./);
  const rollout = await page.evaluate(() => {
    const { step, workshop } = window.__showcase;
    const tram = window.CloudTramGame.scene.getObjectByName('Coastal Line tram');
    const start = tram.position.x;
    step(98);
    const rack = tram.getObjectByName('Cloudworks rack');
    return { moved: tram.position.x > start, fitted: rack.position.y === 0 && rack.children.length > 0,
      caption: workshop.caption };
  });
  assert.deepEqual(rollout, { moved: true, fitted: true, caption: 'Next stop: the Coastal Line.' });
  await page.screenshot({ path: path.join(output, 'G6-modified-tram.png') });
  await page.evaluate(() => window.__showcase.step(160));
  assert.equal(await panel.isVisible(), false);
  assert.equal(await page.evaluate(() =>
    window.CloudTramGame.scene.getObjectByName('Coastal Line tram').getObjectByName('Cloudworks rack').visible), true);
  console.log('G6 passed: round-trip entry, rack purchase, two installation stages, model change, roll-out and return to driving.');
};

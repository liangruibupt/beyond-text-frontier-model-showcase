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
  await page.keyboard.down('w');
  const revisited = await page.evaluate(() => {
    const { step, workshop } = window.__showcase;
    for (let i = 0; i < 200 && workshop.phase === 'driving'; i++) step(60);
    return workshop.phase;
  });
  await page.keyboard.up('w');
  assert.equal(revisited, 'shop');
  const roofState = () => {
    const tram = window.CloudTramGame.scene.getObjectByName('Coastal Line tram');
    const old = tram.getObjectByName('Factory roof');
    const roof = tram.getObjectByName('Cloudworks roof');
    return { oldHeight: old?.position.y ?? null, oldPanels: old?.children.length ?? 0,
      newVisible: Boolean(roof?.visible && roof.children.length), newHeight: roof?.position.y };
  };
  const original = await page.evaluate(roofState);
  assert.equal(original.oldPanels, 2);
  await panel.locator('[data-part="roof"]').click();
  await page.evaluate(() => window.__showcase.step(48));
  const lifting = await page.evaluate(roofState);
  assert.ok(lifting.oldHeight > original.oldHeight);
  assert.equal(lifting.newVisible, false);
  await page.screenshot({ path: path.join(output, 'G6-roof-lift.png') });
  await page.evaluate(() => window.__showcase.step(82));
  const fitting = await page.evaluate(roofState);
  assert.equal(fitting.oldHeight, null);
  assert.ok(fitting.newVisible && fitting.newHeight > 0);
  await page.evaluate(() => window.__showcase.step(390));
  assert.equal(await page.evaluate(() => window.__showcase.workshop.phase), 'driving');
  assert.deepEqual(await page.evaluate(roofState),
    { oldHeight: null, oldPanels: 0, newVisible: true, newHeight: 0 });
  await page.screenshot({ path: path.join(output, 'G6-fitted-roof.png') });
  console.log('G6 passed: rack purchase and rollout, factory roof lift and removal, replacement fitted after rollout.');
};

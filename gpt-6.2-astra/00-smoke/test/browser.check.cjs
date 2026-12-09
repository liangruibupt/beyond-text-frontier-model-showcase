const assert = require('node:assert/strict');

module.exports = async function checkSmoke(page) {
  const state = await page.evaluate(() => window.__showcase);
  assert.equal(new URL(page.url()).protocol, 'file:');
  assert.equal(state.ready, true);
  assert.match(state.renderer, /^webgl2?$/);
  console.log(`Smoke ready (${state.renderer})`);
};

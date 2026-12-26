const assert = require('node:assert/strict');
const test = require('node:test');
const { ACTS, getActAt } = require('../contracts/timeline.js');
const { createRng } = require('../contracts/rng.js');
const { createShowcase } = require('../contracts/showcase.js');
const { SCORE_CONTRACT } = require('../contracts/score.js');
const { TERRAIN_CONTRACT } = require('../contracts/terrain.js');

test('acts transition at 55 and 135 seconds', () => {
  assert.deepEqual(ACTS.map(({ start, end }) => [start, end]), [[0, 55], [55, 135], [135, 180]]);
  assert.equal(getActAt(54.999).id, 'opening');
  assert.equal(getActAt(55).id, 'crossing');
  assert.equal(getActAt(134.999).id, 'crossing');
  assert.equal(getActAt(135).id, 'arrival');
  assert.equal(getActAt(180).id, 'arrival');
});

test('seeded RNG produces repeatable values', () => {
  const first = createRng(2026);
  const second = createRng(2026);
  const different = createRng(2027);
  const values = Array.from({ length: 8 }, () => first());

  assert.deepEqual(values, Array.from({ length: 8 }, () => second()));
  assert.notDeepEqual(values, Array.from({ length: 8 }, () => different()));
  assert.ok(values.every(value => value >= 0 && value < 1));
});

test('showcase skeleton exposes seek, state, pause, and play', () => {
  const showcase = createShowcase();

  assert.equal(showcase.seek(55).act, 'crossing');
  assert.equal(showcase.play().playing, true);
  assert.equal(showcase.pause().playing, false);
  assert.equal(showcase.seek(200).time, 180);
});

test('score and terrain contracts publish their expected shapes', () => {
  assert.deepEqual(Object.keys(SCORE_CONTRACT.state), ['score', 'streak', 'multiplier']);
  assert.ok(SCORE_CONTRACT.methods.includes('award'));
  assert.deepEqual(Object.keys(TERRAIN_CONTRACT.sample), ['height', 'slope', 'normal']);
  assert.ok(TERRAIN_CONTRACT.methods.includes('sampleAt'));
});

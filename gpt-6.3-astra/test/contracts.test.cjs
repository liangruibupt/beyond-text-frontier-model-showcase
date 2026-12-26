const test = require('node:test');
const assert = require('node:assert/strict');
const { createRng } = require('../01-qianli-jiangshan/contracts/rng.js');
const { DURATION, ACTS, actAt } = require('../01-qianli-jiangshan/contracts/timeline.js');
const { createShowcase } = require('../01-qianli-jiangshan/contracts/showcase.js');

test('acts start inclusively and the final act includes the endpoint', () => {
  assert.equal(DURATION, 180);
  assert.deepEqual(ACTS.map(({ start, end }) => [start, end]), [[0, 55], [55, 135], [135, 180]]);
  for (const [time, index] of [[0, 0], [54.999, 0], [55, 1], [134.999, 1], [135, 2], [180, 2]]) {
    assert.equal(actAt(time), ACTS[index], `at ${time}s`);
  }
});

test('seeded sequences repeat and stay in [0, 1)', () => {
  const sample = seed => Array.from({ length: 32 }, createRng(seed));
  const values = sample(0);
  assert.deepEqual(values, sample(0));
  assert.notDeepEqual(values, sample(1));
  assert.ok(values.every(value => value >= 0 && value < 1));
  assert.ok(new Set(values).size > 1);
});

test('playback uses seconds, pauses, seeks and stops at the endpoint', () => {
  let clock = 0;
  const show = createShowcase(() => clock);
  show.seek(-1);
  assert.deepEqual(show.getState(), { time: 0, act: ACTS[0], paused: true });
  show.play();
  clock = 55;
  show.pause();
  clock += 10;
  assert.deepEqual(show.getState(), { time: 55, act: ACTS[1], paused: true });
  show.play();
  show.seek(134.5);
  clock += 0.5;
  assert.deepEqual(show.getState(), { time: 135, act: ACTS[2], paused: false });
  clock += 46;
  assert.deepEqual(show.getState(), { time: 180, act: ACTS[2], paused: true });
  show.seek(179);
  show.play();
  clock += 2;
  show.seek(0);
  assert.equal(show.getState().paused, true);
  assert.throws(() => show.seek(NaN), TypeError);
});

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const caseDir = path.join(__dirname, '../01-qianli-jiangshan');
const { createRng } = require('../01-qianli-jiangshan/contracts/rng.js');
const { DURATION, ACTS, REVEALS, actAt } = require('../01-qianli-jiangshan/contracts/timeline.js');
const { SHOWCASE_API, createShowcase } = require('../01-qianli-jiangshan/contracts/showcase.js');

const take = (random, count) => Array.from({ length: count }, () => random());
const shapeOf = (value, keys) => Object.fromEntries(keys.map(key => [key, typeof value[key]]));

test('the same seed replays the same sequence in [0, 1)', () => {
  const values = take(createRng('terrain'), 1000);
  assert.deepEqual(take(createRng('terrain'), 1000), values);
  assert.ok(values.every(value => value >= 0 && value < 1));
  assert.notDeepEqual(take(createRng('pines'), 1000), values);
  assert.notDeepEqual(take(createRng(1.2), 8), take(createRng(1.7), 8));
});

test('generators do not share state', () => {
  const expected = take(createRng(7), 4);
  const a = createRng(7);
  const b = createRng(7);
  const interleaved = expected.map(() => [a(), b()]);
  assert.deepEqual(interleaved, expected.map(value => [value, value]));
});

test('unusable seeds are rejected', () => {
  for (const seed of [undefined, null, NaN, Infinity, '', {}]) {
    assert.throws(() => createRng(seed), TypeError);
  }
});

test('acts cover the whole duration and switch exactly at 55 and 135 seconds', () => {
  assert.equal(DURATION, 180);
  assert.deepEqual(ACTS.map(({ name, start, end }) => [name, start, end]),
    [['入山', 0, 55], ['神游', 55, 135], ['归隐', 135, 180]]);
  const expected = [[-1, '入山'], [0, '入山'], [54.999, '入山'], [55, '神游'], [134.999, '神游'],
    [135, '归隐'], [180, '归隐'], [181, '归隐']];
  for (const [time, name] of expected) assert.equal(actAt(time).name, name, `t=${time}`);
  assert.throws(() => actAt(NaN), TypeError);
});

test('reveals are ordered and every act has at least one', () => {
  const times = Object.values(REVEALS);
  assert.deepEqual(times, [...times].sort((a, b) => a - b));
  assert.ok(times.every(time => time >= 0 && time < DURATION));
  assert.deepEqual([...new Set(times.map(time => actAt(time).name))], ['入山', '神游', '归隐']);
});

test('showcase follows its clock, seeks in seconds and settles at the end', () => {
  let now = 100;
  const showcase = createShowcase(() => now);
  assert.deepEqual(shapeOf(showcase, Object.keys(SHOWCASE_API.methods)), SHOWCASE_API.methods);
  assert.deepEqual(shapeOf(showcase.getState(), Object.keys(SHOWCASE_API.state)), SHOWCASE_API.state);

  assert.deepEqual(showcase.getState(), { time: 0, duration: 180, act: 'rushan', playing: false });
  showcase.play();
  now += 10;
  showcase.play();
  assert.equal(showcase.getState().time, 10);
  assert.deepEqual(showcase.seek(134), { time: 134, duration: 180, act: 'shenyou', playing: true });
  now += 1;
  assert.deepEqual(showcase.pause(), { time: 135, duration: 180, act: 'guiyin', playing: false });
  now += 50;
  assert.equal(showcase.getState().time, 135);
  assert.throws(() => showcase.seek(NaN), TypeError);

  showcase.play();
  now += 1000;
  assert.deepEqual(showcase.getState(), { time: 180, duration: 180, act: 'guiyin', playing: false });
  assert.equal(showcase.seek(-5).time, 0);
});

test('page scripts run as classic scripts and publish the same contracts as Node', () => {
  const html = fs.readFileSync(path.join(caseDir, 'index.html'), 'utf8');
  const sources = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(match => match[1]);
  const context = vm.createContext({ performance });
  for (const source of sources) {
    vm.runInContext(fs.readFileSync(path.join(caseDir, source), 'utf8'), context, { filename: source });
  }
  assert.equal(vm.runInContext('THREE.REVISION', context),
    require('../package.json').devDependencies.three.split('.')[1]);

  const plain = value => JSON.parse(JSON.stringify(value));
  const { Qianli } = context;
  for (const [key, file] of [['timeline', 'timeline'], ['showcase', 'showcase'],
    ['terrainContract', 'terrain'], ['scoreContract', 'score']]) {
    assert.deepEqual(plain(Qianli[key]), plain(require(path.join(caseDir, 'contracts', file))), key);
  }
  assert.deepEqual(take(Qianli.rng.createRng('terrain'), 8), take(createRng('terrain'), 8));
});

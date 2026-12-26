'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const GROUP_DIR = path.resolve(__dirname, '..');
const CONTRACTS_DIR = path.join(GROUP_DIR, '01-qianli-jiangshan', 'contracts');
const VENDOR_BUNDLE = path.join(GROUP_DIR, 'vendor', 'three-bundle.js');

const rng = require(path.join(CONTRACTS_DIR, 'rng.js'));
const timeline = require(path.join(CONTRACTS_DIR, 'timeline.js'));
const showcase = require(path.join(CONTRACTS_DIR, 'showcase.js'));
const score = require(path.join(CONTRACTS_DIR, 'score.js'));

test('timeline constants and act boundaries', () => {
  assert.equal(timeline.DURATION, 180);
  assert.deepEqual(timeline.ACT_BOUNDARIES, [55, 135]);
  assert.deepEqual(timeline.ACT_NAMES, ['入山', '神游', '归隐']);
  assert.equal(timeline.ACTS.length, 3);
  assert.equal(timeline.ACTS[0].start, 0);
  assert.equal(timeline.ACTS[0].end, 55);
  assert.equal(timeline.ACTS[1].start, 55);
  assert.equal(timeline.ACTS[1].end, 135);
  assert.equal(timeline.ACTS[2].start, 135);
  assert.equal(timeline.ACTS[2].end, 180);
});

test('timeline actAt at exact boundary points: 0, 54.99, 54.999, 55, 134.99, 134.999, 135, 179.9, 180', () => {
  const cases = [
    { t: 0, index: 0, number: 1, name: '入山', progress: 0 },
    { t: 54.99, index: 0, number: 1, name: '入山' },
    { t: 54.999, index: 0, number: 1, name: '入山' },
    { t: 55, index: 1, number: 2, name: '神游', progress: 0 },
    { t: 134.99, index: 1, number: 2, name: '神游' },
    { t: 134.999, index: 1, number: 2, name: '神游' },
    { t: 135, index: 2, number: 3, name: '归隐', progress: 0 },
    { t: 179.9, index: 2, number: 3, name: '归隐' },
    { t: 180, index: 2, number: 3, name: '归隐', progress: 1 }
  ];

  for (const c of cases) {
    const act = timeline.actAt(c.t);
    assert.equal(act.index, c.index, `t=${c.t} index`);
    assert.equal(act.number, c.number, `t=${c.t} number`);
    assert.equal(act.name, c.name, `t=${c.t} name`);
    assert.equal(timeline.actNameAt(c.t), c.name, `t=${c.t} actNameAt`);
    if (c.progress !== undefined) {
      assert.equal(act.progress, c.progress, `t=${c.t} progress`);
    } else {
      assert.ok(act.progress > 0.99 && act.progress < 1, `t=${c.t} progress near end`);
    }
  }
});

test('timeline clamps out-of-range times and rejects non-finite input', () => {
  assert.equal(timeline.clampTime(-10), 0);
  assert.equal(timeline.clampTime(250), 180);
  assert.equal(timeline.actAt(-5).name, '入山');
  assert.equal(timeline.actAt(999).name, '归隐');
  assert.throws(() => timeline.actAt(NaN), TypeError);
  assert.throws(() => timeline.actAt(Infinity), TypeError);
  assert.throws(() => timeline.actAt('55'), TypeError);
});

test('seeded RNG is deterministic across repeated runs', () => {
  const runA = rng.createRng(42);
  const runB = rng.createRng(42);
  const seqA = Array.from({ length: 32 }, () => runA.next());
  const seqB = Array.from({ length: 32 }, () => runB.next());

  assert.deepEqual(seqA, seqB);
  for (const v of seqA) {
    assert.ok(v >= 0 && v < 1, `value ${v} out of [0, 1)`);
  }

  const strA = rng.createRng('qianli-jiangshan');
  const strB = rng.createRng('qianli-jiangshan');
  assert.deepEqual(
    Array.from({ length: 16 }, () => strA.next()),
    Array.from({ length: 16 }, () => strB.next())
  );

  const diffSeed = rng.createRng(43);
  assert.notDeepEqual(
    seqA.slice(0, 8),
    Array.from({ length: 8 }, () => diffSeed.next())
  );
});

test('seeded RNG helper methods (range, int, pick, fork)', () => {
  const r1 = rng.createRng(12345);
  const r2 = rng.createRng(12345);

  for (let i = 0; i < 20; i += 1) {
    const f1 = r1.range(-5, 10);
    const f2 = r2.range(-5, 10);
    assert.equal(f1, f2);
    assert.ok(f1 >= -5 && f1 < 10);

    const n1 = r1.int(1, 6);
    const n2 = r2.int(1, 6);
    assert.equal(n1, n2);
    assert.ok(Number.isInteger(n1) && n1 >= 1 && n1 <= 6);

    const p1 = r1.pick(['入山', '神游', '归隐']);
    const p2 = r2.pick(['入山', '神游', '归隐']);
    assert.equal(p1, p2);
  }

  const forkA = r1.fork('terrain');
  const forkB = r2.fork('terrain');
  assert.equal(forkA.next(), forkB.next());
  assert.notEqual(r1.fork('terrain').next(), r1.fork('audio').next());
});

test('showcase contract validates handle and state in seconds', () => {
  assert.equal(showcase.TIME_UNIT, 'seconds');
  assert.deepEqual(showcase.REQUIRED_METHODS, ['seek', 'getState', 'pause', 'play']);

  const validHandle = {
    seek() {},
    getState() {
      return { time: 55, duration: 180, paused: false, act: '神游', actIndex: 1, progress: 0 };
    },
    pause() {},
    play() {}
  };
  assert.equal(showcase.validateShowcaseHandle(validHandle).ok, true);
  assert.equal(showcase.validateShowcaseState(validHandle.getState()).ok, true);

  const missingPlay = { seek() {}, getState() {}, pause() {} };
  assert.equal(showcase.validateShowcaseHandle(missingPlay).ok, false);

  const badState = { time: 55, duration: 180, paused: false, act: '入山' };
  assert.equal(showcase.validateShowcaseState(badState).ok, false);

  const badDuration = { time: 10, duration: 180000, paused: true, act: '入山' };
  assert.equal(showcase.validateShowcaseState(badDuration).ok, false);
});

test('score contract validates note events, cue events, and full score', () => {
  const validScore = {
    duration: 180,
    notes: [
      { time: 0, duration: 2.5, instrument: 'guqin', midi: 62, velocity: 0.7, pan: -0.2 },
      { time: 55, duration: 4.0, instrument: 'xiao', freq: 440, velocity: 0.65, articulation: 'breath' }
    ],
    cues: [
      { time: 0, type: 'act', label: 'Act 1 start', act: '入山', payload: { fog: 0.4 } },
      { time: 55, type: 'act', label: 'Act 2 start', act: '神游' },
      { time: 135, type: 'act', label: 'Act 3 start', act: '归隐' }
    ]
  };
  assert.equal(score.validateScore(validScore).ok, true);
  assert.ok(Math.abs(score.midiToFreq(69) - 440) < 1e-9);

  assert.equal(score.validateNoteEvent({ time: 10, duration: 1, instrument: 'guqin', velocity: 0.5 }).ok, false);
  assert.equal(score.validateNoteEvent({ time: 181, duration: 1, instrument: 'guqin', midi: 60, velocity: 0.5 }).ok, false);
  assert.equal(score.validateCueEvent({ time: 10, type: 'act', label: 'bad', act: '未知' }).ok, false);

  const sorted = score.sortEvents([
    { time: 135, label: 'c' },
    { time: 0, label: 'a' },
    { time: 55, label: 'b' }
  ]);
  assert.deepEqual(sorted.map((e) => e.label), ['a', 'b', 'c']);
  assert.deepEqual(score.eventsInRange(sorted, 0, 135).map((e) => e.label), ['a', 'b']);
  assert.deepEqual(score.eventsInRange(sorted, 0, 135, true).map((e) => e.label), ['a', 'b', 'c']);
});

test('contracts load as classic scripts and attach to window.GeminiNeon', () => {
  const sandbox = { window: {} };
  sandbox.globalThis = sandbox.window;
  const context = vm.createContext(sandbox);

  for (const file of ['rng.js', 'timeline.js', 'showcase.js', 'score.js']) {
    const code = fs.readFileSync(path.join(CONTRACTS_DIR, file), 'utf8');
    new vm.Script(code, { filename: file }).runInContext(context);
  }

  const ns = sandbox.window.GeminiNeon;
  assert.ok(ns && typeof ns === 'object');
  assert.equal(ns.timeline.DURATION, 180);
  assert.equal(ns.timeline.actAt(55).name, '神游');
  assert.equal(ns.rng.createRng(7).next(), rng.createRng(7).next());
  assert.equal(ns.showcase.validateShowcaseState({ time: 135, duration: 180, paused: true, act: '归隐' }).ok, true);
  assert.equal(ns.score.validateScore({ duration: 180, notes: [], cues: [] }).ok, true);
});

test('vendor/three-bundle.js loads as a plain classic script exposing window.THREE', () => {
  assert.ok(fs.existsSync(VENDOR_BUNDLE), 'vendor/three-bundle.js must exist');
  const code = fs.readFileSync(VENDOR_BUNDLE, 'utf8');
  assert.ok(code.length > 10000, 'vendor/three-bundle.js should contain bundled Three.js');

  const sandbox = {
    window: {},
    self: {},
    console,
    setTimeout,
    clearTimeout,
    performance: { now: () => 0 }
  };
  sandbox.globalThis = sandbox.window;
  sandbox.self = sandbox.window;
  const context = vm.createContext(sandbox);

  // vm.Script parses strictly as a classic script (non-module); ES module syntax would throw SyntaxError.
  new vm.Script(code, { filename: 'vendor/three-bundle.js' }).runInContext(context);

  assert.ok(sandbox.window.THREE, 'window.THREE must be exposed');
  assert.equal(typeof sandbox.window.THREE.Scene, 'function');
  assert.equal(typeof sandbox.window.THREE.PerspectiveCamera, 'function');
  assert.equal(typeof sandbox.window.THREE.WebGLRenderer, 'function');
  assert.equal(typeof sandbox.window.THREE.Vector3, 'function');
  assert.equal(typeof sandbox.window.THREE.Color, 'function');
});

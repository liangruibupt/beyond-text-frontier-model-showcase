const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const caseDir = path.join(__dirname, '../01-qianli-jiangshan-threejs');
const { DURATION, ACTS, actAt } = require('../01-qianli-jiangshan-threejs/timeline.js');
const { INSTRUMENTS, scoreEvents, createPlayer, renderOffline } = require('../01-qianli-jiangshan-threejs/audio.js');

const LEAD = 0.05;
const FADE = 0.03;
const PITCH_CLASSES = [7, 9, 11, 2, 4]; // G A B D E
const events = scoreEvents();
const inAct = i => events.filter(({ time }) => actAt(time) === ACTS[i]);
const near = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: ${actual} is not ${expected}`);
const hz = pitch => 440 * 2 ** ((pitch - 69) / 12);

// Records the sources a player starts; advance() moves the audio clock and ends finished ones.
class StubContext {
  constructor(state = 'running') {
    Object.assign(this, { state, currentTime: 0, sampleRate: 8000, sources: [] });
    this.destination = this.node();
  }
  param() {
    const calls = [];
    const record = name => (value, time) => {
      assert.ok(Number.isFinite(value) && Number.isFinite(time) && time >= 0, `${name}(${value}, ${time})`);
      calls.push([name, value, time]);
    };
    return {
      value: 0, calls,
      setValueAtTime: record('set'), linearRampToValueAtTime: record('ramp'), setTargetAtTime: record('target')
    };
  }
  node(...params) {
    const node = { inputs: [], disconnect() {}, connect(target) { target.inputs?.push(node); } };
    for (const name of params) node[name] = this.param();
    return node;
  }
  source(...params) {
    const node = this.node(...params);
    node.start = when => { assert.ok(when >= this.currentTime); node.startAt = when; this.sources.push(node); };
    node.stop = when => { node.stopAt = when; };
    node.setPeriodicWave = wave => { node.wave = wave; };
    return node;
  }
  createGain() { return this.node('gain'); }
  createBiquadFilter() { return this.node('frequency', 'Q'); }
  createConvolver() { return this.node(); }
  createStereoPanner() { return this.node('pan'); }
  createOscillator() { return this.source('frequency', 'detune'); }
  createBufferSource() { return this.source(); }
  createPeriodicWave(real, imag) { return { real, imag }; }
  createBuffer() { return { copyToChannel(samples) { assert.ok(samples.every(Number.isFinite)); } }; }
  async resume() { this.state = 'running'; }
  advance(seconds) {
    this.currentTime += seconds;
    for (const source of this.sources) {
      if (!source.ended && source.stopAt <= this.currentTime) { source.ended = true; source.onended?.(); }
    }
  }
  get unfinished() { return this.sources.filter(source => !source.ended).length; }
  // One entry per note: only the oscillator that carries it has a wave set.
  get notes() {
    return this.sources.filter(source => source.wave)
      .map(({ startAt, stopAt, frequency }) => ({ start: startAt, stop: stopAt, frequency: frequency.value }));
  }
}

function setUp(t, state) {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const context = new StubContext(state);
  const run = seconds => {
    for (let i = 0; i < seconds * 4; i++) { context.advance(0.25); t.mock.timers.tick(250); }
  };
  return { context, run };
}

// `offset` is the context time at which score time `from` sounds.
function assertPlayed(notes, from, offset, to = DURATION) {
  const expected = events.filter(({ time, duration }) => time + duration > from && time < to);
  assert.equal(notes.length, expected.length);
  expected.forEach(({ time, duration, pitch }, i) => {
    near(notes[i].start, offset + Math.max(time, from) - from, `start of note ${i}`);
    near(notes[i].stop, offset + time + duration - from, `end of note ${i}`);
    near(notes[i].frequency, hz(pitch), `frequency of note ${i}`);
  });
}

test('events are deterministic, sorted, finite and complete within the film', () => {
  assert.deepEqual(scoreEvents(), events);
  events.forEach((event, i) => {
    const { time, instrument, pitch, duration, gain, pan } = event;
    assert.deepEqual(Object.keys(event).sort(), ['duration', 'gain', 'instrument', 'pan', 'pitch', 'time']);
    assert.ok([time, pitch, duration, gain, pan].every(Number.isFinite), `event ${i}`);
    assert.ok(i === 0 || time >= events[i - 1].time, `order of event ${i}`);
    assert.ok(time >= 0 && time + duration <= DURATION, `span of event ${i}`);
    assert.ok(gain > 0 && gain <= 1 && Math.abs(pan) <= 1, `mix of event ${i}`);
    const { attack, release } = INSTRUMENTS[instrument];
    assert.ok(duration >= attack + release, `${instrument} at ${time} is too short for its envelope`);
  });
});

test('every pitch is in the G-gong pentatonic scale', () => {
  for (const { instrument, pitch, time } of events) {
    assert.ok(PITCH_CLASSES.includes(pitch % 12), `${instrument} plays ${pitch} at ${time}`);
  }
});

test('each act has its own instruments, density and dynamics', () => {
  const [rushan, shenyou, guiyin] = [0, 1, 2].map(i => {
    const own = inAct(i);
    const seconds = ACTS[i].end - ACTS[i].start;
    return {
      instruments: [...new Set(own.map(({ instrument }) => instrument))].sort(),
      density: own.length / seconds,
      // Average over time of the summed gains; a pluck counts for its decay, not for its whole tail.
      level: own.reduce((sum, { instrument, gain, duration }) =>
        sum + gain * Math.min(duration, INSTRUMENTS[instrument].decay ?? Infinity), 0) / seconds
    };
  });
  assert.deepEqual(rushan.instruments, ['drone', 'guzheng']);
  assert.deepEqual(shenyou.instruments, ['erhu', 'flute', 'guzheng', 'pad', 'pulse']);
  assert.deepEqual(guiyin.instruments, ['drone', 'flute', 'guzheng']);
  assert.ok(shenyou.density > 3 * rushan.density && rushan.density > 1.5 * guiyin.density);
  assert.ok(shenyou.level > 1.5 * rushan.level && rushan.level > 1.5 * guiyin.level);
});

test('acts change exactly on their boundaries', () => {
  for (const { start } of ACTS) assert.ok(events.filter(({ time }) => time === start).length >= 2, `entry at ${start}`);
  for (const i of [0, 1]) {
    const { end } = ACTS[i];
    for (const { instrument, time, duration } of inAct(i)) {
      assert.ok(time + duration < end + 3.1, `${instrument} at ${time} hangs over into the next act`);
    }
  }
  const sweep = events.filter(({ instrument, time }) => instrument === 'guzheng' && time > 50.8 && time < 55);
  assert.equal(sweep.length, 12);
  sweep.forEach(({ pitch, gain }, i) => assert.ok(i === 0 || (pitch > sweep[i - 1].pitch && gain > sweep[i - 1].gain)));
});

test('神游 swells and quickens', () => {
  const pulses = inAct(1).filter(({ instrument }) => instrument === 'pulse').map(({ time }) => time);
  const gaps = pulses.slice(1).map((time, i) => time - pulses[i]);
  gaps.forEach((gap, i) => assert.ok(i === 0 || gap < gaps[i - 1], `pulse ${i} slows down`));
  assert.ok(gaps[0] > 6 * gaps.at(-1));
  const pads = inAct(1).filter(({ instrument }) => instrument === 'pad');
  pads.forEach(({ gain }, i) => assert.ok(i === 0 || gain >= pads[i - 1].gain));
  assert.ok(pads.at(-1).gain > 1.5 * pads[0].gain);
});

test('归隐 thins, fades and leaves a silent tail', () => {
  const { start } = ACTS[2];
  const plucks = inAct(2).filter(({ instrument, time }) => instrument === 'guzheng' && time > start);
  const middle = (start + DURATION) / 2;
  assert.ok(plucks.filter(({ time }) => time < middle).length > plucks.filter(({ time }) => time >= middle).length);
  plucks.forEach(({ gain }, i) => assert.ok(i === 0 || gain < plucks[i - 1].gain));
  const last = Math.max(...events.map(({ time, duration }) => time + duration));
  assert.ok(last > 172 && last <= DURATION - 1, `the last note ends at ${last}`);
});

test('playback starts exactly the scheduled notes and stops at the end', async t => {
  const { context, run } = setUp(t);
  const player = createPlayer(context);
  assert.deepEqual(player.getState(), { time: 0, playing: false, volume: 1, muted: false, voices: 0 });
  await player.play();
  run(DURATION + 1);
  assertPlayed(context.notes, 0, LEAD);
  assert.equal(context.unfinished, 0);
  assert.deepEqual(player.getState(), { time: DURATION, playing: false, volume: 1, muted: false, voices: 0 });
});

test('only the lookahead is scheduled', async t => {
  const { context } = setUp(t);
  await createPlayer(context, { lookahead: 5 }).play();
  assertPlayed(context.notes, 0, LEAD, 5);
  for (const lookahead of [0, 0.4, NaN]) assert.throws(() => createPlayer(context, { lookahead }), RangeError);
});

test('pause holds the position, and play carries on from it', async t => {
  const { context, run } = setUp(t);
  const player = createPlayer(context);
  await player.play();
  run(20);
  player.pause();
  const { time, playing } = player.getState();
  near(time, 20 - LEAD, 'held position');
  assert.equal(playing, false);
  const started = context.notes.length;
  context.advance(FADE);
  assert.equal(context.unfinished, 0);
  run(5);
  assert.equal(context.notes.length, started);
  assert.equal(player.getState().time, time);

  const resumedAt = context.currentTime;
  await player.play();
  await player.play(); // a second call changes nothing
  run(DURATION);
  assertPlayed(context.notes.slice(started), time, resumedAt + LEAD);
});

test('seek is absolute: the same notes follow whatever came before', async t => {
  const { context, run } = setUp(t);
  const player = createPlayer(context);
  const notesFrom = async (from, before) => {
    before();
    player.pause();
    const earlier = context.notes.length;
    player.seek(from);
    assert.equal(player.getState().time, from);
    await player.play();
    const at = context.currentTime;
    const notes = context.notes.slice(earlier);
    player.pause();
    context.advance(FADE);
    return notes.map(({ start, frequency }) => [Number((start - at).toFixed(9)), frequency]);
  };
  for (const from of [0, 54.9, 55, 100.25, 135, 171]) {
    const direct = await notesFrom(from, () => {});
    assert.ok(direct.length > 0, `notes from ${from}`);
    assert.deepEqual(await notesFrom(from, () => { player.seek(160); player.play(); player.seek(20); run(3); }), direct);
  }
  player.seek(-5);
  assert.equal(player.getState().time, 0);
  player.seek(999);
  assert.equal(player.getState().time, DURATION);
  assert.throws(() => player.seek(NaN), TypeError);
});

test('seeking while playing joins notes already sounding and does not pile up voices', async t => {
  const { context, run } = setUp(t);
  const player = createPlayer(context);
  await player.play();
  for (let i = 0; i < 100; i++) player.seek(i);
  const before = context.notes.length;
  player.seek(70);
  assert.ok(events.some(({ time, duration }) => time < 70 && time + duration > 70));
  context.advance(FADE);
  assert.equal(context.unfinished, player.getState().voices);
  run(DURATION - 70 + 1);
  assertPlayed(context.notes.slice(before), 70, LEAD);
});

test('volume and mute act on the output only', t => {
  const { context } = setUp(t);
  const player = createPlayer(context, { volume: 0.3, muted: true });
  const output = () => context.destination.inputs[0].gain.calls.at(-1)[1];
  assert.equal(output(), 0);
  player.mute(false);
  assert.equal(output(), 0.3);
  player.setVolume(7);
  assert.equal(output(), 1);
  player.mute();
  player.setVolume(0.5);
  assert.equal(output(), 0);
  assert.deepEqual(player.getState(), { time: 0, playing: false, volume: 0.5, muted: true, voices: 0 });
  assert.throws(() => player.setVolume(NaN), TypeError);
});

test('a suspended context schedules nothing until it resumes', async t => {
  const { context, run } = setUp(t, 'suspended');
  const player = createPlayer(context);
  const started = player.play();
  assert.equal(context.sources.length, 0);
  assert.deepEqual([player.getState().playing, player.getState().time], [true, 0]);
  await started;
  assert.ok(context.sources.length > 0);
  run(1);
  near(player.getState().time, 1 - LEAD, 'position after resuming');
});

test('createPlayer also accepts the AudioContext class', async t => {
  setUp(t);
  const player = createPlayer(StubContext);
  await player.play();
  assert.ok(player.getState().voices > 0);
  player.pause();
});

test('renderOffline places the notes of the range on a context of its length', async () => {
  class StubOfflineContext extends StubContext {
    constructor(channels, length, sampleRate) {
      super('suspended');
      Object.assign(this, { channels, length, sampleRate });
    }
    async startRendering() { return this; }
  }
  const whole = await renderOffline(StubOfflineContext);
  assert.deepEqual([whole.channels, whole.length, whole.sampleRate], [2, DURATION * 48000, 48000]);
  assertPlayed(whole.notes, 0, 0);
  const part = await renderOffline(StubOfflineContext, 50, 60.5, { sampleRate: 8000 });
  assert.equal(part.length, 84000);
  assertPlayed(part.notes, 50, 0, 60.5);
  await assert.rejects(renderOffline(StubOfflineContext, 60, 60), RangeError);
  await assert.rejects(renderOffline(StubOfflineContext, 90, 60), RangeError);
  await assert.rejects(renderOffline(StubOfflineContext, NaN, 60), TypeError);
});

test('audio.js runs as a classic script and yields the same score as in Node', () => {
  const context = vm.createContext({});
  for (const file of ['contracts/rng.js', 'timeline.js', 'audio.js']) {
    vm.runInContext(fs.readFileSync(path.join(caseDir, file), 'utf8'), context, { filename: file });
  }
  assert.deepEqual(JSON.parse(JSON.stringify(context.QJ.audio.scoreEvents())), events);
});

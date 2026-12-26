const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const caseDir = path.join(__dirname, '../01-qianli-jiangshan');
const { DURATION, ACTS } = require('../01-qianli-jiangshan/contracts/timeline.js');
const { SCORE_CONTRACT, SCORE_EVENT, SCORE_CUE, SCORE_PLAYER } = require('../01-qianli-jiangshan/contracts/score.js');
const score = require('../01-qianli-jiangshan/score.js');

const RATE = 8000;
const LEAD = 0.05;
const FADE = 0.03;
const shapeOf = value => Object.fromEntries(Object.entries(value).map(([key, item]) => [key, typeof item]));
const bytes = samples => Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
const peakOf = samples => samples.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0);
const rmsOf = samples => Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
const near = (actual, expected, tolerance, message) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} is not ${expected}`);

// Records the graph a player builds; advance() moves the audio clock and ends finished sources.
class FakeContext {
  constructor(state = 'running') {
    Object.assign(this, { state, currentTime: 0, sampleRate: RATE, sources: [] });
    this.destination = this.node();
  }
  param() {
    const param = { value: 0, targets: [] };
    param.setValueAtTime = param.linearRampToValueAtTime = () => {};
    param.setTargetAtTime = value => param.targets.push(value);
    return param;
  }
  node(...params) {
    const node = { inputs: [], connected: true, disconnect() { node.connected = false; } };
    node.connect = target => target.inputs?.push(node);
    for (const name of params) node[name] = this.param();
    return node;
  }
  source(...params) {
    const node = this.node(...params);
    node.start = when => { assert.ok(when >= this.currentTime); node.startAt = when; this.sources.push(node); };
    node.stop = when => { node.stopAt = when; };
    node.setPeriodicWave = () => {};
    return node;
  }
  createGain() { return this.node('gain'); }
  createBiquadFilter() { return this.node('frequency', 'Q'); }
  createWaveShaper() { return (this.limiter = this.node()); }
  createConvolver() { return (this.room = this.node()); }
  createOscillator() { return this.source('frequency', 'detune'); }
  createBufferSource() { return this.source(); }
  createPeriodicWave() { return {}; }
  createBuffer() { return { copyToChannel() {} }; }
  async resume() { this.state = 'running'; }
  advance(seconds) {
    this.currentTime += seconds;
    for (const source of this.sources) {
      if (!source.ended && source.stopAt <= this.currentTime) { source.ended = true; source.onended?.(); }
    }
  }
  get unfinished() { return this.sources.filter(source => !source.ended).length; }
  // Reads the played voices back out of the graph: every input of the bus that feeds the room.
  get played() {
    const upstream = node => [node, ...node.inputs.flatMap(upstream)];
    return this.room.inputs[0].inputs.map(out => {
      const carriers = upstream(out).filter(node => node.startAt !== undefined);
      return {
        start: carriers[0].startAt,
        stop: carriers[0].stopAt,
        frequency: carriers[0].frequency?.value ?? 0,
        gain: out.gain.value
      };
    });
  }
}

function setUp(t, state) {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const context = new FakeContext(state);
  const run = seconds => {
    for (let i = 0; i < seconds * 4; i++) { context.advance(0.25); t.mock.timers.tick(250); }
  };
  return { context, run };
}

function assertPlayed(played, events, from) {
  assert.equal(played.length, events.length);
  events.forEach((event, i) => {
    const label = `${event.voice} at ${event.time}`;
    near(played[i].start, LEAD + Math.max(event.time, from) - from, 1e-9, `${label} start`);
    near(played[i].stop, LEAD + event.time + event.duration - from, 1e-9, `${label} stop`);
    // The first partial of the string and pad voices is detuned by up to 0.3%.
    near(played[i].frequency, event.frequency, event.frequency * 0.004, `${label} frequency`);
    assert.equal(played[i].gain, event.gain, `${label} gain`);
  });
}

test('the score implements its contract', t => {
  const { context } = setUp(t);
  assert.deepEqual(shapeOf(score), SCORE_CONTRACT);
  assert.deepEqual(shapeOf(score.createPlayer(context)), SCORE_PLAYER);
  const { events, cues } = score.createSchedule();
  for (const event of events) assert.deepEqual(shapeOf(event), SCORE_EVENT);
  for (const cue of cues) assert.deepEqual(shapeOf(cue), SCORE_CUE);
});

test('the schedule is repeatable, sorted, pentatonic and ends within the film', () => {
  const { events } = score.createSchedule();
  assert.deepEqual(score.createSchedule().events, events);
  assert.deepEqual(events, [...events].sort((a, b) => a.time - b.time));
  for (const { time, duration, frequency, gain } of events) {
    assert.ok(time >= 0 && duration > 0 && time + duration <= DURATION);
    assert.ok(gain > 0 && gain <= 1);
    if (frequency === 0) continue;
    const pitch = 69 + 12 * Math.log2(frequency / 440);
    near(pitch, Math.round(pitch), 1e-9, 'equal-tempered pitch');
    assert.ok([2, 4, 6, 9, 11].includes(Math.round(pitch) % 12), `pitch ${pitch} is outside D E F# A B`);
  }
});

test('act and reveal cues sit at the expected times, each with a voice entering on it', () => {
  const { events, cues } = score.createSchedule();
  assert.deepEqual(cues.map(({ id, time }) => [id, time]), [
    ['rushan', 0], ['bridge', 14], ['layeredPeaks', 42], ['shenyou', 55], ['cloudSea', 62], ['sheerCliffs', 80],
    ['spire', 106], ['guiyin', 135], ['cottageLantern', 150], ['mirrorLake', 162], ['stillness', 172]
  ]);
  for (const { id, time } of cues) assert.ok(events.some(event => event.time === time), id);
});

test('live playback starts exactly the scheduled events', t => {
  const { context, run } = setUp(t);
  const player = score.createPlayer(context);
  player.scheduleFrom(0);
  run(DURATION + 1);
  assertPlayed(context.played, score.createSchedule().events, 0);
  assert.equal(context.unfinished, 0);
  assert.deepEqual(player.getState(), { time: DURATION, playing: false, voices: 0, volume: 1, muted: false });
});

test('offline rendering plays exactly the events it is given, and defaults to the same schedule', () => {
  const { events } = score.createSchedule();
  assert.ok(bytes(score.renderWav(20, RATE)).equals(bytes(score.renderWav(20, RATE, { events }))));
  for (const voice of new Set(events.map(event => event.voice))) {
    const event = { ...events.find(item => item.voice === voice), time: 1 };
    const samples = score.renderWav(3, RATE, { events: [event] });
    assert.equal(peakOf(samples.subarray(0, RATE)), 0, `${voice} is silent before it starts`);
    assert.ok(peakOf(samples.subarray(RATE)) > 0, `${voice} sounds once started`);
  }
});

test('offline renders are repeatable, complete, finite and never reach the limiter', () => {
  const samples = score.renderWav(DURATION, RATE);
  assert.ok(bytes(score.renderWav(DURATION, RATE)).equals(bytes(samples)));
  assert.equal(samples.length, DURATION * RATE);
  assert.equal(score.renderWav(0.5, 44100).length, 22050);
  assert.ok(samples.every(Number.isFinite));
  const peak = peakOf(samples);
  assert.ok(peak > 0.3 && peak < 0.8, `peak ${peak}`);

  const [rushan, shenyou, guiyin] = ACTS.map(({ start, end }) => rmsOf(samples.subarray(start * RATE, end * RATE)));
  assert.ok(shenyou > rushan * 1.2 && shenyou > guiyin * 1.2, `act levels ${[rushan, shenyou, guiyin]}`);
  assert.ok(rmsOf(samples.subarray(-RATE / 2)) < guiyin / 10, 'the ending settles');
});

test('the limiter keeps an overloaded mix below full scale', () => {
  const events = Array.from({ length: 40 }, () => ({ time: 0, duration: 2, voice: 'xiao', frequency: 440, gain: 1 }));
  const peak = peakOf(score.renderWav(2, RATE, { events }));
  assert.ok(peak > 0.9 && peak < 1, `peak ${peak}`);
});

test('unusable render arguments are rejected', () => {
  for (const [seconds, rate] of [[NaN, RATE], [-1, RATE], [1, 0], [1, 44100.5], [1, undefined]]) {
    assert.throws(() => score.renderWav(seconds, rate), RangeError);
  }
});

test('encodeWav writes a 16-bit mono PCM file', () => {
  const file = Buffer.from(score.encodeWav(Float32Array.of(0, 1, -1, 0.5), 48000));
  assert.equal(file.length, 52);
  assert.equal(file.toString('latin1', 0, 4) + file.toString('latin1', 8, 16), 'RIFFWAVEfmt ');
  assert.equal(file.readUInt32LE(4), 44);
  assert.deepEqual([20, 22, 32, 34].map(offset => file.readUInt16LE(offset)), [1, 1, 2, 16]);
  assert.deepEqual([24, 28, 40].map(offset => file.readUInt32LE(offset)), [48000, 96000, 8]);
  assert.deepEqual([44, 46, 48, 50].map(offset => file.readInt16LE(offset)), [0, 32767, -32767, 16384]);
});

test('seeking joins voices that are already sounding', t => {
  const { context, run } = setUp(t);
  const from = 70;
  score.createPlayer(context).scheduleFrom(from);
  run(DURATION - from + 1);
  const events = score.createSchedule().events.filter(event => event.time + event.duration > from);
  assert.ok(events.some(event => event.time < from));
  assertPlayed(context.played, events, from);
});

test('repeated seeks do not accumulate voices', t => {
  const { context } = setUp(t);
  const fresh = new FakeContext();
  score.createPlayer(fresh).scheduleFrom(106);

  const player = score.createPlayer(context);
  let most = 0;
  for (let i = 0; i < 300; i++) {
    player.scheduleFrom(i % 2 ? 106 : 90);
    context.advance(0.01);
    most = Math.max(most, context.unfinished);
  }
  // Only seeks within the last fade may still be ringing out.
  assert.ok(most <= fresh.unfinished * (FADE / 0.01 + 2), `${most} sources at once, ${fresh.unfinished} for one seek`);
  context.advance(FADE);
  assert.equal(context.unfinished, fresh.unfinished);

  player.stop();
  context.advance(FADE);
  assert.equal(context.unfinished, 0);
  assert.equal(player.getState().voices, 0);
});

test('stop holds the position and starts nothing more', t => {
  const { context, run } = setUp(t);
  const player = score.createPlayer(context);
  player.scheduleFrom(60);
  run(5);
  player.stop();
  const started = context.sources.length;
  run(5);
  assert.equal(context.sources.length, started);
  assert.equal(player.getState().playing, false);
  near(player.getState().time, 65 - LEAD, 1e-9, 'held position');
  assert.throws(() => player.scheduleFrom(NaN), TypeError);
});

test('volume and mute change only the output gain', t => {
  const { context, run } = setUp(t);
  const player = score.createPlayer(context);
  const output = () => context.destination.inputs[0].gain.targets.at(-1);
  assert.equal(context.destination.inputs[0].inputs[0], context.limiter);
  player.scheduleFrom(10);
  player.setVolume(0.4);
  assert.equal(output(), 0.4);
  player.setMuted(true);
  assert.equal(output(), 0);
  player.setVolume(7);
  assert.equal(output(), 0);
  run(5);
  const { time, playing, volume, muted } = player.getState();
  near(time, 15 - LEAD, 1e-9, 'position');
  assert.deepEqual({ playing, volume, muted }, { playing: true, volume: 1, muted: true });
  player.setMuted(false);
  assert.equal(output(), 1);
  assert.throws(() => player.setVolume(NaN), TypeError);
});

test('a suspended context creates no voices until it resumes, then starts from the sought time', async t => {
  const { context, run } = setUp(t, 'suspended');
  const player = score.createPlayer(context);
  for (let i = 0; i < 50; i++) player.scheduleFrom(i);
  t.mock.timers.tick(5000);
  assert.equal(context.sources.length, 0);
  assert.equal(player.getState().time, 49);
  await player.resume();
  assert.ok(context.sources.length > 0);
  run(1);
  near(player.getState().time, 50 - LEAD, 1e-9, 'position after resume');
});

test('score.js runs as a classic script and yields the same score as in Node', () => {
  const context = vm.createContext({});
  for (const file of ['contracts/rng.js', 'contracts/timeline.js', 'score.js']) {
    vm.runInContext(fs.readFileSync(path.join(caseDir, file), 'utf8'), context, { filename: file });
  }
  assert.deepEqual(JSON.parse(JSON.stringify(context.Qianli.score.createSchedule())), score.createSchedule());
});

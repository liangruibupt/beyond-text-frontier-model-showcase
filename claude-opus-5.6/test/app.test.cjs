const assert = require('node:assert/strict');
const test = require('node:test');

const { createCinema } = require('../01-qianli-jiangshan/app.js');
const { opacityAt } = require('../01-qianli-jiangshan/epilogue.js');
const { cameraPose } = require('../01-qianli-jiangshan/camera.js');
const { sampleHeight } = require('../01-qianli-jiangshan/terrain.js');
const { DURATION, REVEALS } = require('../01-qianli-jiangshan/contracts/timeline.js');

// A cinema on a hand-turned clock, with a player that keeps time the way score.js does.
function setup() {
  const rig = { clock: 1000, slip: 0, starts: [], volumes: [], mutes: [], opened: 0, context: { state: 'suspended' } };
  let from = 0;
  let since = null;
  const player = {
    scheduleFrom(t) { from = t; since = rig.clock; rig.slip = 0; rig.starts.push(t); },
    stop() { from = player.getState().time; since = null; },
    async resume() { rig.context.state = 'running'; },
    setVolume(value) { rig.volumes.push(value); },
    setMuted(value) { rig.mutes.push(value); },
    getState: () => ({ playing: since !== null, time: since === null ? from : from + rig.clock - since - rig.slip })
  };
  rig.player = player;
  rig.cinema = createCinema({
    cameraPose, sampleHeight, now: () => rig.clock,
    openAudio() { rig.opened++; return { context: rig.context, player }; }
  });
  rig.advance = seconds => { rig.clock += seconds; };
  return rig;
}

async function playingWithSound() {
  const rig = setup();
  await rig.cinema.unlockAudio();
  rig.cinema.play();
  return rig;
}

test('state describes the moment in plain values', () => {
  const { cinema } = setup();
  const state = cinema.seek(80);
  assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
  assert.deepEqual([state.time, state.act, state.playing], [80, 'shenyou', false]);
  const { position, roll, fov } = cameraPose(80);
  assert.deepEqual([state.camera.position, state.camera.roll, state.camera.fov], [{ x: position.x, y: position.y, z: position.z }, roll, fov]);
  assert.equal(state.clearance, position.y - sampleHeight(position.x, position.z));
  assert.deepEqual(state.score, { time: 80, playing: false, audio: 'locked' });
});

test('seeking to a time always gives the same state, whatever came before', async () => {
  const { cinema, advance } = await playingWithSound();
  cinema.pause();
  const times = [0, 14, 54.999, 55, 106, 135, 172, 180];
  const first = times.map(cinema.seek);
  cinema.play();
  advance(3);
  cinema.pause();
  assert.deepEqual([...times].reverse().map(cinema.seek).reverse(), first);
  assert.equal(cinema.seek(-5).time, 0);
  assert.equal(cinema.seek(999).time, DURATION);
  assert.throws(() => cinema.seek(NaN), TypeError);
});

test('the film runs silently until a gesture, then the score joins at the current time', async () => {
  const { cinema, advance, starts, ...rig } = setup();
  cinema.setVolume(0.3);
  cinema.setMuted(true);
  cinema.play();
  advance(20);
  assert.deepEqual(cinema.getState().score, { time: 20, playing: false, audio: 'locked' });
  await cinema.unlockAudio();
  await cinema.unlockAudio();
  assert.deepEqual(starts, [20]);
  assert.deepEqual([rig.volumes, rig.mutes], [[0.3], [true]]);
  assert.deepEqual(cinema.getState().score, { time: 20, playing: true, audio: 'running' });
});

test('seek, pause, resume and replay move picture and score together', async () => {
  const { cinema, advance, starts, player } = await playingWithSound();
  const assertTogether = (time, playing) => {
    const state = cinema.getState();
    assert.deepEqual([state.time, state.playing, state.score.time, state.score.playing], [time, playing, time, playing]);
    assert.equal(player.getState().playing, playing);
  };
  advance(2);
  assertTogether(2, true);
  cinema.seek(135);
  advance(1);
  assertTogether(136, true);
  cinema.pause();
  advance(10);
  assertTogether(136, false);
  cinema.seek(55);
  assertTogether(55, false);
  cinema.play();
  advance(1);
  assertTogether(56, true);
  cinema.seek(179);
  advance(5);
  cinema.syncScore();
  assertTogether(DURATION, false);
  advance(60);
  assertTogether(DURATION, false);
  cinema.play();
  assertTogether(0, true);
  assert.deepEqual(starts, [0, 135, 55, 179, 0]);
});

test('the score is restarted only when it has strayed from the clock', async () => {
  const rig = await playingWithSound();
  const { cinema, advance, starts } = rig;
  for (let i = 0; i < 100; i++) { advance(0.1); rig.slip = 0.05; cinema.syncScore(); }
  assert.equal(starts.length, 1);
  rig.slip = 1;
  cinema.syncScore();
  assert.equal(starts.length, 2);
  assert.equal(starts[1], cinema.getState().time);

  rig.context.state = 'interrupted';
  assert.equal(cinema.getState().score.playing, false);
  cinema.syncScore();
  assert.equal(starts.length, 2);
});

test('volume is clamped and independent of mute', async () => {
  const { cinema, volumes } = await playingWithSound();
  assert.equal(cinema.setVolume(3).volume, 1);
  assert.equal(cinema.setMuted(true).volume, 1);
  assert.equal(cinema.setVolume(0.25).muted, true);
  assert.equal(cinema.setMuted(false).volume, 0.25);
  assert.deepEqual(volumes, [0.8, 1, 0.25]);
  assert.throws(() => cinema.setVolume(NaN), TypeError);
});

test('sound that cannot be opened leaves the film playing', async () => {
  const cinema = createCinema({ cameraPose, sampleHeight, now: () => 0, openAudio() { throw new Error('no audio'); } });
  cinema.play();
  await assert.rejects(cinema.unlockAudio(), /no audio/);
  assert.equal(cinema.getState().playing, true);
});

test('the title appears only once the picture is still, in order, and holds at the end', () => {
  const all = t => { const { slip, glyphs, seal } = opacityAt(t); return [slip, ...glyphs, seal]; };
  assert.deepEqual(all(REVEALS.stillness), [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(all(DURATION), [1, 1, 1, 1, 1, 1]);
  assert.deepEqual(all(DURATION - 1), all(DURATION));
  for (let t = REVEALS.stillness; t < DURATION; t += 0.1) {
    const levels = all(t);
    assert.deepEqual(levels, [...levels].sort((a, b) => b - a), `t=${t}`);
  }
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { ACTS, DURATION } = require('../01-qianli-jiangshan/contracts/timeline.js');
const score = require('../01-qianli-jiangshan/audio/score.js');
const { createPlayer } = require('../01-qianli-jiangshan/audio/live.js');
const { renderWav } = require('../01-qianli-jiangshan/audio/render-wav.js');
const { rate, getEvents } = score;

test('seeded pentatonic phrases partition at reveals without missing or repeating onsets', () => {
  const all = getEvents(0, DURATION);
  assert.deepEqual(getEvents(0, DURATION), all);
  assert.deepEqual(score.createScore().getEvents(0, DURATION), all);
  assert.notDeepEqual(score.createScore(7).getEvents(0, DURATION), all);
  const acts = ACTS.map(({ start, end }) => getEvents(start, end));
  assert.deepEqual(acts.flat(), all);
  assert.ok(acts.every(events => events.some(e => e.cue)));
  assert.ok(acts[1].length > acts[0].length + acts[2].length);
  assert.deepEqual(all.filter(e => e.cue).map(e => [e.time, e.cue]), [
    [0, 'opening'], [55, 'ascent'], [105, 'spire'], [135, 'descent'], [168, 'epilogue'],
  ]);
  for (const e of all) {
    assert.ok(e.duration > 0 && e.time + e.duration <= DURATION);
    if (e.frequency) assert.ok([2, 4, 6, 9, 11].includes(
      Math.round(69 + 12 * Math.log2(e.frequency / 440)) % 12));
  }
});

test('WAV has exact stereo frame count, finite limited samples and repeatable bytes', () => {
  const seconds = 2.375;
  const frames = seconds * rate;
  const start = 104.5;
  const wav = renderWav(seconds, start);
  const hash = data => createHash('sha256').update(data).digest('hex');
  assert.equal(hash(wav), hash(renderWav(seconds, start)));
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.readUInt32LE(4), wav.length - 8);
  assert.equal(wav.toString('ascii', 8, 16), 'WAVEfmt ');
  assert.equal(wav.readUInt16LE(20), 1);
  assert.equal(wav.readUInt16LE(22), 2);
  assert.equal(wav.readUInt32LE(24), 44100);
  assert.equal(wav.readUInt16LE(34), 16);
  assert.equal(wav.readUInt32LE(40), Math.round(frames) * 4);
  assert.equal(wav.length, 44 + Math.round(frames) * 4);
  const { channels } = score.render(start * rate, Math.round(frames));
  assert.notDeepEqual(channels[0], channels[1]);
  let peak = 0;
  channels.forEach((channel, side) => {
    channel.forEach((sample, i) => {
      assert.ok(Number.isFinite(sample));
      peak = Math.max(peak, Math.abs(sample));
      assert.equal(wav.readInt16LE(44 + i * 4 + side * 2), Math.round(sample * 32767) || 0);
    });
  });
  assert.ok(peak > .1 && peak < 1);
  assert.throws(() => renderWav(1, DURATION), RangeError);
});

function fakeContext() {
  const sources = [];
  const gain = {};
  return {
    sources, gain, currentTime: 10, state: 'suspended',
    async resume() { this.state = 'running'; },
    createGain: () => ({ gain, connect() {} }),
    createBuffer: () => ({
      channels: [],
      copyToChannel(data, i) { this.channels[i] = data; },
    }),
    createBufferSource: () => ({
      connect() {},
      start(time) { this.time = time; sources.push(this); },
      stop() { this.stopped = true; },
      disconnect() { this.disconnected = true; },
    }),
  };
}

test('live and WAV windows use identical events and retain tails after a seek', async () => {
  const context = fakeContext();
  const windows = [];
  const music = {
    render(start, count) {
      const block = score.render(start, count);
      windows.push([start, count, block.events]);
      return block;
    },
  };
  const player = createPlayer(context, music);
  await player.start(54.5);
  assert.equal(context.state, 'running');
  const [first, second] = context.sources;
  const stale = first.onended;
  player.setMuted(true);
  player.setGain(.4);
  assert.equal(context.gain.value, 0);
  player.setMuted(false);
  assert.equal(context.gain.value, .4);
  assert.equal(context.sources.length, 2);
  windows.length = 0;
  await player.seek(105);
  stale();
  assert.ok([first, second].every(s => s.stopped && s.disconnected));
  const [, , a, b] = context.sources;
  a.onended();
  assert.deepEqual(context.sources.slice(2).map(s => s.time), [10, 11, 12]);
  const live = windows.splice(0);
  assert.ok(live[0][2].some(e => e.time < 105));
  renderWav(3, 105, music);
  assert.deepEqual(windows, live);
  const continuous = score.render(104 * rate, 3 * rate).channels;
  continuous.forEach((data, i) => {
    assert.deepEqual(a.buffer.channels[i], data.slice(rate, 2 * rate));
    assert.deepEqual(b.buffer.channels[i], data.slice(2 * rate));
  });
  player.stop();
  assert.ok(context.sources.every(s => s.disconnected));
});

test('seeking during resume supersedes the old queue and stops at the endpoint', async () => {
  const context = fakeContext();
  const player = createPlayer(context);
  await Promise.all([player.start(), player.seek(179.5)]);
  assert.equal(context.sources.length, 1);
  const [last] = context.sources;
  assert.equal(last.buffer.channels[0].length, rate / 2);
  last.onended();
  assert.equal(context.sources.length, 1);
});

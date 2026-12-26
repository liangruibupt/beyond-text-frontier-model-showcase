const assert = require('node:assert/strict');
const test = require('node:test');
const { createScore } = require('../01-qianli-jiangshan/audio.js');

function fakeContext() {
  const sources = [];
  return {
    sampleRate: 1000,
    currentTime: 10,
    destination: {},
    state: 'suspended',
    sources,
    async resume() { this.state = 'running'; },
    async close() { this.state = 'closed'; },
    createBuffer(channels, length) {
      const samples = new Float32Array(length);
      return { getChannelData: () => samples };
    },
    createBufferSource() {
      const source = {
        connect() {},
        disconnect() {},
        start(time) { this.started = time; },
        stop() { this.stopped = true; }
      };
      sources.push(source);
      return source;
    }
  };
}

test('score is seeded, pentatonic and has reveal cues', () => {
  const score = createScore({ seed: 42 });
  assert.deepEqual(score.cues.map(({ id, time }) => [id, time]), [
    ['crossing', 55], ['arrival', 135], ['spire', 160]
  ]);
  assert.deepEqual(score.events, createScore({ seed: 42 }).events);
  assert.notDeepEqual(score.events, createScore({ seed: 43 }).events);
  assert.ok(score.events.filter(event => event.midi !== undefined)
    .every(event => [0, 2, 4, 7, 9].includes((event.midi - 48) % 12)));
});

test('offline rendering is deterministic, finite, bounded and exact length', () => {
  const score = createScore({ seed: 42 });
  const first = score.renderSamples(12.5, 8000);
  const second = score.renderSamples(12.5, 8000);
  assert.equal(first.length, 100000);
  assert.deepEqual(first, second);
  assert.ok(first.some(sample => sample !== 0));
  assert.ok(first.every(sample => Number.isFinite(sample) && Math.abs(sample) <= 1));
  assert.throws(() => score.renderSamples(-1, 8000), RangeError);
  assert.throws(() => score.renderSamples(1, 0), RangeError);
});

test('seek restarts live scheduling from the same samples without piling up voices', async () => {
  const context = fakeContext();
  const score = createScore({ seed: 42, audioContextFactory: () => context });
  await score.startAt(55.5);
  const first = context.sources.slice();
  assert.ok(first.length > 0);
  assert.equal(first[0].started, 10);
  const offline = score.renderSamples(57.5, context.sampleRate);
  assert.deepEqual(first[0].buffer.getChannelData(0), offline.slice(55500, 57500));

  await score.startAt(135);
  assert.ok(first.every(source => source.stopped));
  assert.ok(context.sources.length > first.length);
  score.stop();
  assert.ok(context.sources.every(source => source.stopped));
  await score.close();
  assert.equal(context.state, 'closed');
});

test('stop invalidates a pending context resume', async () => {
  const context = fakeContext();
  let resume;
  context.resume = () => new Promise(resolve => { resume = resolve; });
  const score = createScore({ audioContextFactory: () => context });
  const starting = score.startAt(0);
  score.stop();
  resume();
  await starting;
  assert.equal(context.sources.length, 0);
  await score.close();
});

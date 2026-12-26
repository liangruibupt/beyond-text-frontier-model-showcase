const assert = require('node:assert/strict');
const test = require('node:test');
const { parseArgs, assertProbe } = require('../tools/render.cjs');

test('render arguments validate duration, flags and frame alignment', () => {
  assert.deepEqual(parseArgs([]), { seconds: 180, width: 1920, height: 1080, fps: 30 });
  assert.deepEqual(parseArgs(['--seconds', '3']), { seconds: 3, width: 1920, height: 1080, fps: 30 });
  assert.deepEqual(parseArgs(['--smoke']), { seconds: 3, width: 640, height: 360, fps: 30 });
  assert.equal(parseArgs(['--smoke', '--seconds', '1']).seconds, 1);
  for (const args of [
    ['--seconds'], ['--seconds', '0'], ['--seconds', '-1'], ['--seconds', '181'],
    ['--seconds', 'NaN'], ['--seconds', '0.01'], ['--seconds', '1e-12'], ['--unknown'], ['--smoke', '--smoke'],
    ['--seconds', '1', '--seconds', '2']
  ]) assert.throws(() => parseArgs(args), /argument|seconds|frame/i);
});

test('probe requires the expected video and audio streams, frame rate and duration', () => {
  const options = { seconds: 3, width: 1920, height: 1080, fps: 30 };
  const good = {
    streams: [
      { codec_type: 'video', width: 1920, height: 1080, avg_frame_rate: '30/1', duration: '3.000' },
      { codec_type: 'audio', duration: '3.000' }
    ],
    format: { duration: '3.000' }
  };
  assert.doesNotThrow(() => assertProbe(good, options));
  for (const mutate of [
    p => { p.streams[0].width = 640; },
    p => { p.streams[0].height = 360; },
    p => { p.streams[0].avg_frame_rate = '30000/1001'; },
    p => { p.streams[0].avg_frame_rate = '0/0'; },
    p => { p.streams[0].duration = '2'; },
    p => { p.streams[1].duration = '2'; },
    p => { p.streams.pop(); },
    p => { p.streams.shift(); },
    p => { p.format.duration = '4'; },
    p => { delete p.format; }
  ]) {
    const invalid = structuredClone(good);
    mutate(invalid);
    assert.throws(() => assertProbe(invalid, options), /ffprobe/i);
  }
});

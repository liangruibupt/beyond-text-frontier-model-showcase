const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { checkMedia } = require('../tools/probe.cjs');
const { parseFrames, render } = require('../tools/render.cjs');

const RENDER = path.resolve(__dirname, '../tools/render.cjs');
const FRAMES = 15;

const media = () => ({
  streams: [
    { codec_type: 'video', codec_name: 'h264', pix_fmt: 'yuv420p', width: 1920, height: 1080, avg_frame_rate: '30/1', duration: '0.500000', nb_read_packets: String(FRAMES) },
    { codec_type: 'audio', codec_name: 'aac', avg_frame_rate: '0/0', duration: '0.500000', nb_read_packets: '25' }
  ],
  format: { duration: '0.500000' }
});

// Stand-in tools, so these tests need neither ffmpeg nor Chromium. encode and mux are shell commands.
function setup(t, { encode = '/bin/cat > "$out"', mux = 'echo film > "$out"', info = media() } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'render-test-'));
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin);
  const script = (name, body) => fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  script('ffmpeg', `for out; do :; done\ncase "$*" in\n-version) ;;\n*image2pipe*) ${encode} ;;\n*) ${mux} ;;\nesac`);
  script('ffprobe', `echo '${JSON.stringify(info)}'`);
  const { PATH } = process.env;
  process.env.PATH = bin;
  t.after(() => {
    process.env.PATH = PATH;
    fs.rmSync(dir, { recursive: true });
  });

  const output = path.join(dir, 'out/film.mp4');
  fs.mkdirSync(path.dirname(output));
  fs.writeFileSync(output, 'earlier film');
  const rig = { bin, output, closed: false };
  rig.capture = async function* (count) {
    try {
      for (let i = 0; i < count; i++) yield Buffer.alloc(200000, i);
    } finally {
      rig.closed = true;
    }
  };
  rig.assertUntouched = () => {
    assert.deepEqual(fs.readdirSync(path.dirname(output)), ['film.mp4'], 'no partial files are left');
    assert.equal(fs.readFileSync(output, 'utf8'), 'earlier film');
  };
  return rig;
}

test('arguments select the number of frames', () => {
  assert.equal(parseFrames([]), 5400);
  assert.equal(parseFrames(['--seconds', '3']), 90);
  assert.equal(parseFrames(['--seconds=0.5']), 15);
  assert.equal(parseFrames(['--seconds', '180']), 5400);
  assert.equal(parseFrames(['--smoke']), 90);
});

test('bad arguments are rejected', () => {
  for (const value of ['0', '0.01', '181', 'abc', '3s', '', 'NaN', 'Infinity']) {
    assert.throws(() => parseFrames([`--seconds=${value}`]), /--seconds must be a number/, value);
  }
  assert.throws(() => parseFrames(['--seconds=-3']), /--seconds must be a number/);
  assert.throws(() => parseFrames(['--seconds']), /argument missing/);
  assert.throws(() => parseFrames(['--smoke', '--seconds', '3']), /not both/);
  assert.throws(() => parseFrames(['--second', '3']), /Unknown option/);
  assert.throws(() => parseFrames(['3']), /Unexpected argument/);
});

test('a complete film replaces the earlier one', async t => {
  const rig = setup(t);
  assert.match(await render(FRAMES, rig), /1920x1080, 30 fps, 15 frames/);
  assert.equal(fs.readFileSync(rig.output, 'utf8'), 'film\n');
  assert.deepEqual(fs.readdirSync(path.dirname(rig.output)), ['film.mp4']);
});

test('the command reports a missing ffmpeg or ffprobe and exits with 1', t => {
  const { bin } = setup(t);
  for (const tool of ['ffprobe', 'ffmpeg']) {
    fs.rmSync(path.join(bin, tool));
    const { status, stderr } = spawnSync(process.execPath, [RENDER, '--smoke'], { encoding: 'utf8' });
    assert.equal(status, 1);
    assert.match(stderr, new RegExp(`^render failed: ${tool} was not found\\. Install ffmpeg`));
  }
});

test('a missing Chromium is reported', t => {
  const { bin, output, assertUntouched } = setup(t);
  const code = `require(${JSON.stringify(RENDER)}).render(1, { output: ${JSON.stringify(output)} })`;
  const { status, stderr } = spawnSync(process.execPath, ['-e', code], {
    encoding: 'utf8', env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: path.join(bin, 'none') }
  });
  assert.equal(status, 1);
  assert.match(stderr, /Chromium could not start.*npx playwright install chromium/);
  assertUntouched();
});

test('a frame that cannot be captured stops the render', async t => {
  const rig = setup(t);
  async function* capture() {
    yield Buffer.from('frame');
    throw new Error('capturing frame 1 failed');
  }
  await assert.rejects(render(FRAMES, { ...rig, capture }), /capturing frame 1 failed/);
  rig.assertUntouched();
});

test('an encoder that fails, early or at the end, is reported with its message', async t => {
  for (const encode of ['echo no such encoder >&2; exit 3', '/bin/cat > /dev/null; echo no such encoder >&2; exit 3']) {
    const rig = setup(t, { encode });
    await assert.rejects(render(FRAMES, rig), /video encoding failed \(ffmpeg exit code 3\): no such encoder/);
    assert.equal(rig.closed, true, 'the browser is closed');
    rig.assertUntouched();
  }
});

test('a mux failure is reported', async t => {
  const rig = setup(t, { mux: 'echo partial > "$out"; echo disk full >&2; exit 1' });
  await assert.rejects(render(FRAMES, rig), /muxing failed \(ffmpeg exit code 1\): disk full/);
  rig.assertUntouched();
});

test('a film that fails the probe is not kept', async t => {
  const info = media();
  info.streams[0].nb_read_packets = '14';
  const rig = setup(t, { info });
  await assert.rejects(render(FRAMES, rig), /frame count is 14, expected 15/);
  rig.assertUntouched();
});

test('the probe checks every property of the film', () => {
  checkMedia(media(), 0.5);
  const broken = change => { const info = media(); change(info); return () => checkMedia(info, 0.5); };
  assert.throws(broken(info => { info.streams[0].width = 1280; }), /width is 1280/);
  assert.throws(broken(info => { info.streams[0].height = 720; }), /height is 720/);
  assert.throws(broken(info => { info.streams[0].avg_frame_rate = '25/1'; }), /frame rate is 25\/1/);
  assert.throws(broken(info => { info.streams[0].pix_fmt = 'yuv444p'; }), /pixel format is yuv444p/);
  assert.throws(broken(info => { info.streams[1].duration = '0.2'; }), /audio duration is 0.2/);
  assert.throws(broken(info => { info.format = {}; }), /file duration is undefined/);
  assert.throws(broken(info => { info.streams.pop(); }), /number of audio streams is 0/);
  assert.throws(broken(info => { info.streams.shift(); }), /number of video streams is 0/);
});

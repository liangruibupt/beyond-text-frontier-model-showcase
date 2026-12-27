const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { OUTPUT, frameTime, frameRange, parseJob, createDeadline, encodeWav, recordPath, render } = require('../tools/render-v2.cjs');
const { expectedSeconds, probe } = require('../tools/probe-v2.cjs');
const { scripts } = require('../package.json');

const TOOLS = path.join(__dirname, '../tools');

function fakeClock() {
  let time = 5000;
  const timers = new Set();
  return {
    timers,
    now: () => time,
    setTimer(action, ms) {
      const timer = { action, due: time + ms };
      timers.add(timer);
      return timer;
    },
    clearTimer: timer => timers.delete(timer),
    advance(seconds) {
      time += seconds * 1000;
      for (const timer of timers) {
        if (timer.due > time) continue;
        timers.delete(timer);
        timer.action();
      }
    }
  };
}

// Stand-ins for ffmpeg, ffprobe and the page, so these tests need neither ffmpeg nor Chromium.
// encode is a shell command; each frame takes frameSeconds on the fake clock.
function setup(t, { encode = 'echo film > "$out"', ffprobe = 'exit 0', frameSeconds = 1, count = 4, maxWallSeconds = 100 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'render-v2-test-'));
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin);
  const script = (name, body) => fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  script('ffmpeg', `for out; do :; done\ncase "$*" in\n-version) ;;\n*) ${encode} ;;\nesac`);
  script('ffprobe', ffprobe);
  const { PATH } = process.env;
  process.env.PATH = bin;
  t.after(() => {
    process.env.PATH = PATH;
    fs.rmSync(dir, { recursive: true });
  });

  const out = path.join(dir, 'out/film.mp4');
  fs.mkdirSync(path.dirname(out));
  fs.writeFileSync(out, 'earlier film');
  const clock = fakeClock();
  const rig = { bin, out, clock, times: [], closed: 0 };
  const page = {
    quality: 'high',
    sound: async (from, to) => { rig.sound = [from, to]; return Buffer.from('wav'); },
    frame: async time => { rig.times.push(time); clock.advance(frameSeconds); return Buffer.from('png'); },
    close: async () => { rig.closed++; }
  };
  rig.page = page;
  rig.deadline = createDeadline(maxWallSeconds, clock);
  rig.render = (first = 0) => render({ first, count, out, maxWallSeconds }, { deadline: rig.deadline, open: async () => page });
  // Whatever happens, no temporary files, browser or timer may stay behind.
  rig.assertFilm = content => {
    assert.deepEqual(fs.readdirSync(path.dirname(out)).sort(), ['film.json', 'film.mp4']);
    assert.equal(fs.readFileSync(out, 'utf8'), content);
    assert.ok(rig.closed > 0, 'the browser is closed');
    assert.equal(clock.timers.size, 0);
  };
  return rig;
}

test('the default job is the first three seconds within 180 s of wall-clock time', () => {
  assert.deepEqual(parseJob([]), { first: 0, count: 90, out: OUTPUT, maxWallSeconds: 180 });
});

test('options select the range, the file and the cap', () => {
  assert.deepEqual(parseJob(['--from', '20', '--to=21.5', '--out', 'x/a.mp4', '--max-wall-seconds', '7.5']),
    { first: 600, count: 45, out: path.resolve('x/a.mp4'), maxWallSeconds: 7.5 });
  assert.deepEqual(parseJob(['--full']), { first: 0, count: 5400, out: OUTPUT, maxWallSeconds: 180 }, '--full keeps the cap');
  const { first, count } = parseJob(['--from', '100']);
  assert.deepEqual([first, count], [3000, 90], 'three seconds from --from');
  assert.equal(parseJob(['--from', '179']).count, 30, 'but not beyond the end');
});

test('bad options are rejected', () => {
  for (const [args, message] of [
    [['--from', 'abc'], /--from must be a number/], [['--to='], /--to must be a number/], [['--to', 'Infinity'], /--to must be a number/],
    [['--from=-1'], /range must satisfy/], [['--to', '181'], /range must satisfy/], [['--from', '3', '--to', '3'], /range must satisfy/],
    [['--from', '180'], /range must satisfy/], [['--to', '0.01'], /shorter than one frame/],
    [['--full', '--to', '3'], /not both/], [['--full', '--from', '0'], /not both/],
    [['--max-wall-seconds', '0'], /--max-wall-seconds must be above 0/], [['--max-wall-seconds=1e9'], /--max-wall-seconds must be above 0/],
    [['--out', 'film.webm'], /--out must name an \.mp4/], [['--seconds', '3'], /Unknown option/], [['3'], /Unexpected argument/]
  ]) assert.throws(() => parseJob(args), message, args.join(' '));
});

test('package scripts: the smoke render is the first three seconds', () => {
  const [node, tool, ...args] = scripts['render:v2:smoke'].split(' ');
  assert.deepEqual([node, tool], ['node', 'tools/render-v2.cjs']);
  const { first, count } = parseJob(args);
  assert.deepEqual([first, count], [0, 90]);
  assert.equal(scripts['render:v2'], 'node tools/render-v2.cjs');
  assert.equal(scripts['probe:v2'], 'node tools/probe-v2.cjs');
});

test('frame times are absolute and do not accumulate error', () => {
  assert.deepEqual([0, 1, 30, 45, 5399].map(frameTime), [0, 1 / 30, 1, 1.5, 5399 / 30]);
  for (let n = 0; n <= 5400; n++) assert.equal(Math.round(frameTime(n) * 30), n);
});

test('a range covers whole frames, and adjoining ranges share none', () => {
  assert.deepEqual(frameRange(0, 3), { first: 0, count: 90 });
  assert.deepEqual(frameRange(0, 180), { first: 0, count: 5400 });
  assert.deepEqual(frameRange(0.1, 0.3), { first: 3, count: 6 });
  let next = 0;
  for (const [from, to] of [[0, 1 / 3], [1 / 3, 54.99], [54.99, 135], [135, 180]]) {
    const { first, count } = frameRange(from, to);
    assert.equal(first, next);
    next = first + count;
  }
  assert.equal(next, 5400);
});

test('the deadline aborts at the cap and not before', async () => {
  const clock = fakeClock();
  const deadline = createDeadline(180, clock);
  clock.advance(179.9);
  assert.equal(deadline.signal.aborted, false);
  assert.equal(await deadline.race(Promise.resolve('frame')), 'frame');
  const hanging = deadline.race(new Promise(() => {}));
  clock.advance(0.2);
  assert.equal(deadline.signal.aborted, true);
  assert.equal(deadline.remaining(), 0);
  await assert.rejects(hanging, /wall-clock cap of 180 s/);
  await assert.rejects(deadline.race(Promise.resolve('late frame')), /wall-clock cap/);
});

test('a cleared deadline never fires', () => {
  const clock = fakeClock();
  const deadline = createDeadline(10, clock);
  deadline.clear();
  clock.advance(100);
  assert.equal(deadline.signal.aborted, false);
});

test('a complete film replaces the earlier one, and the record says so', async t => {
  const rig = setup(t);
  const record = await rig.render(600);
  assert.equal(record.status, 'complete');
  assert.deepEqual(rig.times, [600, 601, 602, 603].map(frameTime));
  assert.deepEqual(rig.sound, [20, frameTime(604)], 'picture and sound cover the same time');
  assert.deepEqual([record.framesCaptured, record.captureSeconds, record.captureFps, record.wallSeconds], [4, 4, 1, 4]);
  assert.deepEqual(JSON.parse(fs.readFileSync(recordPath(rig.out), 'utf8')), record);
  assert.equal(expectedSeconds(rig.out), record.to - record.from);
  rig.assertFilm('film\n');
});

test('at the cap the render stops, and the record says it is incomplete', async t => {
  const rig = setup(t, { count: 5400, frameSeconds: 40, maxWallSeconds: 180 });
  const record = await rig.render();
  assert.equal(record.status, 'incomplete');
  assert.match(record.reason, /wall-clock cap of 180 s/);
  assert.equal(record.output, null);
  assert.equal(record.framesCaptured, 4);
  assert.equal(rig.times.length, 5, 'no frame is started after the cap');
  assert.throws(() => expectedSeconds(rig.out), /last render is incomplete/);
  rig.assertFilm('earlier film');
});

test('the cap interrupts a frame that hangs', async t => {
  const rig = setup(t);
  rig.page.frame = () => { setImmediate(() => rig.clock.advance(100)); return new Promise(() => {}); };
  assert.equal((await rig.render()).status, 'incomplete');
  rig.assertFilm('earlier film');
});

test('the cap kills ffmpeg', async t => {
  const rig = setup(t, { encode: 'echo $$ > "$out.pid"; /bin/mv "$out.pid" "${0%/*}/pid"; exec /bin/sleep 60' });
  const pidFile = path.join(rig.bin, 'pid');
  const poll = setInterval(() => { if (fs.existsSync(pidFile)) { clearInterval(poll); rig.clock.advance(100); } }, 5);
  assert.equal((await rig.render()).status, 'incomplete');
  assert.throws(() => process.kill(Number(fs.readFileSync(pidFile, 'utf8')), 0), { code: 'ESRCH' });
  rig.assertFilm('earlier film');
});

test('a failed frame or encoder is recorded as failed, with its message', async t => {
  const broken = setup(t);
  broken.page.frame = async () => { throw new Error('the WebGL context was lost'); };
  const record = await broken.render();
  assert.deepEqual([record.status, record.reason], ['failed', 'the WebGL context was lost']);
  broken.assertFilm('earlier film');

  const rig = setup(t, { encode: 'echo partial > "$out"; echo disk full >&2; exit 3' });
  assert.match((await rig.render()).reason, /encoding failed \(ffmpeg exit code 3\): disk full/);
  rig.assertFilm('earlier film');
});

test('the commands report a missing ffmpeg or ffprobe and exit with 1', t => {
  const { bin, out } = setup(t);
  fs.rmSync(path.join(bin, 'ffmpeg'));
  fs.rmSync(path.join(bin, 'ffprobe'));
  const run = (tool, ...args) => spawnSync(process.execPath, [path.join(TOOLS, tool), ...args], { encoding: 'utf8' });
  const rendered = run('render-v2.cjs', '--out', out);
  assert.equal(rendered.status, 1);
  assert.match(rendered.stderr, /^render failed: ffmpeg was not found\. Install ffmpeg/);
  const probed = run('probe-v2.cjs', out, '--seconds', '3');
  assert.equal(probed.status, 1);
  assert.match(probed.stdout, /ffprobe was not found\. Install ffmpeg/);
});

test('the probe reports the film and every mismatch', t => {
  const info = {
    streams: [
      { codec_type: 'video', codec_name: 'h264', pix_fmt: 'yuv420p', width: 1920, height: 1080, avg_frame_rate: '30/1', duration: '3.0', nb_read_packets: '90', nb_read_frames: '89' },
      { codec_type: 'audio', codec_name: 'aac', duration: '3.0', nb_read_packets: '142' }
    ],
    format: { duration: '3.0' }
  };
  const { bin, out } = setup(t, { ffprobe: `echo '${JSON.stringify(info)}'` });
  const report = probe(out, 3);
  assert.deepEqual([report.width, report.height, report.frameRate, report.frames, report.duration, report.videoCodec, report.audioCodec, report.ffprobeExitCode],
    [1920, 1080, '30/1', 89, 3, 'h264', 'aac', 0]);
  assert.deepEqual(report.problems, ['89 frames decode, expected 90']);
  assert.match(probe(out, 4).problems[0], /frame count is 90, expected 120/);
  fs.writeFileSync(path.join(bin, 'ffprobe'), '#!/bin/sh\necho bad data >&2; exit 1\n');
  assert.deepEqual([probe(out, 3).ffprobeExitCode, probe(out, 3).problems], [1, ['ffprobe failed: bad data']]);
});

test('the WAV header describes 48 kHz 16-bit stereo', () => {
  const wav = encodeWav(Buffer.alloc(8, 1));
  assert.equal(wav.length, 52);
  assert.equal(wav.toString('latin1', 0, 4) + wav.toString('latin1', 8, 16) + wav.toString('latin1', 36, 40), 'RIFFWAVEfmt data');
  assert.deepEqual([wav.readUInt32LE(4), wav.readUInt16LE(22), wav.readUInt32LE(24), wav.readUInt32LE(28), wav.readUInt16LE(34), wav.readUInt32LE(40)],
    [44, 2, 48000, 192000, 16, 8]);
});

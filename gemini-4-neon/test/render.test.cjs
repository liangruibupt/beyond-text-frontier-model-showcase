'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const GROUP_DIR = path.resolve(__dirname, '..');
const RENDER_SCRIPT = path.join(GROUP_DIR, 'tools', 'render.cjs');
const render = require(RENDER_SCRIPT);

function makeValidProbe(overrides) {
  const base = {
    streams: [
      {
        index: 0,
        codec_type: 'video',
        codec_name: 'h264',
        width: 1920,
        height: 1080,
        pix_fmt: 'yuv420p',
        avg_frame_rate: '30/1',
        r_frame_rate: '30/1',
        duration: '3.000000'
      },
      {
        index: 1,
        codec_type: 'audio',
        codec_name: 'aac',
        sample_rate: '48000',
        channels: 2,
        duration: '3.000000'
      }
    ],
    format: {
      duration: '3.000000',
      size: '1048576'
    }
  };
  return Object.assign(base, overrides || {});
}

test('parseArgs returns deterministic 180s 1080p 30fps defaults', () => {
  const cfg = render.parseArgs([], { cwd: GROUP_DIR, env: {} });
  assert.equal(cfg.help, false);
  assert.equal(cfg.smoke, false);
  assert.equal(cfg.seconds, 180);
  assert.equal(cfg.fps, 30);
  assert.equal(cfg.totalFrames, 5400);
  assert.equal(cfg.exactDuration, 180);
  assert.equal(cfg.width, 1920);
  assert.equal(cfg.height, 1080);
  assert.equal(cfg.sampleRate, 48000);
  assert.equal(cfg.outPath, path.join(GROUP_DIR, 'out', 'qianli-jiangshan-1080p.mp4'));
  assert.equal(cfg.ffmpegPath, 'ffmpeg');
  assert.equal(cfg.ffprobePath, 'ffprobe');
  assert.equal(cfg.chromiumPath, null);
});

test('parseArgs supports --smoke, --seconds, --fps, --out (both space and = forms), and env overrides', () => {
  const smokeCfg = render.parseArgs(['--smoke'], { cwd: GROUP_DIR, env: {} });
  assert.equal(smokeCfg.smoke, true);
  assert.equal(smokeCfg.seconds, 3);
  assert.equal(smokeCfg.totalFrames, 90);
  assert.equal(smokeCfg.width, 1920);
  assert.equal(smokeCfg.height, 1080);

  const customCfg = render.parseArgs(
    ['--', '--seconds', '5', '--fps=24', '--out', 'out/custom.mp4'],
    {
      cwd: GROUP_DIR,
      env: {
        FFMPEG_PATH: '/opt/bin/ffmpeg',
        FFPROBE_PATH: '/opt/bin/ffprobe',
        CHROMIUM_PATH: '/opt/bin/chromium'
      }
    }
  );
  assert.equal(customCfg.seconds, 5);
  assert.equal(customCfg.fps, 24);
  assert.equal(customCfg.totalFrames, 120);
  assert.equal(customCfg.exactDuration, 5);
  assert.equal(customCfg.outPath, path.join(GROUP_DIR, 'out', 'custom.mp4'));
  assert.equal(customCfg.ffmpegPath, '/opt/bin/ffmpeg');
  assert.equal(customCfg.ffprobePath, '/opt/bin/ffprobe');
  assert.equal(customCfg.chromiumPath, '/opt/bin/chromium');

  const smokeOverride = render.parseArgs(['--smoke', '--seconds=4'], { cwd: GROUP_DIR, env: {} });
  assert.equal(smokeOverride.smoke, true);
  assert.equal(smokeOverride.seconds, 4);

  const helpCfg = render.parseArgs(['--help'], { cwd: GROUP_DIR, env: {} });
  assert.equal(helpCfg.help, true);
});

test('parseArgs rejects invalid flags and out-of-range values with clear messages', () => {
  assert.throws(() => render.parseArgs(['--seconds', '0']), /Invalid --seconds/);
  assert.throws(() => render.parseArgs(['--seconds', '-2']), /Invalid --seconds/);
  assert.throws(() => render.parseArgs(['--seconds', '181']), /Invalid --seconds/);
  assert.throws(() => render.parseArgs(['--seconds', 'abc']), /Invalid --seconds/);
  assert.throws(() => render.parseArgs(['--seconds']), /Missing value for --seconds/);

  assert.throws(() => render.parseArgs(['--fps', '0']), /Invalid --fps/);
  assert.throws(() => render.parseArgs(['--fps', '-30']), /Invalid --fps/);
  assert.throws(() => render.parseArgs(['--fps', '240']), /Invalid --fps/);
  assert.throws(() => render.parseArgs(['--fps']), /Missing value for --fps/);

  assert.throws(() => render.parseArgs(['--out', '   ']), /Invalid --out/);
  assert.throws(() => render.parseArgs(['--out']), /Missing value for --out/);
  assert.throws(() => render.parseArgs(['--smoke=1']), /--smoke does not accept a value/);
  assert.throws(() => render.parseArgs(['--unknown-flag']), /Unknown argument/);
});

test('parseFrameRate parses rational and numeric frame-rate strings', () => {
  assert.equal(render.parseFrameRate('30/1'), 30);
  assert.ok(Math.abs(render.parseFrameRate('30000/1001') - 29.97003) < 0.001);
  assert.equal(render.parseFrameRate('24'), 24);
  assert.equal(render.parseFrameRate(30), 30);

  assert.ok(Number.isNaN(render.parseFrameRate('0/0')));
  assert.ok(Number.isNaN(render.parseFrameRate('30/0')));
  assert.ok(Number.isNaN(render.parseFrameRate('-30/1')));
  assert.ok(Number.isNaN(render.parseFrameRate('')));
  assert.ok(Number.isNaN(render.parseFrameRate('not-a-rate')));
  assert.ok(Number.isNaN(render.parseFrameRate('1/2/3')));
  assert.ok(Number.isNaN(render.parseFrameRate(null)));
});

test('validateProbeData passes on valid 1920x1080 30fps video+audio output', () => {
  const probe = makeValidProbe();
  const res = render.validateProbeData(probe, {
    width: 1920,
    height: 1080,
    fps: 30,
    duration: 3
  });
  assert.equal(res.ok, true, `Unexpected errors: ${res.errors.join('; ')}`);
  assert.deepEqual(res.errors, []);
  assert.equal(res.summary.width, 1920);
  assert.equal(res.summary.height, 1080);
  assert.equal(res.summary.fps, 30);
  assert.equal(res.summary.duration, 3);
  assert.equal(res.summary.videoStreams, 1);
  assert.equal(res.summary.audioStreams, 1);
  assert.equal(res.summary.videoCodec, 'h264');
  assert.equal(res.summary.audioCodec, 'aac');
  assert.equal(res.summary.pixFmt, 'yuv420p');
});

test('validateProbeData detects missing streams, wrong dimensions, wrong fps, wrong pix_fmt, and duration drift', () => {
  // Missing audio stream
  const noAudio = makeValidProbe();
  noAudio.streams = [noAudio.streams[0]];
  const rNoAudio = render.validateProbeData(noAudio, { duration: 3 });
  assert.equal(rNoAudio.ok, false);
  assert.ok(rNoAudio.errors.some((e) => e.includes('audio stream')));

  // Missing video stream
  const noVideo = makeValidProbe();
  noVideo.streams = [noVideo.streams[1]];
  const rNoVideo = render.validateProbeData(noVideo, { duration: 3 });
  assert.equal(rNoVideo.ok, false);
  assert.ok(rNoVideo.errors.some((e) => e.includes('video stream')));

  // Wrong dimensions
  const badDims = makeValidProbe();
  badDims.streams[0].width = 1280;
  badDims.streams[0].height = 720;
  const rBadDims = render.validateProbeData(badDims, { duration: 3 });
  assert.equal(rBadDims.ok, false);
  assert.ok(rBadDims.errors.some((e) => e.includes('1920x1080')));

  // Wrong pixel format
  const badPixFmt = makeValidProbe();
  badPixFmt.streams[0].pix_fmt = 'yuv444p';
  const rBadPix = render.validateProbeData(badPixFmt, { duration: 3 });
  assert.equal(rBadPix.ok, false);
  assert.ok(rBadPix.errors.some((e) => e.includes('yuv420p')));

  // Wrong fps
  const badFps = makeValidProbe();
  badFps.streams[0].avg_frame_rate = '24/1';
  badFps.streams[0].r_frame_rate = '24/1';
  const rBadFps = render.validateProbeData(badFps, { fps: 30, duration: 3 });
  assert.equal(rBadFps.ok, false);
  assert.ok(rBadFps.errors.some((e) => e.includes('fps')));

  // Duration out of tolerance
  const badDur = makeValidProbe();
  badDur.format.duration = '1.250000';
  const rBadDur = render.validateProbeData(badDur, { duration: 3, durationTolerance: 0.25 });
  assert.equal(rBadDur.ok, false);
  assert.ok(rBadDur.errors.some((e) => e.includes('duration')));

  // Malformed probe object
  const rNull = render.validateProbeData(null, { duration: 3 });
  assert.equal(rNull.ok, false);
  const rNoStreams = render.validateProbeData({}, { duration: 3 });
  assert.equal(rNoStreams.ok, false);
});

test('missing dependency helpers and CLI fail explicitly with non-zero exit', () => {
  assert.throws(
    () => render.checkBinary('/nonexistent-ffmpeg-binary-t6', 'ffmpeg'),
    /Missing or unusable ffmpeg binary/
  );
  assert.throws(
    () => render.resolveChromium('/nonexistent-chromium-binary-t6'),
    /Missing Chromium executable/
  );

  const missingFfmpeg = spawnSync(process.execPath, [RENDER_SCRIPT, '--seconds', '1'], {
    cwd: GROUP_DIR,
    env: Object.assign({}, process.env, { FFMPEG_PATH: '/nonexistent' }),
    encoding: 'utf8'
  });
  assert.notEqual(missingFfmpeg.status, 0, 'Missing ffmpeg must exit non-zero');
  assert.match(missingFfmpeg.stderr, /ffmpeg/i, 'Missing ffmpeg must print explicit ffmpeg error');

  const missingFfprobe = spawnSync(process.execPath, [RENDER_SCRIPT, '--seconds', '1'], {
    cwd: GROUP_DIR,
    env: Object.assign({}, process.env, { FFPROBE_PATH: '/nonexistent' }),
    encoding: 'utf8'
  });
  assert.notEqual(missingFfprobe.status, 0, 'Missing ffprobe must exit non-zero');
  assert.match(missingFfprobe.stderr, /ffprobe|ffmpeg/i, 'Missing ffprobe must print explicit error');
});

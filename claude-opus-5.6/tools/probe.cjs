// Asserts that a rendered film is complete: node tools/probe.cjs [file] [--seconds N]
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { DURATION } = require('../01-qianli-jiangshan/contracts/timeline.js');

const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 30;
const OUTPUT = path.resolve(__dirname, '../out/qianli-jiangshan-1080p.mp4');
const TOLERANCE = 0.1; // seconds; AAC pads the sound to a whole number of its own frames

// Runs ffmpeg or ffprobe to completion and returns its stdout.
function runTool(name, args, task) {
  const { error, status, signal, stdout, stderr } = spawnSync(name, args, { encoding: 'utf8' });
  if (error?.code === 'ENOENT') throw new Error(`${name} was not found. Install ffmpeg (it includes ffprobe) and put it on PATH.`);
  if (error) throw new Error(`${task} failed: ${error.message}`);
  if (status !== 0) throw new Error(`${task} failed (${name} ${signal ?? `exit code ${status}`}): ${stderr.trim()}`);
  return stdout;
}

// info is ffprobe's JSON. Throws one error that lists every mismatch.
function checkMedia({ streams = [], format = {} }, seconds) {
  const problems = [];
  const expect = (name, actual, expected) => {
    if (String(actual) !== String(expected)) problems.push(`${name} is ${actual}, expected ${expected}`);
  };
  const expectDuration = (name, actual) => {
    if (!(Math.abs(actual - seconds) <= TOLERANCE)) problems.push(`${name} duration is ${actual} s, expected ${seconds} s`);
  };
  const [video, audio] = ['video', 'audio'].map(type => {
    const found = streams.filter(stream => stream.codec_type === type);
    expect(`number of ${type} streams`, found.length, 1);
    return found[0];
  });
  if (video) {
    expect('video codec', video.codec_name, 'h264');
    expect('pixel format', video.pix_fmt, 'yuv420p');
    expect('width', video.width, WIDTH);
    expect('height', video.height, HEIGHT);
    expect('frame rate', video.avg_frame_rate, `${FPS}/1`);
    expect('frame count', video.nb_read_packets, Math.round(seconds * FPS));
    expectDuration('video', video.duration);
  }
  if (audio) {
    expect('audio codec', audio.codec_name, 'aac');
    expectDuration('audio', audio.duration);
  }
  expectDuration('file', format.duration);
  if (problems.length) throw new Error(`the film is not as expected: ${problems.join('; ')}`);
}

// Returns a one-line summary, or throws.
function probe(file, seconds) {
  const info = JSON.parse(runTool('ffprobe', [
    '-v', 'error', '-count_packets', '-of', 'json', '-show_entries',
    'format=duration:stream=codec_type,codec_name,pix_fmt,width,height,avg_frame_rate,duration,nb_read_packets', file
  ], 'probe'));
  checkMedia(info, seconds);
  return `${WIDTH}x${HEIGHT}, ${FPS} fps, ${Math.round(seconds * FPS)} frames, ${Number(info.format.duration)} s, h264 + aac`;
}

if (require.main === module) {
  try {
    const { values, positionals } = parseArgs({ options: { seconds: { type: 'string' } }, allowPositionals: true });
    const file = positionals[0] ?? OUTPUT;
    console.log(`${file}: ${probe(file, Number(values.seconds ?? DURATION))}`);
  } catch (error) {
    console.error(`probe: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { WIDTH, HEIGHT, FPS, OUTPUT, runTool, checkMedia, probe };

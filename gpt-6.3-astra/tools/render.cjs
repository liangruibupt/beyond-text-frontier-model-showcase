const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const { pathToFileURL } = require('node:url');
const { parseArgs } = require('node:util');
const { chromium } = require('playwright');
const { renderWav } = require('../01-qianli-jiangshan/audio/render-wav.js');
const { DURATION } = require('../01-qianli-jiangshan/contracts/timeline.js');

const fps = 30;
const viewport = { width: 1920, height: 1080 };
const entry = path.resolve(__dirname, '../01-qianli-jiangshan/index.html');
const out = path.resolve(__dirname, '../out');
const output = path.join(out, 'qianli-jiangshan-1080p.mp4');

async function* capture(page, count) {
  let failure;
  page.on('pageerror', error => { failure = error; });
  page.on('console', message => {
    if (message.type() === 'error') failure = new Error(message.text());
  });
  await page.goto(pathToFileURL(entry).href);
  if (failure) throw failure;
  await page.waitForFunction(() => window.__showcase?.ready);
  for (let k = 0; k < count; k++) {
    await page.evaluate(t => {
      const scene = window.__showcase;
      scene.renderFrame(t);
      const state = scene.getState();
      if (state.playing || state.time !== t || document.querySelector('canvas').getContext('webgl2').isContextLost()) {
        throw new Error(`Scene failed to render at ${t}s`);
      }
    }, k / fps);
    const frame = await page.screenshot({ animations: 'disabled' });
    if (failure) throw failure;
    yield frame;
  }
}

async function encode(frames, wav, movie) {
  const encoder = spawn('ffmpeg', [
    '-v', 'error', '-xerror', '-f', 'image2pipe', '-framerate', String(fps),
    '-c:v', 'png', '-i', 'pipe:0', '-i', wav, '-map', '0:v', '-map', '1:a',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', movie,
  ], { stdio: ['pipe', 'ignore', 'inherit'] });
  const closed = new Promise((resolve, reject) => {
    encoder.on('error', reject);
    encoder.on('close', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg encode/mux failed (${signal || code})`));
    });
  });
  try {
    await Promise.all([closed, pipeline(frames, encoder.stdin)]);
  } catch (error) {
    encoder.kill();
    await closed.catch(() => {});
    throw new Error(`Capture or ffmpeg encode/mux failed: ${error.message}`);
  }
}

function verify(movie, count) {
  const { streams } = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-show_streams', '-of', 'json', movie,
  ]));
  const [video, audio] = streams;
  if (streams.length !== 2 || video.codec_name !== 'h264' || video.pix_fmt !== 'yuv420p' ||
      video.width !== viewport.width || video.height !== viewport.height ||
      video.avg_frame_rate !== `${fps}/1` || Number(video.nb_frames) !== count ||
      audio.codec_name !== 'aac' || !streams.every(s => Math.abs(s.duration - count / fps) < 1 / fps)) {
    throw new Error(`ffprobe: expected ${count} frames of 1080p30 H.264 and matching AAC audio`);
  }
}

async function render() {
  const { values } = parseArgs({ options: { seconds: { type: 'string' }, smoke: { type: 'boolean' } } });
  const seconds = Number(values.seconds ?? (values.smoke ? 1 : DURATION));
  const count = Math.round(seconds * fps);
  if (!(count > 0 && seconds <= DURATION)) {
    throw new Error(`--seconds must specify at least one frame and at most ${DURATION} seconds`);
  }
  for (const tool of ['ffmpeg', 'ffprobe']) {
    try {
      execFileSync(tool, ['-version'], { stdio: 'ignore' });
    } catch (error) {
      throw new Error(`Cannot run ${tool}; check installation and PATH: ${error.message}`);
    }
  }

  fs.mkdirSync(out, { recursive: true });
  const temp = fs.mkdtempSync(path.join(out, '.render-'));
  const movie = path.join(temp, 'movie.mp4');
  const wav = path.join(temp, 'score.wav');
  try {
    const browser = await chromium.launch().catch(error => {
      throw new Error(`Chromium launch failed (run npx playwright install chromium): ${error.message}`);
    });
    try {
      const page = await browser.newPage({ offline: true, viewport });
      fs.writeFileSync(wav, renderWav(count / fps));
      await encode(capture(page, count), wav, movie);
    } finally {
      await browser.close();
    }
    verify(movie, count);
    fs.renameSync(movie, output);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
  console.log(`Rendered ${count} frames: ${output}`);
}

render().catch(error => {
  console.error(`Render failed: ${error.message}`);
  process.exitCode = 1;
});

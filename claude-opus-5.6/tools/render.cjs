// Renders the film to MP4 offline, one frame at a time: node tools/render.cjs [--seconds N | --smoke]
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { pathToFileURL } = require('node:url');
const { parseArgs } = require('node:util');
const { chromium } = require('playwright');
const { DURATION } = require('../01-qianli-jiangshan/contracts/timeline.js');
const { renderWav, encodeWav } = require('../01-qianli-jiangshan/score.js');
const { WIDTH, HEIGHT, FPS, OUTPUT, runTool, probe } = require('./probe.cjs');

const PAGE = pathToFileURL(path.resolve(__dirname, '../01-qianli-jiangshan/index.html')).href;
const SMOKE_SECONDS = 3;
const SAMPLE_RATE = 48000;
const PAGE_TIMEOUT = 120000; // ms for loading and for each frame; software rendering takes seconds

// Returns the number of frames to render.
function parseFrames(args) {
  const { values } = parseArgs({ args, options: { seconds: { type: 'string' }, smoke: { type: 'boolean' } } });
  if (values.smoke && values.seconds !== undefined) throw new Error('use either --seconds or --smoke, not both');
  const seconds = values.smoke ? SMOKE_SECONDS : Number(values.seconds ?? DURATION);
  if (!(seconds >= 1 / FPS && seconds <= DURATION)) {
    throw new Error(`--seconds must be a number from one frame (1/${FPS}) to ${DURATION}, got "${values.seconds}"`);
  }
  return Math.round(seconds * FPS);
}

// Yields frame i as a PNG of the film at exactly i / FPS seconds.
async function* captureFrames(count, url = PAGE) {
  let browser;
  try {
    // Software rendering gives the same pixels whatever GPU the machine has.
    browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  } catch (error) {
    throw new Error(`Chromium could not start. If it is missing, run "npx playwright install chromium".\n${error.message}`);
  }
  try {
    const page = await browser.newPage();
    const broken = new Promise((_, reject) => {
      page.on('pageerror', error => reject(new Error(`page error: ${error.message}`)));
      page.on('console', message => { if (message.type() === 'error') reject(new Error(`page error: ${message.text()}`)); });
      page.on('crash', () => reject(new Error('page error: the page crashed')));
    });
    broken.catch(() => {}); // it may reject while nothing is waiting; the next race reports it
    const orFail = (work, what) => Promise.race([
      broken, work, delay(PAGE_TIMEOUT, null, { ref: false }).then(() => { throw new Error(`${what} timed out`); })
    ]);

    await orFail(page.goto(url), 'loading the page');
    // The page enables its start button once the first frame has been drawn.
    await orFail(page.waitForSelector('#start:enabled', { timeout: 0 }), 'drawing the first frame');

    for (let i = 0; i < count; i++) {
      const time = i / FPS;
      const name = `capturing frame ${i} (${time.toFixed(3)} s)`;
      const work = page.evaluate(t => {
        const { ready, time } = __showcase.renderFrameAt(t);
        return { ready, time, png: document.getElementById('view').toDataURL('image/png').split(',')[1] };
      }, time).catch(error => { throw new Error(`${name} failed: ${error.message}`); });
      const frame = await orFail(work, name);
      if (!frame.ready) throw new Error(`${name} failed: the WebGL context was lost`);
      if (frame.time !== time) throw new Error(`${name} failed: the page drew ${frame.time} s`);
      const png = Buffer.from(frame.png, 'base64');
      const size = png.length > 24 ? `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}` : 'empty';
      if (size !== `${WIDTH}x${HEIGHT}`) throw new Error(`${name} failed: the picture is ${size}, expected ${WIDTH}x${HEIGHT}`);
      yield png;
      if ((i + 1) % FPS === 0 || i + 1 === count) console.log(`frame ${i + 1}/${count}`);
    }
  } finally {
    await browser.close();
  }
}

async function encodeVideo(frames, file) {
  const ffmpeg = spawn('ffmpeg', [
    '-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    // Convert and tag as BT.709, which players assume for HD; the default conversion would shift the colours.
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', file
  ], { stdio: ['pipe', 'ignore', 'pipe'] });
  let log = '';
  ffmpeg.stderr.on('data', chunk => { log += chunk; });
  const finished = new Promise((resolve, reject) => {
    ffmpeg.on('error', error => reject(new Error(`video encoding failed: ${error.message}`)));
    ffmpeg.on('close', (code, signal) => (code === 0 ? resolve()
      : reject(new Error(`video encoding failed (ffmpeg ${signal ?? `exit code ${code}`}): ${log.trim()}`))));
  });
  finished.catch(() => {}); // awaited below
  ffmpeg.stdin.on('error', () => {}); // each write reports its own error
  // If ffmpeg quits early the write fails too, but ffmpeg's own message says why.
  const write = png => new Promise((resolve, reject) => {
    ffmpeg.stdin.write(png, error => (error ? finished.then(() => reject(error), reject) : resolve()));
  });

  try {
    for await (const png of frames) await write(png);
    ffmpeg.stdin.end();
    await finished;
  } catch (error) {
    ffmpeg.kill('SIGKILL');
    await finished.catch(() => {});
    throw error;
  }
}

// The film appears at `output` only once it is complete and has passed the probe.
async function render(count, { output = OUTPUT, capture = captureFrames } = {}) {
  for (const tool of ['ffmpeg', 'ffprobe']) runTool(tool, ['-version'], `starting ${tool}`);
  const seconds = count / FPS;
  const work = path.join(path.dirname(output), 'render-tmp');
  const [sound, video, film] = ['score.wav', 'video.mp4', 'film.mp4'].map(name => path.join(work, name));
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  try {
    fs.writeFileSync(sound, encodeWav(renderWav(seconds, SAMPLE_RATE), SAMPLE_RATE));
    await encodeVideo(capture(count), video);
    runTool('ffmpeg', [
      '-v', 'error', '-y', '-i', video, '-i', sound, '-map', '0:v', '-map', '1:a',
      '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', film
    ], 'muxing');
    const summary = probe(film, seconds);
    fs.renameSync(film, output);
    return summary;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

async function main() {
  const count = parseFrames(process.argv.slice(2));
  console.log(`rendering ${count} frames (${count / FPS} s) at ${WIDTH}x${HEIGHT}`);
  console.log(`${OUTPUT}: ${await render(count)}`);
}

if (require.main === module) {
  main().catch(error => {
    console.error(`render failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { parseFrames, captureFrames, render };

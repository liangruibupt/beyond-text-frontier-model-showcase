// Renders the Three.js edition to a 1080p30 MP4 offline, one frame at a time:
//   node tools/render-v2.cjs [--from S] [--to S | --full] [--out FILE.mp4] [--max-wall-seconds S]
// A record of the run is written next to the film as FILE.json. Exit codes: 0 complete, 1 failed,
// 2 incomplete (stopped by the wall-clock cap or by a signal).
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { parseArgs } = require('node:util');
const { chromium } = require('playwright');
const { DURATION } = require('../01-qianli-jiangshan-threejs/timeline.js');
const { WIDTH, HEIGHT, FPS, runTool } = require('./probe.cjs');

const PAGE = pathToFileURL(path.resolve(__dirname, '../01-qianli-jiangshan-threejs/index.html')).href;
const OUTPUT = path.resolve(__dirname, '../out/v2/qianli-jiangshan-threejs.mp4');
const SMOKE_SECONDS = 3;
const MAX_WALL_SECONDS = 180;
const LONGEST_TIMER = 2 ** 31 / 1000 - 1; // seconds; setTimeout fires at once beyond this
const SAMPLE_RATE = 48000;
const EXIT_CODES = { complete: 0, failed: 1, incomplete: 2 };

// Frame n of the film shows exactly this moment, whichever range is rendered.
const frameTime = n => n / FPS;
const recordPath = film => film.replace(/\.mp4$/, '.json');

// The frames whose times lie in [from, to), with both ends moved to the nearest frame.
function frameRange(from, to) {
  if (!(from >= 0 && from < to && to <= DURATION)) {
    throw new Error(`the range must satisfy 0 <= from < to <= ${DURATION}, got ${from} to ${to}`);
  }
  const first = Math.round(from * FPS);
  const count = Math.round(to * FPS) - first;
  if (count < 1) throw new Error(`${from} to ${to} s is shorter than one frame`);
  return { first, count };
}

function parseJob(args) {
  const text = { type: 'string' };
  const { values } = parseArgs({
    args, options: { from: text, to: text, full: { type: 'boolean' }, out: text, 'max-wall-seconds': text }
  });
  const number = (name, fallback) => {
    if (values[name] === undefined) return fallback;
    const value = values[name].trim() === '' ? NaN : Number(values[name]);
    if (!Number.isFinite(value)) throw new Error(`--${name} must be a number of seconds, got "${values[name]}"`);
    return value;
  };
  if (values.full && (values.from ?? values.to) !== undefined) throw new Error('use either --full or --from/--to, not both');
  const from = number('from', 0);
  const to = number('to', values.full ? DURATION : Math.min(from + SMOKE_SECONDS, DURATION));
  const maxWallSeconds = number('max-wall-seconds', MAX_WALL_SECONDS);
  if (!(maxWallSeconds > 0 && maxWallSeconds <= LONGEST_TIMER)) {
    throw new Error(`--max-wall-seconds must be above 0 and at most ${Math.floor(LONGEST_TIMER)}, got ${maxWallSeconds}`);
  }
  const out = path.resolve(values.out ?? OUTPUT);
  if (!out.endsWith('.mp4')) throw new Error(`--out must name an .mp4 file, got "${values.out}"`);
  return { ...frameRange(from, to), out, maxWallSeconds };
}

// Starts the clock. At the cap, or on stop(), `signal` aborts and everything inside race() rejects.
function createDeadline(seconds, { now = () => performance.now(), setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  const startedAt = now();
  const controller = new AbortController();
  const { signal } = controller;
  const stop = reason => controller.abort(new Error(reason));
  const stopped = new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
  stopped.catch(() => {}); // it may reject while nothing is waiting
  const timer = setTimer(() => stop(`stopped at the wall-clock cap of ${seconds} s`), seconds * 1000);
  const elapsed = () => (now() - startedAt) / 1000;
  return {
    signal, stop, elapsed,
    remaining: () => Math.max(0, seconds - elapsed()),
    race: work => Promise.race([stopped, work]),
    clear: () => clearTimer(timer)
  };
}

function encodeWav(pcm) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(2, 22); // channels
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 4, 28);
  header.writeUInt16LE(4, 32); // bytes per sample pair
  header.writeUInt16LE(16, 34); // bits
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

// Opens the page in headless Chromium. close() kills the browser at once, even in the middle of a frame.
async function openFilm(deadline) {
  const launching = chromium.launchServer({
    // Software rendering gives the same pixels whatever GPU the machine has.
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    timeout: deadline.remaining() * 1000 + 1000, // so a launch that hangs ends soon after the cap
    handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false
  });
  let server;
  try {
    server = await launching;
  } catch (error) {
    throw new Error(`Chromium could not start. If it is missing, run "npx playwright install chromium".\n${error.message}`);
  }
  const close = () => server.kill();
  try {
    const browser = await deadline.race(chromium.connect(server.wsEndpoint()));
    const page = await deadline.race(browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 }));
    const broken = new Promise((_, reject) => {
      page.on('pageerror', error => reject(new Error(`page error: ${error.message}`)));
      page.on('console', message => { if (message.type() === 'error') reject(new Error(`page error: ${message.text()}`)); });
      page.on('crash', () => reject(new Error('page error: the page crashed')));
    });
    broken.catch(() => {}); // the next race reports it
    const orFail = work => deadline.race(Promise.race([broken, work]));

    await orFail(page.goto(PAGE, { timeout: 0 }));
    // The page publishes its hooks once the first frame has been drawn.
    await orFail(page.waitForFunction(() => window.__qj, null, { timeout: 0 }));

    // The score from `from` to `to` as a WAV file.
    async function sound(from, to) {
      const base64 = await orFail(page.evaluate(async ([from, to, sampleRate]) => {
        const buffer = await QJ.audio.renderOffline(OfflineAudioContext, from, to, { sampleRate });
        const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
        const pcm = new Int16Array(buffer.length * 2);
        const toInt = value => Math.round(Math.min(1, Math.max(-1, value)) * 32767);
        for (let i = 0; i < buffer.length; i++) {
          pcm[2 * i] = toInt(left[i]);
          pcm[2 * i + 1] = toInt(right[i]);
        }
        const reader = new FileReader();
        reader.readAsDataURL(new Blob([pcm]));
        await new Promise((resolve, reject) => Object.assign(reader, { onload: resolve, onerror: () => reject(reader.error) }));
        return reader.result.split(',')[1];
      }, [from, to, SAMPLE_RATE]));
      return encodeWav(Buffer.from(base64, 'base64'));
    }

    // The canvas alone, without the controls, at exactly `time`, as a PNG.
    async function frame(time) {
      const shot = await orFail(page.evaluate(t => {
        const state = __qj.seek(t);
        const canvas = document.getElementById('view');
        const png = canvas.toDataURL('image/png').split(',')[1];
        return { time: state.time, lost: canvas.getContext('webgl2').isContextLost(), width: canvas.width, height: canvas.height, png };
      }, time));
      if (shot.lost) throw new Error(`the WebGL context was lost at ${time} s`);
      if (shot.time !== time) throw new Error(`the page drew ${shot.time} s instead of ${time} s`);
      if (shot.width !== WIDTH || shot.height !== HEIGHT) {
        throw new Error(`the picture is ${shot.width}x${shot.height}, expected ${WIDTH}x${HEIGHT}`);
      }
      return Buffer.from(shot.png, 'base64');
    }

    const { quality } = await orFail(page.evaluate(() => __qj.getState()));
    return { quality, sound, frame, close };
  } catch (error) {
    await close();
    throw error;
  }
}

function encodeFilm({ frames, sound, film }, signal) {
  const ffmpeg = spawn('ffmpeg', [
    '-v', 'error', '-y', '-framerate', String(FPS), '-i', frames, '-i', sound, '-map', '0:v', '-map', '1:a',
    // Convert and tag as BT.709, which players assume for HD; the default conversion would shift the colours.
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', film
  ], { stdio: ['ignore', 'ignore', 'pipe'], signal, killSignal: 'SIGKILL' });
  let log = '';
  ffmpeg.stderr.on('data', chunk => { log += chunk; });
  return new Promise((resolve, reject) => {
    // After an abort, wait for 'close', so that ffmpeg is gone before its files are removed.
    ffmpeg.on('error', error => { if (!ffmpeg.pid) reject(new Error(`encoding failed: ${error.message}`)); });
    ffmpeg.on('close', (code, killedBy) => (code === 0 ? resolve()
      : reject(new Error(`encoding failed (ffmpeg ${killedBy ?? `exit code ${code}`}): ${log.trim()}`))));
  });
}

// Resolves to the record of the run, whether or not it completed. The film appears at `out` only once
// it is complete; until then an earlier one stays.
async function render({ first, count, out, maxWallSeconds }, { deadline = createDeadline(maxWallSeconds), open = openFilm } = {}) {
  const [from, to] = [frameTime(first), frameTime(first + count)];
  const record = {
    status: 'failed', reason: null, output: null, from, to, fps: FPS, width: WIDTH, height: HEIGHT, quality: null,
    framesExpected: count, framesCaptured: 0, captureSeconds: 0, captureFps: null, wallSeconds: 0, maxWallSeconds
  };
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const work = fs.mkdtempSync(path.join(path.dirname(out), 'render-v2-'));
  const [sound, film] = ['score.wav', 'film.mp4'].map(name => path.join(work, name));
  let page;
  try {
    runTool('ffmpeg', ['-version'], 'starting ffmpeg');
    page = await open(deadline);
    record.quality = page.quality;
    fs.writeFileSync(sound, await deadline.race(page.sound(from, to)));

    const captureFrom = deadline.elapsed();
    for (let i = 0; i < count; i++) {
      const png = await deadline.race(page.frame(frameTime(first + i)));
      fs.writeFileSync(path.join(work, `${String(i).padStart(5, '0')}.png`), png);
      record.framesCaptured = i + 1;
      record.captureSeconds = deadline.elapsed() - captureFrom;
      if ((i + 1) % 10 === 0 || i + 1 === count) console.log(`frame ${i + 1}/${count}, ${deadline.elapsed().toFixed(1)} s`);
    }
    await page.close(); // leaves the processor to ffmpeg
    await encodeFilm({ frames: path.join(work, '%05d.png'), sound, film }, deadline.signal);
    fs.renameSync(film, out);
    Object.assign(record, { status: 'complete', output: path.relative(process.cwd(), out) });
  } catch (error) {
    const { aborted, reason } = deadline.signal;
    Object.assign(record, aborted ? { status: 'incomplete', reason: reason.message } : { reason: error.message });
  } finally {
    deadline.clear();
    await page?.close();
    fs.rmSync(work, { recursive: true, force: true });
  }
  if (record.captureSeconds > 0) record.captureFps = record.framesCaptured / record.captureSeconds;
  record.wallSeconds = deadline.elapsed();
  fs.writeFileSync(recordPath(out), `${JSON.stringify(record, null, 2)}\n`);
  return record;
}

async function main() {
  const job = parseJob(process.argv.slice(2));
  const deadline = createDeadline(job.maxWallSeconds);
  for (const name of ['SIGINT', 'SIGTERM']) process.once(name, () => deadline.stop(`stopped by ${name}`));
  console.log(`rendering ${job.count} frames from ${frameTime(job.first)} s at ${WIDTH}x${HEIGHT}, for at most ${job.maxWallSeconds} s`);
  const record = await render(job, { deadline });
  console.log(JSON.stringify(record, null, 2));
  if (record.reason) console.error(`render ${record.status}: ${record.reason}`);
  process.exitCode = EXIT_CODES[record.status];
}

if (require.main === module) {
  main().catch(error => {
    console.error(`render failed: ${error.message}`);
    process.exitCode = EXIT_CODES.failed;
  });
}

module.exports = { OUTPUT, frameTime, frameRange, parseJob, createDeadline, encodeWav, recordPath, render };

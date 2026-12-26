const { spawn, execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { promisify } = require('node:util');
const { createScore } = require('../01-qianli-jiangshan/audio.js');

const root = path.resolve(__dirname, '..');
const fps = 30;

function parseArgs(args) {
  let seconds;
  let smoke = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--smoke' && !smoke) {
      smoke = true;
    } else if (args[i] === '--seconds' && seconds === undefined && i + 1 < args.length) {
      seconds = Number(args[++i]);
      if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 180) {
        throw new Error('--seconds must be a number greater than 0 and at most 180');
      }
    } else {
      throw new Error(`Unknown or duplicate argument: ${args[i]}`);
    }
  }
  seconds ??= smoke ? 3 : 180;
  if (Math.round(seconds * fps) < 1 || Math.abs(seconds * fps - Math.round(seconds * fps)) > 1e-8) {
    throw new Error('--seconds must correspond to a whole number of frames');
  }
  return { seconds, width: smoke ? 640 : 1920, height: smoke ? 360 : 1080, fps };
}

function assertProbe(probe, { seconds, width, height, fps }) {
  const fail = message => { throw new Error(`ffprobe: ${message}`); };
  const video = probe?.streams?.find(stream => stream.codec_type === 'video');
  const audio = probe?.streams?.find(stream => stream.codec_type === 'audio');
  if (!video || !audio) fail('video and audio streams are required');
  if (video.width !== width || video.height !== height) fail('incorrect video dimensions');
  const rate = /^(\d+)\/(\d+)$/.exec(video.avg_frame_rate || '');
  if (!rate || Number(rate[2]) === 0 || Number(rate[1]) / Number(rate[2]) !== fps) {
    fail('incorrect video frame rate');
  }
  for (const [name, value] of [['video', video.duration], ['audio', audio.duration], ['container', probe.format?.duration]]) {
    if (value == null || value === '' || !Number.isFinite(Number(value)) || Math.abs(Number(value) - seconds) > 1 / fps + 1e-6) {
      fail(`incorrect ${name} duration`);
    }
  }
}

async function writeWav(file, seconds) {
  const sampleRate = 48000;
  const samples = createScore().renderSamples(seconds, sampleRate);
  const wav = Buffer.alloc(44 + samples.length * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) {
    wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  }
  await fs.writeFile(file, wav);
}

async function render(options) {
  const { chromium } = require('playwright');
  const out = path.join(root, 'out');
  await fs.mkdir(out, { recursive: true });
  const temporary = await fs.mkdtemp(path.join(out, '.render-'));
  const wav = path.join(temporary, 'score.wav');
  const movie = path.join(temporary, 'film.mp4');
  const output = path.join(out, 'qianli-jiangshan-1080p.mp4');
  let browser;
  let encoder;
  let encoderDone;
  try {
    await writeWav(wav, options.seconds);
    browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader'] });
    const page = await browser.newPage({ viewport: { width: options.width, height: options.height }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('crash', () => errors.push('Chromium page crashed'));
    await page.goto(pathToFileURL(path.join(root, '01-qianli-jiangshan/index.html')).href);
    await page.waitForFunction(() => window.__showcase && document.querySelector('#film canvas'));
    await page.evaluate(async () => {
      window.__showcase.pause();
      document.getElementById('start').hidden = true;
      document.getElementById('hud').hidden = true;
      window.__showcase.seek(0);
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    if (errors.length) throw new Error(`Chromium: ${errors.join('; ')}`);

    encoder = spawn('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'image2pipe', '-framerate', String(options.fps), '-vcodec', 'png', '-i', 'pipe:0',
      '-i', wav, '-c:v', 'libx264', '-threads', '2', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-movflags', '+faststart', movie
    ], { stdio: ['pipe', 'ignore', 'pipe'] });
    let stderr = '';
    encoder.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-16000); });
    encoder.stdin.on('error', () => {});
    encoderDone = new Promise(resolve => {
      encoder.on('error', error => resolve({ error }));
      encoder.on('close', (code, signal) => resolve({ code, signal }));
    });
    const count = Math.round(options.seconds * options.fps);
    for (let frame = 0; frame < count; frame++) {
      await page.evaluate(time => window.__showcase.seek(time), frame / options.fps);
      const image = await page.screenshot({ type: 'png', animations: 'disabled' });
      if (errors.length) throw new Error(`Chromium: ${errors.join('; ')}`);
      try {
        await new Promise((resolve, reject) => encoder.stdin.write(image, error => error ? reject(error) : resolve()));
      } catch (error) {
        const result = await encoderDone;
        throw new Error(`ffmpeg failed: ${result.error?.message || result.signal || result.code || error.message}\n${stderr}`);
      }
    }
    encoder.stdin.end();
    const result = await encoderDone;
    encoder = null;
    if (result.error || result.code !== 0) {
      throw new Error(`ffmpeg failed: ${result.error?.message || result.signal || result.code}\n${stderr}`);
    }
    const { stdout } = await promisify(execFile)('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', movie]);
    assertProbe(JSON.parse(stdout), options);
    await fs.rename(movie, output);
    console.log(`Rendered ${output}`);
  } catch (error) {
    throw new Error(`Render failed: ${error.message}`, { cause: error });
  } finally {
    if (encoder) {
      encoder.kill();
      await encoderDone;
    }
    if (browser) await browser.close();
    await fs.rm(temporary, { recursive: true, force: true });
  }
}

if (require.main === module) {
  Promise.resolve().then(() => render(parseArgs(process.argv.slice(2)))).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { parseArgs, assertProbe };

// Loads audio.js with <script src> on file://, renders the whole score with the real OfflineAudioContext,
// checks its levels, plays it live for a moment, and draws the waveform and spectrogram.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const caseDir = path.resolve(__dirname, '../../../01-qianli-jiangshan-threejs');
const scripts = ['contracts/rng.js', 'timeline.js', 'audio.js'];

async function measure() {
  const { ACTS, DURATION } = QJ.timeline;
  const RATE = 48000;
  const started = performance.now();
  const buffer = await QJ.audio.renderOffline(OfflineAudioContext);
  const renderSeconds = (performance.now() - started) / 1000;
  const channels = [0, 1].map(i => buffer.getChannelData(i));
  const mono = channels[0].map((sample, i) => (sample + channels[1][i]) / 2);
  const dB = value => Number((20 * Math.log10(Math.max(value, 1e-9))).toFixed(1));
  const rms = (from, to) => {
    const part = mono.subarray(from * RATE, to * RATE);
    return dB(Math.sqrt(part.reduce((sum, sample) => sum + sample * sample, 0) / part.length));
  };

  const width = 1200;
  const canvas = Object.assign(document.createElement('canvas'), { width, height: 520 });
  document.body.append(canvas);
  const pen = canvas.getContext('2d');
  pen.fillRect(0, 0, width, 520);
  pen.fillStyle = '#7fd1b9';
  const step = mono.length / width;
  for (let x = 0; x < width; x++) {
    let peak = 0;
    for (let i = Math.floor(x * step); i < (x + 1) * step; i++) peak = Math.max(peak, Math.abs(mono[i]));
    pen.fillRect(x, 100 - peak * 100, 1, peak * 200 + 1);
  }
  // Goertzel level of each quarter tone from 60 Hz up, in one 4096-sample window per column.
  for (let x = 0; x < width; x++) {
    const offset = Math.min(mono.length - 4096, Math.floor(x * step));
    for (let y = 0; y < 150; y++) {
      const k = 2 * Math.cos(2 * Math.PI * 60 * 2 ** (y / 24) / RATE);
      let a = 0, b = 0;
      for (let i = 0; i < 4096; i++) {
        const next = mono[offset + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / 4096)) + k * a - b;
        b = a; a = next;
      }
      const level = 10 * Math.log10((a * a + b * b - k * a * b) / 2048 ** 2 + 1e-12);
      const heat = Math.min(1, Math.max(0, (level + 75) / 60));
      pen.fillStyle = `hsl(${240 - 200 * heat} 80% ${heat * 65}%)`;
      pen.fillRect(x, 516 - 2 * y, 1, 2);
    }
  }
  pen.fillStyle = 'white';
  for (const { start, end } of ACTS) {
    pen.fillRect(start / DURATION * width, 0, 1, 520);
    pen.fillText(`${start}-${end} s: ${rms(start, end)} dB RMS`, start / DURATION * width + 6, 12);
  }

  const context = new AudioContext();
  const player = QJ.audio.createPlayer(context);
  player.seek(100);
  await player.play();
  await new Promise(resolve => setTimeout(resolve, 1500));
  const live = player.getState();
  player.pause();
  await new Promise(resolve => setTimeout(resolve, 300));
  const paused = player.getState();
  await context.close();

  return {
    renderSeconds: Number(renderSeconds.toFixed(1)),
    length: buffer.length / RATE,
    finite: channels.every(samples => samples.every(Number.isFinite)),
    peak: Math.max(...channels.map(samples => samples.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0))),
    actRms: ACTS.map(({ start, end }) => rms(start, end)),
    actTwoThirds: [rms(55, 82), rms(82, 108), rms(108, 135)],
    actThreeThirds: [rms(135, 150), rms(150, 165), rms(165, 180)],
    lastSecondRms: rms(179, 180),
    live, paused
  };
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-audio-'));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const html = path.join(dir, 'index.html');
    fs.writeFileSync(html, '<!doctype html><meta charset="utf-8"><body style="margin:0">'
      + scripts.map(file => `<script src="${pathToFileURL(path.join(caseDir, file))}"></script>`).join(''));
    const page = await browser.newPage({ viewport: { width: 1200, height: 520 } });
    const problems = [];
    page.on('console', message => { if (['error', 'warning'].includes(message.type())) problems.push(message.text()); });
    page.on('pageerror', error => problems.push(String(error)));
    await page.goto(String(pathToFileURL(html)));
    const result = await page.evaluate(measure);
    console.log(JSON.stringify(result, null, 2));
    await page.screenshot({ path: path.join(__dirname, 'score.png') });

    const [rushan, shenyou, guiyin] = result.actRms;
    assert.deepEqual(problems, []);
    assert.equal(result.length, 180);
    assert.ok(result.finite);
    assert.ok(result.peak > 0.3 && result.peak < 0.9, 'peak level');
    assert.ok(shenyou > rushan + 2 && rushan > guiyin + 2, 'act levels');
    assert.ok(result.actTwoThirds[2] > result.actTwoThirds[0] + 2, '神游 swells');
    assert.ok(result.actThreeThirds[0] > result.actThreeThirds[1] && result.actThreeThirds[1] > result.actThreeThirds[2], '归隐 fades');
    assert.ok(result.lastSecondRms < -70, 'silent tail');
    assert.ok(result.live.playing && result.live.time > 100.5 && result.live.time < 103 && result.live.voices > 0, 'live playback');
    assert.ok(!result.paused.playing && result.paused.voices === 0 && result.paused.time >= result.live.time, 'pause');
    console.log('audio capture passed');
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true });
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

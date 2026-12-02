// Record each model's index.html as a 10 s, 30 fps MP4 with deterministic virtual time.
//
// Usage:  node render.mjs max                  # every runs/max/<slug>/index.html
//         node render.mjs 32k opus-5.5         # only these slugs of round 32k
//
// The page's clock is replaced before any of its scripts run: performance.now, Date.now,
// requestAnimationFrame, setTimeout and setInterval all follow a virtual clock that only moves
// when we step it. CSS / Web Animations and SVG SMIL animations are seeked to the same time.
// So frame i is exactly t = i/30 s however slow the machine is (software WebGL included).
// Outputs per model: <slug>.mp4, sheet.png (6 stills), preview.gif, render.json (errors, timing).
import { chromium } from 'playwright';
import ffmpegPath from 'ffmpeg-static';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const W = 1280, H = 720, FPS = 30, SECONDS = 10, FRAMES = FPS * SECONDS;
const BASE_MS = 1000; // start the virtual clock above 0 so `if (!t0) t0 = ts` style code works

const CLOCK = `(() => {
  const BASE = ${BASE_MS};
  let now = BASE;
  const epoch = Date.now();
  const raf = new Map(); let rafId = 0;
  const timers = new Map(); let timerId = 0;
  performance.now = () => now;
  Date.now = () => epoch + now;
  window.requestAnimationFrame = (cb) => { raf.set(++rafId, cb); return rafId; };
  window.cancelAnimationFrame = (id) => { raf.delete(id); };
  const add = (cb, ms, args, every) => { const id = ++timerId;
    timers.set(id, { at: now + Math.max(0, +ms || 0), cb, args, every: every ? Math.max(1, +ms || 0) : 0 }); return id; };
  window.setTimeout = (cb, ms, ...a) => add(cb, ms, a, false);
  window.setInterval = (cb, ms, ...a) => add(cb, ms, a, true);
  window.clearTimeout = window.clearInterval = (id) => { timers.delete(id); };
  const seen = new WeakMap();
  window.__advance = (to) => {
    for (let guard = 0; guard < 10000; guard++) {
      let id = -1, next = null;
      for (const [k, t] of timers) if (t.at <= to && (!next || t.at < next.at)) { id = k; next = t; }
      if (!next) break;
      now = Math.max(now, next.at);
      if (next.every) next.at += next.every; else timers.delete(id);
      try { typeof next.cb === 'function' ? next.cb(...next.args) : (0, eval)(next.cb); } catch (e) { console.error(e); }
    }
    now = to;
    const cbs = [...raf.values()]; raf.clear();
    for (const cb of cbs) { try { cb(now); } catch (e) { console.error(e); } }
    if (document.getAnimations) for (const a of document.getAnimations()) {
      if (!seen.has(a)) seen.set(a, now);
      try { a.pause(); a.currentTime = Math.max(0, now - Math.max(BASE, seen.get(a))); } catch {}
    }
    for (const s of document.querySelectorAll('svg')) {
      try { s.pauseAnimations(); s.setCurrentTime((now - BASE) / 1000); } catch {}
    }
  };
})();`;

function ffmpeg(args, input) {
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: [input ? 'pipe' : 'ignore', 'inherit', 'inherit'] });
    p.on('error', reject);
    p.on('close', (c) => (c === 0 ? resolve() : reject(new Error(`ffmpeg exit ${c}`))));
    if (input) input(p.stdin);
  });
}

async function render(browser, runDir, slug) {
  const dir = path.join(runDir, slug);
  const html = path.join(dir, 'index.html');
  if (!fs.existsSync(html)) { console.log(`${slug}: no index.html, skipped`); return; }
  const mp4 = path.join(dir, `${slug}.mp4`);
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', (r) => errors.push(`request failed: ${r.url()}`));
  await page.addInitScript(CLOCK);
  await page.goto(pathToFileURL(html).href, { waitUntil: 'load' });

  const t0 = Date.now();
  let feed;
  const done = ffmpeg(['-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium', '-movflags', '+faststart', mp4],
  (stdin) => { feed = stdin; });
  for (let i = 0; i < FRAMES; i++) {
    await page.evaluate((t) => window.__advance(t), BASE_MS + (i * 1000) / FPS);
    const png = await page.screenshot({ type: 'png' });
    if (!feed.write(png)) await new Promise((r) => feed.once('drain', r));
  }
  feed.end();
  await done;
  await page.close();

  // six stills in one strip for the README, and a small looping GIF preview
  await ffmpeg(['-i', mp4, '-vf', "select='eq(n,0)+eq(n,60)+eq(n,120)+eq(n,180)+eq(n,240)+eq(n,297)',scale=640:-2,tile=3x2:padding=6:color=white",
    '-frames:v', '1', '-fps_mode', 'vfr', path.join(dir, 'sheet.png')]);
  await ffmpeg(['-i', mp4, '-vf', 'fps=10,scale=400:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
    path.join(dir, 'preview.gif')]);

  const info = { frames: FRAMES, fps: FPS, size: `${W}x${H}`, renderSec: Math.round((Date.now() - t0) / 1000), errors: [...new Set(errors)].slice(0, 50) };
  fs.writeFileSync(path.join(dir, 'render.json'), JSON.stringify(info, null, 2) + '\n');
  console.log(`${slug}: ${info.renderSec}s, ${info.errors.length} distinct errors`);
}

const [round, ...only] = process.argv.slice(2);
if (!round) { console.error('usage: node render.mjs <round> [slug ...]'); process.exit(2); }
const runDir = path.join(HERE, 'runs', round);
const all = fs.readdirSync(runDir).filter((s) => fs.existsSync(path.join(runDir, s, 'index.html')));
const slugs = only.length ? only : all;
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
try {
  for (const s of slugs) await render(browser, runDir, s);
} finally {
  await browser.close();
}

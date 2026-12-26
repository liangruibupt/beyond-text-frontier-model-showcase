#!/usr/bin/env node
/**
 * Deterministic offline 1080p MP4 render pipeline for 《千里江山》 (01-qianli-jiangshan).
 *
 * Usage (from gemini-4-neon/):
 *   npm run render                         # full 180s 1920x1080 @ 30fps MP4
 *   npm run render -- --seconds 3          # 3s 1920x1080 @ 30fps MP4
 *   npm run render -- --smoke              # fast 3s smoke render (same 1080p pipeline)
 *   npm run render -- --seconds 5 --fps 30 --out out/custom.mp4
 *
 * Environment overrides:
 *   FFMPEG_PATH    Path to ffmpeg executable (default: "ffmpeg")
 *   FFPROBE_PATH   Path to ffprobe executable (default: "ffprobe")
 *   CHROMIUM_PATH  Optional path to Chromium executable
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const GROUP_DIR = path.resolve(__dirname, '..');
const CASE_DIR = path.join(GROUP_DIR, '01-qianli-jiangshan');
const INDEX_PATH = path.join(CASE_DIR, 'index.html');
const DEFAULT_OUT_DIR = path.join(GROUP_DIR, 'out');
const DEFAULT_OUT_PATH = path.join(DEFAULT_OUT_DIR, 'qianli-jiangshan-1080p.mp4');

const rngMod = require(path.join(CASE_DIR, 'contracts', 'rng.js'));
const timeline = require(path.join(CASE_DIR, 'contracts', 'timeline.js'));
const scoreEngine = require(path.join(CASE_DIR, 'score.js'));
const synth = require(path.join(CASE_DIR, 'synth.js'));

const WIDTH = 1920;
const HEIGHT = 1080;
const DEFAULT_SECONDS = timeline.DURATION; // 180
const SMOKE_SECONDS = 3;
const DEFAULT_FPS = 30;
const DEFAULT_SAMPLE_RATE = synth.DEFAULT_SAMPLE_RATE; // 48000

const USAGE = [
  'Usage: node tools/render.cjs [options]',
  '',
  'Options:',
  `  --seconds <N>   Duration to render in seconds (0 < N <= ${DEFAULT_SECONDS}, default: ${DEFAULT_SECONDS})`,
  `  --smoke         Fast smoke render (${SMOKE_SECONDS}s at ${WIDTH}x${HEIGHT})`,
  `  --fps <N>       Frames per second (default: ${DEFAULT_FPS})`,
  `  --out <path>    Output MP4 path (default: out/qianli-jiangshan-1080p.mp4)`,
  '  -h, --help      Show this help message'
].join('\n');

/**
 * Parse CLI arguments into a normalized render configuration.
 */
function parseArgs(argv, options) {
  const opts = options || {};
  const cwd = opts.cwd || process.cwd();
  const env = opts.env || process.env;
  const args = Array.isArray(argv) ? argv : [];

  let seconds = null;
  let smoke = false;
  let fps = DEFAULT_FPS;
  let outPath = opts.defaultOut || DEFAULT_OUT_PATH;
  let help = false;

  for (let i = 0; i < args.length; i += 1) {
    const raw = args[i];
    if (raw === '--') {
      continue;
    }

    let flag = raw;
    let inlineVal;
    const eqIdx = raw.indexOf('=');
    if (eqIdx !== -1 && raw.startsWith('--')) {
      flag = raw.slice(0, eqIdx);
      inlineVal = raw.slice(eqIdx + 1);
    }

    function takeValue(name) {
      if (inlineVal !== undefined) {
        return inlineVal;
      }
      if (i + 1 >= args.length) {
        throw new Error(`Missing value for ${name}`);
      }
      i += 1;
      return args[i];
    }

    if (flag === '--help' || flag === '-h') {
      help = true;
    } else if (flag === '--smoke') {
      if (inlineVal !== undefined) {
        throw new Error('--smoke does not accept a value');
      }
      smoke = true;
    } else if (flag === '--seconds') {
      const valStr = takeValue('--seconds');
      const num = Number(valStr);
      if (!valStr.trim() || !Number.isFinite(num) || num <= 0 || num > DEFAULT_SECONDS) {
        throw new Error(`Invalid --seconds value "${valStr}": expected a number in (0, ${DEFAULT_SECONDS}]`);
      }
      seconds = num;
    } else if (flag === '--fps') {
      const valStr = takeValue('--fps');
      const num = Number(valStr);
      if (!valStr.trim() || !Number.isFinite(num) || num <= 0 || num > 120) {
        throw new Error(`Invalid --fps value "${valStr}": expected a number in (0, 120]`);
      }
      fps = num;
    } else if (flag === '--out') {
      const valStr = takeValue('--out');
      if (!valStr || !valStr.trim()) {
        throw new Error('Invalid --out value: path must be non-empty');
      }
      outPath = path.resolve(cwd, valStr);
    } else {
      throw new Error(`Unknown argument: ${raw}`);
    }
  }

  const resolvedSeconds = seconds !== null ? seconds : (smoke ? SMOKE_SECONDS : DEFAULT_SECONDS);
  const totalFrames = Math.round(resolvedSeconds * fps);
  if (totalFrames < 1) {
    throw new Error(`Render configuration produces 0 frames (seconds=${resolvedSeconds}, fps=${fps})`);
  }

  return {
    help,
    smoke,
    seconds: resolvedSeconds,
    fps,
    totalFrames,
    exactDuration: totalFrames / fps,
    width: WIDTH,
    height: HEIGHT,
    sampleRate: DEFAULT_SAMPLE_RATE,
    outPath,
    ffmpegPath: env.FFMPEG_PATH || 'ffmpeg',
    ffprobePath: env.FFPROBE_PATH || 'ffprobe',
    chromiumPath: env.CHROMIUM_PATH || env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || null
  };
}

/**
 * Parse an ffprobe frame-rate string such as "30/1" or "30000/1001" into a finite number.
 */
function parseFrameRate(rateStr) {
  if (typeof rateStr === 'number') {
    return Number.isFinite(rateStr) && rateStr > 0 ? rateStr : NaN;
  }
  if (typeof rateStr !== 'string') {
    return NaN;
  }
  const trimmed = rateStr.trim();
  if (!trimmed) {
    return NaN;
  }
  if (trimmed.includes('/')) {
    const parts = trimmed.split('/');
    if (parts.length !== 2) return NaN;
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0 || num <= 0) {
      return NaN;
    }
    return num / den;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) && num > 0 ? num : NaN;
}

/**
 * Validate parsed ffprobe JSON output against expected render invariants.
 */
function validateProbeData(probeData, expected) {
  const exp = Object.assign({
    width: WIDTH,
    height: HEIGHT,
    fps: DEFAULT_FPS,
    duration: DEFAULT_SECONDS,
    durationTolerance: 0.25,
    fpsTolerance: 0.1
  }, expected || {});

  const errors = [];

  if (!probeData || typeof probeData !== 'object') {
    return { ok: false, errors: ['ffprobe output must be a JSON object'], summary: null };
  }

  const streams = Array.isArray(probeData.streams) ? probeData.streams : null;
  if (!streams) {
    return { ok: false, errors: ['ffprobe output is missing streams array'], summary: null };
  }

  const videoStreams = streams.filter((s) => s && s.codec_type === 'video');
  const audioStreams = streams.filter((s) => s && s.codec_type === 'audio');

  if (videoStreams.length !== 1) {
    errors.push(`Expected exactly 1 video stream, found ${videoStreams.length}`);
  }
  if (audioStreams.length !== 1) {
    errors.push(`Expected exactly 1 audio stream, found ${audioStreams.length}`);
  }

  const video = videoStreams[0] || null;
  const audio = audioStreams[0] || null;

  let actualWidth = null;
  let actualHeight = null;
  let actualFps = NaN;
  let actualPixFmt = null;
  let videoCodec = null;
  let audioCodec = null;

  if (video) {
    actualWidth = Number(video.width);
    actualHeight = Number(video.height);
    actualPixFmt = video.pix_fmt || null;
    videoCodec = video.codec_name || null;

    if (actualWidth !== exp.width || actualHeight !== exp.height) {
      errors.push(`Expected video dimensions ${exp.width}x${exp.height}, got ${actualWidth}x${actualHeight}`);
    }

    if (actualPixFmt && actualPixFmt !== 'yuv420p') {
      errors.push(`Expected video pixel format yuv420p, got ${actualPixFmt}`);
    }

    const avgFps = parseFrameRate(video.avg_frame_rate);
    const rFps = parseFrameRate(video.r_frame_rate);
    actualFps = Number.isFinite(avgFps) ? avgFps : rFps;
    if (!Number.isFinite(actualFps)) {
      errors.push(`Could not parse video frame rate (avg_frame_rate="${video.avg_frame_rate}", r_frame_rate="${video.r_frame_rate}")`);
    } else if (Math.abs(actualFps - exp.fps) > exp.fpsTolerance) {
      errors.push(`Expected video fps ${exp.fps} (±${exp.fpsTolerance}), got ${actualFps.toFixed(3)}`);
    }
  }

  if (audio) {
    audioCodec = audio.codec_name || null;
  }

  const formatDuration = probeData.format && probeData.format.duration !== undefined
    ? Number(probeData.format.duration)
    : NaN;
  const videoDuration = video && video.duration !== undefined ? Number(video.duration) : NaN;
  const actualDuration = Number.isFinite(formatDuration) ? formatDuration : videoDuration;

  if (!Number.isFinite(actualDuration) || actualDuration <= 0) {
    errors.push(`Could not parse valid duration from ffprobe output (format.duration="${probeData.format && probeData.format.duration}")`);
  } else if (Math.abs(actualDuration - exp.duration) > exp.durationTolerance) {
    errors.push(`Expected duration ${exp.duration.toFixed(3)}s (±${exp.durationTolerance}s), got ${actualDuration.toFixed(3)}s`);
  }

  return {
    ok: errors.length === 0,
    errors,
    summary: {
      width: actualWidth,
      height: actualHeight,
      fps: Number.isFinite(actualFps) ? Number(actualFps.toFixed(3)) : null,
      duration: Number.isFinite(actualDuration) ? Number(actualDuration.toFixed(3)) : null,
      videoStreams: videoStreams.length,
      audioStreams: audioStreams.length,
      videoCodec,
      audioCodec,
      pixFmt: actualPixFmt
    }
  };
}

/**
 * Verify that an external CLI binary (ffmpeg or ffprobe) is executable.
 */
function checkBinary(binaryPath, name) {
  const res = spawnSync(binaryPath, ['-version'], {
    encoding: 'utf8',
    timeout: 10000
  });
  if (res.error) {
    throw new Error(`Missing or unusable ${name} binary ("${binaryPath}"): ${res.error.message}`);
  }
  if (res.status !== 0) {
    const detail = (res.stderr || res.stdout || '').trim();
    throw new Error(`${name} ("${binaryPath}") exited with code ${res.status}${detail ? ': ' + detail : ''}`);
  }
}

/**
 * Run ffprobe on a media file and return parsed JSON.
 */
function runFfprobe(filePath, ffprobePath) {
  const bin = ffprobePath || 'ffprobe';
  const res = spawnSync(
    bin,
    ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', filePath],
    { encoding: 'utf8', timeout: 30000 }
  );
  if (res.error) {
    throw new Error(`Failed to execute ffprobe ("${bin}"): ${res.error.message}`);
  }
  if (res.status !== 0) {
    const detail = (res.stderr || '').trim();
    throw new Error(`ffprobe failed with exit code ${res.status}${detail ? ': ' + detail : ''}`);
  }
  try {
    return JSON.parse(res.stdout);
  } catch (err) {
    throw new Error(`Failed to parse ffprobe JSON output: ${err.message}`);
  }
}

function writeChunk(stream, chunk) {
  return new Promise((resolve, reject) => {
    if (stream.destroyed || stream.writableEnded) {
      reject(new Error('ffmpeg stdin stream closed unexpectedly while piping frames'));
      return;
    }
    let settled = false;
    const finish = (err) => {
      if (settled) return;
      settled = true;
      stream.removeListener('drain', onDrain);
      stream.removeListener('error', onError);
      if (err) reject(err);
      else resolve();
    };
    const onError = (err) => finish(err);
    const onDrain = () => finish(null);

    stream.once('error', onError);
    const ok = stream.write(chunk, (err) => {
      if (err) finish(err);
    });
    if (ok) {
      finish(null);
    } else {
      stream.once('drain', onDrain);
    }
  });
}

function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (_err) {
    // Best-effort cleanup
  }
}

function safeRmDir(dirPath) {
  if (!dirPath) return;
  try {
    fs.rmSync(dirPath, { recursive: true, force: true });
  } catch (_err) {
    // Best-effort cleanup
  }
}

function moveFileAtomic(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  try {
    fs.renameSync(src, dest);
  } catch (err) {
    if (err && err.code === 'EXDEV') {
      fs.copyFileSync(src, dest);
      safeUnlink(src);
    } else {
      throw err;
    }
  }
}

/**
 * Resolve Playwright's chromium module and verify the Chromium executable exists.
 */
function resolveChromium(chromiumPathOverride) {
  let playwright;
  try {
    playwright = require('playwright');
  } catch (err) {
    throw new Error(`Missing Playwright dependency: ${err.message}. Run "npm ci" in gemini-4-neon/.`);
  }

  const chromium = playwright.chromium;
  if (!chromium) {
    throw new Error('Playwright chromium launcher is unavailable.');
  }

  const execPath = chromiumPathOverride || chromium.executablePath();
  if (!execPath || !fs.existsSync(execPath)) {
    throw new Error(
      `Missing Chromium executable ("${execPath || 'unknown'}"). Install with "npx playwright install chromium" or set CHROMIUM_PATH.`
    );
  }

  return { chromium, execPath };
}

/**
 * Execute the full deterministic offline 1080p MP4 render pipeline.
 */
async function runRender(config) {
  if (!fs.existsSync(INDEX_PATH)) {
    throw new Error(`Showcase entry file not found: ${INDEX_PATH}`);
  }

  // 1. Validate external dependencies up front
  checkBinary(config.ffmpegPath, 'ffmpeg');
  checkBinary(config.ffprobePath, 'ffprobe');
  const { chromium, execPath } = resolveChromium(config.chromiumPath);

  fs.mkdirSync(DEFAULT_OUT_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(config.outPath), { recursive: true });

  const tmpDir = fs.mkdtempSync(path.join(DEFAULT_OUT_DIR, '.render-tmp-'));
  const wavPath = path.join(tmpDir, 'score.wav');
  const tmpMp4Path = path.join(tmpDir, 'render.mp4');

  let browser = null;
  let ffmpegProc = null;
  let completed = false;

  try {
    // 2. Synthesize deterministic offline WAV from T4 shared score/synth modules
    console.log(
      `[render] Synthesizing deterministic audio (${config.exactDuration.toFixed(3)}s @ ${config.sampleRate}Hz)...`
    );
    const schedule = scoreEngine.buildSchedule(rngMod.DEFAULT_SEED, timeline.DURATION);
    const wavBuffer = synth.renderWav(schedule, config.sampleRate, 0, config.exactDuration);
    fs.writeFileSync(wavPath, wavBuffer);

    // 3. Launch Playwright Chromium and open file:// showcase
    console.log(`[render] Launching Chromium (${config.width}x${config.height})...`);
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath: execPath,
        args: [
          '--use-gl=angle',
          '--use-angle=swiftshader',
          '--enable-unsafe-swiftshader',
          '--ignore-gpu-blocklist'
        ]
      });
    } catch (err) {
      throw new Error(`Failed to launch Chromium: ${err.message}`);
    }

    const context = await browser.newContext({
      viewport: { width: config.width, height: config.height },
      deviceScaleFactor: 1
    });
    const page = await context.newPage();

    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    const indexUrl = pathToFileURL(INDEX_PATH).href;
    await page.goto(indexUrl, { waitUntil: 'load' });

    // Wait for first-frame readiness or explicit WebGL error
    await page.waitForFunction(
      () => Boolean(window.__showcase && (window.__showcase.getState().ready || window.__showcase.getState().error)),
      { timeout: 20000 }
    );

    const initState = await page.evaluate(() => window.__showcase.getState());
    if (!initState.ready || !initState.webglAvailable) {
      throw new Error(`Showcase failed to initialize WebGL: ${initState.error || 'ready=false'}`);
    }

    // Lock canvas backing resolution to exact 1920x1080 and pause any live clock
    await page.evaluate(({ w, h }) => {
      window.__showcase.pause();
      window.__showcase.resize(w, h);
      window.__showcase.renderFrame(0, { hideHud: true });
    }, { w: config.width, h: config.height });

    // 4. Spawn ffmpeg to encode piped PNG frames + mux offline WAV (H.264 yuv420p + AAC)
    const ffmpegArgs = [
      '-y',
      '-loglevel', 'error',
      '-f', 'image2pipe',
      '-vcodec', 'png',
      '-framerate', String(config.fps),
      '-i', 'pipe:0',
      '-i', wavPath,
      '-map', '0:v:0',
      '-map', '1:a:0',
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-preset', 'medium',
      '-crf', '18',
      '-r', String(config.fps),
      '-c:a', 'aac',
      '-b:a', '192k',
      '-ar', String(config.sampleRate),
      '-ac', '2',
      '-movflags', '+faststart',
      '-shortest',
      tmpMp4Path
    ];

    ffmpegProc = spawn(config.ffmpegPath, ffmpegArgs, {
      stdio: ['pipe', 'ignore', 'pipe']
    });

    ffmpegProc.stdin.on('error', () => {
      // Handled via writeChunk and ffmpeg close/error handlers
    });

    let ffmpegStderr = '';
    ffmpegProc.stderr.on('data', (chunk) => {
      ffmpegStderr += chunk.toString('utf8');
    });

    let ffmpegEarlyExit = null;
    const ffmpegDone = new Promise((resolve, reject) => {
      ffmpegProc.on('error', (err) => {
        ffmpegEarlyExit = err;
        reject(new Error(`ffmpeg process error: ${err.message}`));
      });
      ffmpegProc.on('close', (code, signal) => {
        if (code !== 0) {
          const detail = ffmpegStderr.trim();
          const msg = `ffmpeg encode/mux failed (exit=${code}${signal ? ', signal=' + signal : ''})${detail ? ': ' + detail : ''}`;
          ffmpegEarlyExit = new Error(msg);
          reject(ffmpegEarlyExit);
        } else {
          resolve();
        }
      });
    });
    // Prevent unhandled rejection if the frame loop aborts before awaiting ffmpegDone
    ffmpegDone.catch(() => {});

    // 5. Step virtual clock deterministically at exact t = i / fps
    console.log(
      `[render] Rendering ${config.totalFrames} frames (${config.exactDuration.toFixed(3)}s @ ${config.fps}fps)...`
    );

    const logInterval = Math.max(1, Math.min(config.fps, Math.floor(config.totalFrames / 5)));

    for (let i = 0; i < config.totalFrames; i += 1) {
      if (ffmpegEarlyExit) {
        throw ffmpegEarlyExit;
      }

      const t = i / config.fps;
      let frameState;
      try {
        frameState = await page.evaluate((sec) => {
          return window.__showcase.renderFrame(sec, { hideHud: true });
        }, t);
      } catch (err) {
        throw new Error(`Frame render error at frame ${i} (t=${t.toFixed(4)}s): ${err.message}`);
      }

      if (!frameState || !frameState.ready || frameState.error) {
        throw new Error(
          `Frame ${i} (t=${t.toFixed(4)}s) reported invalid state: ${frameState ? frameState.error || 'ready=false' : 'null'}`
        );
      }

      if (pageErrors.length > 0) {
        throw new Error(`Uncaught page error while rendering frame ${i}: ${pageErrors.join('; ')}`);
      }
      if (consoleErrors.length > 0) {
        throw new Error(`Console error while rendering frame ${i}: ${consoleErrors.join('; ')}`);
      }

      const pngBuffer = await page.screenshot({
        type: 'png',
        animations: 'disabled'
      });

      await writeChunk(ffmpegProc.stdin, pngBuffer);

      if ((i + 1) % logInterval === 0 || i + 1 === config.totalFrames) {
        const pct = (((i + 1) / config.totalFrames) * 100).toFixed(1);
        console.log(`[render] Frame ${i + 1}/${config.totalFrames} (${pct}%, t=${t.toFixed(2)}s)`);
      }
    }

    ffmpegProc.stdin.end();
    await ffmpegDone;

    await browser.close();
    browser = null;

    // 6. Self-check encoded MP4 with ffprobe before committing to final output path
    console.log('[render] Running ffprobe self-check...');
    const probeData = runFfprobe(tmpMp4Path, config.ffprobePath);
    const check = validateProbeData(probeData, {
      width: config.width,
      height: config.height,
      fps: config.fps,
      duration: config.exactDuration
    });

    if (!check.ok) {
      throw new Error(`ffprobe self-check failed: ${check.errors.join('; ')}`);
    }

    moveFileAtomic(tmpMp4Path, config.outPath);
    completed = true;

    console.log(
      `[render] PASS: ${config.outPath} (${check.summary.width}x${check.summary.height}, ${check.summary.fps}fps, ${check.summary.duration}s, video=${check.summary.videoCodec}/${check.summary.pixFmt}, audio=${check.summary.audioCodec})`
    );

    return {
      outPath: config.outPath,
      summary: check.summary,
      probe: probeData
    };
  } catch (err) {
    if (ffmpegProc && !ffmpegProc.killed) {
      try {
        ffmpegProc.stdin.destroy();
        ffmpegProc.kill('SIGKILL');
      } catch (_killErr) {
        // ignore
      }
    }
    if (!completed) {
      safeUnlink(tmpMp4Path);
      safeUnlink(config.outPath);
    }
    throw err;
  } finally {
    if (browser) {
      try {
        await browser.close();
      } catch (_closeErr) {
        // ignore
      }
    }
    safeRmDir(tmpDir);
  }
}

async function main(argv) {
  const config = parseArgs(argv || process.argv.slice(2));
  if (config.help) {
    console.log(USAGE);
    return 0;
  }
  await runRender(config);
  return 0;
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(`[render] ERROR: ${err && err.message ? err.message : String(err)}`);
    process.exit(1);
  });
}

module.exports = Object.freeze({
  WIDTH,
  HEIGHT,
  DEFAULT_SECONDS,
  SMOKE_SECONDS,
  DEFAULT_FPS,
  DEFAULT_SAMPLE_RATE,
  DEFAULT_OUT_PATH,
  USAGE,
  parseArgs,
  parseFrameRate,
  validateProbeData,
  checkBinary,
  runFfprobe,
  resolveChromium,
  runRender,
  main
});

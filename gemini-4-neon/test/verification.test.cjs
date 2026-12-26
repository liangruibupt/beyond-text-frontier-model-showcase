'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const GROUP_DIR = path.resolve(__dirname, '..');
const CASE_DIR = path.join(GROUP_DIR, '01-qianli-jiangshan');
const CONTRACTS_DIR = path.join(CASE_DIR, 'contracts');
const VENDOR_BUNDLE = path.join(GROUP_DIR, 'vendor', 'three-bundle.js');

const rngMod = require(path.join(CONTRACTS_DIR, 'rng.js'));
const timeline = require(path.join(CONTRACTS_DIR, 'timeline.js'));
const terrainMod = require(path.join(CASE_DIR, 'terrain.js'));
const sceneMod = require(path.join(CASE_DIR, 'scene.js'));
const cameraMod = require(path.join(CASE_DIR, 'camera.js'));
const scoreEngine = require(path.join(CASE_DIR, 'score.js'));
const hudMod = require(path.join(CASE_DIR, 'hud.js'));
const verifyBrowser = require(path.join(GROUP_DIR, 'tools', 'verify-browser.cjs'));

function loadThree() {
  const code = fs.readFileSync(VENDOR_BUNDLE, 'utf8');
  const sandbox = {
    window: {},
    self: {},
    console,
    setTimeout,
    clearTimeout,
    performance: { now: () => 0 }
  };
  sandbox.globalThis = sandbox.window;
  sandbox.self = sandbox.window;
  const ctx = vm.createContext(sandbox);
  new vm.Script(code, { filename: 'vendor/three-bundle.js' }).runInContext(ctx);
  return sandbox.window.THREE;
}

function buildIntegratedCamera(seed) {
  const terrain = terrainMod.createTerrain(seed);
  const h = terrain.heightAt;
  const lm = terrain.landmarks;
  const heightAt = (x, z) => Math.max(h(x, z), terrain.WATER_LEVEL);
  const landmarks = {
    riverStart: lm.riverStart,
    bridge: lm.bridge,
    pavilion: lm.pavilion,
    peaks: { x: 42, y: Math.max(62, h(42, 72)), z: 72 },
    cloudSea: { x: 48, y: terrain.CLOUD_SEA_Y + 20, z: 18 },
    cliffs: lm.sheerCliff,
    ridges: { x: 76, y: Math.max(72, h(76, -24)), z: -24 },
    spire: lm.spire,
    duskValley: { x: -24, y: Math.max(24, h(-24, -142)), z: -142 },
    cottage: lm.cottage,
    mirrorLake: lm.mirrorLake
  };
  const cam = cameraMod.createCameraTimeline({ heightAt, landmarks });
  return { terrain, heightAt, cam };
}

function vecDist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function dirAngle(a, b) {
  const dot = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z));
  return Math.acos(dot);
}

test('integrated T2 terrain + T3 camera: spline continuity and clearance >= 12 across entire 0-180s', () => {
  const { heightAt, cam } = buildIntegratedCamera(rngMod.DEFAULT_SEED);

  const step = 0.05;
  const count = Math.round(timeline.DURATION / step);
  let prev = null;
  let minClearance = Infinity;

  for (let i = 0; i <= count; i += 1) {
    const t = i === count ? timeline.DURATION : Number((i * step).toFixed(4));
    const pose = cam.cameraPoseAt(t);

    verifyBrowser.assertFiniteCameraPose(pose, `integrated@${t}`);
    assert.equal(pose.act, timeline.actNameAt(t));

    const groundY = heightAt(pose.position.x, pose.position.z);
    const clearance = pose.position.y - groundY;
    assert.ok(
      clearance >= verifyBrowser.MIN_TERRAIN_CLEARANCE,
      `t=${t}: clearance ${clearance.toFixed(3)} < ${verifyBrowser.MIN_TERRAIN_CLEARANCE}`
    );
    if (clearance < minClearance) minClearance = clearance;

    if (prev) {
      const posStep = vecDist(prev.position, pose.position);
      const angStep = dirAngle(prev.direction, pose.direction);
      assert.ok(posStep < 1.5, `position discontinuity at t=${t}: ${posStep.toFixed(3)}`);
      assert.ok(angStep < 0.08, `look-direction discontinuity at t=${t}: ${angStep.toFixed(4)} rad`);
    }
    prev = pose;
  }

  assert.ok(minClearance >= verifyBrowser.MIN_TERRAIN_CLEARANCE);

  // Verify exact boundary continuity and ending settle at 179.9 / 180
  for (const [beforeT, atT] of [[54.99, 55], [134.99, 135]]) {
    const pBefore = cam.cameraPoseAt(beforeT);
    const pAt = cam.cameraPoseAt(atT);
    assert.notEqual(pBefore.act, pAt.act);
    assert.ok(vecDist(pBefore.position, pAt.position) < 0.8, `boundary jump ${beforeT}->${atT}`);
    assert.ok(dirAngle(pBefore.direction, pAt.direction) < 0.02, `boundary angle jump ${beforeT}->${atT}`);
  }

  const p1799 = cam.cameraPoseAt(179.9);
  const p180 = cam.cameraPoseAt(180);
  assert.equal(p1799.act, '归隐');
  assert.equal(p180.act, '归隐');
  assert.ok(p180.speed < 0.05, `expected settled speed at 180s, got ${p180.speed}`);
  assert.ok(Math.abs(p180.roll) < 1e-4, `expected level roll at 180s, got ${p180.roll}`);
  assert.equal(hudMod.epilogueOpacityAt(179.9), 1);
  assert.equal(hudMod.epilogueOpacityAt(180), 1);
});

test('repeated seek reproduces identical integrated camera, scene atmosphere, and epilogue state', () => {
  const THREE = loadThree();
  const { terrain, cam } = buildIntegratedCamera(rngMod.DEFAULT_SEED);
  const built = sceneMod.createScene({ THREE, terrain, timeline });

  function snapshotAt(t) {
    const atm = built.setTime(t);
    const pose = cam.cameraPoseAt(t);
    return {
      act: timeline.actNameAt(t),
      position: [pose.position.x, pose.position.y, pose.position.z],
      target: [pose.target.x, pose.target.y, pose.target.z],
      roll: pose.roll,
      fov: pose.fov,
      clearance: pose.clearance,
      sunIntensity: atm.sunIntensity,
      lanternGlow: atm.lanternGlow,
      sunDir: built.uniforms.uSunDir.value.toArray(),
      epilogueOpacity: hudMod.epilogueOpacityAt(t)
    };
  }

  const targets = [20, 54.99, 55, 90, 134.99, 135, 160, 179.9, 180];
  const firstPass = new Map();
  for (const t of targets) {
    firstPass.set(t, snapshotAt(t));
  }

  // Seek in reverse order and compare strictly
  for (const t of [...targets].reverse()) {
    assert.deepEqual(snapshotAt(t), firstPass.get(t), `repeated seek(${t}) mismatch`);
  }

  built.dispose();
});

test('seeded generation is deterministic across RNG, terrain, camera, and score', () => {
  const seed = 0x514c4a53;
  const run1 = buildIntegratedCamera(seed);
  const run2 = buildIntegratedCamera(seed);
  const diffRun = buildIntegratedCamera(seed + 1);

  assert.deepEqual(run1.terrain.landmarks, run2.terrain.landmarks);
  assert.deepEqual(run1.cam.cameraPoseAt(90).position, run2.cam.cameraPoseAt(90).position);

  const sched1 = scoreEngine.buildSchedule(seed, timeline.DURATION);
  const sched2 = scoreEngine.buildSchedule(seed, timeline.DURATION);
  const schedDiff = scoreEngine.buildSchedule(seed + 1, timeline.DURATION);

  assert.deepEqual(sched1, sched2);
  assert.notDeepEqual(sched1.notes, schedDiff.notes);
  assert.notEqual(run1.terrain.heightAt(42, 72), diffRun.terrain.heightAt(42, 72));
});

test('verify-browser pixel analysis helpers detect blank, uniform, and distinct act frames', () => {
  // All-black RGBA frame (16 pixels)
  const black = new Uint8Array(16 * 4);
  for (let i = 3; i < black.length; i += 4) black[i] = 255;
  const blackStats = verifyBrowser.analyzeFramePixels(black);
  assert.equal(blackStats.isNonBlank, false);
  assert.equal(blackStats.isNonUniform, false);

  // Solid uniform gray frame
  const uniform = new Uint8Array(16 * 4);
  for (let i = 0; i < uniform.length; i += 4) {
    uniform[i] = 128;
    uniform[i + 1] = 128;
    uniform[i + 2] = 128;
    uniform[i + 3] = 255;
  }
  const uniformStats = verifyBrowser.analyzeFramePixels(uniform);
  assert.equal(uniformStats.isNonBlank, true);
  assert.equal(uniformStats.isNonUniform, false);

  // Rich mineral gradient frame
  const richA = new Uint8Array(64 * 4);
  const richB = new Uint8Array(64 * 4);
  for (let p = 0; p < 64; p += 1) {
    richA[p * 4] = (p * 4) % 256;
    richA[p * 4 + 1] = (60 + p * 3) % 256;
    richA[p * 4 + 2] = (180 - p * 2 + 256) % 256;
    richA[p * 4 + 3] = 255;

    richB[p * 4] = (200 - p * 2 + 256) % 256;
    richB[p * 4 + 1] = (40 + p * 2) % 256;
    richB[p * 4 + 2] = (20 + p) % 256;
    richB[p * 4 + 3] = 255;
  }
  const richStats = verifyBrowser.analyzeFramePixels(richA);
  assert.equal(richStats.isNonBlank, true);
  assert.equal(richStats.isNonUniform, true);
  assert.equal(verifyBrowser.computeFrameDiff(richA, richA), 0);
  assert.ok(verifyBrowser.computeFrameDiff(richA, richB) > 20);

  assert.throws(() => verifyBrowser.analyzeFramePixels([]), TypeError);
  assert.throws(() => verifyBrowser.computeFrameDiff(black, richA), TypeError);
});

test('verify-browser CLI parseArgs and package.json setup notes are wired correctly', () => {
  const def = verifyBrowser.parseArgs([]);
  assert.equal(def.help, false);
  assert.equal(def.saveScreenshots, true);
  assert.ok(def.screenshotsDir.endsWith(path.join('gemini-4-neon', 'evidence')));

  const noShots = verifyBrowser.parseArgs(['--no-screenshots', '--screenshots-dir', 'tmp/shots']);
  assert.equal(noShots.saveScreenshots, false);
  assert.ok(noShots.screenshotsDir.endsWith(path.join('tmp', 'shots')));
  assert.throws(() => verifyBrowser.parseArgs(['--unknown']), /Unknown argument/);

  const pkg = JSON.parse(fs.readFileSync(path.join(GROUP_DIR, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['verify:browser'], 'node tools/verify-browser.cjs');
  assert.equal(pkg.scripts['verify:smoke'], 'node tools/verify-smoke.cjs');
  assert.match(pkg.setupNotes.chromium, /npx playwright install --with-deps chromium/);
  assert.match(pkg.setupNotes.ffmpeg, /ffmpeg/i);
});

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

const timeline = require(path.join(CONTRACTS_DIR, 'timeline.js'));
const score = require(path.join(CONTRACTS_DIR, 'score.js'));
const camera = require(path.join(CASE_DIR, 'camera.js'));

/**
 * Deterministic synthetic mountain-and-river terrain stub for testing
 * clearance enforcement and continuity without depending on T2 terrain.
 */
function stubTerrainHeight(x, z) {
  const valley = Math.sin(x * 0.015) * Math.cos(z * 0.015) * 28;
  const ridges = Math.sin(x * 0.04 + z * 0.03) * 14 + Math.cos(z * 0.05 - x * 0.02) * 10;
  // Tall peak near the spire region and sheer cliffs
  const dxSpire = x - 34;
  const dzSpire = z - 18;
  const spirePeak = 115 * Math.exp(-(dxSpire * dxSpire + dzSpire * dzSpire) / 3200);

  const dxCliff = x - 158;
  const dzCliff = z + 36;
  const cliffPeak = 82 * Math.exp(-(dxCliff * dxCliff + dzCliff * dzCliff) / 2800);

  // River / mirror lake basins stay low
  const base = 18 + valley + ridges + spirePeak + cliffPeak;
  return Math.max(0, base);
}

function assertFiniteVector(vec, label) {
  assert.ok(vec && typeof vec === 'object', `${label} must be an object`);
  assert.ok(Number.isFinite(vec.x), `${label}.x must be finite`);
  assert.ok(Number.isFinite(vec.y), `${label}.y must be finite`);
  assert.ok(Number.isFinite(vec.z), `${label}.z must be finite`);
}

function vectorDistance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function angleBetweenDirs(a, b) {
  const dot = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z));
  return Math.acos(dot);
}

test('fine 0.05s sampling across 0-180s: finite poses, continuity, roll bounds, clearance, and end settle', () => {
  const minClearance = 14;
  const clearanceMargin = 5;
  const maxRoll = 0.28;

  const cam = camera.createCameraTimeline({
    heightAt: stubTerrainHeight,
    minClearance,
    clearanceMargin,
    maxRoll
  });

  const step = 0.05;
  const count = Math.round(timeline.DURATION / step);
  let prevPose = null;
  let maxPosStep = 0;
  let maxLookAngleStep = 0;
  let maxAbsRoll = 0;
  let maxSpeedDelta = 0;
  let minClearanceSeen = Infinity;

  for (let i = 0; i <= count; i += 1) {
    const t = i === count ? timeline.DURATION : Number((i * step).toFixed(6));
    const pose = cam.cameraPoseAt(t);

    assert.equal(pose.time, t);
    assert.equal(pose.act, timeline.actNameAt(t));
    assertFiniteVector(pose.position, `position@${t}`);
    assertFiniteVector(pose.target, `target@${t}`);
    assertFiniteVector(pose.direction, `direction@${t}`);
    assert.ok(Number.isFinite(pose.roll), `roll@${t} finite`);
    assert.ok(Number.isFinite(pose.fov) && pose.fov > 20 && pose.fov < 90, `fov@${t} reasonable`);
    assert.ok(Number.isFinite(pose.speed) && pose.speed >= 0, `speed@${t} finite & non-negative`);
    assert.ok(Number.isFinite(pose.clearance), `clearance@${t} finite`);

    // Roll bounded
    const absRoll = Math.abs(pose.roll);
    assert.ok(absRoll <= maxRoll + 1e-9, `roll@${t} (${pose.roll}) exceeds maxRoll (${maxRoll})`);
    if (absRoll > maxAbsRoll) maxAbsRoll = absRoll;

    // Terrain clearance >= configured minimum at every sample
    const groundY = stubTerrainHeight(pose.position.x, pose.position.z);
    const actualClearance = pose.position.y - groundY;
    assert.ok(
      actualClearance >= minClearance,
      `clearance@${t} (${actualClearance.toFixed(3)}) < minClearance (${minClearance})`
    );
    assert.ok(Math.abs(actualClearance - pose.clearance) < 1e-9);
    if (actualClearance < minClearanceSeen) minClearanceSeen = actualClearance;

    // Target is sufficiently separated from position so look direction is well-defined
    assert.ok(vectorDistance(pose.position, pose.target) > 5, `target too close to position@${t}`);

    if (prevPose) {
      const posStep = vectorDistance(prevPose.position, pose.position);
      if (posStep > maxPosStep) maxPosStep = posStep;
      // At 0.05s step, even soaring flight should not jump discontinuously
      assert.ok(posStep < 2.5, `position jump at t=${t}: step=${posStep.toFixed(4)}`);

      const angleStep = angleBetweenDirs(prevPose.direction, pose.direction);
      if (angleStep > maxLookAngleStep) maxLookAngleStep = angleStep;
      assert.ok(angleStep < 0.05, `look-direction jump at t=${t}: rad=${angleStep.toFixed(5)}`);

      const speedDelta = Math.abs(pose.speed - prevPose.speed);
      if (speedDelta > maxSpeedDelta) maxSpeedDelta = speedDelta;
      assert.ok(speedDelta < 1.5, `speed jump at t=${t}: delta=${speedDelta.toFixed(4)}`);
    }

    prevPose = pose;
  }

  // Banking actually engages during turns (not identically zero) while staying bounded
  assert.ok(maxAbsRoll > 0.01 && maxAbsRoll <= maxRoll, `expected gentle banking, got maxAbsRoll=${maxAbsRoll}`);
  assert.ok(minClearanceSeen >= minClearance);
  assert.ok(maxPosStep > 0 && maxPosStep < 2.5);
  assert.ok(maxLookAngleStep < 0.05);

  // End speed near zero (still hold for title/seal epilogue)
  const endPose = cam.cameraPoseAt(180);
  const nearEndPose = cam.cameraPoseAt(178);
  assert.ok(endPose.speed < 0.05, `expected end speed near zero, got ${endPose.speed}`);
  assert.ok(nearEndPose.speed < 0.1, `expected near-end speed near zero, got ${nearEndPose.speed}`);
  assert.ok(Math.abs(endPose.roll) < 1e-4, `expected level horizon at epilogue hold, got roll=${endPose.roll}`);
});

test('speed, position, and look-direction continuity across act boundaries (55s and 135s)', () => {
  const cam = camera.createCameraTimeline({ heightAt: stubTerrainHeight });

  for (const boundary of timeline.ACT_BOUNDARIES) {
    const dt = 0.05;
    const before = cam.cameraPoseAt(boundary - dt);
    const at = cam.cameraPoseAt(boundary);
    const after = cam.cameraPoseAt(boundary + dt);

    // Act label flips cleanly at exact boundary
    assert.notEqual(before.act, at.act);
    assert.equal(at.act, after.act);

    // Position continuity
    assert.ok(vectorDistance(before.position, at.position) < 2.0, `pos jump into ${boundary}s`);
    assert.ok(vectorDistance(at.position, after.position) < 2.0, `pos jump out of ${boundary}s`);

    // Look-direction continuity
    assert.ok(angleBetweenDirs(before.direction, at.direction) < 0.025, `look jump into ${boundary}s`);
    assert.ok(angleBetweenDirs(at.direction, after.direction) < 0.025, `look jump out of ${boundary}s`);

    // Speed continuity
    const dSpeedIn = Math.abs(at.speed - before.speed);
    const dSpeedOut = Math.abs(after.speed - at.speed);
    assert.ok(dSpeedIn < 0.5, `speed jump into ${boundary}s: ${dSpeedIn}`);
    assert.ok(dSpeedOut < 0.5, `speed jump out of ${boundary}s: ${dSpeedOut}`);

    // FOV & roll continuity
    assert.ok(Math.abs(at.fov - before.fov) < 0.2, `fov jump into ${boundary}s`);
    assert.ok(Math.abs(after.fov - at.fov) < 0.2, `fov jump out of ${boundary}s`);
    assert.ok(Math.abs(at.roll - before.roll) < 0.03, `roll jump into ${boundary}s`);
    assert.ok(Math.abs(after.roll - at.roll) < 0.03, `roll jump out of ${boundary}s`);
  }
});

test('cameraPoseAt(t) is a pure deterministic function: identical t gives identical pose', () => {
  const cam = camera.createCameraTimeline({ heightAt: stubTerrainHeight });
  const sampleTimes = [0, 14, 42, 55, 80, 108, 135, 142, 172, 180];

  for (const t of sampleTimes) {
    const a = cam.cameraPoseAt(t);
    // Mutate returned vectors to prove internal spline state is never corrupted
    const snapshot = {
      time: a.time,
      act: a.act,
      actIndex: a.actIndex,
      pos: [a.position.x, a.position.y, a.position.z],
      tgt: [a.target.x, a.target.y, a.target.z],
      dir: [a.direction.x, a.direction.y, a.direction.z],
      roll: a.roll,
      fov: a.fov,
      speed: a.speed,
      clearance: a.clearance
    };
    a.position.set(9999, -9999, 9999);
    a.target.set(-9999, 9999, -9999);

    const b = cam.cameraPoseAt(t);
    assert.equal(b.time, snapshot.time);
    assert.equal(b.act, snapshot.act);
    assert.equal(b.actIndex, snapshot.actIndex);
    assert.deepEqual([b.position.x, b.position.y, b.position.z], snapshot.pos);
    assert.deepEqual([b.target.x, b.target.y, b.target.z], snapshot.tgt);
    assert.deepEqual([b.direction.x, b.direction.y, b.direction.z], snapshot.dir);
    assert.equal(b.roll, snapshot.roll);
    assert.equal(b.fov, snapshot.fov);
    assert.equal(b.speed, snapshot.speed);
    assert.equal(b.clearance, snapshot.clearance);
  }

  // Clamping and invalid input handling matches timeline contract
  assert.deepEqual(cam.cameraPoseAt(-10).position, cam.cameraPoseAt(0).position);
  assert.deepEqual(cam.cameraPoseAt(240).position, cam.cameraPoseAt(180).position);
  assert.throws(() => cam.cameraPoseAt(NaN), TypeError);
  assert.throws(() => cam.cameraPoseAt(Infinity), TypeError);
});

test('validateClearance samples entire 180s and passes even on sharp-ridge stress terrain', () => {
  const sharpRidgeTerrain = (x, z) => {
    // High-frequency tall ridges across the entire domain
    return 60 + 45 * Math.abs(Math.sin(x * 0.045 + z * 0.035)) + 30 * Math.cos(z * 0.06);
  };

  const cam = camera.createCameraTimeline({
    heightAt: sharpRidgeTerrain,
    minClearance: 16,
    clearanceMargin: 6
  });

  const report = cam.validateClearance({ step: 0.05 });
  assert.equal(report.ok, true);
  assert.equal(report.violations.length, 0);
  assert.equal(report.sampleCount, 3601);
  assert.ok(report.minClearanceFound >= 16, `minClearanceFound=${report.minClearanceFound}`);

  // If caller asks validator to check an impossibly high override clearance, it reports violations
  const strictReport = cam.validateClearance({ step: 1, minClearance: 500 });
  assert.equal(strictReport.ok, false);
  assert.ok(strictReport.violations.length > 0);
});

test('landmark injection accepts both array list and object map', () => {
  const customList = [
    { id: 'bridge', x: -160, z: 115 },
    { id: 'spire', x: 40, y: 140, z: 25 }
  ];
  const camFromList = camera.createCameraTimeline({
    heightAt: stubTerrainHeight,
    landmarks: customList,
    minClearance: 12
  });
  assert.equal(camFromList.landmarks.bridge.x, -160);
  assert.equal(camFromList.landmarks.spire.y, 140);
  assert.equal(camFromList.validateClearance({ step: 0.1 }).ok, true);

  const camFromMap = camera.createCameraTimeline({
    heightAt: stubTerrainHeight,
    landmarks: {
      bridge: { x: -160, z: 115 },
      spire: { x: 40, y: 140, z: 25 }
    },
    minClearance: 12
  });
  assert.deepEqual(camFromList.cameraPoseAt(90).position, camFromMap.cameraPoseAt(90).position);
});

test('exported reveal cue times are documented, ordered, and compatible with score contract', () => {
  assert.ok(Array.isArray(camera.REVEALS) && camera.REVEALS.length >= 6);
  assert.equal(camera.reveals, camera.REVEALS);

  const ids = new Set();
  let prevTime = -1;
  for (const cue of camera.REVEALS) {
    const validation = score.validateCueEvent(cue);
    assert.equal(validation.ok, true, `cue ${cue.id} failed score.validateCueEvent: ${validation.errors.join(', ')}`);
    assert.ok(cue.time > prevTime, `cue times must be strictly increasing (${cue.id})`);
    assert.equal(cue.act, timeline.actNameAt(cue.time), `cue ${cue.id} act mismatch at t=${cue.time}`);
    assert.ok(typeof cue.id === 'string' && cue.id.length > 0);
    assert.ok(typeof cue.description === 'string' && cue.description.length > 0);
    ids.add(cue.id);
    prevTime = cue.time;
  }

  // Key story beats mentioned in the choreography spec
  assert.ok(ids.has('peaks_reveal'), 'must include peaks_reveal cue');
  assert.ok(ids.has('spire_reveal'), 'must include spire_reveal cue');
  assert.ok(ids.has('dusk_arrival'), 'must include dusk_arrival cue');
  assert.ok(ids.has('epilogue_hold'), 'must include epilogue_hold cue');
});

test('camera.js loads as a classic browser script attaching window.GeminiNeon.camera', () => {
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
  const context = vm.createContext(sandbox);

  const files = [
    VENDOR_BUNDLE,
    path.join(CONTRACTS_DIR, 'timeline.js'),
    path.join(CASE_DIR, 'camera.js')
  ];
  for (const file of files) {
    const code = fs.readFileSync(file, 'utf8');
    new vm.Script(code, { filename: path.basename(file) }).runInContext(context);
  }

  const camApi = sandbox.window.GeminiNeon && sandbox.window.GeminiNeon.camera;
  assert.ok(camApi && typeof camApi.cameraPoseAt === 'function');
  assert.ok(Array.isArray(camApi.REVEALS) && camApi.REVEALS.length > 0);

  const pose = camApi.cameraPoseAt(55);
  assert.equal(pose.act, '神游');
  assertFiniteVector(pose.position, 'classic-script position');
  assert.ok(camApi.validateClearance({ step: 0.5 }).ok);
});

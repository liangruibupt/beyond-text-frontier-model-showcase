const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const caseDir = path.join(__dirname, '../01-qianli-jiangshan-threejs');
const timeline = require('../01-qianli-jiangshan-threejs/timeline.js');
const { CLEARANCE, PASSES, cameraAt } = require('../01-qianli-jiangshan-threejs/camera.js');
const { createRng } = require('../01-qianli-jiangshan-threejs/contracts/rng.js');
// The first edition's terrain stands in for the one this edition will get.
const { sampleHeight } = require('../01-qianli-jiangshan/terrain.js');

const { DURATION, ACTS, QUALITY, clampTime, actAt, actStart, actProgress } = timeline;
const RATE = 60;
const degrees = radians => radians * 180 / Math.PI;
const plain = value => JSON.parse(JSON.stringify(value));

const terrains = {
  flat: () => 0,
  'first edition': sampleHeight,
  // Hills and vertical steps that rise well above the authored path in every act.
  rugged: (x, z) => 200 + 80 * Math.sin(x / 31) * Math.sin(z / 37) + 8 * Math.sin(x / 3 + z / 4)
    + (Math.sin(z / 40) > 0.6 ? 40 : 0),
  // Walls thinner than the spacing at which camera.js samples the path.
  walls: (x, z) => (Math.abs(z % 50) < 0.4 ? 260 : 0)
};
const sample = heightFn => Array.from({ length: DURATION * RATE + 1 }, (_, i) => ({ t: i / RATE, ...cameraAt(i / RATE, heightFn) }));
const poses = Object.fromEntries(Object.entries(terrains).map(([name, heightFn]) => [name, sample(heightFn)]));
const viewOf = ({ position, target }) => target.clone().sub(position).normalize();

test('acts are 入山 0-55, 神游 55-135 and 归隐 135-180, switching exactly on the boundary', () => {
  assert.equal(DURATION, 180);
  assert.deepEqual(ACTS.map(({ index, name, start, end }) => [index, name, start, end]),
    [[0, '入山', 0, 55], [1, '神游', 55, 135], [2, '归隐', 135, 180]]);
  const expected = [[0, 0], [54.999999, 0], [55, 1], [134.999999, 1], [135, 2], [180, 2]];
  for (const [t, index] of expected) assert.equal(actAt(t), ACTS[index], `t=${t}`);
  assert.deepEqual([0, 1, 2].map(actStart), [0, 55, 135]);
  for (const i of [-1, 3, 0.5, undefined, 'length']) assert.throws(() => actStart(i), RangeError);
});

test('time is clamped to the film, and progress runs from 0 to 1 in each act', () => {
  assert.deepEqual([-5, 0, 90.5, 180, 500].map(clampTime), [0, 0, 90.5, 180, 180]);
  assert.equal(actAt(-5), ACTS[0]);
  assert.equal(actAt(500), ACTS[2]);
  assert.deepEqual([0, 27.5, 55, 95, 135, 180, 500].map(actProgress), [0, 0.5, 0, 0.5, 0, 1, 1]);
  for (const t of [NaN, Infinity, '1', undefined]) assert.throws(() => clampTime(t), TypeError);
});

test('high quality costs more than low in every setting', () => {
  const { high, low } = QUALITY;
  assert.deepEqual(Object.keys(QUALITY), ['high', 'low']);
  assert.deepEqual(Object.keys(high), Object.keys(low));
  for (const key of ['octaves', 'cloudLayers', 'waterDetail', 'pixelRatioCap', 'craneCount']) {
    assert.ok(high[key] > low[key] && low[key] > 0, key);
  }
  for (const axis of ['x', 'z']) assert.ok(high.terrainResolution[axis] > low.terrainResolution[axis], axis);
  assert.deepEqual([high.bloom, low.bloom], [true, false]);
});

for (const [name, heightFn] of Object.entries(terrains)) {
  test(`${name}: the camera is finite and keeps its clearance for the whole film`, () => {
    for (const { t, position, target, fov } of poses[name]) {
      assert.ok([...position.toArray(), ...target.toArray(), fov].every(Number.isFinite), `t=${t}`);
      assert.ok(fov > 30 && fov < 75, `fov ${fov} at t=${t}`);
      const clearance = position.y - heightFn(position.x, position.z);
      assert.ok(clearance >= CLEARANCE - 1e-9, `clearance ${clearance} at t=${t}`);
    }
  });
}

// Per second: world units, world units, degrees, degrees.
const smooth = { position: 30, target: 70, view: 25, fov: 1 };
const limits = { flat: smooth, 'first edition': smooth, rugged: { ...smooth, position: 60, view: 40 } };

for (const [name, limit] of Object.entries(limits)) {
  test(`${name}: position, target, view and fov have no jumps`, () => {
    for (let i = 1; i < poses[name].length; i++) {
      const [a, b] = [poses[name][i - 1], poses[name][i]];
      const speeds = {
        position: a.position.distanceTo(b.position) * RATE,
        target: a.target.distanceTo(b.target) * RATE,
        view: degrees(viewOf(a).angleTo(viewOf(b))) * RATE,
        fov: Math.abs(b.fov - a.fov) * RATE
      };
      for (const key of Object.keys(limit)) {
        assert.ok(speeds[key] <= limit[key], `${key} moves at ${speeds[key]}/s at t=${b.t}`);
      }
    }
  });

  test(`${name}: the flight keeps its velocity through the act boundaries`, () => {
    for (const boundary of [55, 135]) {
      const dt = 0.001;
      const [before, at, after] = [-dt, 0, dt].map(offset => cameraAt(boundary + offset, terrains[name]));
      for (const key of ['position', 'target']) {
        const into = at[key].clone().sub(before[key]).divideScalar(dt);
        const out = after[key].clone().sub(at[key]).divideScalar(dt);
        assert.ok(into.length() > 1, `${key} is moving at ${boundary}`);
        assert.ok(into.distanceTo(out) < 0.5, `${key} velocity changes by ${into.distanceTo(out)} at ${boundary}`);
      }
    }
  });
}

test('rugged terrain really cuts through the authored path in every act', () => {
  for (const { name, start, end } of ACTS) {
    assert.ok(poses.flat.some(({ t, position: { x, y, z } }) => t >= start && t < end && y < terrains.rugged(x, z)), name);
  }
});

test('the camera depends only on absolute time and terrain', () => {
  const { flat, rugged } = terrains;
  const times = Array.from({ length: 361 }, (_, i) => i / 2);
  const forward = times.map(t => plain(cameraAt(t, rugged)));
  cameraAt(90, rugged).position.set(0, 0, 0);
  cameraAt(90, flat);
  assert.deepEqual([...times].reverse().map(t => plain(cameraAt(t, rugged))).reverse(), forward);
  const sameTerrain = (x, z) => rugged(x, z);
  assert.deepEqual(times.map(t => plain(cameraAt(t, sameTerrain))), forward);
  assert.deepEqual(plain(cameraAt(-5, rugged)), forward[0]);
  assert.deepEqual(plain(cameraAt(500, rugged)), forward[360]);
  assert.throws(() => cameraAt(NaN, flat), TypeError);
  assert.throws(() => cameraAt(0), TypeError);
});

test('each pass comes close to its peak and frames it', () => {
  for (const [id, { t, ...peak }] of Object.entries(PASSES)) {
    const pose = cameraAt(t, sampleHeight);
    const toPeak = pose.target.clone().copy(peak).sub(pose.position);
    assert.ok(Math.hypot(toPeak.x, toPeak.z) < 100, `${id} is ${Math.hypot(toPeak.x, toPeak.z)} away`);
    assert.ok(degrees(viewOf(pose).angleTo(toPeak)) < 5, id);
  }
});

test('the flight circles the spire, rises above it, then comes to rest', () => {
  const { spire } = PASSES;
  const bearing = ({ position: { x, z } }) => Math.atan2(x - spire.x, spire.z - z);
  const around = poses.flat.filter(({ t }) => t >= 91 && t <= 135);
  const turned = around.slice(1).reduce((sum, pose, i) => {
    const change = bearing(pose) - bearing(around[i]);
    return sum + Math.atan2(Math.sin(change), Math.cos(change));
  }, 0);
  assert.ok(degrees(turned) >= 360, `circled ${degrees(turned)} degrees`);
  assert.ok(Math.max(...around.map(({ position }) => position.y)) > sampleHeight(spire.x, spire.z) + CLEARANCE);
  assert.deepEqual(plain(cameraAt(174, terrains.flat)), plain(cameraAt(DURATION, terrains.flat)));
});

test('the files run as classic scripts, and the bundle has the post-processing passes', () => {
  const context = vm.createContext({ console });
  for (const file of ['vendor/three-bundle.js', 'contracts/rng.js', 'timeline.js', 'camera.js']) {
    vm.runInContext(fs.readFileSync(path.join(caseDir, file), 'utf8'), context, { filename: file });
  }
  const { THREE_BUNDLE, QJ } = context;
  assert.equal(THREE_BUNDLE.THREE.REVISION, require('../package.json').devDependencies.three.split('.')[1]);
  for (const name of ['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'ShaderPass', 'OutputPass']) {
    assert.equal(typeof THREE_BUNDLE[name], 'function', name);
  }
  assert.deepEqual(plain(QJ.timeline), plain(timeline));
  assert.deepEqual(plain(QJ.camera.cameraAt(100, terrains.rugged)), plain(cameraAt(100, terrains.rugged)));
  assert.equal(QJ.rng.createRng('peak')(), createRng('peak')());
});

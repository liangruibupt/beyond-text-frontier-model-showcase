const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const caseDir = path.join(__dirname, '../01-qianli-jiangshan');
const { MARGIN, MAX_ROLL, LANDMARKS, REVEALS, createCameraPose } = require('../01-qianli-jiangshan/camera.js');
const timeline = require('../01-qianli-jiangshan/contracts/timeline.js');

const { DURATION } = timeline;
const RATE = 120;
const degrees = radians => radians * 180 / Math.PI;
const plain = value => JSON.parse(JSON.stringify(value));

// Stand-ins for terrain.js, following contracts/terrain.js.
const hill = (x, z, center, radius, height) =>
  height * Math.exp(-(((x - center.x) ** 2 + (z - center.z) ** 2) / radius ** 2));
const flat = () => 0;
const landscape = (x, z) => Math.max(0,
  12 * Math.sin(x / 31) * Math.cos(z / 27) * Math.min(1, Math.abs(x) / 60),
  hill(x, z, LANDMARKS.layeredPeaks, 90, 150),
  hill(x, z, LANDMARKS.spire, 26, 190),
  Math.hypot(x - LANDMARKS.sheerCliffs.x, z - LANDMARKS.sheerCliffs.z) < 45 ? 150 : 0);
// Ridges and vertical steps that rise well above the authored path in every act.
const rugged = (x, z) => 95 + 45 * Math.sin(x / 23) * Math.sin(z / 29) + 8 * Math.sin(x / 3 + z / 4)
  + (Math.sin(z / 40) > 0.6 ? 30 : 0);

const terrains = { flat, landscape, rugged };
const terrainFile = path.join(caseDir, 'terrain.js');
const hasTerrain = fs.existsSync(terrainFile);
if (hasTerrain) terrains['terrain.js'] = require(terrainFile).sampleHeight;

const sample = cameraPose => Array.from({ length: DURATION * RATE + 1 }, (_, i) => ({ t: i / RATE, ...cameraPose(i / RATE) }));
const viewOf = pose => pose.target.clone().sub(pose.position).normalize();
const poses = Object.fromEntries(Object.entries(terrains)
  .map(([name, sampleHeight]) => [name, sample(createCameraPose(sampleHeight))]));

function assertContinuous(samples, limits, rate = RATE) {
  for (let i = 1; i < samples.length; i++) {
    const [a, b] = [samples[i - 1], samples[i]];
    const speeds = {
      position: a.position.distanceTo(b.position) * rate,
      target: a.target.distanceTo(b.target) * rate,
      view: degrees(viewOf(a).angleTo(viewOf(b))) * rate,
      roll: degrees(Math.abs(b.roll - a.roll)) * rate,
      fov: Math.abs(b.fov - a.fov) * rate
    };
    for (const [key, limit] of Object.entries(limits)) {
      assert.ok(speeds[key] <= limit, `${key} moves at ${speeds[key]}/s at t=${b.t}, limit ${limit}`);
    }
  }
}

for (const [name, sampleHeight] of Object.entries(terrains)) {
  // Per second: world units, world units, degrees, degrees, degrees.
  const limits = { position: name === 'flat' || name === 'landscape' ? 20 : 40, target: 70, view: 25, roll: 5, fov: 1 };

  test(`${name}: position, target, view, roll and fov have no jumps from 0 to 180 seconds`, () => {
    assertContinuous(poses[name], limits);
  });

  test(`${name}: clearance is at least the margin everywhere`, () => {
    for (const { t, position } of poses[name]) {
      const clearance = position.y - sampleHeight(position.x, position.z);
      assert.ok(clearance >= MARGIN, `clearance ${clearance} at t=${t}`);
    }
  });

  test(`${name}: position and speed carry across the act boundaries`, () => {
    const cameraPose = createCameraPose(sampleHeight);
    for (const boundary of [55, 135]) {
      const rate = 1000;
      const near = Array.from({ length: 201 }, (_, i) => ({ t: boundary + (i - 100) / rate, ...cameraPose(boundary + (i - 100) / rate) }));
      assertContinuous(near, limits, rate);
      for (const key of ['position', 'target']) {
        const before = near[100][key].clone().sub(near[99][key]).multiplyScalar(rate);
        const after = near[101][key].clone().sub(near[100][key]).multiplyScalar(rate);
        assert.ok(before.length() > 1, `${key} keeps moving through ${boundary}`);
        assert.ok(before.distanceTo(after) < 0.5, `${key} velocity changes by ${before.distanceTo(after)} at ${boundary}`);
      }
    }
  });
}

test('rugged terrain really cuts through the authored path in every act', () => {
  for (const act of timeline.ACTS) {
    assert.ok(poses.flat.some(({ t, position }) => t >= act.start && t < act.end
      && position.y < rugged(position.x, position.z)), act.name);
  }
});

test('roll is gentle, banks both ways, and leans into the turn', () => {
  for (const samples of Object.values(poses)) {
    assert.ok(samples.every(({ roll }) => Math.abs(roll) <= MAX_ROLL));
  }
  assert.ok(degrees(MAX_ROLL) <= 10);
  const rolls = poses.flat.map(({ roll }) => degrees(roll));
  assert.ok(Math.min(...rolls) < -3 && Math.max(...rolls) > 3);
  // The path turns right (clockwise from above) past the cliffs, so the camera leans right.
  assert.ok(createCameraPose(flat)(REVEALS.sheerCliffs).roll < 0);
});

test('poses depend only on absolute time', () => {
  const cameraPose = createCameraPose(rugged);
  const times = Array.from({ length: 361 }, (_, i) => i / 2);
  const forward = times.map(t => plain(cameraPose(t)));
  cameraPose(90).position.set(0, 0, 0);
  assert.deepEqual([...times].reverse().map(t => plain(cameraPose(t))).reverse(), forward);
  const other = createCameraPose(rugged);
  assert.deepEqual(times.map(t => plain(other(t))), forward);
  assert.deepEqual(plain(cameraPose(-5)), forward[0]);
  assert.deepEqual(plain(cameraPose(500)), forward[360]);
  assert.throws(() => cameraPose(NaN), TypeError);
});

test('each reveal has its landmark in the middle of the frame', () => {
  assert.equal(REVEALS, timeline.REVEALS);
  const cameraPose = createCameraPose(landscape);
  const { stillness, ...reveals } = REVEALS;
  for (const [id, t] of Object.entries(reveals)) {
    const pose = cameraPose(t);
    const toLandmark = pose.target.clone().copy(LANDMARKS[id]).sub(pose.position);
    assert.ok(degrees(viewOf(pose).angleTo(toLandmark)) < 5, id);
  }
});

test('landmarks are where the scene has them, and nothing hides them at their reveal', () => {
  const { heroPeaks, sampleHeight, LAKE } = require('../01-qianli-jiangshan/terrain.js');
  const { placeProps } = require('../01-qianli-jiangshan/scene.js');
  const props = placeProps();
  const near = ({ x, z }, others, limit) =>
    others.some(other => Math.hypot(x - other.x, z - other.z) < limit);
  for (const id of ['layeredPeaks', 'sheerCliffs', 'spire']) assert.ok(near(LANDMARKS[id], heroPeaks, 25), id);
  assert.ok(near(LANDMARKS.mirrorLake, [LAKE], 60));
  assert.ok(near(LANDMARKS.bridge, props.bridges, 10));
  assert.ok(near(LANDMARKS.cottageLantern, props.houses, 12));

  const cameraPose = createCameraPose(sampleHeight);
  const { stillness, ...reveals } = REVEALS;
  for (const [id, t] of Object.entries(reveals)) {
    const { position } = cameraPose(t);
    const sightLine = Array.from({ length: 200 }, (_, i) => position.clone().lerp(LANDMARKS[id], i / 200));
    const blocked = sightLine.find(({ x, y, z }) => y < sampleHeight(x, z));
    // The peaks' landmarks lie inside the rock, so there the view must end on that same peak.
    const peak = heroPeaks.find(({ x, z }) => Math.hypot(x - LANDMARKS[id].x, z - LANDMARKS[id].z) < 25);
    assert.ok(!blocked || (peak && Math.hypot(blocked.x - peak.x, blocked.z - peak.z) < peak.radius), `${id} is hidden`);
  }
});

test('the acts glide low, rise, circle the spire once and come to rest', () => {
  const cameraPose = createCameraPose(landscape);
  const heightAt = t => cameraPose(t).position.y;
  assert.ok(heightAt(5) < 10 && heightAt(55) > 90 && heightAt(DURATION) < 10);

  const { spire } = LANDMARKS;
  let turned = 0;
  for (let t = 100; t < 131; t += 0.1) {
    const bearings = [t, t + 0.1].map(time => {
      const { x, z } = cameraPose(time).position;
      return Math.atan2(x - spire.x, spire.z - z);
    });
    const change = bearings[1] - bearings[0];
    turned += Math.atan2(Math.sin(change), Math.cos(change));
  }
  assert.ok(degrees(turned) >= 360, `circled ${degrees(turned)} degrees`);

  for (const samples of Object.values(poses)) {
    const held = samples.filter(({ t }) => t >= REVEALS.stillness);
    const last = held[held.length - 1];
    for (const { t, position, target, fov } of held) {
      assert.deepEqual([position, target, fov], [last.position, last.target, last.fov], `t=${t}`);
    }
    assert.equal(last.roll, 0);
    const settling = samples[(REVEALS.stillness - 0.5) * RATE].position.distanceTo(last.position);
    assert.ok(settling < 0.5, `still ${settling} away half a second before the hold`);
  }
});

test('camera.js runs as a classic script and binds to Qianli.terrain on first use', () => {
  const context = vm.createContext({});
  for (const source of ['vendor/three-bundle.js', 'contracts/timeline.js', 'camera.js']) {
    vm.runInContext(fs.readFileSync(path.join(caseDir, source), 'utf8'), context, { filename: source });
  }
  context.Qianli.terrain = { sampleHeight: rugged };
  const expected = createCameraPose(rugged);
  for (const t of [0, 55, 106, 135, 180]) {
    assert.deepEqual(plain(context.Qianli.camera.cameraPose(t)), plain(expected(t)));
  }
});

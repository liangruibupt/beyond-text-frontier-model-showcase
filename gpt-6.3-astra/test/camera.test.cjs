const test = require('node:test');
const assert = require('node:assert/strict');
const { cameraAt } = require('../01-qianli-jiangshan/camera.js');
const { clearance, HEROES } = require('../01-qianli-jiangshan/terrain.js');
const { DURATION, ACTS } = require('../01-qianli-jiangshan/contracts/timeline.js');

const direction = pose => pose.target.clone().sub(pose.position);

function checkStep(a, b, dt, t) {
  // Per second: 9 world units of travel, 16° of gaze rotation and 2° of bank.
  assert.ok(a.position.distanceTo(b.position) < 9 * dt, `travel at ${t}`);
  assert.ok(direction(a).angleTo(direction(b)) < 16 * Math.PI / 180 * dt, `gaze at ${t}`);
  assert.ok(Math.abs(a.roll - b.roll) < 2 * Math.PI / 180 * dt, `bank at ${t}`);
}

test('100 Hz flight clears terrain and water by five units and keeps a smooth gaze', () => {
  let previous;
  for (let i = 0; i <= DURATION * 100; i++) {
    const t = i / 100;
    const pose = cameraAt(t);
    assert.ok(clearance(...pose.position) >= 5, `clearance at ${t}`);
    assert.ok(direction(pose).length() > 30);
    assert.ok(pose.fov > 45 && pose.fov < 65);
    assert.ok(Math.abs(pose.roll) < .1);
    assert.ok(pose.speed >= 0 && pose.speed < 9);
    if (previous) checkStep(previous, pose, .01, t);
    previous = pose;
  }
  for (const { start } of ACTS.slice(1)) {
    const a = cameraAt(start - .0001), b = cameraAt(start + .0001);
    checkStep(a, b, .0002, start);
    assert.ok(a.target.distanceTo(b.target) < .005);
    assert.ok(Math.abs(a.fov - b.fov) < .001);
  }
});

test('river glide rises into a full spire orbit and settles at the lake', () => {
  assert.ok(cameraAt(0).position.y < 10);
  assert.ok(cameraAt(20).position.y > 15);
  let arc = 0;
  for (let t = 85; t <= 130; t++) {
    const pose = cameraAt(t);
    assert.ok(Math.hypot(pose.target.x - HEROES.spire.x, pose.target.z - HEROES.spire.z) < 7);
    if (t > 85) {
      const a = cameraAt(t - 1).position, b = pose.position;
      const x = a.x - HEROES.spire.x, z = a.z - HEROES.spire.z;
      const dx = b.x - HEROES.spire.x, dz = b.z - HEROES.spire.z;
      arc += Math.atan2(x * dz - z * dx, x * dx + z * dz);
    }
  }
  assert.ok(arc > 2 * Math.PI);
  assert.ok(cameraAt(180).position.y < 10);
  for (let t = 176; t <= 180; t++) {
    assert.ok(cameraAt(t).speed < cameraAt(t - 1).speed);
  }
  assert.ok(cameraAt(179.99).speed < .01);
  assert.equal(cameraAt(180).speed, 0);
});

test('random seeks reproduce independent poses and clamp to the timeline', () => {
  const times = [0, 38.37, 55, 99.5, 135, 179.9, 180];
  const poses = times.map(cameraAt);
  cameraAt(55).position.setScalar(0);
  for (const i of times.keys()) assert.deepEqual(cameraAt(times[i]), poses[i]);
  assert.deepEqual(cameraAt(-1), poses[0]);
  assert.deepEqual(cameraAt(181), poses.at(-1));
  assert.throws(() => cameraAt(NaN), TypeError);
});

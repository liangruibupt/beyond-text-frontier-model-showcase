const assert = require('node:assert/strict');
const test = require('node:test');
const { createCameraFlight } = require('../01-qianli-jiangshan/camera.js');
const { createTerrain } = require('../01-qianli-jiangshan/terrain.js');

test('camera position and orientation are continuous at act boundaries', () => {
  const flight = createCameraFlight();
  for (const boundary of [55, 135]) {
    const before = flight.samplePose(boundary - 0.001);
    const after = flight.samplePose(boundary + 0.001);
    assert.ok(before.position.distanceTo(after.position) < 0.01);
    assert.ok(before.quaternion.angleTo(after.quaternion) < 0.001);
    assert.notEqual(before.act, after.act);
  }
});

test('absolute time sampling is repeatable and clamps to the film', () => {
  const flight = createCameraFlight();
  const first = flight.samplePose(76.5);
  flight.samplePose(150);
  assert.deepEqual(flight.samplePose(76.5), first);
  assert.deepEqual(flight.samplePose(-1), flight.samplePose(0));
  assert.deepEqual(flight.samplePose(181), flight.samplePose(180));
  assert.throws(() => flight.samplePose(NaN), TypeError);
});

test('camera maintains clearance over sampled terrain throughout the flight', () => {
  const terrain = { sampleAt: (x, z) => ({ height: 20 + 15 * Math.sin(x / 20) * Math.cos(z / 20) }) };
  const clearance = 6;
  const flight = createCameraFlight({ terrain, clearance });
  for (let time = 0; time <= 180; time += 0.1) {
    const { position } = flight.samplePose(time);
    assert.ok(position.y - terrain.sampleAt(position.x, position.z).height >= clearance - 1e-10);
  }
  assert.throws(() => createCameraFlight({ terrain: {} }), TypeError);
  assert.throws(() => createCameraFlight({ clearance: -1 }), RangeError);
  assert.throws(() => createCameraFlight({ terrain: { sampleAt: () => ({ height: NaN }) } }).samplePose(0), TypeError);
});

test('full flight is deterministic and clears the generated terrain', () => {
  const terrain = createTerrain();
  const flight = createCameraFlight({ terrain });
  const other = createCameraFlight({ terrain: createTerrain() });
  const poses = [];
  for (let frame = 0; frame <= 180 * 30; frame++) {
    const time = frame / 30;
    const pose = flight.samplePose(time);
    assert.ok(pose.position.y - terrain.sampleAt(pose.position.x, pose.position.z).height >= 5 - 1e-10, `frame ${frame}`);
    assert.ok([...pose.position.toArray(), ...pose.target.toArray(), ...pose.quaternion.toArray(), pose.bank].every(Number.isFinite));
    poses.push(pose);
  }
  for (let frame = poses.length - 1; frame >= 0; frame--) {
    assert.deepEqual(other.samplePose(frame / 30), poses[frame]);
  }
});

test('camera settles to stillness at the end', () => {
  const flight = createCameraFlight();
  const previous = flight.samplePose(179.99);
  const end = flight.samplePose(180);
  assert.ok(previous.position.distanceTo(end.position) / 0.01 < 0.01);
  assert.ok(previous.quaternion.angleTo(end.quaternion) / 0.01 < 0.01);
});

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { create } = require('../comfort.js');

const dt = 1 / 60;
function tick(ride, acceleration = 0, section = 'straight', speedKmh = 36, safe = 40) {
  ride.update(dt, { acceleration, speedKmh }, section, safe);
}

for (const [name, acceleration, section, speed] of [
  ['high jerk', 1, 'straight', 36],
  ['hard braking', -5, 'straight', 36],
  ['unsafe curve speed', 0, 'banked-curve', 55],
  ['bridge crosswind', 0, 'sea-bridge', 36]
]) {
  test(name + ' lowers comfort', () => {
    const ride = create();
    if (name === 'hard braking') tick(ride, acceleration);
    const before = ride.state.comfort;
    tick(ride, acceleration, section, speed);
    assert.ok(ride.state.comfort < before);
  });
}

test('smooth movement earns multiplied tips, a sharp loss breaks the streak, and smooth driving rebuilds it', () => {
  const ride = create();
  for (let i = 0; i < 240; i++) tick(ride, 0, 'straight', 0);
  assert.equal(ride.state.tips, 0);
  for (let i = 0; i < 240; i++) tick(ride);
  assert.equal(ride.state.streak, 2);
  assert.equal(ride.state.tips, 3);
  tick(ride, -5);
  assert.equal(ride.state.streak, 0);
  assert.equal(ride.state.message, 'Streak broken. Find your balance to rebuild your tips.');
  tick(ride);
  const before = ride.state.comfort;
  for (let i = 0; i < 241; i++) tick(ride);
  assert.ok(ride.state.comfort > before && ride.state.comfort <= 100);
  assert.equal(ride.state.tips, 6);
  assert.equal(ride.state.message, '');
});

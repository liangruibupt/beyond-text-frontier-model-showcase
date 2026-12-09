const test = require('node:test');
const assert = require('node:assert/strict');
const { arrivalBonus } = require('../stations.js');

test('a smooth platform stop earns 75, hard braking earns less, and overrunning earns least', () => {
  assert.equal(arrivalBonus(4, 2), 75);
  assert.equal(arrivalBonus(4, 5), 35);
  assert.equal(arrivalBonus(0, 2), 15);
});

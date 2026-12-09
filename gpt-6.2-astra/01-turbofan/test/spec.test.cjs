const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const window = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../data/engine-spec.js'), 'utf8'), { window });
const { facts, parts, bladesPerStage } = window.TURBOFAN_SPEC;

test('all selectable assemblies have unique IDs and bilingual panel content', () => {
  const required = `nacelle inlet-lip spinner fan fan-case outlet-guide-vanes booster hpc combustor
    hpt lpt exhaust-cone core-nozzle lp-shaft hp-shaft gearbox plumbing wiring-harness`.split(/\s+/);
  const ids = new Set(parts.map(part => part.id));
  assert.equal(ids.size, parts.length);
  for (const id of required) assert.ok(ids.has(id), id);
  for (const part of parts) {
    assert.match(part.zh, /\p{Script=Han}/u);
    assert.match(part.en, /[A-Za-z]/);
    for (const field of ['function', 'material', 'principle']) assert.ok(part[field].trim(), `${part.id}.${field}`);
  }
});

test('dimensions, ratios, speeds, temperatures and every rotor row carry a source', () => {
  for (const key of ['lengthM', 'fanDiameterM', 'bypassRatio', 'overallPressureRatio', 'maxLowSpoolRpm', 'maxHighSpoolRpm']) {
    assert.ok(Number.isFinite(facts[key].value), key);
  }
  const range = facts.turbineInletRangeK.value;
  assert.equal(range.length, 2);
  assert.ok(range[0] < range[1]);
  for (const [id, count] of Object.entries({ fan: 1, booster: 4, hpc: 9, hpt: 1, lpt: 4 })) {
    const blades = bladesPerStage[id].value;
    assert.equal(blades.length, count, id);
    assert.ok(blades.every(Number.isInteger), id);
  }
  for (const { value, source } of [...Object.values(facts), ...Object.values(bladesPerStage)]) {
    assert.equal(new URL(source).protocol, 'https:');
    assert.ok([value].flat().every(n => Number.isFinite(n) && n > 0));
  }
});

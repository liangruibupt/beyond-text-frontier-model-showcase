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

const terrainMod = require(path.join(CASE_DIR, 'terrain.js'));
const sceneMod = require(path.join(CASE_DIR, 'scene.js'));

function loadThreeFromBundle() {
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
  const context = vm.createContext(sandbox);
  new vm.Script(code, { filename: 'vendor/three-bundle.js' }).runInContext(context);
  return sandbox.window.THREE;
}

test('same seed produces identical heights, landmarks, and props', () => {
  const tA = terrainMod.createTerrain(202604);
  const tB = terrainMod.createTerrain(202604);
  const tDiff = terrainMod.createTerrain(202605);

  const sampleCoords = [
    [-250, -250], [-120, 40], [-12, -36], [0, 0],
    [45, 175], [82, 62], [22, -222], [210, -140]
  ];
  for (const [x, z] of sampleCoords) {
    assert.equal(tA.heightAt(x, z), tB.heightAt(x, z), `heightAt(${x}, ${z}) deterministic`);
  }

  assert.deepEqual(tA.landmarks, tB.landmarks);
  assert.deepEqual(tA.props, tB.props);

  // Different seed should alter procedural heights and prop placement
  let anyHeightDiff = false;
  for (const [x, z] of sampleCoords) {
    if (tA.heightAt(x, z) !== tDiff.heightAt(x, z)) {
      anyHeightDiff = true;
      break;
    }
  }
  assert.ok(anyHeightDiff, 'different seeds should produce different terrain heights');
  assert.notDeepEqual(tA.props.pines.slice(0, 5), tDiff.props.pines.slice(0, 5));
});

test('heightAt, normalAt, slopeAt, and clearance helpers are finite over a sampled grid', () => {
  const t = terrainMod.createTerrain();
  let minH = Infinity;
  let maxH = -Infinity;
  let waterCells = 0;
  let landCells = 0;

  for (let x = -360; x <= 360; x += 12) {
    for (let z = -360; z <= 360; z += 12) {
      const h = t.heightAt(x, z);
      assert.ok(Number.isFinite(h), `heightAt(${x}, ${z}) must be finite, got ${h}`);
      if (h < minH) minH = h;
      if (h > maxH) maxH = h;
      if (t.isWater(x, z)) waterCells += 1;
      else landCells += 1;

      const s = t.slopeAt(x, z);
      assert.ok(Number.isFinite(s) && s >= 0, `slopeAt(${x}, ${z}) must be finite >= 0`);

      const n = t.normalAt(x, z);
      const nLen = Math.hypot(n.x, n.y, n.z);
      assert.ok(Number.isFinite(nLen) && Math.abs(nLen - 1) < 1e-6, `normalAt(${x}, ${z}) must be unit length`);
      assert.ok(n.y > 0, `normalAt(${x}, ${z}).y must point upward`);

      const safeY = t.minSafeY(x, z, 8.0, 6.0);
      assert.ok(Number.isFinite(safeY), `minSafeY(${x}, ${z}) must be finite`);
      assert.ok(t.clearanceAt(x, safeY, z) >= 8.0 - 1e-9, `clearanceAt at minSafeY must be >= margin`);
    }
  }

  assert.ok(waterCells > 20, 'world must contain carved river/lake water');
  assert.ok(landCells > 200, 'world must contain substantial mountain terrain');
  assert.ok(minH < t.WATER_LEVEL, 'river/lake bed must sit below water level');
  assert.ok(maxH > 120, 'hero peaks must rise high above the valley');

  assert.throws(() => t.heightAt(NaN, 0), TypeError);
  assert.throws(() => t.heightAt(0, Infinity), TypeError);
});

test('solitary spire (孤峰插云) is taller than all surrounding ridges and pierces the cloud sea', () => {
  const t = terrainMod.createTerrain();
  const spire = t.landmarks.spire;

  assert.ok(spire.peakY > t.CLOUD_SEA_Y + 60, `spire peak (${spire.peakY}) must pierce cloud sea (${t.CLOUD_SEA_Y})`);

  let maxSurrounding = -Infinity;
  for (let x = -340; x <= 340; x += 8) {
    for (let z = -340; z <= 340; z += 8) {
      const distToSpire = Math.hypot(x - spire.x, z - spire.z);
      if (distToSpire < 48) continue;
      const h = t.heightAt(x, z);
      if (h > maxSurrounding) maxSurrounding = h;
    }
  }

  assert.ok(
    spire.peakY > maxSurrounding + 25,
    `spire peak (${spire.peakY.toFixed(2)}) must be clearly taller than surrounding ridges (max ${maxSurrounding.toFixed(2)})`
  );
});

test('required landmarks are exported with valid coordinates and scenic props are populated', () => {
  const t = terrainMod.createTerrain();
  const required = ['riverStart', 'bridge', 'pavilion', 'spire', 'cottage', 'mirrorLake', 'sheerCliff', 'waterfall'];

  for (const key of required) {
    const lm = t.landmarks[key];
    assert.ok(lm && typeof lm === 'object', `landmark "${key}" must exist`);
    assert.ok(Number.isFinite(lm.x), `${key}.x must be finite`);
    assert.ok(Number.isFinite(lm.y), `${key}.y must be finite`);
    assert.ok(Number.isFinite(lm.z), `${key}.z must be finite`);
  }

  // Bridge sits over water with deck above water
  assert.ok(t.isWater(t.landmarks.bridge.x, t.landmarks.bridge.z), 'bridge center should span water');
  assert.ok(t.landmarks.bridge.deckY > t.WATER_LEVEL + 4, 'bridge deck should clear water');

  // Pavilion & dusk cottage sit on dry elevated ground
  assert.ok(t.landmarks.pavilion.y > t.WATER_LEVEL + 8, 'pavilion should sit on an elevated bluff');
  assert.ok(t.landmarks.cottage.y > t.WATER_LEVEL + 2, 'cottage should sit on a lakeside terrace');
  assert.ok(t.isWater(t.landmarks.mirrorLake.x, t.landmarks.mirrorLake.z), 'mirror lake center must be water');

  // Scenic props exist
  assert.ok(t.props.pines.length >= 200, 'should generate seeded mountain pines');
  assert.ok(t.props.boats.length >= 3, 'should generate distant river/lake boats');
  assert.ok(t.props.cranes.length >= 8, 'should generate soaring cranes');
  assert.ok(t.props.cloudRibbons.length >= 12, 'should generate cloud sea & valley mist ribbons');
  assert.ok(t.props.waterfalls.length >= 2, 'should generate cliff waterfalls');
  assert.ok(t.props.lanterns.length >= 3, 'should generate warm dusk lanterns');
});

test('scene builder runs headless with THREE, animates purely via setTime(t), and stays within real-time budget', () => {
  const THREE = loadThreeFromBundle();
  const built = sceneMod.createScene({ THREE });

  assert.ok(built.scene && built.scene.isScene, 'must return a THREE.Scene');
  assert.equal(typeof built.setTime, 'function');
  assert.ok(built.landmarks && built.landmarks.spire, 'must expose landmarks');

  const expectedNames = [
    'sky-dome',
    'terrain',
    'water',
    'stone-bridge',
    'river-pavilion',
    'dusk-cottage',
    'pines',
    'cloud-ribbons',
    'waterfalls',
    'boats',
    'cranes',
    'lanterns'
  ];
  for (const name of expectedNames) {
    assert.ok(built.scene.getObjectByName(name), `scene must contain "${name}"`);
  }

  // Exercise setTime across all 3 acts: morning (Act 1), bright mid (Act 2), warm dusk (Act 3)
  const atmMorning = built.setTime(15);
  const atmMid = built.setTime(95);
  const atmDusk = built.setTime(170);

  assert.ok(atmMid.sunIntensity > atmMorning.sunIntensity, 'Act 2 midday should be brighter than Act 1 morning');
  assert.ok(atmDusk.lanternGlow > 0.8, 'Act 3 dusk should strongly illuminate warm lanterns');
  assert.ok(atmDusk.lanternGlow > atmMid.lanternGlow + 0.5, 'lantern glow must ramp up at dusk');
  assert.ok(atmDusk.sunColor[0] > atmDusk.sunColor[2] + 0.4, 'dusk sunlight should be warm amber');

  // Verify pure time-determinism: jumping away and back to t=95 yields identical transforms & uniforms
  built.setTime(95);
  const crane0 = built.scene.getObjectByName('crane-0');
  const boat0 = built.scene.getObjectByName('boat-entry');
  const snapCraneA = crane0.position.toArray();
  const snapBoatA = boat0.position.toArray();
  const snapSunA = built.uniforms.uSunDir.value.toArray();

  built.setTime(22);
  built.setTime(175);
  built.setTime(95);

  assert.deepEqual(crane0.position.toArray(), snapCraneA, 'crane position must be a pure function of t');
  assert.deepEqual(boat0.position.toArray(), snapBoatA, 'boat position must be a pure function of t');
  assert.deepEqual(built.uniforms.uSunDir.value.toArray(), snapSunA, 'sun uniform must be a pure function of t');

  // Verify 1080p real-time draw-call and triangle budget
  const stats = built.getStats();
  assert.ok(stats.drawCallEstimate > 10 && stats.drawCallEstimate < 110, `draw calls (${stats.drawCallEstimate}) should be reasonable for 1080p`);
  assert.ok(stats.triangleCount > 20000 && stats.triangleCount < 250000, `triangle count (${stats.triangleCount}) should be reasonable for 1080p`);

  built.dispose();
});

test('terrain.js and scene.js load as classic scripts and attach to window.GeminiNeon', () => {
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

  const scripts = [
    VENDOR_BUNDLE,
    path.join(CONTRACTS_DIR, 'rng.js'),
    path.join(CONTRACTS_DIR, 'timeline.js'),
    path.join(CASE_DIR, 'terrain.js'),
    path.join(CASE_DIR, 'scene.js')
  ];
  for (const file of scripts) {
    const code = fs.readFileSync(file, 'utf8');
    new vm.Script(code, { filename: path.basename(file) }).runInContext(context);
  }

  assert.ok(sandbox.window.GeminiNeon.terrain, 'window.GeminiNeon.terrain must be attached');
  assert.ok(sandbox.window.GeminiNeon.scene, 'window.GeminiNeon.scene must be attached');

  const built = sandbox.window.GeminiNeon.scene.createScene();
  built.setTime(55);
  assert.equal(built.landmarks.spire.peakY, terrainMod.landmarks.spire.peakY);
  built.dispose();
});

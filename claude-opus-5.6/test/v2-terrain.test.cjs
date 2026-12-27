const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const caseDir = path.join(__dirname, '../01-qianli-jiangshan-threejs');
const { QUALITY, DURATION } = require('../01-qianli-jiangshan-threejs/timeline.js');
// camera.js also loads the case's own bundle. The geometry is built with that real Three.js, not a stub.
const { PASSES, cameraAt } = require('../01-qianli-jiangshan-threejs/camera.js');
const terrain = require('../01-qianli-jiangshan-threejs/terrain.js');

const { THREE } = globalThis.THREE_BUNDLE;
const {
  waterLevel, bounds, lake, landmarks, peaks, heightAt, riverCenterAt, riverHalfWidthAt, shoreDistanceAt,
  describe, buildTerrainGeometry
} = terrain;
const geometries = Object.fromEntries(Object.keys(QUALITY).map(quality => [quality, buildTerrainGeometry(THREE, quality)]));
const spires = peaks.filter(({ shape }) => shape === 'spire');

const grid = [];
for (let x = bounds.minX; x <= bounds.maxX; x += 5) {
  for (let z = bounds.minZ; z <= bounds.maxZ; z += 5) grid.push({ x, z, y: heightAt(x, z) });
}

// Loads the module as the page does, where any use of chance or the clock throws.
function loadAsClassicScripts() {
  const context = vm.createContext({});
  vm.runInContext('Math.random = Date = () => { throw new Error("not deterministic"); };', context);
  for (const file of ['contracts/rng.js', 'timeline.js', 'terrain.js']) {
    vm.runInContext(fs.readFileSync(path.join(caseDir, file), 'utf8'), context, { filename: file });
  }
  return context.QJ.terrain;
}

test('heights are finite and within bounds over a dense grid, and finite far outside it', () => {
  assert.equal(grid.length, 281 * 421);
  for (const { x, z, y } of grid) {
    assert.ok(Number.isFinite(y) && y >= bounds.minY && y <= bounds.maxY, `${y} at ${x}, ${z}`);
  }
  for (const [x, z] of [[-0.5, 1e4], [1e308, -1e308], [Number.MAX_VALUE, 0]]) {
    assert.ok(Number.isFinite(heightAt(x, z)), `${x}, ${z}`);
  }
});

test('the terrain is the same on every load, in any order, without chance or the clock', () => {
  const reloaded = loadAsClassicScripts();
  for (const { x, z, y } of grid.filter((_, i) => i % 7 === 0).reverse()) {
    assert.equal(heightAt(x, z), y);
    assert.equal(reloaded.heightAt(x, z), y);
  }
  const { attributes, index } = reloaded.buildTerrainGeometry(THREE, 'low');
  for (const [name, { array }] of Object.entries(geometries.low.attributes)) {
    assert.ok(Buffer.from(array.buffer).equals(Buffer.from(attributes[name].array.buffer)), name);
  }
  assert.ok(Buffer.from(index.array.buffer).equals(Buffer.from(geometries.low.index.array.buffer)));
});

test('every spire stands above all the ridges, cliffs and towers', () => {
  assert.ok(spires.length >= 3);
  const elsewhere = grid.filter(({ x, z }) => spires.every(spire => Math.hypot(x - spire.x, z - spire.z) > 1.5 * spire.radius));
  const highest = elsewhere.reduce((max, { y }) => Math.max(max, y), -Infinity);
  assert.ok(highest > 180, `the ridges reach only ${highest}`);
  for (const { id, x, z, height } of spires) {
    assert.equal(height, heightAt(x, z));
    assert.ok(height > highest + 20, `${id} is ${height}, the ridges reach ${highest}`);
  }
});

test('cliffs are sheer', () => {
  for (const { id, x, z, height, radius } of peaks.filter(({ shape }) => shape === 'cliff')) {
    let steepest = 0;
    for (let angle = 0; angle < 6.28; angle += 0.1) {
      const at = distance => heightAt(x + distance * Math.cos(angle), z + distance * Math.sin(angle));
      for (let d = radius * 0.4; d < radius * 1.5; d++) steepest = Math.max(steepest, (at(d) - at(d + 12)) / height);
    }
    assert.ok(steepest > 0.45, `${id} drops ${steepest.toFixed(2)} of its height within 12 units`);
  }
});

test('looking up the valley, ridge lines overlap in depth', () => {
  for (const side of [-1, 1]) {
    let crests = 0;
    for (let z = 500; z > -900; z -= 5) {
      const [before, here, after] = [z + 5, z, z - 5].map(at => heightAt(side * 420, at));
      if (here > 80 && here > before && here >= after) crests++;
    }
    assert.ok(crests >= 6, `${crests} crests at x=${side * 420}`);
  }
});

test('ground is below the water exactly inside the shoreline, along the whole river and lake', () => {
  for (const { x, z, y } of grid) {
    assert.equal(Math.sign(y - waterLevel), Math.sign(shoreDistanceAt(x, z)), `${y} at ${x}, ${z}`);
  }
  for (let z = lake.z; z <= bounds.maxZ; z += 5) {
    for (const across of [-0.5, 0, 0.5]) {
      const y = heightAt(riverCenterAt(z) + across * riverHalfWidthAt(z), z);
      assert.ok(y < waterLevel - 0.3, `river bed is ${y} at z=${z}`);
    }
  }
  for (let angle = 0; angle < 6.28; angle += 0.1) {
    const y = heightAt(lake.x + 0.8 * lake.radiusX * Math.cos(angle), lake.z + 0.8 * lake.radiusZ * Math.sin(angle));
    assert.ok(y < waterLevel - 0.3, `lake bed is ${y} at angle ${angle}`);
  }
});

test('building sites are level and dry', () => {
  for (const site of [landmarks.pavilion, landmarks.cottage]) {
    for (let angle = 0; angle < 6.28; angle += 0.3) {
      const y = heightAt(site.x + site.radius * Math.cos(angle), site.z + site.radius * Math.sin(angle));
      assert.ok(Math.abs(y - site.y) < 1e-6 && y > waterLevel, `${y}`);
    }
  }
});

test('the authored camera path fits this terrain, and its passes find their peaks', () => {
  const flat = () => 0;
  for (let t = 0; t <= DURATION; t += 0.5) {
    const lift = cameraAt(t, heightAt).position.y - cameraAt(t, flat).position.y;
    assert.ok(lift < 1, `the ground pushes the camera up by ${lift} at t=${t}`);
  }
  for (const [id, { x, z }] of Object.entries(PASSES)) {
    assert.ok(peaks.some(peak => peak.x === x && peak.z === z), id);
  }
});

test('describe follows the QUALITY profiles, and high has more vertices than low', () => {
  assert.deepEqual(describe('high'), { resolution: { x: 512, z: 768 }, vertices: 394497, octaves: 7 });
  assert.deepEqual(describe('low'), { resolution: { x: 192, z: 288 }, vertices: 55777, octaves: 4 });
  for (const quality of Object.keys(QUALITY)) assert.deepEqual(describe(QUALITY[quality]), describe(quality));
  for (const bad of ['ultra', 'toString', undefined, {}]) {
    assert.throws(() => describe(bad), RangeError);
    assert.throws(() => buildTerrainGeometry(THREE, bad), RangeError);
  }
  assert.ok(geometries.high.attributes.position.count > geometries.low.attributes.position.count);
});

for (const [quality, geometry] of Object.entries(geometries)) {
  const { position, normal, aSlope, aHeight, aStrata, aMask } = geometry.attributes;

  test(`${quality}: the geometry has the described counts and only finite values`, () => {
    const { resolution, vertices } = describe(quality);
    assert.ok(geometry.isBufferGeometry);
    const sizes = { position: 3, normal: 3, aSlope: 1, aHeight: 1, aStrata: 1, aMask: 3 };
    assert.deepEqual(Object.keys(geometry.attributes), Object.keys(sizes));
    for (const [name, size] of Object.entries(sizes)) {
      const attribute = geometry.attributes[name];
      assert.deepEqual([attribute.count, attribute.itemSize], [vertices, size], name);
      assert.ok(attribute.array.every(Number.isFinite), name);
    }
    assert.equal(geometry.index.count, resolution.x * resolution.z * 6);
    assert.equal(geometry.index.array.reduce((a, b) => Math.max(a, b)), vertices - 1);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    assert.deepEqual([min.x, max.x, min.z, max.z], [bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ]);
  });

  test(`${quality}: every triangle faces up, and the normals agree with the surface`, () => {
    const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
    for (let i = 0; i < geometry.index.count; i += 3) {
      [a, b, c].forEach((vertex, k) => vertex.fromBufferAttribute(position, geometry.index.getX(i + k)));
      const up = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
      if (!(up > 0)) assert.fail(`triangle ${i / 3} faces down`);
    }
    const smooth = geometry.clone();
    smooth.computeVertexNormals();
    let agreement = 0;
    for (let i = 0; i < normal.count; i++) {
      a.fromBufferAttribute(normal, i);
      if (!(Math.abs(a.length() - 1) < 1e-5 && a.y > 0)) assert.fail(`normal ${i} is ${a.toArray()}`);
      agreement += a.dot(b.fromBufferAttribute(smooth.attributes.normal, i)) / normal.count;
    }
    assert.ok(agreement > 0.97, `mean cosine ${agreement}`);
  });

  test(`${quality}: the shader attributes describe the surface`, () => {
    const used = [0, 0, 0];
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i);
      const weights = [aMask.getX(i), aMask.getY(i), aMask.getZ(i)];
      const consistent = Math.abs(aSlope.getX(i) - (1 - normal.getY(i))) < 1e-6
        && Math.abs(aHeight.getX(i) - (y - waterLevel) / (bounds.maxY - waterLevel)) < 1e-6
        && Math.abs(aStrata.getX(i) - (y - waterLevel) / 12) < 1.5 // 12 units a layer, tilted by the dip
        && weights.every(weight => weight >= -1e-6 && weight <= 1)
        && Math.abs(weights[0] + weights[1] + weights[2] - 1) < 1e-6;
      if (!consistent) assert.fail(`vertex ${i}`);
      weights.forEach((weight, k) => { used[k] += weight / position.count; });
    }
    assert.ok(used.every(share => share > 0.1), `pigment shares ${used}`);
  });
}

test('high-quality vertices lie on heightAt', () => {
  const { position } = geometries.high.attributes;
  for (let i = 0; i < position.count; i += 97) {
    const y = heightAt(position.getX(i), position.getZ(i));
    assert.ok(Math.abs(position.getY(i) - y) < 1e-3, `vertex ${i}`);
  }
});

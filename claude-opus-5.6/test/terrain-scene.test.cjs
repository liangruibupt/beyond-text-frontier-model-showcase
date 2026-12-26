const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const caseDir = path.join(__dirname, '../01-qianli-jiangshan');
const terrain = require('../01-qianli-jiangshan/terrain.js');
const { TERRAIN_CONTRACT, HERO_PEAK } = require('../01-qianli-jiangshan/contracts/terrain.js');
const { DURATION } = require('../01-qianli-jiangshan/contracts/timeline.js');
const { createScene, placeProps, lightAt, boatPose, cranePose, ribbonPose } = require('../01-qianli-jiangshan/scene.js');

const { sampleHeight, groundHeight, heroPeaks, createTerrain, BOUNDS } = terrain;
const shapeOf = (value, keys) => Object.fromEntries(keys.map(key => [key, typeof value[key]]));
const hero = id => heroPeaks.find(peak => peak.id === id);

function sampleGrid(sample) {
  const heights = [];
  for (let x = BOUNDS.minX; x <= BOUNDS.maxX; x += 50) {
    for (let z = BOUNDS.minZ; z <= BOUNDS.maxZ; z += 50) heights.push(sample(x, z));
  }
  return heights;
}

// Everything update(t) may change, as plain data.
function snapshot({ scene, uniforms }) {
  const values = {};
  for (const [key, { value }] of Object.entries(uniforms)) {
    if (!value.isTexture) values[key] = value.toArray?.() ?? value;
  }
  for (const name of ['boats', 'cranes', 'cloudRibbons']) {
    values[name] = [...scene.getObjectByName(name).instanceMatrix.array];
  }
  return values;
}

test('terrain implements the contract and is finite for any finite input', () => {
  assert.deepEqual(shapeOf(terrain, Object.keys(TERRAIN_CONTRACT)), TERRAIN_CONTRACT);
  for (const peak of heroPeaks) assert.deepEqual(shapeOf(peak, Object.keys(HERO_PEAK)), HERO_PEAK);
  for (const [x, z] of [[0, 0], [-0.5, 1e4], [1e308, -1e308], [Number.MAX_VALUE, 0]]) {
    assert.ok(Number.isFinite(sampleHeight(x, z)), `${x}, ${z}`);
  }
});

test('height is determined by the seed', () => {
  const heights = sampleGrid(sampleHeight);
  assert.deepEqual(sampleGrid(sampleHeight), heights);
  assert.deepEqual(sampleGrid(createTerrain().sampleHeight), heights);
  assert.notDeepEqual(sampleGrid(createTerrain('another-seed').sampleHeight), heights);
  assert.ok(heights.every(height => height >= 0 && height < hero('spire').height));
});

test('hero peaks stand at their authored positions and heights, whatever the seed', () => {
  assert.deepEqual(heroPeaks.map(({ id, x, z, height }) => [id, x, z, height]), [
    ['ridge-west-front', -165, 290, 118], ['ridge-west-middle', -115, 215, 156], ['ridge-west-back', -205, 165, 188],
    ['ridge-east-front', 185, 255, 132], ['ridge-east-middle', 150, 170, 172], ['ridge-east-back', 240, 115, 205],
    ['cliff-west', -108, -70, 218], ['cliff-east', 72, -105, 246], ['cliff-far', -165, -190, 196],
    ['spire', 95, -390, 330], ['dusk-west', -120, -1095, 150], ['dusk-east', 95, -1125, 118]
  ]);
  for (const seed of ['qianli-terrain', 'another-seed']) {
    const world = createTerrain(seed);
    for (const { id, x, z, height } of heroPeaks) {
      assert.ok(Math.abs(world.sampleHeight(x, z) - height) < 1e-6, `${seed}: ${id}`);
      for (let angle = 0; angle < 6.28; angle += 0.4) {
        const around = world.sampleHeight(x + 6 * Math.cos(angle), z + 6 * Math.sin(angle));
        assert.ok(around < height, `${seed}: ${id} is a local summit`);
      }
    }
  }
});

test('cliffs are sheer and the spire stands alone', () => {
  for (const id of ['cliff-west', 'cliff-east', 'cliff-far']) {
    const { x, z, height, radius } = hero(id);
    let steepest = 0;
    for (let angle = 0; angle < 6.28; angle += 0.1) {
      for (let d = radius * 0.4; d < radius * 1.5; d += 1) {
        const at = distance => sampleHeight(x + distance * Math.cos(angle), z + distance * Math.sin(angle));
        steepest = Math.max(steepest, (at(d) - at(d + 12)) / height);
      }
    }
    assert.ok(steepest > 0.45, `${id} drops ${steepest.toFixed(2)} of its height within 12 units`);
  }
  const spire = hero('spire');
  for (let angle = 0; angle < 6.28; angle += 0.05) {
    for (const distance of [90, 110, 130]) {
      const height = sampleHeight(spire.x + distance * Math.cos(angle), spire.z + distance * Math.sin(angle));
      assert.ok(height < spire.height / 3, `${height} at ${distance} from the spire`);
    }
  }
});

test('water is the surface over the river and the mirror lake', () => {
  for (let z = -880; z <= BOUNDS.maxZ; z += 10) {
    assert.ok(groundHeight(terrain.riverCenter(z), z) < 0, `river bed at z=${z}`);
    assert.equal(sampleHeight(terrain.riverCenter(z), z), 0);
  }
  assert.equal(sampleHeight(terrain.LAKE.x, terrain.LAKE.z), 0);
});

test('prop placement is determined by the seed and stands on dry ground', () => {
  const props = placeProps();
  assert.deepEqual(placeProps(), props);
  assert.notDeepEqual(placeProps(terrain, 'another-seed').pines, props.pines);
  assert.deepEqual(Object.fromEntries(Object.entries(props).map(([name, records]) => [name, records.length])), {
    pines: 1900, pavilions: 4, houses: 22, bridges: 2, boats: 9, cranes: 36, ribbons: 54, waterfalls: 6
  });
  for (const { x, y, z } of [...props.pines, ...props.houses, ...props.pavilions]) {
    const ground = groundHeight(x, z);
    assert.ok(ground > 0 && Math.abs(y - ground) <= 1, `prop at ${x}, ${z}`);
  }
});

test('boats stay afloat and cranes stay clear of the terrain for the whole film', () => {
  const { boats, cranes } = placeProps();
  for (let t = 0; t <= DURATION; t += 0.5) {
    for (const boat of boats) {
      const { x, z } = boatPose(boat, t);
      assert.ok(groundHeight(x, z) < -1.5, `boat from z=${boat.z} at t=${t}`);
    }
    for (const crane of cranes) {
      const { x, y, z } = cranePose(crane, t);
      assert.ok(y - sampleHeight(x, z) > 3, `crane at ${x}, ${y}, ${z}, t=${t}`);
    }
  }
});

test('boats and cranes face the way they move', () => {
  const { boats, cranes } = placeProps();
  const heading = (record, pose, bow) => {
    const [from, to] = [pose(record, 60), pose(record, 60.01)];
    const { rotation } = from;
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    return bow * (Math.sin(rotation) * (to.x - from.x) + Math.cos(rotation) * (to.z - from.z)) / length;
  };
  for (const crane of cranes) assert.ok(heading(crane, cranePose, -1) > 0.99);
  for (const boat of boats.filter(({ z }) => z > -800)) assert.ok(heading(boat, boatPose, 1) > 0.99);
});

test('light changes across the acts without jumping at their boundaries', () => {
  const [morning, day, dusk] = [lightAt(10), lightAt(90), lightAt(170)];
  assert.ok(day.sunDir.y > morning.sunDir.y && morning.sunDir.y > dusk.sunDir.y);
  assert.ok(dusk.mist.r - dusk.mist.b > 2 * (day.mist.r - day.mist.b));
  assert.deepEqual([day.lantern, dusk.lantern], [0, 1]);
  for (const boundary of [55, 135]) {
    const [before, after] = [lightAt(boundary - 0.01), lightAt(boundary)];
    assert.ok(before.sunDir.distanceTo(after.sunDir) < 0.01);
    for (const key of ['sky', 'mist', 'sun', 'shade']) {
      assert.ok(Math.abs(before[key].r - after[key].r) < 0.01, `${key} at ${boundary}`);
    }
  }
});

test('the scene builds in Node without WebGL, within its geometry budget', () => {
  const world = createScene();
  const names = world.scene.children.map(child => child.name);
  assert.deepEqual(names, ['sky', 'terrain', 'water', 'pines', 'pavilions', 'houses', 'bridges', 'boats', 'cranes',
    'waterfalls', 'cloudSea', 'cloudRibbons', 'lanternHalo']);
  let triangles = 0;
  for (const { name, geometry, count = 1 } of world.scene.children) {
    for (const [key, attribute] of Object.entries(geometry.attributes)) {
      assert.ok(attribute.array.every(Number.isFinite), `${name}.${key}`);
    }
    triangles += (geometry.index ?? geometry.attributes.position).count / 3 * count;
  }
  assert.ok(triangles < 500000, `${triangles} triangles`);
  world.dispose();
});

test('update(t) depends only on absolute time', () => {
  const world = createScene();
  world.update(100);
  const expected = snapshot(world);
  for (const t of [3, 179, 55, 134.99]) world.update(t);
  assert.notDeepEqual(snapshot(world), expected);
  world.update(100);
  assert.deepEqual(snapshot(world), expected);
  const fresh = createScene();
  fresh.update(100);
  assert.deepEqual(snapshot(fresh), expected);
  world.update(999);
  assert.equal(world.uniforms.uTime.value, DURATION);
  assert.throws(() => world.update(NaN), TypeError);
  const ribbon = world.props.ribbons[0];
  assert.notEqual(ribbonPose(ribbon, 0).x, ribbonPose(ribbon, 10).x);
});

test('terrain and scene also run as classic scripts with the same result', () => {
  const context = vm.createContext({ performance });
  for (const source of ['vendor/three-bundle.js', 'contracts/rng.js', 'contracts/timeline.js', 'terrain.js', 'scene.js']) {
    vm.runInContext(fs.readFileSync(path.join(caseDir, source), 'utf8'), context, { filename: source });
  }
  const { Qianli } = context;
  assert.deepEqual(sampleGrid(Qianli.terrain.sampleHeight), sampleGrid(sampleHeight));
  assert.equal(JSON.stringify(Qianli.scene.placeProps()), JSON.stringify(placeProps()));
});

const assert = require('node:assert/strict');
const test = require('node:test');
const THREE = require('three');
const { createTerrain, terrainHeight } = require('../01-qianli-jiangshan/terrain.js');
const { createScene } = require('../01-qianli-jiangshan/scene.js');

test('terrain is pure, seeded, continuous and contains the three hero landforms', () => {
  const first = createTerrain(42);
  const second = createTerrain(42);
  const different = createTerrain(43);
  const coordinates = [[-84, -25], [-12, -42], [25, -57], [94, -43], [0, 40], [-150, -90]];
  const heights = coordinates.map(([x, z]) => first.terrainHeight(x, z));
  assert.deepEqual(heights, coordinates.map(([x, z]) => second.terrainHeight(x, z)));
  assert.notDeepEqual(heights, coordinates.map(([x, z]) => different.terrainHeight(x, z)));
  assert.equal(terrainHeight(7, -3), createTerrain().terrainHeight(7, -3));
  assert.ok(heights.every(Number.isFinite));
  assert.ok(heights[0] > 30 && heights[1] > 20 && heights[2] > 25 && heights[3] > 50);
  assert.ok(Math.abs(first.terrainHeight(-84, -25) - first.terrainHeight(-83.999, -25)) < 0.1);
  assert.throws(() => createTerrain(NaN), TypeError);
});

test('terrain samples match heights and provide unit normals and slope', () => {
  const terrain = createTerrain(2026);
  for (const [x, z] of [[-84, -25], [0, 0], [94, -43], [-30, -10]]) {
    const sample = terrain.sampleAt(x, z);
    assert.equal(sample.height, terrain.terrainHeight(x, z));
    assert.ok(Math.abs(Math.hypot(sample.normal.x, sample.normal.y, sample.normal.z) - 1) < 1e-12);
    assert.ok(sample.normal.y > 0 && sample.slope >= 0 && sample.slope < Math.PI / 2);
    assert.ok(Math.abs(sample.slope - Math.acos(sample.normal.y)) < 1e-10);
  }
});

test('scene generation and absolute-time animation are reproducible', () => {
  const first = createScene(THREE, 42);
  const second = createScene(THREE, 42);
  const different = createScene(THREE, 43);
  assert.ok(first.scene instanceof THREE.Scene);
  assert.ok(first.sampleAt(0, 0).normal instanceof THREE.Vector3);
  assert.equal(first.sampleAt(0, 0).height, first.terrainHeight(0, 0));
  for (const key of ['cliffs', 'ridges', 'spire', 'rivers', 'lakes', 'cloudRibbons',
    'waterfalls', 'bridges', 'pavilions', 'pines', 'boats', 'cranes']) {
    assert.ok(first.counts[key] > 0, key);
  }
  assert.deepEqual(first.getState(), second.getState());
  assert.notDeepEqual(first.getState(), different.getState());
  const transforms = world => {
    const result = [];
    world.scene.traverse(object => result.push([object.type, ...object.position.toArray(), ...object.scale.toArray()]));
    return result;
  };
  assert.deepEqual(transforms(first), transforms(second));
  assert.notDeepEqual(transforms(first), transforms(different));
  const ground = first.scene.children.find(object => object.geometry?.parameters?.widthSegments === 240);
  const position = ground.geometry.attributes.position;
  for (const index of [0, 1000, 12000, position.count - 1]) {
    assert.ok(Math.abs(position.getY(index) - first.terrainHeight(position.getX(index), position.getZ(index))) < 0.00001);
  }
  const animatedMaterials = [...new Set(first.scene.children.map(object => object.material)
    .filter(material => material?.uniforms?.time))];
  assert.equal(animatedMaterials.length, 2);
  first.update(27);
  assert.ok(animatedMaterials.every(material => material.uniforms.time.value === 27));
  const state = first.getState();
  first.update(100);
  first.update(27);
  second.update(27);
  assert.deepEqual(first.getState(), state);
  assert.deepEqual(second.getState(), state);
  assert.notDeepEqual(state, createScene(THREE, 42).getState());
  assert.throws(() => first.update(Infinity), TypeError);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { createTerrain, HEROES, riverX, lake } = require('../01-qianli-jiangshan/terrain.js');
const { buildScene } = require('../01-qianli-jiangshan/scene.js');

test('seeded relief is independent of query order', () => {
  const points = [[-127, 33], [120, -60], [72.5, 149], [-91, -30]];
  const heights = (seed, samples) => {
    const terrain = createTerrain(seed);
    return samples.map(([x, z]) => terrain.heightAt(x, z));
  };
  assert.deepEqual(heights(9, points), heights(9, [...points].reverse()).reverse());
  assert.notDeepEqual(heights(9, points), heights(10, points));
});

test('scene includes scenic props and seeks without accumulating transforms or light', async () => {
  const THREE = await import('three');
  const { props, scene, update } = buildScene(THREE, 9);
  for (const name of ['rivers', 'lakes', 'reflections', 'cloudRibbons', 'waterfalls',
    'stoneBridges', 'pavilions', 'pines', 'boats', 'cranes']) {
    assert.ok(props[name] > 0, name);
  }
  function snapshot(t) {
    update(t);
    scene.updateMatrixWorld(true);
    const matrices = [];
    scene.traverse(object => matrices.push(object.matrixWorld.toArray()));
    const { light, sun, seconds } = scene.getObjectByName('terrain').material.uniforms;
    assert.equal(seconds.value, t);
    return { matrices, light: light.value.toArray(), sun: sun.value.toArray() };
  }
  const day = snapshot(88.25);
  const dusk = snapshot(173);
  assert.notDeepEqual(day.matrices, dusk.matrices);
  assert.notDeepEqual(day.light, dusk.light);
  assert.notDeepEqual(snapshot(12).light, day.light);
  assert.deepEqual(snapshot(88.25), day);
});

test('cliff drops sharply, ridges overlap and spire stands above its surroundings', () => {
  const { cliff, ridge, spire } = HEROES;
  for (const seed of [0, 42, 12345]) {
    const { heightAt, clearance } = createTerrain(seed);
    const summit = heightAt(spire.x, spire.z);
    assert.ok(summit > 115);
    for (let i = 0; i < 32; i++) {
      const a = i * Math.PI / 16;
      assert.ok(summit - heightAt(spire.x + 30 * Math.cos(a), spire.z + 30 * Math.sin(a)) > 55);
    }
    assert.ok(heightAt(cliff.x, cliff.z) > 70);
    assert.ok(heightAt(cliff.x + 14, cliff.z) - heightAt(cliff.x + 28, cliff.z) > 45);
    assert.ok(heightAt(ridge.x, ridge.z) > 75);
    assert.ok(heightAt(ridge.x - 16, ridge.z + 18) > 65);
    assert.equal(clearance(spire.x, summit + 7, spire.z), 7);
    assert.equal(clearance(riverX(168), 4, 168), 4);
    assert.equal(clearance(lake.x, 4, lake.z), 4);
  }
});

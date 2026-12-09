const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function loadScript(file) {
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {window});
  return window;
}

test('embedded core matches catalogue assemblies, row counts and render budgets', t => {
  const {TURBOFAN_SPEC: spec} = loadScript('data/engine-spec.js');
  const {TURBOFAN_GLTF: encoded} = loadScript('assets/engine-model.js');
  assert.ok(encoded.length <= 20_000_000);
  const glb = Buffer.from(encoded, 'base64');
  assert.equal(glb.toString('ascii', 0, 4), 'glTF');
  assert.equal(glb.readUInt32LE(4), 2);
  assert.equal(glb.readUInt32LE(8), glb.length);
  const doc = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
  const nodes = new Map(doc.nodes.map(node => [node.name, node]));
  for (const {id} of spec.parts) {
    assert.ok(nodes.get(id)?.children.length, id);
  }
  function instances(node) {
    const attributes = node.extensions?.EXT_mesh_gpu_instancing?.attributes;
    return attributes ? doc.accessors[attributes.ROTATION].count : 1;
  }
  for (const [id, stages] of Object.entries(spec.bladesPerStage)) {
    stages.value.forEach((count, i) => {
      assert.equal(instances(nodes.get(`${id}-rotor-${i+1}`)), count);
      if (id === 'hpc') assert.ok(instances(nodes.get(`hpc-stator-${i+1}`)) > 1);
    });
  }
  for (const run of ['fuel', 'oil', 'air', 'wire-loom']) {
    const assembly = nodes.get(run === 'wire-loom' ? 'wiring-harness' : 'plumbing');
    const names = assembly.children.map(index => doc.nodes[index].name);
    for (const suffix of ['run', 'clamp-1', 'bracket-1']) assert.ok(names.includes(`${run}-${suffix}`));
  }
  assert.ok(instances(nodes.get('joint-fasteners')) > 1);
  assert.ok(instances(nodes.get('bypass-stators')) > 1);
  let triangles = 0, draws = 0;
  for (const node of doc.nodes.filter(node => node.mesh !== undefined)) {
    for (const primitive of doc.meshes[node.mesh].primitives) {
      triangles += instances(node) * doc.accessors[primitive.indices].count / 3;
      draws++;
    }
  }
  assert.ok(triangles > 0 && triangles <= 1_500_000);
  assert.ok(draws <= 300);
  t.diagnostic(`${triangles} instanced triangles, ${draws} primitives, ${glb.length} GLB bytes`);
});

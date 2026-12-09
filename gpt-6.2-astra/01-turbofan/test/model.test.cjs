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

async function assembledScene() {
  const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js');
  const bytes = Uint8Array.from(Buffer.from(loadScript('assets/engine-model.js').TURBOFAN_GLTF, 'base64'));
  const {scene} = await new GLTFLoader().parseAsync(bytes.buffer, '');
  scene.updateMatrixWorld(true);
  return scene;
}

for (const assembly of ['outlet-guide-vanes', 'plumbing', 'wiring-harness']) {
  test(`${assembly} clears the assembled rotor swept volumes`, async () => {
    const {Box3, Vector3, Matrix4} = await import('three');
    const scene = await assembledScene();
    const rotors = [];
    const fixed = [];
    scene.traverse(mesh => {
      if (!mesh.isMesh) return;
      const rotor = /-rotor-\d+$|-drum$/.test(mesh.name);
      if (!rotor && mesh.parent.name !== assembly) return;
      // A row is repeated by rotation about X. Evaluate its representative
      // instance; axial extent and distance to the shaft are invariant.
      const transform = new Matrix4();
      if (mesh.isInstancedMesh) mesh.getMatrixAt(0, transform);
      transform.premultiply(mesh.matrixWorld);
      const vertices = [];
      const bounds = new Box3();
      let radius = 0;
      const positions = mesh.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        const p = new Vector3().fromBufferAttribute(positions, i).applyMatrix4(transform);
        vertices.push(p);
        bounds.expandByPoint(p);
        radius = Math.max(radius, Math.hypot(p.y, p.z));
      }
      if (rotor) {
        rotors.push({name: mesh.name, bounds, radius});
      } else {
        const indices = mesh.geometry.index.array;
        for (let i = 0; i < indices.length; i += 3) {
          const triangle = [vertices[indices[i]], vertices[indices[i+1]], vertices[indices[i+2]]];
          fixed.push({name: mesh.name, bounds: new Box3().setFromPoints(triangle)});
        }
      }
    });
    assert.ok(fixed.length && rotors.length);
    for (const part of fixed) {
      const {min, max} = part.bounds;
      // The triangle lies inside its box, including its interior.
      const inner = Math.hypot(Math.max(0, min.y, -max.y), Math.max(0, min.z, -max.z));
      for (const rotor of rotors) {
        if (max.x < rotor.bounds.min.x || min.x > rotor.bounds.max.x) continue;
        assert.ok(inner > rotor.radius, `${part.name} intersects the swept envelope of ${rotor.name}`);
      }
    }
  });
}

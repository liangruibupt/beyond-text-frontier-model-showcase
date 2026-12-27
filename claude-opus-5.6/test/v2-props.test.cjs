const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const caseDir = path.join(__dirname, '../01-qianli-jiangshan-threejs');
require('../01-qianli-jiangshan-threejs/vendor/three-bundle.js');
const props = require('../01-qianli-jiangshan-threejs/props.js');
const { cameraAt } = require('../01-qianli-jiangshan-threejs/camera.js');
const { DURATION, QUALITY } = require('../01-qianli-jiangshan-threejs/timeline.js');
const firstEdition = require('../01-qianli-jiangshan/terrain.js');

const { THREE } = globalThis.THREE_BUNDLE;
const { WING_LIMITS } = props;
const plain = value => JSON.parse(JSON.stringify(value));
const times = Array.from({ length: DURATION * 10 + 1 }, (_, i) => i / 10);

// A river between rolling banks, with cliffs, and holes that are not finite.
const river = z => 40 * Math.sin(z / 150);
function stubHeight(x, z) {
  if (Math.hypot(x - 100, z - 440) < 12) return NaN;
  const inland = Math.abs(x - river(z)) - 35;
  const cliff = Math.sin(x / 40) * Math.sin(z / 55) > 0.7 ? 90 : 0;
  return inland < 0 ? Math.max(-6, inland / 2) : Math.min(8, inland / 3) + inland * 0.05 + 2 * Math.sin(x / 30 + z / 40) + (inland > 30 ? cliff : 0);
}
const worlds = {
  stub: { height: stubHeight, river, waterLevel: 0 },
  'raised water': { height: (x, z) => stubHeight(x, z) + 50, river, waterLevel: 50 },
  // Stands in for this edition's terrain, which has the same layout.
  'first edition': { height: firstEdition.groundHeight, river: firstEdition.riverCenter, waterLevel: 0 }
};
const placed = Object.fromEntries(Object.entries(worlds).map(([name, { height, river: riverFn, waterLevel }]) =>
  [name, props.placements(height, riverFn, { waterLevel })]));
const around = (x, z, radius) => Array.from({ length: 16 }, (_, i) =>
  [x + radius * Math.cos(i * Math.PI / 8), z + radius * Math.sin(i * Math.PI / 8)]);

function assertFinite(value, label) {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), label);
  else for (const [key, item] of Object.entries(value)) assertFinite(item, `${label}.${key}`);
}
function matrices(object) {
  object.updateMatrixWorld(true);
  const result = [];
  object.traverse(node => result.push(...node.matrixWorld.elements, ...node.instanceMatrix?.array ?? []));
  return result;
}

test('high quality has more cranes than low, and low is a subset of high', () => {
  const [high, low] = ['high', 'low'].map(quality => props.createCranes(THREE, quality));
  assert.equal(high.count, QUALITY.high.craneCount);
  assert.equal(low.count, QUALITY.low.craneCount);
  assert.ok(high.count > low.count);
  for (const cranes of [high, low]) {
    assert.equal(cranes.poseAt(0).length, cranes.count);
    for (const mesh of cranes.object.children) assert.equal(mesh.count, cranes.count, mesh.name);
  }
  assert.deepEqual(high.poseAt(77).slice(0, low.count), low.poseAt(77));
  assert.deepEqual(props.createCranes(THREE, QUALITY.low).poseAt(77), low.poseAt(77));
  for (const quality of ['medium', 'toString', undefined, {}]) assert.throws(() => props.createCranes(THREE, quality), RangeError);
});

test('cranes are finite with wing angles inside the limits for the whole film', () => {
  const cranes = props.createCranes(THREE, 'high');
  const seen = { shoulder: [], elbow: [], wrist: [] };
  for (const t of times) {
    for (const pose of cranes.poseAt(t)) {
      assertFinite(pose, `t=${t}`);
      for (const [joint, { min, max }] of Object.entries(WING_LIMITS)) {
        assert.ok(pose[joint] >= min && pose[joint] <= max, `${joint} ${pose[joint]} at t=${t}`);
        seen[joint].push(pose[joint]);
      }
    }
  }
  for (const [joint, angles] of Object.entries(seen)) {
    const [low, high] = [angles.reduce((a, b) => Math.min(a, b)), angles.reduce((a, b) => Math.max(a, b))];
    assert.ok(high - low > 0.35, `${joint} moves by only ${high - low}`);
  }
});

test('each crane both flaps and glides', () => {
  const cranes = props.createCranes(THREE, 'high');
  const seconds = Array.from({ length: 30 }, (_, second) =>
    Array.from({ length: 20 }, (_, i) => cranes.poseAt(second * 2 + i / 10)));
  for (let crane = 0; crane < cranes.count; crane++) {
    const strokes = seconds.map(poses => {
      const angles = poses.map(pose => pose[crane].shoulder);
      return Math.max(...angles) - Math.min(...angles);
    });
    assert.ok(Math.max(...strokes) > 0.8, `crane ${crane} never flaps`);
    assert.ok(Math.min(...strokes) < 0.15, `crane ${crane} never glides`);
  }
});

test('cranes fly forwards without jumps, and never through the camera', () => {
  const cranes = props.createCranes(THREE, 'high');
  const dt = 1 / 60;
  let before = cranes.poseAt(0);
  for (let t = dt; t <= DURATION; t += dt) {
    const now = cranes.poseAt(t);
    const { position } = cameraAt(t, firstEdition.sampleHeight);
    now.forEach((pose, i) => {
      const [dx, dy, dz] = ['x', 'y', 'z'].map(axis => pose[axis] - before[i][axis]);
      const speed = Math.hypot(dx, dy, dz) / dt;
      assert.ok(speed > 4 && speed < 24, `crane ${i} flies at ${speed} at t=${t}`);
      assert.ok((dx * Math.sin(pose.heading) + dz * Math.cos(pose.heading)) / dt > 4, `crane ${i} slides at t=${t}`);
      const distance = Math.hypot(pose.x - position.x, pose.y - position.y, pose.z - position.z);
      assert.ok(distance > 12, `crane ${i} is ${distance} from the camera at t=${t}`);
    });
    before = now;
  }
});

test('the wing joints form a chain, mirrored left and right', () => {
  const cranes = props.createCranes(THREE, 'low');
  const names = cranes.object.children.map(({ name }) => name);
  assert.deepEqual([...names].sort(), ['body', 'head', 'leftElbow', 'leftShoulder', 'leftWrist', 'legs', 'neck',
    'rightElbow', 'rightShoulder', 'rightWrist']);
  const at = (name, i) => {
    const matrix = new THREE.Matrix4();
    cranes.object.children[names.indexOf(name)].getMatrixAt(i, matrix);
    return new THREE.Vector3().setFromMatrixPosition(matrix);
  };
  const wrists = new Set();
  for (const t of [0, 0.4, 20, 90.3, 180]) {
    cranes.update(t);
    cranes.poseAt(t).forEach(({ x, y, z, scale }, i) => {
      assert.ok(at('body', i).distanceTo(new THREE.Vector3(x, y, z)) < 1e-3);
      const inverse = new THREE.Matrix4();
      cranes.object.children[names.indexOf('body')].getMatrixAt(i, inverse);
      inverse.invert();
      const [left, right] = ['leftWrist', 'rightWrist'].map(name => at(name, i).applyMatrix4(inverse));
      assert.ok(Math.abs(left.x + right.x) + Math.abs(left.y - right.y) + Math.abs(left.z - right.z) < 1e-3);
      for (const side of ['left', 'right']) {
        const lengths = [at(`${side}Shoulder`, i).distanceTo(at(`${side}Elbow`, i)), at(`${side}Elbow`, i).distanceTo(at(`${side}Wrist`, i))];
        assert.ok(lengths.every(length => length / scale > 1 && length / scale < 1.5), `bones ${lengths}`);
      }
      wrists.add(left.y.toFixed(3));
    });
  }
  assert.ok(wrists.size > 20);
});

test('flocks rise to clear higher ground', () => {
  const ground = (x, z) => 280 + 30 * Math.sin(x / 40) * Math.sin(z / 50);
  const cranes = props.createCranes(THREE, 'high', ground);
  for (const t of times) {
    for (const { x, y, z } of cranes.poseAt(t)) assert.ok(y - ground(x, z) > 15, `${y - ground(x, z)} at t=${t}`);
  }
});

test('cranes and boats depend only on absolute time', () => {
  const makers = [() => props.createCranes(THREE, 'low'), () => props.createFishingBoat(THREE, 1)];
  for (const make of makers) {
    const [a, b] = [make(), make()];
    const some = [0, 12.3, 55, 90.5, 135, 180];
    const forward = some.map(t => { a.update(t); return [plain(a.poseAt(t)), matrices(a.object)]; });
    const backward = [...some].reverse().map(t => { b.update(t); return [plain(b.poseAt(t)), matrices(b.object)]; }).reverse();
    assert.deepEqual(forward, backward);
    assertFinite(forward, 'matrices');
    assert.deepEqual(a.poseAt(-5), a.poseAt(0));
    assert.deepEqual(a.poseAt(500), a.poseAt(180));
    assert.throws(() => a.poseAt(NaN), TypeError);
  }
});

test('the boat bobs gently without leaving its place, and carries a fisherman', () => {
  const boat = props.createFishingBoat(THREE, 2);
  assert.ok(boat.object.getObjectByName('fisherman') && boat.object.getObjectByName('hull'));
  const heights = times.map(t => {
    const pose = boat.poseAt(t);
    assertFinite(pose, `t=${t}`);
    assert.ok(Math.abs(pose.y) < 0.2 && Math.abs(pose.pitch) < 0.03 && Math.abs(pose.roll) < 0.05, `t=${t}`);
    return pose.y;
  });
  assert.ok(Math.max(...heights) - Math.min(...heights) > 0.15);
  boat.object.position.set(3, 4, 5);
  boat.update(33);
  assert.deepEqual(boat.object.position.toArray(), [3, 4, 5]);
});

test('models are repeatable, finite and of the expected size', () => {
  // [least, greatest] width, top, and bottom
  const models = {
    createPavilion: { width: [15, 19], top: [16, 19], bottom: [-4.5, -3] },
    createArchBridge: { width: [100, 102], top: [13, 15], bottom: [-12, -12] },
    createPine: { width: [3, 9], top: [7, 10], bottom: [-1.5, 0] }
  };
  for (const [name, { width, top, bottom }] of Object.entries(models)) {
    const [a, b] = [props[name](THREE, 7), props[name](THREE, 7)];
    for (const key of ['position', 'normal', 'color']) {
      assert.ok(a.geometry.attributes[key].array.every(Number.isFinite), `${name} ${key}`);
      assert.deepEqual(a.geometry.attributes[key].array, b.geometry.attributes[key].array);
    }
    a.geometry.computeBoundingBox();
    const { min, max } = a.geometry.boundingBox;
    for (const [value, [least, greatest]] of [[max.x - min.x, width], [max.y, top], [min.y, bottom]]) {
      assert.ok(value >= least - 1e-6 && value <= greatest + 1e-6, `${name}: ${value} is not in ${least}..${greatest}`);
    }
  }
  const shape = seed => props.createPine(THREE, seed).geometry.attributes.position.array;
  assert.notDeepEqual(shape(1), shape(2));
});

test('the eaves of the pavilion turn up at the corners', () => {
  const { array } = props.createPavilion(THREE).geometry.attributes.position;
  let [middle, corner] = [Infinity, -Infinity];
  for (let i = 0; i < array.length; i += 3) {
    const [x, y, z] = array.slice(i, i + 3);
    if (y > 11) continue; // the lower roof only
    if (Math.abs(x) < 1 && Math.abs(z) > 7.3) middle = Math.min(middle, y);
    if (Math.abs(x) > 7.9 && Math.abs(z) > 7.9) corner = Math.max(corner, y);
  }
  assert.ok(corner - middle > 1.5, `corner ${corner}, middle ${middle}`);
});

for (const [name, { height, river: riverFn, waterLevel }] of Object.entries(worlds)) {
  const { pavilions, bridge, boats, pineClusters } = placed[name];

  test(`${name}: props are finite and repeatable`, () => {
    assertFinite(placed[name], name);
    assert.deepEqual(props.placements(height, riverFn, { waterLevel }), placed[name]);
    assert.ok(pavilions.length >= 3, `${pavilions.length} pavilions`);
    assert.ok(boats.length >= 4, `${boats.length} boats`);
    assert.ok(pineClusters.length >= 30, `${pineClusters.length} pine clusters`);
  });

  test(`${name}: pavilions and pines stand above the water on gentle slopes`, () => {
    for (const [list, radius, relief] of [[pavilions, 7, 2.6], [pineClusters, 5, 3.5]]) {
      for (const { x, y, z } of list) {
        assert.equal(y, height(x, z));
        assert.ok(y > waterLevel);
        for (const [atX, atZ] of around(x, z, radius)) {
          assert.ok(height(atX, atZ) > waterLevel, 'water under the edge');
          assert.ok(Math.abs(height(atX, atZ) - y) < relief, `ground ${height(atX, atZ) - y} off at ${x}, ${z}`);
        }
      }
    }
  });

  test(`${name}: the bridge joins dry banks across the river`, () => {
    const { x, y, z, rotation, length } = bridge;
    const along = [Math.cos(rotation), -Math.sin(rotation)];
    const ground = share => height(x + along[0] * length * share, z + along[1] * length * share);
    for (const end of [-0.5, 0.5]) {
      assert.ok(ground(end) > waterLevel && ground(end) <= y);
      assert.ok(y - ground(end) < 4, `road is ${y - ground(end)} above the bank`);
    }
    assert.ok(ground(0) < waterLevel);
    assert.ok(Math.abs(bridge.scale * 100 - length) < 1e-9);
  });

  test(`${name}: boats float clear of the banks, the bridge and each other`, () => {
    for (const { x, y, z } of boats) {
      assert.equal(y, waterLevel);
      for (const [atX, atZ] of around(x, z, 7)) assert.ok(height(atX, atZ) < waterLevel, `aground at ${x}, ${z}`);
      assert.ok(Math.hypot(x - bridge.x, z - bridge.z) > bridge.length / 2);
      for (const other of boats) assert.ok(other.x === x || Math.hypot(x - other.x, z - other.z) > 15);
    }
  });

  test(`${name}: pines grow on dry ground clear of the pavilions`, () => {
    const pines = props.placePines(height, pineClusters, { waterLevel });
    assertFinite(pines, name);
    assert.deepEqual(props.placePines(height, pineClusters, { waterLevel }), pines);
    assert.ok(pines.length > 200, `${pines.length} pines`);
    for (const { x, y, z } of pines) {
      assert.equal(y, height(x, z));
      assert.ok(y > waterLevel);
      for (const pavilion of pavilions) assert.ok(Math.hypot(x - pavilion.x, z - pavilion.z) > 12);
    }
    const forest = props.createPineForest(THREE, pines);
    assert.ok(forest.children.length <= 4);
    assert.equal(forest.children.reduce((sum, mesh) => sum + mesh.count, 0), pines.length);
    assertFinite(matrices(forest), 'forest');
  });
}

test('impossible terrain leaves props out instead of misplacing them', () => {
  const nothing = { pavilions: [], bridge: null, boats: [], pineClusters: [] };
  assert.deepEqual(props.placements(() => NaN, () => 0), nothing);
  const { boats, ...ashore } = props.placements(() => -5, () => 0);
  assert.deepEqual({ ...ashore, boats: [] }, nothing);
  assert.equal(boats.length, 6);
  const dry = props.placements(() => 5, () => 0);
  assert.equal(dry.bridge, null);
  assert.deepEqual(dry.boats, []);
  assert.ok(dry.pavilions.length === 5 && dry.pineClusters.length > 30);
  assert.throws(() => props.placements(() => 0), TypeError);
});

test('props.js runs as a classic script and uses no unseeded randomness or clock', () => {
  const source = fs.readFileSync(path.join(caseDir, 'props.js'), 'utf8');
  assert.doesNotMatch(source, /Math\.random|Date|performance|https?:/);
  const context = vm.createContext({ console });
  for (const file of ['vendor/three-bundle.js', 'contracts/rng.js', 'timeline.js', 'props.js']) {
    vm.runInContext(fs.readFileSync(path.join(caseDir, file), 'utf8'), context, { filename: file });
  }
  const { THREE_BUNDLE, QJ } = context;
  assert.deepEqual(Object.keys(QJ.props), Object.keys(props));
  assert.deepEqual(plain(QJ.props.createCranes(THREE_BUNDLE.THREE, 'low').poseAt(100)), plain(props.createCranes(THREE, 'low').poseAt(100)));
  assert.deepEqual(plain(QJ.props.placements(stubHeight, river)), plain(placed.stub));
});

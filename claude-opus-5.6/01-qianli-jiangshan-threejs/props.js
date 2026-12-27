// Cranes, pavilion, arch bridge, pines and fishing boat, all built in code. +y is up, and models face
// +z at rotation 0 (the bridge runs along x). Static models are one Mesh each; share their geometry
// and material to place more. Angles are radians. No function here keeps state between times.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./contracts/rng.js'), require('./timeline.js'));
  } else {
    root.QJ.props = factory(root.QJ.rng, root.QJ.timeline);
  }
})(globalThis, function ({ createRng }, { QUALITY, clampTime }) {
  const TAU = Math.PI * 2;
  const { abs, atan2, cos, hypot, max, min, sign, sin } = Math;
  const lerp = (from, to, u) => from + (to - from) * u;
  const clamp = (value, low, high) => min(high, max(low, value));
  const smoothstep = (from, to, value) => {
    const u = clamp((value - from) / (to - from), 0, 1);
    return u * u * (3 - 2 * u);
  };
  const stream = seed => {
    const random = createRng(seed);
    return (from, to) => lerp(from, to, random());
  };

  // Geometry builders; at(u, v) returns a point for u and v in 0..1.
  function createKit(THREE) {
    function grid(columns, rows, at) {
      const [position, index] = [[], []];
      for (let row = 0; row <= rows; row++) {
        for (let column = 0; column <= columns; column++) {
          position.push(...at(column / columns, row / rows));
          if (row === rows || column === columns) continue;
          const a = row * (columns + 1) + column;
          index.push(a, a + 1, a + columns + 1, a + 1, a + columns + 2, a + columns + 1);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      return geometry;
    }

    // A tapering limb through [x, y, z, radius] points.
    function tube(points, sides = 5) {
      const centers = points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const rings = centers.map((center, i) => {
        const along = centers[min(i + 1, centers.length - 1)].clone().sub(centers[max(i - 1, 0)]).normalize();
        const across = new THREE.Vector3(abs(along.x) < 0.9 ? 1 : 0, 0, abs(along.x) < 0.9 ? 0 : 1).cross(along).normalize();
        return { center, across, other: along.cross(across), radius: points[i][3] };
      });
      return grid(sides, points.length - 1, (u, v) => {
        const { center, across, other, radius } = rings[Math.round(v * (rings.length - 1))];
        return center.clone().addScaledVector(across, radius * cos(u * TAU)).addScaledVector(other, radius * sin(u * TAU)).toArray();
      });
    }

    const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const lathe = (points, segments) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segments);

    // Merges [geometry, hex] parts into one vertex-coloured geometry.
    function merge(parts) {
      const arrays = { position: [], normal: [], color: [] };
      for (const [geometry, hex] of parts) {
        const part = geometry.index ? geometry.toNonIndexed() : geometry;
        const color = new THREE.Color(hex).toArray();
        for (const key of ['position', 'normal']) for (const value of part.attributes[key].array) arrays[key].push(value);
        for (let i = 0; i < part.attributes.position.count; i++) arrays.color.push(...color);
      }
      const merged = new THREE.BufferGeometry();
      for (const [key, array] of Object.entries(arrays)) merged.setAttribute(key, new THREE.Float32BufferAttribute(array, 3));
      return merged;
    }

    const material = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    function mesh(name, parts) {
      const result = new THREE.Mesh(merge(parts), material());
      result.name = name;
      return result;
    }
    return { grid, tube, box, lathe, merge, material, mesh };
  }

  // Rotation of each wing joint about the body axis; positive raises the wing.
  const range = (low, high) => Object.freeze({ min: low, max: high });
  const WING_LIMITS = Object.freeze({
    shoulder: range(-0.35, 0.75), elbow: range(-0.55, 0), wrist: range(-0.42, 0.3)
  });
  const WING_SPANS = [1.15, 1.35]; // shoulder to elbow, elbow to wrist

  // Closed loops, flown at constant speed, laid out for the world described in camera.js.
  const FLOCKS = [
    { id: 'lake', speed: 9, start: 150, loop: [[0, 62, -1000], [80, 66, -975], [115, 70, -910], [80, 68, -845], [0, 64, -820], [-80, 62, -845], [-115, 66, -910], [-80, 64, -975]] },
    { id: 'spire', speed: 13, start: 490, loop: [[95, 262, -545], [205, 280, -500], [250, 300, -390], [205, 285, -280], [95, 262, -240], [-15, 250, -290], [-60, 240, -390], [-15, 250, -490]] },
    { id: 'river', speed: 11, start: 100, loop: [[-20, 72, 665], [50, 76, 630], [80, 84, 545], [50, 92, 460], [-20, 96, 425], [-90, 92, 460], [-120, 84, 545], [-90, 76, 630]] },
    { id: 'ridge', speed: 12, start: 640, loop: [[-160, 176, 400], [-95, 184, 350], [-75, 204, 230], [-95, 220, 115], [-165, 232, 65], [-235, 234, 115], [-260, 222, 230], [-230, 192, 350]] },
    { id: 'cliff', speed: 12, start: 330, loop: [[-60, 256, 70], [30, 274, 25], [70, 290, -95], [30, 290, -210], [-60, 280, -255], [-150, 268, -210], [-190, 258, -95], [-150, 252, 25]] }
  ];

  function craneParts({ grid, tube, lathe, box }, THREE) {
    const [WHITE, BLACK, RED, HORN] = [0xfbf8ef, 0x25262b, 0xc2331f, 0x8a7f52];
    const alongZ = geometry => geometry.rotateX(Math.PI / 2);
    // u runs out along the span and v back from the leading edge.
    const panel = (side, span, lead, chord, from, to) => grid(6, 3, (u, v) => {
      const w = lerp(from, to, v);
      const scallop = to === 1 ? 0.07 * v * abs(sin(u * Math.PI * 3)) : 0;
      return [side * span * u, 0.12 * sin(w * Math.PI), lerp(...lead, u) - lerp(...chord, u) * w - scallop];
    });
    const segment = (side, span, lead, chord) => [
      [panel(side, span, lead, chord, 0, 0.62), WHITE], [panel(side, span, lead, chord, 0.62, 1), BLACK]
    ];
    const feather = (side, i) => {
      const [angle, length] = [0.1 + i * 0.21, 1.6 - i * 0.12];
      return grid(4, 2, (u, v) => {
        const along = length * u;
        const across = (v - 0.5) * 0.3 * (1 - 0.7 * u * u);
        return [side * (0.15 + along * cos(angle) - across * sin(angle)), 0.05 * sin(v * Math.PI) - i * 0.006,
          0.24 - i * 0.2 - along * sin(angle) - across * cos(angle)];
      });
    };
    const parts = {
      body: [
        [alongZ(lathe([[0, -1.15], [0.2, -0.9], [0.4, -0.3], [0.43, 0.3], [0.27, 0.8], [0.13, 1.1], [0, 1.15]], 10)), WHITE],
        [grid(4, 2, (u, v) => [(u - 0.5) * lerp(0.4, 0.85, v), 0.08, -0.85 - v * (0.75 - abs(u - 0.5) * 0.4)]), WHITE]
      ],
      neck: [[tube([[0, 0, -0.1, 0.17], [0, -0.05, 0.4, 0.12], [0, 0, 1, 0.09], [0, 0.04, 1.6, 0.08], [0, 0, 1.95, 0.08]], 7), BLACK]],
      head: [
        [new THREE.SphereGeometry(0.15, 8, 6).scale(0.85, 0.95, 1.4), WHITE],
        [new THREE.SphereGeometry(0.1, 7, 4).scale(0.9, 0.7, 1.3).translate(0, 0.09, 0.03), RED],
        [alongZ(new THREE.ConeGeometry(0.055, 0.65, 6)).translate(0, -0.02, 0.48), HORN]
      ],
      legs: [-0.12, 0.12].flatMap(x => [
        [tube([[x, 0, 0.1, 0.06], [x, -0.03, -0.8, 0.035], [x, 0, -1.6, 0.03]]), BLACK],
        [box(0.12, 0.03, 0.4, x, 0, -1.75), BLACK]
      ])
    };
    for (const [name, side] of [['left', 1], ['right', -1]]) {
      parts[`${name}Shoulder`] = segment(side, WING_SPANS[0], [0.38, 0.55], [1.3, 1.35]);
      parts[`${name}Elbow`] = segment(side, WING_SPANS[1], [0.55, 0.36], [1.35, 1.05]);
      parts[`${name}Wrist`] = [
        [grid(3, 2, (u, v) => [side * 0.5 * u, 0.1 * sin(v * Math.PI) * (1 - u), lerp(0.36, 0.2, u) - lerp(1.05, 0.7, u) * v]), WHITE],
        ...[0, 1, 2, 3, 4].map(i => [feather(side, i), WHITE])
      ];
    }
    return parts;
  }

  // quality is a name in QUALITY or one of its profiles. With heightFn, each flock's loop is raised as
  // needed to keep every crane about 20 units above the ground.
  // poseAt(t) returns one plain record per crane; update(t) shows that moment on object.
  function createCranes(THREE, quality, heightFn) {
    const profile = typeof quality === 'string' && Object.hasOwn(QUALITY, quality) ? QUALITY[quality] : quality;
    const count = profile?.craneCount;
    if (!Number.isInteger(count) || count < 1) {
      throw new RangeError(`quality must be a profile or one of ${Object.keys(QUALITY).join(', ')}`);
    }
    const kit = createKit(THREE);

    const flocks = FLOCKS.map(flock => {
      const curve = new THREE.CatmullRomCurve3(flock.loop.map(point => new THREE.Vector3(...point)), true);
      return { ...flock, curve, length: curve.getLength(), lift: 0 };
    });
    // Crane i is the same bird whatever the count, so low quality shows a subset of high.
    const birds = Array.from({ length: count }, (_, i) => {
      const pick = stream(`crane/${i}`);
      const slot = Math.floor(i / flocks.length);
      const row = Math.ceil(slot / 2);
      return {
        flock: flocks[i % flocks.length],
        lateral: (slot % 2 ? 1 : -1) * row * 6.5 + pick(-1, 1), behind: row * 7.5 + pick(-1.5, 1.5), above: pick(-2.5, 2.5),
        scale: pick(1.05, 1.35), rate: pick(0.7, 0.82), phase: pick(0, TAU), rest: pick(9, 13), restPhase: pick(0, TAU)
      };
    });

    function place({ flock, lateral, behind, above }, distance) {
      const wrap = value => ((value / flock.length) % 1 + 1) % 1;
      const u = wrap(distance - behind);
      const point = flock.curve.getPointAt(u);
      const along = flock.curve.getTangentAt(u);
      const heading = atan2(along.x, along.z);
      const [back, front] = [-8, 8].map(step => flock.curve.getTangentAt(wrap(distance - behind + step)));
      const turn = atan2(back.z * front.x - back.x * front.z, back.x * front.x + back.z * front.z) / 16;
      return {
        x: point.x + lateral * cos(heading), y: point.y + above + flock.lift, z: point.z - lateral * sin(heading),
        heading, pitch: -Math.asin(clamp(along.y, -1, 1)), bank: -clamp(turn * 35, -0.5, 0.5)
      };
    }

    if (heightFn) {
      for (const bird of birds) {
        for (let distance = 0; distance < bird.flock.length; distance += 4) {
          const { x, y, z } = place(bird, distance);
          bird.flock.lift += max(0, heightFn(x, z) + 20 - y);
        }
      }
    }

    function poseAt(t) {
      const time = clampTime(t);
      return birds.map(bird => {
        const beat = TAU * bird.rate * time + bird.phase;
        // Bursts of flapping between glides, when only a slight tremor is left.
        const effort = lerp(0.06, 1, smoothstep(-0.2, 0.6, sin(TAU * time / bird.rest + bird.restPhase)));
        const at = place(bird, bird.flock.start + bird.flock.speed * time);
        return {
          ...at, y: at.y + bird.scale * (0.6 * sin(time * 0.4 + bird.phase) - 0.18 * effort * sin(beat)), scale: bird.scale,
          shoulder: 0.14 + effort * (0.05 + 0.5 * sin(beat)),
          elbow: -0.08 - effort * 0.42 * (0.5 + 0.5 * cos(beat)), // folds on the way up
          wrist: -0.06 - effort * 0.32 * cos(beat - 0.5), // the tips trail behind the arm
          neck: 0.05 * sin(time * 0.5 + bird.phase) + 0.03 * effort * sin(beat), head: 0.12 + 0.05 * sin(time * 0.7 + bird.phase),
          legs: 0.05 + 0.04 * effort * sin(beat - 1)
        };
      });
    }

    // One skeleton is posed for each crane in turn, and each joint's world matrix goes to its mesh.
    const joint = (parent, x, y, z) => {
      const node = new THREE.Object3D();
      node.position.set(x, y, z);
      parent?.add(node);
      return node;
    };
    const body = joint(null, 0, 0, 0);
    const neck = joint(body, 0, 0.08, 1);
    const joints = { body, neck, head: joint(neck, 0, 0, 1.95), legs: joint(body, 0, -0.12, -0.75) };
    for (const [name, side] of [['left', 1], ['right', -1]]) {
      const shoulder = joints[`${name}Shoulder`] = joint(body, side * 0.25, 0.2, 0.1);
      const elbow = joints[`${name}Elbow`] = joint(shoulder, side * WING_SPANS[0], 0, 0);
      joints[`${name}Wrist`] = joint(elbow, side * WING_SPANS[1], 0, 0);
    }
    body.rotation.order = 'YXZ';

    const object = new THREE.Group();
    object.name = 'cranes';
    const material = kit.material();
    const meshes = Object.entries(craneParts(kit, THREE)).map(([name, parts]) => {
      const mesh = new THREE.InstancedMesh(kit.merge(parts), material, count);
      mesh.name = name;
      mesh.frustumCulled = false; // the flocks move out of any bounds computed once
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      object.add(mesh);
      return mesh;
    });

    function update(t) {
      poseAt(t).forEach((pose, i) => {
        body.position.set(pose.x, pose.y, pose.z);
        body.rotation.set(pose.pitch, pose.heading, pose.bank);
        body.scale.setScalar(pose.scale);
        for (const name of ['neck', 'head', 'legs']) joints[name].rotation.x = pose[name];
        for (const [name, side] of [['left', 1], ['right', -1]]) {
          for (const part of ['Shoulder', 'Elbow', 'Wrist']) joints[name + part].rotation.z = side * pose[part.toLowerCase()];
        }
        body.updateMatrixWorld(true);
        for (const mesh of meshes) mesh.setMatrixAt(i, joints[mesh.name].matrixWorld);
      });
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    }
    update(0);
    return { object, count, poseAt, update };
  }

  // Square Song pavilion with a double roof, 17 units tall. The ground is y = 0; the plinth goes below it.
  function createPavilion(THREE) {
    const { grid, tube, box, lathe, mesh } = createKit(THREE);
    const [STONE, TIMBER, BEAM, TILE, RIDGE, GOLD] = [0xb8ab8e, 0x97392a, 0x2f6f5e, 0x2a5f6e, 0x1d3f4b, 0xc9973f];
    const parts = [[box(12.4, 5, 12.4, 0, -1.3, 0), STONE], [box(11, 1, 11, 0, 1.7, 0), 0xcabd9f]];
    for (let step = 0; step < 4; step++) parts.push([box(3.6, 1, 0.7, 0, 1.4 - step * 0.5, 5.8 + step * 0.65), STONE]);

    // One side of a roof: s in -1..1 along the eave, v from eave to top. It is concave up the slope,
    // and the eave sweeps up and outwards into each corner.
    const roof = (eave, top, y, rise) => {
      const surface = (s, v, drop = 0) => {
        const corner = (1 - v) ** 2;
        const out = lerp(eave, top, v) * (1 + 0.1 * s ** 4 * corner);
        return [s * out, y + rise * v ** 1.45 + 0.22 * eave * abs(s) ** 3.2 * corner - drop, out];
      };
      const tiles = 18;
      for (let side = 0; side < 4; side++) {
        const turned = (geometry, hex) => parts.push([geometry.rotateY(side * Math.PI / 2), hex]);
        // The first row is the edge of the eave; the rest are rows of round tiles.
        turned(grid(tiles * 4, 9, (u, v) => {
          const [x, height, z] = surface(2 * u - 1, max(0, (v * 9 - 1) / 8), v === 0 ? 0.35 : 0);
          return [x, height + (v === 0 ? 0 : 0.11 * abs(sin(u * tiles * Math.PI))), z];
        }), TILE);
        turned(grid(12, 4, (u, v) => surface(2 * u - 1, v, 0.35)), 0x7a4a34);
        const hip = [0, 0.12, 0.3, 0.5, 0.75, 1].map(v => surface(1, v, -0.12));
        const [x, height, z] = hip[0];
        turned(tube([[x + 0.55, height + 0.75, z + 0.55, 0.06], ...hip.map(point => [...point, 0.2])]), RIDGE);
      }
    };
    roof(7.4, 3.3, 7.6, 2.9);
    roof(5.4, 0.3, 11.8, 4.2);
    parts.push([box(6.4, 1.8, 6.4, 0, 10.9, 0), TIMBER]);
    parts.push([lathe([[0, 15.7], [0.55, 15.9], [0.3, 16.3], [0.5, 16.7], [0.3, 17.1], [0, 17.6]], 8), GOLD]);

    const column = (x, z, bottom, top, radius) =>
      parts.push([new THREE.CylinderGeometry(radius * 0.85, radius, top - bottom, 8).translate(x, (top + bottom) / 2, z), TIMBER]);
    for (let side = 0; side < 4; side++) {
      const angle = side * Math.PI / 2;
      const turned = (geometry, hex) => parts.push([geometry.rotateY(angle), hex]);
      turned(box(9.6, 0.5, 0.34, 0, 6.6, 4.5), BEAM);
      turned(box(9.2, 0.24, 0.26, 0, 5.9, 4.5), TIMBER);
      for (const offset of [-4.5, -1.6, 1.6]) {
        column(offset * cos(angle) + 4.5 * sin(angle), -offset * sin(angle) + 4.5 * cos(angle), 2.1, 6.9, 0.27);
      }
      // Bracket sets: arms that widen upwards to carry the eave.
      for (const offset of [-4.5, -3, -1.6, 0, 1.6, 3]) {
        for (let tier = 0; tier < 3; tier++) {
          turned(box(0.45 + tier * 0.35, 0.22, 0.5 + tier * 0.55, offset, 6.95 + tier * 0.27, 4.6 + tier * 0.16), tier % 2 ? BEAM : TIMBER);
        }
      }
      for (const offset of side ? [-3.05, 0, 3.05] : [-3.05, 3.05]) {
        turned(box(2.8, 0.16, 0.2, offset, 3.3, 4.5), TIMBER);
        turned(box(2.8, 0.14, 0.5, offset, 2.75, 4.4), 0x7c3426);
        for (const bar of [-1, -0.5, 0, 0.5, 1]) turned(box(0.09, 0.6, 0.09, offset + bar, 3, 4.5), TIMBER);
      }
      for (let bar = -2.8; bar <= 2.81; bar += 0.7) turned(box(0.12, 1.3, 0.1, bar, 10.9, 3.25), GOLD);
    }
    return mesh('pavilion', parts);
  }

  // Stone bridge along x. Its road meets the banks at y = 0 and the piers go down to y = -12.
  const BRIDGE_LENGTH = 100;
  function createArchBridge(THREE) {
    const { tube, box, mesh } = createKit(THREE);
    const half = BRIDGE_LENGTH / 2;
    const depth = 8;
    const road = x => 12 * (1 - (x / half) ** 2);
    const [STONE, PALE] = [0xb9ab8d, 0xd6caae];
    const wall = new THREE.Shape().moveTo(-half, -12).lineTo(half, -12);
    for (let i = 0; i <= 40; i++) wall.lineTo(half - i * half / 20, road(half - i * half / 20));
    const parts = [];
    for (const [x, radius] of [[0, 11], [-23, 8.2], [23, 8.2], [-40.5, 4.8], [40.5, 4.8]]) {
      wall.holes.push(new THREE.Path().moveTo(x - radius, -11).lineTo(x - radius, -2)
        .absarc(x, -2, radius, Math.PI, 0, true).lineTo(x + radius, -11));
      for (const z of [-depth / 2, depth / 2]) {
        parts.push([new THREE.RingGeometry(radius, radius + 0.7, 24, 1, 0, Math.PI).translate(x, -2, z + sign(z) * 0.06), PALE]);
      }
    }
    parts.push([new THREE.ExtrudeGeometry(wall, { depth, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -depth / 2), STONE]);
    const xs = Array.from({ length: 26 }, (_, i) => -half + 4 * i);
    for (const z of [-3.7, 3.7]) {
      for (const x of xs) {
        parts.push([box(0.5, 1.9, 0.5, x, road(x) + 0.75, z), PALE]);
        parts.push([new THREE.SphereGeometry(0.34, 6, 4).translate(x, road(x) + 1.95, z), PALE]);
      }
      parts.push([tube(xs.map(x => [x, road(x) + 1.35, z, 0.22]), 4), PALE]);
      parts.push([tube(xs.map(x => [x, road(x) + 0.6, z, 0.16]), 4), STONE]);
    }
    return mesh('arch-bridge', parts);
  }

  // A leaning pine with flat layers of needles, 7 to 10 units tall; seed picks its shape.
  function createPine(THREE, seed) {
    const { grid, tube, mesh } = createKit(THREE);
    const pick = stream(`pine/${seed}`);
    const [height, lean, bend, twist] = [pick(7, 9.2), pick(0.4, 2.6), pick(0.5, 1.2) * (pick(0, 1) < 0.5 ? -1 : 1), pick(0, TAU)];
    const trunk = v => {
      const [along, across] = [lean * v * v + bend * sin(v * 4.5) * v, 0.6 * bend * sin(v * 3)];
      return [along * cos(twist) - across * sin(twist), height * v, along * sin(twist) + across * cos(twist)];
    };
    const parts = [[tube([-0.12, 0.05, 0.25, 0.45, 0.65, 0.85, 1].map(v => [...trunk(v), 0.42 * (1 - v) + 0.07])), 0x5a4032]];
    // A lens of needles with a ragged rim: rows run from the top, over the rim, to the underside.
    const pad = (x, y, z, radius, hex) => {
      const rim = Array.from({ length: 9 }, () => radius * pick(0.78, 1.15));
      parts.push([grid(9, 3, (u, v) => {
        const row = Math.round(v * 3);
        const angle = u * TAU;
        const reach = [0, 0.65, 1, 0][row] * rim[Math.round(u * 9) % 9];
        return [x + reach * cos(angle), y + radius * [0.36, 0.27, 0, -0.08][row], z + reach * sin(angle)];
      }), hex]);
    };
    const greens = [0x1c4a40, 0x235747, 0x2b664f, 0x357657];
    for (let i = 0; i < 6; i++) {
      const v = 0.38 + i * 0.1 + pick(-0.04, 0.04);
      const angle = twist + i * 2.4 + pick(-0.6, 0.6);
      const reach = lerp(2.5, 0.9, i / 5) * pick(0.6, 1.25);
      const [x, y, z] = trunk(v);
      const end = [x + reach * sin(angle), y + 0.25, z + reach * cos(angle)];
      parts.push([tube([[x, y - 0.3, z, 0.13], [...end, 0.05]], 3), 0x5a4032]);
      pad(...end, lerp(2, 1.3, i / 5) * pick(0.9, 1.1), greens[min(3, i >> 1)]);
    }
    pad(...trunk(1), 1.25, greens[3]);
    return mesh('pine', parts);
  }

  const PINE_VARIANTS = 4;

  // Trees for clusters like those of placements(), as { x, y, z, scale, rotation, variant } records.
  // A tree that lands on water or a steep slope is dropped, so a cluster can come out thinner.
  function placePines(heightFn, clusters, { waterLevel = 0, seed = 'pines' } = {}) {
    const site = createSite(heightFn, waterLevel);
    return clusters.flatMap((cluster, index) => {
      const pick = stream(`${seed}/${index}`);
      return Array.from({ length: cluster.count }, (_, i) => {
        const angle = pick(0, TAU);
        const distance = cluster.radius * Math.sqrt(pick(0, 1));
        const [x, z] = [cluster.x + distance * cos(angle), cluster.z + distance * sin(angle)];
        const [scale, rotation] = [pick(0.7, 1.3), pick(0, TAU)];
        return { x, y: heightFn(x, z), z, scale, rotation, variant: (index + i) % PINE_VARIANTS };
      }).filter(({ x, z }) => site.isLand(x, z, 1.5, 1.4));
    });
  }

  // Draws records of placePines() with one InstancedMesh per variant.
  function createPineForest(THREE, pines) {
    const forest = new THREE.Group();
    forest.name = 'pines';
    const node = new THREE.Object3D();
    for (let variant = 0; variant < PINE_VARIANTS; variant++) {
      const trees = pines.filter(pine => pine.variant === variant);
      if (!trees.length) continue;
      const { geometry, material } = createPine(THREE, variant);
      const mesh = new THREE.InstancedMesh(geometry, material, trees.length);
      trees.forEach(({ x, y, z, scale, rotation }, i) => {
        node.position.set(x, y, z);
        node.rotation.y = rotation;
        node.scale.setScalar(scale);
        node.updateMatrix();
        mesh.setMatrixAt(i, node.matrix);
      });
      forest.add(mesh);
    }
    return forest;
  }

  // A covered sampan, 12 units long, afloat on y = 0. update(t) moves only the parts inside object, so
  // object itself can be placed freely. phase keeps neighbouring boats out of step.
  function createFishingBoat(THREE, phase = 0) {
    const { grid, tube, box, lathe, mesh } = createKit(THREE);
    const beam = s => 1.4 * (1 - 0.72 * abs(s) ** 2.6);
    const sheer = s => 0.75 + 0.95 * s * s;
    const canopy = (radius, from, to) => grid(10, 6, (u, v) => {
      const angle = u * Math.PI;
      return [radius * cos(angle), 0.7 + radius * 1.15 * sin(angle), lerp(from, to, v)];
    });
    const [WOOD, DARK, MAT, STRAW, SKIN] = [0x6b4a34, 0x46301f, 0xa88a58, 0xc9ad74, 0xc99a74];
    const hull = mesh('hull', [
      [grid(8, 14, (u, v) => {
        const s = 2 * v - 1;
        const angle = u * Math.PI;
        const across = sign(cos(angle)) * abs(cos(angle)) ** 0.6;
        return [beam(s) * across * (1 - 0.2 * sin(angle)), sheer(s) - (1.25 - 0.25 * s * s) * sin(angle) ** 0.7, 6 * s];
      }), WOOD],
      [grid(2, 14, (u, v) => {
        const s = 2 * v - 1;
        return [(2 * u - 1) * beam(s) * 0.95, sheer(s) - 0.28, 6 * s];
      }), 0x8a6546],
      ...[-1, 1].map(side => [tube(Array.from({ length: 15 }, (_, i) => {
        const s = i / 7 - 1;
        return [side * beam(s), sheer(s), 6 * s, 0.08];
      }), 4), DARK]),
      [canopy(1.32, -3, 1.2), MAT], [canopy(1.38, -3.05, -2.8), DARK], [canopy(1.38, 1, 1.25), DARK],
      [tube([[0.6, 0.2, -6.6, 0.09], [0.5, 1.6, -5, 0.06], [0.4, 2.6, -3.9, 0.05]]), DARK]
    ]);
    // He sits near the bow in a straw cape and hat, with the line in the water ahead.
    const tip = [1.2, 3.6, 8.6];
    const fisherman = mesh('fisherman', [
      [box(0.9, 0.4, 0.7, 0, 0.85, 3), DARK],
      [lathe([[0.62, 0.95], [0.6, 1.3], [0.42, 1.9], [0.16, 2.2], [0, 2.22]], 9).translate(0, 0, 3), 0x8d7a4c],
      [new THREE.SphereGeometry(0.24, 8, 6).translate(0, 2.4, 3.05), SKIN],
      [new THREE.ConeGeometry(0.78, 0.45, 12).translate(0, 2.72, 3.05), STRAW],
      ...[-1, 1].flatMap(side => [
        [tube([[side * 0.4, 1.85, 3.05, 0.13], [side * 0.42, 1.45, 3.45, 0.11], [0.12, 1.55, 3.85 + side * 0.12, 0.08]]), 0x3d5a63],
        [tube([[side * 0.25, 0.95, 3.2, 0.17], [side * 0.3, 1.15, 3.9, 0.14], [side * 0.3, 0.75, 4.2, 0.1]]), 0x34454c]
      ]),
      [tube([[0.05, 1.35, 3.4, 0.045], [0.5, 2.5, 5.6, 0.035], [0.9, 3.25, 7.3, 0.025], [...tip, 0.015]], 4), 0x7c6a3c],
      [tube([[...tip, 0.012], [1.25, -0.4, 8.8, 0.012]], 3), 0xe8e2d0]
    ]);
    const object = new THREE.Group();
    object.name = 'fishing-boat';
    const afloat = new THREE.Group();
    afloat.add(hull, fisherman);
    object.add(afloat);

    function poseAt(t) {
      const time = clampTime(t);
      return {
        y: 0.12 * sin(time * 0.8 + phase) + 0.05 * sin(time * 1.7 + 2 * phase),
        pitch: 0.018 * sin(time * 0.6 + 2 * phase), roll: 0.035 * sin(time * 0.9 + phase + 1)
      };
    }
    function update(t) {
      const { y, pitch, roll } = poseAt(t);
      afloat.position.y = y;
      afloat.rotation.set(pitch, 0, roll);
    }
    update(0);
    return { object, poseAt, update };
  }

  const SHORE = 1.2; // least height of building ground above the water

  // Both checks compare the centre with a ring round it, so they also reject heights that are not finite.
  function createSite(heightFn, waterLevel) {
    const ring = (x, z, radius) =>
      Array.from({ length: 8 }, (_, i) => heightFn(x + radius * cos(i * TAU / 8), z + radius * sin(i * TAU / 8)));
    return {
      isLand(x, z, radius, relief) {
        const y = heightFn(x, z);
        return y >= waterLevel + SHORE
          && ring(x, z, radius).every(height => height >= waterLevel + SHORE && abs(height - y) <= relief);
      },
      isWater: (x, z, radius) => [heightFn(x, z), ...ring(x, z, radius)].every(height => height <= waterLevel - 0.5)
    };
  }

  // The nearest valid point to (x, z), searched along a spiral out to about 150 units.
  function nearest(x, z, isValid) {
    for (let i = 0; i < 2500; i++) {
      const [distance, angle] = [3 * Math.sqrt(i), i * 2.399963];
      const point = { x: x + distance * cos(angle), z: z + distance * sin(angle) };
      if (isValid(point.x, point.z)) return point;
    }
    return null;
  }

  const DEFAULT_BOUNDS = Object.freeze({ minX: -700, maxX: 700, minZ: -1250, maxZ: 850 });
  // [units from the river's centre, z, scale]
  const PAVILION_SITES = [[64, 440, 1.15], [-95, 330, 0.9], [90, 40, 0.9], [-80, -640, 1], [95, -985, 1.1]];
  // [share of the way from the river's centre to its bank, z]
  const BOAT_SITES = [[-0.35, 690], [0.4, 640], [-0.3, 490], [0.3, 350], [-0.35, -860], [0.4, -915]];

  // Where to put everything, on pure functions heightFn(x, z) -> ground y (below waterLevel under
  // water) and riverFn(z) -> x of the river's centre. Every record has x, y, z, rotation and scale,
  // or for pineClusters x, y, z, radius and count. A prop with no valid ground nearby is left out, and
  // bridge is null if no crossing is found. Boats sit on the water; the bridge's road ends on its banks.
  function placements(heightFn, riverFn, { waterLevel = 0, bounds = DEFAULT_BOUNDS, seed = 'placements' } = {}) {
    if (typeof heightFn !== 'function' || typeof riverFn !== 'function') {
      throw new TypeError('heightFn (x, z) => y and riverFn z => x must be functions');
    }
    const site = createSite(heightFn, waterLevel);
    const course = z => (riverFn(z + 2) - riverFn(z - 2)) / 4;
    // Distance from the river's centre to dry ground in direction (dx, dz), or Infinity.
    const bankFrom = (z, dx, dz) => {
      for (let distance = 0; distance <= 110; distance++) {
        if (heightFn(riverFn(z) + dx * distance, z + dz * distance) >= waterLevel + SHORE) return distance;
      }
      return Infinity;
    };

    // The narrowest crossing with level banks, on the reach the camera flies over.
    let bridge = null;
    let best = Infinity;
    for (let z = 520; z <= 600; z += 4) {
      const angle = Math.atan(course(z));
      const [dx, dz] = [cos(angle), -sin(angle)];
      const [right, left] = [bankFrom(z, dx, dz), bankFrom(z, -dx, -dz)];
      if (!(right + left > 0 && right + left < Infinity)) continue;
      const middle = (right - left) / 2;
      const length = right + left + 6; // 3 units into each bank
      const [x, centerZ] = [riverFn(z) + dx * middle, z + dz * middle];
      const ends = [-0.5, 0.5].map(end => heightFn(x + dx * end * length, centerZ + dz * end * length));
      const cost = length + 5 * abs(ends[0] - ends[1]);
      if (!(cost < best && min(...ends) > waterLevel)) continue;
      best = cost;
      bridge = { x, y: max(...ends), z: centerZ, rotation: angle, scale: length / BRIDGE_LENGTH, length };
    }
    const clearOfBridge = (x, z, gap) => !bridge || hypot(x - bridge.x, z - bridge.z) > bridge.length / 2 + gap;

    const pavilions = [];
    for (const [offset, z, scale] of PAVILION_SITES) {
      const found = nearest(riverFn(z) + offset, z, (x, atZ) => site.isLand(x, atZ, 8 * scale, 2 * scale)
        && clearOfBridge(x, atZ, 12) && pavilions.every(other => hypot(x - other.x, atZ - other.z) > 40));
      if (!found) continue;
      // The steps, on +z, face the river.
      pavilions.push({ ...found, y: heightFn(found.x, found.z), rotation: atan2(riverFn(found.z) - found.x, 30), scale });
    }

    const pick = stream(seed);
    const boats = [];
    for (const [share, z] of BOAT_SITES) {
      const reach = min(bankFrom(z, sign(share), 0), 110);
      const found = nearest(riverFn(z) + share * reach, z, (x, atZ) => site.isWater(x, atZ, 9)
        && clearOfBridge(x, atZ, 10) && boats.every(other => hypot(x - other.x, atZ - other.z) > 22));
      const [turn, phase] = [pick(-0.3, 0.3) + (pick(0, 1) < 0.5 ? Math.PI : 0), pick(0, TAU)];
      if (found) boats.push({ ...found, y: waterLevel, rotation: Math.atan(course(found.z)) + turn, scale: 1, phase });
    }

    const pineClusters = [];
    for (let i = 0; i < 6000 && pineClusters.length < 60; i++) {
      const z = pick(bounds.minZ + 30, bounds.maxZ - 30);
      const x = clamp(riverFn(z) + (pick(-1, 1) + pick(-1, 1)) * 190, bounds.minX + 30, bounds.maxX - 30);
      const [radius, count] = [pick(10, 22), Math.round(pick(8, 22))];
      if (!site.isLand(x, z, 6, 3) || !clearOfBridge(x, z, radius + 4)) continue;
      if (pavilions.some(other => hypot(x - other.x, z - other.z) < radius + 15)) continue;
      if (pineClusters.some(other => hypot(x - other.x, z - other.z) < radius + other.radius)) continue;
      pineClusters.push({ x, y: heightFn(x, z), z, radius, count });
    }
    return { pavilions, bridge, boats, pineClusters };
  }

  return Object.freeze({
    WING_LIMITS, createCranes, createPavilion, createArchBridge, createPine, placePines, createPineForest,
    createFishingBoat, placements
  });
});

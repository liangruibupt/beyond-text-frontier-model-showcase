(function (root) {
  'use strict';

  function create(THREE) {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const points = [
      [-70, 4, 22], [-61, 4, 22], [-51, 4, 22], [-40, 6, 20],
      [-28, 10, 12], [-25, 13, 1], [-14, 14, -8], [-1, 13, -8],
      [13, 10, -4], [25, 8, -8], [37, 8, -15], [49, 8, -22],
      [61, 8, -29], [69, 6, -32], [78, 6, -32],
    ].map(([x, y, z]) => V(x, y, z));
    const curve = new THREE.CatmullRomCurve3(points);
    curve.arcLengthDivisions = 1400;
    const length = curve.getLength();
    const distances = curve.getLengths();
    const atKnot = index => distances[index * 100];
    const bridgeStart = atKnot(9);
    const bridgeEnd = atKnot(12);
    const sections = [
      [atKnot(2), 'straight'], [atKnot(4), 'climb'], [atKnot(7), 'banked-curve'],
      [bridgeStart, 'descent'], [bridgeEnd, 'sea-bridge'], [atKnot(13), 'descent'],
      [Infinity, 'straight'],
    ];
    const sectionAt = d => sections.find(([end]) => d < end)[1];
    const unit = d => THREE.MathUtils.clamp(d / length, 0, 1);
    const worldUp = V(0, 1, 0);

    function curvature(d) {
      const before = curve.getTangentAt(unit(d - 0.6));
      const after = curve.getTangentAt(unit(d + 0.6));
      const turn = Math.atan2(before.z * after.x - before.x * after.z,
        before.x * after.x + before.z * after.z);
      const span = (unit(d + 0.6) - unit(d - 0.6)) * length;
      return span > 0 ? turn / span : 0;
    }

    function safeSpeedAt(d) {
      // Lateral acceleration = speed squared / radius. Convert m/s to km/h.
      return Math.min(68, 3.6 * Math.sqrt(1.6 / Math.max(0.0001, Math.abs(curvature(d)))));
    }

    function frame(d) {
      const forward = curve.getTangentAt(unit(d));
      const right = forward.clone().cross(worldUp).normalize();
      const bank = THREE.MathUtils.clamp(-curvature(d) * 2.6, -0.19, 0.19);
      right.applyAxisAngle(forward, bank);
      const up = right.clone().cross(forward);
      const center = curve.getPointAt(unit(d));
      return { forward, right, up, point: (x, y) => center.clone().addScaledVector(right, x).addScaledVector(up, y) };
    }

    const mesh = new THREE.Group();
    mesh.name = 'Saltlight Terminus – Mango Tide';
    const material = (color, metalness = 0) =>
      new THREE.MeshStandardMaterial({ color, metalness, roughness: 0.68 });
    const railSteel = material(0xc8d4c9, 0.32);
    const timber = material(0xa96d45);
    const girder = material(0x365955, 0.14);
    const truss = material(0x69938a, 0.18);
    const stone = material(0xc29b78);
    const samples = Math.ceil(length / 0.55);
    const frames = Array.from({ length: samples + 1 }, (_, i) => frame(i * length / samples));

    // Sweep a rectangular section continuously along the banked local frame.
    function ribbon(name, offset, level, width, height, finish) {
      const vertices = [], indices = [];
      const corners = [[-1,-1], [-1,1], [1,1], [1,-1]];
      for (const f of frames) {
        for (const [x, y] of corners) {
          vertices.push(...f.point(offset + x * width / 2, level + y * height / 2).toArray());
        }
      }
      for (let i = 0; i < samples; i++) {
        for (let side = 0; side < 4; side++) {
          const a = i * 4 + side, b = i * 4 + (side + 1) % 4;
          indices.push(a, b, a + 4, b, b + 4, a + 4);
        }
      }
      const last = samples * 4;
      indices.push(0, 2, 1, 0, 3, 2, last, last + 1, last + 2, last, last + 2, last + 3);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const member = new THREE.Mesh(geometry, finish);
      member.name = name;
      mesh.add(member);
    }

    for (const side of [-1, 1]) {
      ribbon('rail', side * 0.78, -0.075, 0.16, 0.15, railSteel);
      ribbon('deck stringer', side * 0.91, -0.49, 0.23, 0.45, girder);
    }

    const box = new THREE.BoxGeometry();
    function batch(name, finish, matrices) {
      const members = new THREE.InstancedMesh(box, finish, matrices.length);
      members.name = name;
      matrices.forEach((matrix, i) => members.setMatrixAt(i, matrix));
      mesh.add(members);
    }
    const sleepers = [];
    for (let d = 0; d <= length; d += 0.86) {
      const f = frame(d);
      sleepers.push(new THREE.Matrix4().makeBasis(f.right, f.up, f.forward.negate())
        .scale(V(2.42, 0.19, 0.27)).setPosition(f.point(0, -0.235)));
    }
    batch('timber sleepers', timber, sleepers);

    function beam(a, b, width, depth) {
      const axis = b.clone().sub(a);
      const height = axis.length();
      const rotation = new THREE.Quaternion().setFromUnitVectors(worldUp, axis.normalize());
      return new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), rotation, V(width, height, depth));
    }

    const steelwork = [], piers = [];
    const pierDistances = [];
    for (let d = 1; d < bridgeStart - 4; d += 8) pierDistances.push(d);
    for (let i = 0; i <= 3; i++) pierDistances.push(bridgeStart + (bridgeEnd - bridgeStart) * i / 3);
    for (let d = bridgeEnd + 6; d < length; d += 8) pierDistances.push(d);
    for (const d of pierDistances) {
      const f = frame(d);
      const head = f.point(0, -1.1), foot = head.clone();
      foot.y = -8;
      piers.push(beam(foot, head, 1.05, 1.35));
      for (const side of [-1, 1]) {
        steelwork.push(beam(f.point(0, -2.65), f.point(side * 1.05, -0.60), 0.30, 0.34));
      }
    }
    batch('sandstone piers', stone, piers);
    const bays = 12;
    for (let i = 0; i < bays; i++) {
      const a = frame(bridgeStart + (bridgeEnd - bridgeStart) * i / bays);
      const b = frame(bridgeStart + (bridgeEnd - bridgeStart) * (i + 1) / bays);
      for (const side of [-1, 1]) {
        const x = side * 1.05;
        steelwork.push(beam(a.point(x, -2.25), b.point(x, -2.25), 0.22, 0.23));
        steelwork.push(beam(a.point(x, i % 2 ? -0.65 : -2.25),
          b.point(x, i % 2 ? -2.25 : -0.65), 0.19, 0.19));
      }
    }
    batch('bridge chords and braces', truss, steelwork);
    return { curve, length, sectionAt, safeSpeedAt, mesh };
  }

  root.CloudTramTrack = { create };
})(typeof window === 'undefined' ? globalThis : window);

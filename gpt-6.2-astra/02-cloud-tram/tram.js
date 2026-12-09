window.createCloudTramModel = function createCloudTramModel(THREE) {
  const tram = new THREE.Group();
  tram.name = 'Coastal Line tram';
  const pine = 0x174e42, moss = 0x749b63, cream = 0xffe6b6;
  const brass = 0xc89959, oak = 0x965932, iron = 0x354144;
  const paint = new THREE.MeshStandardMaterial({ roughness: 0.78 });
  const cube = new THREE.BoxGeometry();
  const ball = new THREE.SphereGeometry(0.5, 12, 8);
  const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
  const batches = new Map();
  let passenger = 0;
  const transform = new THREE.Object3D();
  function part(shape, colour, x, y, z, width, height, depth, rx = 0, ry = 0, rz = 0) {
    transform.position.set(x, y, z);
    transform.scale.set(width, height, depth);
    transform.rotation.set(rx, ry, rz);
    transform.updateMatrix();
    if (!batches.has(shape)) batches.set(shape, []);
    batches.get(shape).push([transform.matrix.clone(), colour, passenger]);
  }

  // These decks share a rounded plan. The glazing follows the same curved corners.
  function shell(width, length, radius, bottom, height, material, doorway = false) {
    const path = new THREE.Shape();
    const x = width / 2, z = length / 2, r = radius;
    path.moveTo(-x + r, -z);
    path.lineTo(x - r, -z);
    path.quadraticCurveTo(x, -z, x, -z + r);
    const end = doorway ? -0.55 : z;
    const endRadius = doorway ? 0 : r;
    path.lineTo(x, end - endRadius);
    path.quadraticCurveTo(x, end, x - endRadius, end);
    path.lineTo(-x + endRadius, end);
    path.quadraticCurveTo(-x, end, -x, end - endRadius);
    path.lineTo(-x, -z + r);
    path.quadraticCurveTo(-x, -z, -x + r, -z);
    const geo = new THREE.ExtrudeGeometry(path, { depth: height, bevelEnabled: false, curveSegments: 6 });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.y = bottom;
    tram.add(mesh);
    if (doorway) {
      const opposite = mesh.clone();
      opposite.rotation.y = Math.PI;
      tram.add(opposite);
    }
    return mesh;
  }
  const enamel = colour => new THREE.MeshStandardMaterial({ color: colour });
  for (const z of [-1.85, 1.85]) {
    part(cube, iron, 0, 0.39, z, 1.85, 0.22, 0.32);
    for (const x of [-0.78, 0.78]) {
      part(cylinder, iron, x, 0.34, z, 0.68, 0.18, 0.68, 0, 0, Math.PI / 2);
      part(cylinder, brass, x * 1.14, 0.34, z, 0.32, 0.04, 0.32, 0, 0, Math.PI / 2);
    }
  }
  shell(2.45, 5.88, 0.4, 0.53, 0.24, enamel(oak));
  shell(2.30, 5.74, 0.5, 0.77, 0.9, enamel(pine), true);
  shell(2.34, 5.78, 0.52, 1.57, 0.065, enamel(brass), true);
  shell(2.26, 5.69, 0.52, 1.67, 1.08, new THREE.MeshStandardMaterial({
    color: 0xa7e3db, transparent: true, opacity: 0.16, depthWrite: false
  }), true);
  shell(2.36, 5.78, 0.55, 2.74, 0.13, enamel(cream));
  const roof = new THREE.Group();
  roof.name = 'Factory roof';
  roof.add(shell(2.52, 5.95, 0.60, 2.87, 0.14, enamel(pine)));
  roof.add(shell(2.34, 5.75, 0.58, 3.01, 0.09, enamel(moss)));
  tram.add(roof);

  for (const side of [-1, 1]) {
    const door = new THREE.Group();
    door.name = side === 1 ? 'right sliding door' : 'left sliding door';
    for (const [y, z, height, depth, colour] of [
      [1.24, 0, 0.94, 1.1, pine], [1.63, 0, 0.06, 1.12, brass],
      [2.17, -0.52, 1.12, 0.07, oak], [2.17, 0.52, 1.12, 0.07, oak],
      [2.19, 0, 1.03, 0.99, 0xa7e3db], [1.49, -0.37, 0.25, 0.045, brass]
    ]) {
      const glass = colour === 0xa7e3db;
      const panel = new THREE.Mesh(cube, glass
        ? new THREE.MeshStandardMaterial({ color: colour, transparent: true, opacity: 0.27, depthWrite: false })
        : enamel(colour));
      panel.position.set(side * (glass ? 1.17 : 1.19), y, z);
      panel.scale.set(0.045, height, depth);
      door.add(panel);
    }
    tram.add(door);
    for (const z of [-2.29, -1.17, -0.58, 0.58, 1.17, 2.29]) {
      part(cube, oak, side * 1.105, 2.21, z, 0.095, 1.13, 0.085);
    }
    for (const z of [-1.72, 1.72]) {
      part(cube, 0x316858, side * 1.151, 1.16, z, 0.028, 0.46, 1.03);
    }
    for (let i = 0; i < 12; i++) {
      const z = (i - 5.5) * 0.35;
      const stripe = i % 2 ? moss : 0xdde0a6;
      part(cube, stripe, side * 1.22, 2.68, z, 0.43, 0.055, 0.35, 0, 0, -side * 0.28);
      part(ball, stripe, side * 1.425, 2.60, z, 0.055, 0.16, 0.35);
    }
    for (let i = 0; i < 14; i++) {
      const z = -1.85 + i * 0.18;
      const y = 2.60 - 0.20 * Math.sin(i * 0.31);
      part(ball, i % 2 ? 0x518455 : 0x8ca959, side * 1.32, y, z, 0.085, 0.22, 0.11, (i % 2 ? 1 : -1) * 0.65);
    }
    for (const end of [-1, 1]) {
      part(cube, oak, side * 0.64, 2.21, end * 2.82, 0.075, 1.13, 0.075);
      part(ball, brass, side * 0.68, 1.24, end * 2.84, 0.34, 0.34, 0.19);
      part(ball, 0xffe6a0, side * 0.68, 1.24, end * 2.92, 0.23, 0.23, 0.09);
    }
  }

  const coats = [0xac523e, 0x456f83, 0xb29841, 0x815479, 0x467b63, 0xbf774a];
  const complexions = [0xbb8260, 0xf2c198, 0x935e44, 0xd99e79];
  const seatRows = [-1.75, -0.65, 0.65, 1.75, -2.43, 2.43];
  for (let i = 0; i < seatRows.length * 2; i++) {
    const x = i % 2 ? 0.59 : -0.59;
    const z = seatRows[Math.floor(i / 2)];
    const skin = complexions[i % complexions.length];
    part(cube, oak, x, 1.32, z, 0.64, 0.12, 0.6);
    part(cube, 0x9f6649, x, 1.62, z + 0.28, 0.67, 0.55, 0.10);
    passenger = i + 1;
    part(cube, 0x3d4e52, x, 1.45, z - 0.17, 0.38, 0.18, 0.5);
    part(ball, coats[i % 6], x, 1.73, z, 0.53, 0.66, 0.37);
    part(ball, skin, x, 2.16, z - 0.02, 0.36, 0.43, 0.34);
    part(ball, i % 3 ? 0x53382e : 0x847365, x, 2.29, z + 0.015, 0.38, 0.24, 0.35);
    if (i % 3 === 1) part(cylinder, cream, x, 2.31, z, 0.47, 0.05, 0.43);
    passenger = 0;
  }

  for (const side of [-1, 1]) {
    part(cube, brass, side * 0.83, 3.34, 0.22, 0.045, 0.055, 3.8);
    for (const z of [-1.65, 0.2, 2.08]) {
      part(cube, brass, side * 0.83, 3.21, z, 0.06, 0.27, 0.06);
    }
  }
  for (const [x, z, w, h, d, colour] of [
    [-0.30, -0.65, 0.75, 0.47, 1.20, 0xba714f], [0.36, 0.55, 0.62, 0.59, 0.94, 0x5a7770],
    [-0.34, 1.18, 0.60, 0.44, 1.10, 0xc2975e]
  ]) {
    part(cube, colour, x, 3.10 + h / 2, z, w, h, d);
    for (const offset of [-0.31, 0.31]) {
      part(cube, 0x604634, x, 3.10 + h / 2, z + offset * d, w + 0.012, h + 0.018, 0.062);
    }
  }
  const interior = [];
  for (const [geometry, instances] of batches) {
    // Permanent fittings come first so the visible instance count can follow occupancy.
    instances.sort((a, b) => a[2] - b[2]);
    const mesh = new THREE.InstancedMesh(geometry, paint, instances.length);
    instances.forEach(([matrix, colour], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, new THREE.Color(colour));
    });
    const counts = Array.from({ length: seatRows.length * 2 + 1 }, (_, aboard) =>
      instances.filter(([, , occupant]) => occupant <= aboard).length);
    mesh.computeBoundingSphere();
    interior.push({mesh, counts});
    tram.add(mesh);
  }
  tram.userData.setAboard = aboard => {
    for (const {mesh, counts} of interior) mesh.count = counts[aboard];
  };
  tram.userData.setAboard(8);
  return tram;
};

(() => {
  const { THREE } = window.SHOWCASE_THREE;
  const { camera, controls, scene, track, registerSystem } = window.CloudTramGame;
  const car = window.createCloudTramModel(THREE);
  scene.add(car);

  // Distances are metres, speed is m/s and acceleration is m/s².
  let distance = 3, speed = 0, acceleration = 0;
  const held = { power: new Set(), brake: new Set() };
  const buttons = {};
  function hold(action, source, down) {
    if (down) held[action].add(source);
    else held[action].delete(source);
    buttons[action].setAttribute('aria-pressed', String(held[action].size > 0));
  }
  for (const action of Object.keys(held)) {
    const button = buttons[action] = document.getElementById(action);
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      button.setPointerCapture(event.pointerId);
      hold(action, event.pointerId, true);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, event => hold(action, event.pointerId, false));
    }
    for (const type of ['keydown', 'keyup']) {
      button.addEventListener(type, event => {
        if (event.code === 'Space' || event.code === 'Enter') {
          event.preventDefault();
          hold(action, event.code, type === 'keydown');
        }
      });
    }
    button.addEventListener('blur', () => {
      for (const key of ['Enter', 'Space']) hold(action, key, false);
    });
  }

  const views = ['追车视角', '侧方视角', '驾驶视角', '轨道全景'];
  const overviewOffset = camera.position.clone().sub(controls.target);
  let view = 0;
  const viewButton = document.getElementById('view');
  const speedOutput = document.getElementById('speed');
  function cycle(delta) {
    view = (view + delta + views.length) % views.length;
    viewButton.textContent = views[view];
    controls.enabled = view === 3;
    if (controls.enabled) {
      new THREE.Box3().setFromObject(track.mesh).getCenter(controls.target);
      camera.up.set(0, 1, 0);
      camera.position.copy(controls.target).add(overviewOffset);
      controls.update();
    }
  }
  controls.enabled = false;
  viewButton.addEventListener('click', () => cycle(1));
  const keys = { KeyW: 'power', ArrowUp: 'power', KeyS: 'brake', ArrowDown: 'brake' };
  for (const type of ['keydown', 'keyup']) {
    addEventListener(type, event => {
      if (type === 'keydown' && (event.altKey || event.ctrlKey || event.metaKey)) return;
      const action = keys[event.code];
      if (action) {
        event.preventDefault();
        hold(action, event.code, type === 'keydown');
      } else if (type === 'keydown' && !event.repeat && ['ArrowLeft', 'ArrowRight'].includes(event.code)) {
        event.preventDefault();
        cycle(event.code === 'ArrowLeft' ? -1 : 1);
      }
    });
  }
  function release() {
    for (const action of Object.keys(held)) {
      held[action].clear();
      buttons[action].setAttribute('aria-pressed', 'false');
    }
  }
  addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });

  const forward = new THREE.Vector3(), ahead = new THREE.Vector3();
  const right = new THREE.Vector3(), up = new THREE.Vector3(), worldUp = new THREE.Vector3(0, 1, 0);
  const basis = new THREE.Matrix4(), eye = new THREE.Vector3(), look = new THREE.Vector3();
  const target = new THREE.Vector3();
  const eyes = [[4, 4.3, 9], [9, 3.1, 3], [0, 2.05, -1.95]];
  const aims = [[0, 1, -0.8], [0, 1.4, 0], [0, 1.95, -10]];
  function pose(dt) {
    const unit = distance / track.length;
    track.curve.getPointAt(unit, car.position);
    track.curve.getTangentAt(unit, forward);
    const direction = window.__showcase.stations?.direction ?? 1;
    track.curve.getTangentAt(THREE.MathUtils.clamp(unit + direction * 0.6 / track.length, 0, 1), ahead);
    forward.multiplyScalar(direction);
    ahead.multiplyScalar(direction);
    const turn = forward.z * ahead.x - forward.x * ahead.z;
    const roll = THREE.MathUtils.clamp(-turn * (4.3 + speed * 0.18), -0.22, 0.22);
    const sway = 0.012 * Math.min(speed / 5, 1) * Math.sin(distance * 1.4);
    right.crossVectors(forward, worldUp).normalize().applyAxisAngle(forward, roll + sway);
    up.crossVectors(right, forward);
    car.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, ahead.copy(forward).negate()));
    if (controls.enabled) return;
    eye.fromArray(eyes[view]).applyQuaternion(car.quaternion).add(car.position);
    look.fromArray(aims[view]).applyQuaternion(car.quaternion).add(car.position);
    const ease = dt === 0 ? 1 : -Math.expm1(-dt * (view === 2 ? 18 : 6));
    camera.position.lerp(eye, ease);
    target.lerp(look, ease);
    camera.up.lerp(up, ease).normalize();
    camera.lookAt(target);
  }
  pose(0);
  registerSystem(dt => {
    const station = window.__showcase.stations;
    if (station && station.phase !== 'driving') {
      speed = acceleration = 0;
      pose(dt);
      return;
    }
    const drive = held.brake.size ? -7 : held.power.size ? 3.8 : 0;
    const desired = drive - 9.81 * forward.y - 0.13 - speed * 0.045;
    acceleration += (desired - acceleration) * -Math.expm1(-dt * 3);
    speed = THREE.MathUtils.clamp(speed + acceleration * dt, 0, 20);
    distance = THREE.MathUtils.clamp(distance + (station?.direction ?? 1) * speed * dt, 0, track.length);
    if (distance >= track.length || distance <= 0) speed = acceleration = 0;
    pose(dt);
    const reading = Math.round(speed * 3.6) + ' km/h';
    if (speedOutput.value !== reading) speedOutput.value = reading;
  });
  window.__showcase.tram = {
    get distance() { return distance; },
    get speedKmh() { return speed * 3.6; },
    get acceleration() { return acceleration; },
    get position() { return car.position.toArray(); },
    get camera() { return ['chase', 'side', 'cab', 'overview'][view]; }
  };
})();

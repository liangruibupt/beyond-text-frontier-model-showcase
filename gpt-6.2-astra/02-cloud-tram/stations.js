(function (root) {
  function arrivalBonus(remaining, braking) {
    if (remaining < 1) return 15;
    return braking > 3 ? 35 : 75;
  }

  if (typeof module === 'object') {
    module.exports = { arrivalBonus };
    return;
  }

  const { track, scene, registerSystem } = root.CloudTramGame;
  const { tram, comfort } = root.__showcase;
  const state = root.__showcase.stations = {
    direction: 1, phase: 'driving', progress: 0, aboard: 8,
    alightCount: 0, boardCount: 0, bonus: 0, caption: ''
  };
  const visuals = createStationVisuals(root.SHOWCASE_THREE.THREE, scene, track,
    scene.getObjectByName('Coastal Line tram'));
  const phases = ['opening', 'alighting', 'boarding', 'closing'];
  const duration = { opening: 1.5, alighting: 2, boarding: 4, closing: 1.5 };
  let beforeExchange = state.aboard;
  let recentBraking = 0;

  function service(dt) {
    const name = state.direction === 1 ? 'Mango Tide' : 'Saltlight Terminus';
    if (state.phase === 'driving') {
      const remaining = state.direction === 1 ? track.length - tram.distance : tram.distance;
      recentBraking = Math.max(-tram.acceleration, recentBraking - 2 * dt, 0);
      state.caption = remaining <= 8 ? '站台内 · 请停车' : '';
      if (remaining > 8 || tram.speedKmh > 0) return;
      state.bonus = arrivalBonus(remaining, recentBraking);
      comfort.tips += state.bonus;
      beforeExchange = state.aboard;
      state.alightCount = state.direction === 1 ? 2 : 6;
      state.boardCount = state.direction === 1 ? 6 : 2;
      state.phase = 'opening';
      state.progress = 0;
      const rating = remaining < 1 ? '越过停车点' : recentBraking > 3 ? '急停' : '平稳到站';
      state.caption = '开门 · Doors opening · ' + name + '　' + rating + ' +' + state.bonus;
      return;
    }

    state.progress = Math.min(1, state.progress + dt / duration[state.phase]);
    if (state.phase === 'alighting') {
      state.aboard = beforeExchange - Math.ceil(state.alightCount * state.progress);
    } else if (state.phase === 'boarding') {
      state.aboard = beforeExchange - state.alightCount + Math.floor(state.boardCount * state.progress);
    }
    if (state.progress < 1) return;
    const next = phases[phases.indexOf(state.phase) + 1];
    state.phase = next || 'driving';
    state.progress = 0;
    if (next === 'alighting' || next === 'boarding') {
      state.caption = '请稍候 · Please wait…';
    } else if (next === 'closing') {
      state.caption = '车门关闭 · Doors closing';
    } else {
      state.direction *= -1;
      state.caption = '';
      recentBraking = 0;
    }
  }

  registerSystem(dt => {
    service(dt);
    visuals(state);
  });
})(globalThis);
function createStationVisuals(THREE, scene, track, car) {
  const cube = new THREE.BoxGeometry();
  const round = new THREE.SphereGeometry(0.5, 9, 7);
  const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
  const paint = new THREE.MeshStandardMaterial({ roughness: 0.82 });
  const transform = new THREE.Object3D();
  const colour = new THREE.Color();
  const stops = new Map();
  for (const direction of [-1, 1]) {
    const stop = new THREE.Group();
    stop.name = direction === 1 ? 'Mango Tide platform' : 'Saltlight Terminus platform';
    const u = direction === 1 ? 1 - 4 / track.length : 4 / track.length;
    stop.position.copy(track.curve.getPointAt(u));
    const tangent = track.curve.getTangentAt(u);
    stop.rotation.y = Math.atan2(-tangent.z, tangent.x);
    scene.add(stop);
    const trim = direction === 1 ? 0xb96543 : 0x457965;
    const boards = [];
    function board(x, y, z, w, h, d, tint) {
      transform.position.set(x, y, z);
      transform.scale.set(w, h, d);
      transform.updateMatrix();
      boards.push([transform.matrix.clone(), tint]);
    }
    board(0, 0.28, 3.65, 16, 0.42, 4.35, 0x875f48);
    for (let i = 0; i < 40; i++) {
      board(-7.8 + i * 0.4, 0.61, 3.65, 0.39, 0.24, 4.35, [0xd3ad7e, 0xcba075, 0xd4a879][i % 3]);
    }
    board(0, 0.74, 1.7, 15.85, 0.023, 0.14, 0xffdf92);
    for (const x of [-7.3, -2.5, 2.5, 7.3]) {
      for (const z of [1.85, 5.45]) board(x, -1.25, z, 0.28, 3.2, 0.3, 0x795741);
    }
    for (const x of [-7.15, -4.85]) board(x, 1.95, 2.55, 0.15, 2.5, 0.15, trim);
    board(-6, 2.89, 2.55, 2.85, 0.89, 0.18, trim);
    const sign = document.createElement('canvas');
    sign.width = 512;
    sign.height = 128;
    const ctx = sign.getContext('2d');
    ctx.fillStyle = direction === 1 ? '#85452c' : '#335b4c';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = ctx.fillStyle = '#ffedc6';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText(direction === 1 ? 'Mango Tide' : 'Saltlight Terminus', 256, 66);
    const texture = new THREE.CanvasTexture(sign);
    texture.colorSpace = THREE.SRGBColorSpace;
    const signMaterial = new THREE.MeshBasicMaterial({ map: texture });
    for (const face of [-1, 1]) {
      const signFace = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.865), signMaterial);
      signFace.position.set(-6, 2.89, 2.55 + face * 0.092);
      signFace.rotation.y = face === 1 ? 0 : Math.PI;
      stop.add(signFace);
    }
    const platform = new THREE.InstancedMesh(cube, paint, boards.length);
    boards.forEach(([matrix, tint], i) => {
      platform.setMatrixAt(i, matrix);
      platform.setColorAt(i, colour.setHex(tint));
    });
    stop.add(platform);
    stops.set(direction, stop);
  }

  // The two queues share draw calls. Each figure has two walking legs and a distinct coat.
  const capacity = 16;
  const curls = new THREE.InstancedMesh(round, paint, capacity * 2 * 4);
  const legs = new THREE.InstancedMesh(cube, paint, capacity * 2 * 2);
  const hats = new THREE.InstancedMesh(cylinder, paint, capacity * 2);
  for (const mesh of [curls, legs, hats]) {
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  const coats = [0xc96e48, 0x527e88, 0xb9953e, 0x85678b, 0x4f836c];
  const skins = [0xddaa7c, 0xa97150, 0xefc29b, 0xb9825b];
  const world = new THREE.Vector3();
  const doorway = new THREE.Vector3();
  const rightDoor = car.getObjectByName('right sliding door');
  const leftDoor = car.getObjectByName('left sliding door');
  const clamp = x => Math.min(1, Math.max(0, x));
  let lastDirection, lastPhase;
  const waiting = new Map([[-1, 2], [1, 6]]);
  return function update(state) {
    car.userData.setAboard(state.aboard);
    const { direction, phase, progress } = state;
    if (phase === 'driving' && lastPhase === phase && direction === lastDirection) return;
    if (lastDirection && direction !== lastDirection) {
      waiting.set(lastDirection, 0);
      waiting.set(direction, direction === 1 ? 6 : 2);
    }
    lastDirection = direction;
    lastPhase = phase;
    const openness = phase === 'opening' ? progress : phase === 'closing' ? 1 - progress :
      phase === 'alighting' || phase === 'boarding' ? 1 : 0;
    rightDoor.position.z = direction === 1 ? 1.12 * openness : 0;
    leftDoor.position.z = direction === -1 ? 1.12 * openness : 0;
    let roundCount = 0, legCount = 0, hatCount = 0;
    function part(mesh, index, tint, dx, dy, dz, w, h, d) {
      transform.position.set(world.x + dx, world.y + dy, world.z + dz);
      transform.scale.set(w, h, d);
      transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
      mesh.setColorAt(index, colour.setHex(tint));
    }
    for (const [end, stop] of stops) {
      const serving = direction === end && phase !== 'driving';
      stop.worldToLocal(doorway.copy(car.position));
      const count = serving ? state.boardCount : waiting.get(end);
      const leaving = serving && phase === 'alighting' ? state.alightCount : 0;
      for (let i = 0; i < count + leaving; i++) {
        const outward = i >= count;
        const rank = outward ? i - count : i;
        let x = -1.5 + rank * 0.72;
        let z = 3.35 + (rank % 2) * 0.12;
        let t = 0;
        if (serving && (outward || phase === 'boarding' || phase === 'closing')) {
          const total = outward ? leaving : count;
          t = phase === 'closing' ? 1 : clamp(progress * total - rank);
          if (t === 1 || (outward && t === 0)) continue;
          // Align with the doorway before crossing the edge of the platform.
          const inbound = outward ? 1 - t : t;
          x = THREE.MathUtils.lerp(outward ? 6.3 : x, doorway.x, clamp(inbound * 1.8));
          z = THREE.MathUtils.lerp(outward ? 4.45 : z, doorway.z + 0.68, clamp((inbound - 0.36) / 0.64));
        }
        const stride = t && t < 1 ? Math.sin(t * Math.PI * 9) : 0;
        stop.localToWorld(world.set(x, 0.75 + Math.abs(stride) * 0.04, z));
        const id = rank + (outward ? 2 : 0) + (end === 1 ? 0 : 1);
        for (const side of [-1, 1]) {
          part(legs, legCount++, 0x414a4b, side * 0.11, 0.22, side * stride * 0.105, 0.135, 0.44, 0.15);
        }
        part(curls, roundCount++, coats[id % coats.length], 0, 0.68, 0, 0.51, 0.7, 0.37);
        part(curls, roundCount++, skins[id % skins.length], 0, 1.18, 0, 0.35, 0.42, 0.34);
        part(curls, roundCount++, 0x614638, 0, 1.31, 0.02, 0.37, 0.22, 0.35);
        if (id % 3 === 1) part(hats, hatCount++, 0xddbd83, 0, 1.37, 0, 0.51, 0.08, 0.48);
      }
    }
    for (const [mesh, count] of [[curls, roundCount], [legs, legCount], [hats, hatCount]]) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };
}

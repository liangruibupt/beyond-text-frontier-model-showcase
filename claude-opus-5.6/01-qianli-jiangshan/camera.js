(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    require('./vendor/three-bundle.js');
    module.exports = factory(root.THREE, require('./contracts/timeline.js'), () => require('./terrain.js'));
  } else {
    root.Qianli.camera = factory(root.THREE, root.Qianli.timeline, () => root.Qianli.terrain);
  }
})(globalThis, function (THREE, { REVEALS, clampTime }, loadTerrain) {
  // Minimum height of the camera above sampleHeight, in world units.
  const MARGIN = 3;
  const MAX_ROLL = THREE.MathUtils.degToRad(9);

  // What the path is choreographed around, at the places terrain.js and scene.js build them: up the
  // river (-z) between the ridges, through the cliffs, round the spire, then on to the dusk valley.
  const LANDMARKS = Object.freeze({
    bridge: point(-34, 9, 560),
    pavilion: point(93, 16, 440),
    layeredPeaks: point(-115, 125, 215),
    cloudSea: point(0, 88, -205),
    sheerCliffs: point(72, 160, -105),
    spire: point(95, 250, -390),
    cottageLantern: point(78, 10, -986),
    mirrorLake: point(0, 0, -900)
  });

  function point(x, y, z) {
    return Object.freeze({ x, y, z });
  }

  // Bearing is in degrees clockwise from north, seen from above.
  function orbit(time, bearing, radius, y) {
    const angle = THREE.MathUtils.degToRad(bearing);
    const { x, z } = LANDMARKS.spire;
    return [time, x + radius * Math.sin(angle), y, z - radius * Math.cos(angle)];
  }

  function lookAt(time, { x, y, z }) {
    return [time, x, y, z];
  }

  // [seconds, x, y, z]. The spacing in time sets the speed; the last key is held until the end.
  const POSITION_KEYS = [
    // 入山
    [0, -66, 7, 728],
    [7, -67, 6.5, 690],
    [REVEALS.bridge, -62, 8, 645],
    [21, -46, 22, 590],
    [28, -2, 32, 518],
    [35, 37, 46, 456],
    [REVEALS.layeredPeaks, 36, 72, 393],
    [49, 30, 98, 325],
    [55, 23, 116, 262],
    // 神游
    [REVEALS.cloudSea, 20, 130, 178],
    [69, 2, 139, 98],
    [75, -18, 145, 25],
    [REVEALS.sheerCliffs, -27, 150, -38],
    [85, -21, 157, -106],
    [90, -6, 170, -190],
    [95, 6, 188, -277],
    orbit(100, 250, 86, 204),
    orbit(REVEALS.spire, 322, 86, 214),
    orbit(112, 393, 86, 222),
    orbit(118, 464, 86, 228),
    orbit(124, 535, 86, 226),
    orbit(127.5, 577, 86, 217),
    orbit(131, 618, 87, 204),
    [135, 7, 183, -441],
    // 归隐
    [142, 22, 136, -566],
    [REVEALS.cottageLantern, 28, 76, -690],
    [156, 22, 41, -762],
    [REVEALS.mirrorLake, 12, 17, -812],
    [REVEALS.stillness, 8, 8, -836]
  ];

  const TARGET_KEYS = [
    [0, -60, 12, 600],
    lookAt(REVEALS.bridge, LANDMARKS.bridge),
    [21, 20, 14, 480],
    lookAt(28, LANDMARKS.pavilion),
    [35, 0, 70, 270],
    lookAt(REVEALS.layeredPeaks, LANDMARKS.layeredPeaks),
    [52, -20, 112, 60],
    lookAt(REVEALS.cloudSea, LANDMARKS.cloudSea),
    [72, 30, 130, -150],
    lookAt(REVEALS.sheerCliffs, LANDMARKS.sheerCliffs),
    [87, 80, 205, -270],
    lookAt(95, LANDMARKS.spire),
    lookAt(126, LANDMARKS.spire),
    [137, 50, 90, -690],
    lookAt(REVEALS.cottageLantern, LANDMARKS.cottageLantern),
    lookAt(REVEALS.mirrorLake, LANDMARKS.mirrorLake),
    [REVEALS.stillness, 12, 24, -1000]
  ];

  // [seconds, vertical degrees]
  const FOV_KEYS = [
    [0, 46],
    [REVEALS.bridge, 44],
    [REVEALS.layeredPeaks, 52],
    [REVEALS.cloudSea, 54],
    [REVEALS.sheerCliffs, 58],
    [REVEALS.spire, 66],
    [118, 62],
    [135, 52],
    [REVEALS.cottageLantern, 42],
    [REVEALS.stillness, 40]
  ];

  // Monotone cubic interpolation: C1, never overshoots a key, and comes to rest on the last one.
  function createEasing(times, values) {
    const last = times.length - 1;
    const secants = times.slice(1).map((time, i) => (values[i + 1] - values[i]) / (time - times[i]));
    const slopes = times.map((time, i) => {
      if (i === 0) return secants[0];
      if (i === last || secants[i - 1] * secants[i] <= 0) return 0;
      const before = time - times[i - 1];
      const after = times[i + 1] - time;
      return 3 * (before + after)
        / ((2 * after + before) / secants[i - 1] + (after + 2 * before) / secants[i]);
    });
    return t => {
      if (t >= times[last]) return values[last];
      const i = times.findIndex((time, index) => t < times[index + 1]);
      const span = times[i + 1] - times[i];
      const u = (t - times[i]) / span;
      const v = 1 - u;
      return v * v * ((1 + 2 * u) * values[i] + u * span * slopes[i])
        + u * u * ((1 + 2 * v) * values[i + 1] - v * span * slopes[i + 1]);
    };
  }

  // A Catmull-Rom curve travelled by arc length, so speed depends only on the key times.
  function createTrack(keys) {
    const curve = new THREE.CatmullRomCurve3(keys.map(([, x, y, z]) => new THREE.Vector3(x, y, z)));
    const divisionsPerKey = 100;
    curve.arcLengthDivisions = divisionsPerKey * (keys.length - 1);
    const lengths = curve.getLengths();
    const length = lengths[lengths.length - 1];
    return {
      length,
      distanceAt: createEasing(keys.map(([time]) => time), keys.map((key, i) => lengths[i * divisionsPerKey])),
      pointAt: distance => curve.getPointAt(Math.min(1, distance / length))
    };
  }

  const positionTrack = createTrack(POSITION_KEYS);
  const targetTrack = createTrack(TARGET_KEYS);
  const fovAt = createEasing(FOV_KEYS.map(([time]) => time), FOV_KEYS.map(([, fov]) => fov));

  // Extra height, by distance along the path, that keeps MARGIN above the terrain. Each sample takes
  // the largest shortfall within reach, and the smoothing kernel is no wider than that reach, so the
  // smoothed lift is never below the shortfall. Using distance lets the lift come to rest with the path.
  function createLift(sampleHeight) {
    const step = 2;
    const reach = 60;
    const count = Math.ceil(positionTrack.length / step) + 1;
    const footprint = [[0, 0]];
    for (let i = 0; i < 8; i++) {
      footprint.push([MARGIN * Math.cos(i * Math.PI / 4), MARGIN * Math.sin(i * Math.PI / 4)]);
    }
    const shortfalls = Array.from({ length: count }, (_, i) => {
      const { x, y, z } = positionTrack.pointAt(i * step);
      const ground = Math.max(...footprint.map(([dx, dz]) => sampleHeight(x + dx, z + dz)));
      return Math.max(0, ground + MARGIN - y);
    });
    const span = reach / step + 1;
    const peaks = shortfalls.map((_, i) => Math.max(...shortfalls.slice(Math.max(0, i - span), i + span + 1)));

    return distance => {
      const first = Math.max(0, Math.ceil((distance - reach) / step));
      const last = Math.min(count - 1, Math.floor((distance + reach) / step));
      let sum = 0;
      let total = 0;
      for (let i = first; i <= last; i++) {
        const weight = 1 + Math.cos(Math.PI * (i * step - distance) / reach);
        sum += weight * peaks[i];
        total += weight;
      }
      return sum / total;
    };
  }

  // Leans into the sideways part of the acceleration, as seen from the view direction.
  function rollAt(t, position, target) {
    const window = 1.5;
    const before = positionTrack.pointAt(positionTrack.distanceAt(Math.max(0, t - window)));
    const after = positionTrack.pointAt(positionTrack.distanceAt(t + window));
    const forwardX = target.x - position.x;
    const forwardZ = target.z - position.z;
    const accelerationX = (after.x - 2 * position.x + before.x) / window ** 2;
    const accelerationZ = (after.z - 2 * position.z + before.z) / window ** 2;
    const left = (accelerationX * forwardZ - accelerationZ * forwardX) / Math.hypot(forwardX, forwardZ);
    return MAX_ROLL * Math.tanh(left / 2.8) + 0; // + 0 turns -0 into 0
  }

  // Returns cameraPose(t) for a terrain. t is absolute seconds, clamped to the timeline.
  // Pose: position and target (Vector3), roll (radians, positive leans left), fov (vertical degrees).
  // Apply with camera.position.copy(position); camera.lookAt(target); camera.rotateZ(roll).
  function createCameraPose(sampleHeight) {
    const liftAt = createLift(sampleHeight);
    return function cameraPose(t) {
      const time = clampTime(t);
      const distance = positionTrack.distanceAt(time);
      const position = positionTrack.pointAt(distance);
      const target = targetTrack.pointAt(targetTrack.distanceAt(time));
      const roll = rollAt(time, position, target);
      position.y += liftAt(distance);
      return { position, target, roll, fov: fovAt(time) };
    };
  }

  // Bound to terrain.js on first use, so that script only has to be loaded by then.
  let terrainPose;
  function cameraPose(t) {
    terrainPose ??= createCameraPose(loadTerrain().sampleHeight);
    return terrainPose(t);
  }

  return Object.freeze({ MARGIN, MAX_ROLL, LANDMARKS, REVEALS, createCameraPose, cameraPose });
});

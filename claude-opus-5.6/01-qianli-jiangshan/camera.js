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

  // What the path is choreographed around: north (-z) up the river and over the clouds, east past
  // the cliffs to the spire, then south into the dusk valley. The scene places its subjects here.
  const LANDMARKS = Object.freeze({
    bridge: point(0, 7, 150),
    pavilion: point(-24, 8, 78),
    layeredPeaks: point(0, 92, -430),
    cloudSea: point(36, 88, -300),
    sheerCliffs: point(200, 100, -410),
    spire: point(430, 128, -240),
    cottageLantern: point(544, 6, -30),
    mirrorLake: point(562, 0, -76)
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
    [0, 0, 7, 260],
    [7, 3, 6.5, 226],
    [REVEALS.bridge, -3, 8, 190],
    [21, -2, 15, 150],
    [28, 7, 16, 108],
    [35, 9, 27, 66],
    [REVEALS.layeredPeaks, 2, 54, 22],
    [49, -4, 84, -26],
    [55, 0, 103, -78],
    // 神游
    [REVEALS.cloudSea, 14, 106, -150],
    [69, 32, 101, -232],
    [75, 56, 98, -300],
    [REVEALS.sheerCliffs, 104, 99, -348],
    [85.5, 192, 102, -346],
    [90.5, 262, 106, -308],
    [95.5, 334, 107, -330],
    orbit(100.5, -25, 82, 110),
    orbit(REVEALS.spire, 35, 72, 114),
    orbit(110, 85, 68, 119),
    orbit(114, 135, 66, 125),
    orbit(118, 185, 66, 131),
    orbit(122, 235, 68, 135),
    orbit(126, 285, 74, 134),
    orbit(130.5, 340, 90, 127),
    [135, 470, 114, -336],
    // 归隐
    [142, 548, 84, -290],
    [REVEALS.cottageLantern, 580, 48, -212],
    [156, 577, 27, -168],
    [REVEALS.mirrorLake, 568, 14, -138],
    [REVEALS.stillness, 562, 8, -118]
  ];

  const TARGET_KEYS = [
    [0, 0, 9, 180],
    lookAt(REVEALS.bridge, LANDMARKS.bridge),
    [21, -14, 9, 92],
    lookAt(28, LANDMARKS.pavilion),
    [35, -6, 44, -90],
    lookAt(REVEALS.layeredPeaks, LANDMARKS.layeredPeaks),
    [55, 8, 96, -400],
    lookAt(REVEALS.cloudSea, LANDMARKS.cloudSea),
    [70, 110, 96, -370],
    lookAt(REVEALS.sheerCliffs, LANDMARKS.sheerCliffs),
    [86, 290, 104, -340],
    [92, 390, 112, -300],
    lookAt(99, LANDMARKS.spire),
    lookAt(123, LANDMARKS.spire),
    [135, 575, 60, -230],
    lookAt(REVEALS.cottageLantern, LANDMARKS.cottageLantern),
    lookAt(REVEALS.mirrorLake, LANDMARKS.mirrorLake),
    [REVEALS.stillness, 548, 6, -42]
  ];

  // [seconds, vertical degrees]
  const FOV_KEYS = [
    [0, 46],
    [REVEALS.bridge, 44],
    [REVEALS.layeredPeaks, 54],
    [REVEALS.cloudSea, 58],
    [REVEALS.sheerCliffs, 56],
    [REVEALS.spire, 52],
    [135, 52],
    [REVEALS.cottageLantern, 44],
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
    return MAX_ROLL * Math.tanh(left / 6);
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

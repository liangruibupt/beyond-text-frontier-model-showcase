(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    require('./vendor/three-bundle.js');
    module.exports = factory(root.THREE_BUNDLE.THREE, require('./timeline.js'));
  } else {
    root.QJ.camera = factory(root.THREE_BUNDLE.THREE, root.QJ.timeline);
  }
})(globalThis, function (THREE, { clampTime }) {
  // Minimum height of the camera above the terrain, in world units.
  const CLEARANCE = 25;

  // Close passes, each looking at its peak at time t. The world is laid out as in the first edition:
  // up the river (-z) between the ridges, through the cliffs, round the spire, down to the dusk lake.
  const PASSES = Object.freeze({
    ridge: pass(44, -115, 140, 215),
    cliff: pass(75, 72, 205, -105),
    spire: pass(112, 95, 300, -390)
  });

  function pass(t, x, y, z) {
    return Object.freeze({ t, x, y, z });
  }

  // Bearing is in degrees clockwise from north, seen from above.
  function orbit(time, bearing, radius, y) {
    const angle = THREE.MathUtils.degToRad(bearing);
    const { x, z } = PASSES.spire;
    return [time, x + radius * Math.sin(angle), y, z - radius * Math.cos(angle)];
  }

  function lookAt(time, { x, y, z }) {
    return [time, x, y, z];
  }

  // [seconds, x, y, z]. The spacing in time sets the speed; the last key is held until the end.
  const POSITION_KEYS = [
    // 入山: swoop to the river, over the bridge, then climb past the first ridge
    [0, -40, 92, 838],
    [9, -64, 46, 712],
    [17, -40, 33, 585],
    [26, 18, 46, 478],
    [35, 22, 86, 370],
    [PASSES.ridge.t, -40, 138, 262],
    [50, -34, 164, 190],
    [55, -8, 178, 125],
    // 神游: skim the cloud sea, thread the cliffs, spiral up round the spire and over its summit
    [62, 10, 176, 40],
    [69, -4, 166, -30],
    [PASSES.cliff.t, -22, 170, -92],
    [83, -45, 192, -182],
    [91, -48, 224, -290],
    orbit(98, 278, 112, 254),
    orbit(105, 330, 88, 288),
    orbit(PASSES.spire.t, 390, 82, 322),
    orbit(118, 452, 84, 350),
    orbit(123, 510, 94, 362),
    orbit(128.5, 566, 114, 346),
    [135, -32, 304, -398],
    // 归隐: one long glide down the valley, slowing to rest above the lake
    [142, -52, 220, -510],
    [150, -26, 128, -622],
    [158, 14, 66, -714],
    [166, 12, 38, -776],
    [174, 4, 29, -806]
  ];

  const TARGET_KEYS = [
    [0, -50, 10, 600],
    [15, 0, 30, 430],
    [26, 6, 80, 290],
    [36, -80, 130, 225],
    lookAt(PASSES.ridge.t, PASSES.ridge),
    [52, -10, 140, -40],
    [62, 24, 150, -140],
    lookAt(PASSES.cliff.t, PASSES.cliff),
    [83, 60, 250, -330],
    lookAt(91, PASSES.spire),
    lookAt(125, PASSES.spire),
    [138, 0, 130, -690],
    [150, 40, 30, -900],
    [162, 14, 30, -1010],
    [174, 0, 42, -1090]
  ];

  // [seconds, vertical degrees]
  const FOV_KEYS = [
    [0, 52],
    [17, 58],
    [PASSES.ridge.t, 54],
    [62, 60],
    [PASSES.cliff.t, 64],
    [PASSES.spire.t, 60],
    [135, 56],
    [174, 42]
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

  // Extra height, by distance along the path, that keeps CLEARANCE above the terrain. Each sample
  // takes the largest shortfall within reach, and the smoothing kernel is no wider than that reach,
  // so the smoothed lift is never below the shortfall.
  function createLift(heightFn) {
    const step = 2;
    const reach = 60;
    const besidePath = 6; // also clears ground this far to each side
    const count = Math.ceil(positionTrack.length / step) + 1;
    const footprint = [[0, 0]];
    for (let i = 0; i < 8; i++) {
      footprint.push([besidePath * Math.cos(i * Math.PI / 4), besidePath * Math.sin(i * Math.PI / 4)]);
    }
    const shortfalls = Array.from({ length: count }, (_, i) => {
      const { x, y, z } = positionTrack.pointAt(i * step);
      const ground = Math.max(...footprint.map(([dx, dz]) => heightFn(x + dx, z + dz)));
      return Math.max(0, ground + CLEARANCE - y);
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

  const lifts = new WeakMap();

  // t is absolute seconds, clamped to the timeline. heightFn(x, z) -> ground y must be pure. Its
  // first use samples the whole path, so pass the same function each frame, not a new closure.
  // Returns position and target (new Vector3s) and fov (vertical degrees).
  function cameraAt(t, heightFn) {
    if (typeof heightFn !== 'function') throw new TypeError('heightFn must be a function (x, z) => y');
    if (!lifts.has(heightFn)) lifts.set(heightFn, createLift(heightFn));
    const time = clampTime(t);
    const distance = positionTrack.distanceAt(time);
    const position = positionTrack.pointAt(distance);
    const lifted = position.y + lifts.get(heightFn)(distance);
    // The lift is measured at intervals; the maximum covers anything narrower than those.
    position.y = Math.max(lifted, heightFn(position.x, position.z) + CLEARANCE);
    return { position, target: targetTrack.pointAt(targetTrack.distanceAt(time)), fov: fovAt(time) };
  }

  return Object.freeze({ CLEARANCE, PASSES, cameraAt });
});

(function (factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode
    ? factory(require('three'), require('../contracts/timeline.js'))
    : factory(window.SHOWCASE_THREE.THREE, window.CopilotFleet);
  if (isNode) module.exports = api;
  if (typeof window !== 'undefined') {
    window.CopilotFleet = Object.assign(window.CopilotFleet || {}, api);
  }
})(function (THREE, timeline) {
  const points = [
    [0, 8, 90], [8, 9, 65], [18, 12, 40], [28, 20, 15],
    [35, 38, -10], [26, 55, -34], [2, 67, -48], [-25, 72, -45],
    [-38, 69, -25], [-26, 66, -5], [0, 60, -8], [15, 49, -30],
    [8, 30, -55]
  ];
  const targets = [
    [8, 5, 65], [18, 7, 40], [28, 11, 15], [35, 25, -10],
    [25, 43, -30], [0, 55, -30], [-12, 58, -28], [-12, 58, -28],
    [-12, 58, -28], [-12, 58, -28], [-5, 50, -32], [5, 30, -58],
    [4, 25, -70]
  ];
  const vectors = values => values.map(value => new THREE.Vector3(...value));

  function createCameraFlight({ terrain = { sampleAt: () => ({ height: 0 }) }, clearance = 5 } = {}) {
    if (!terrain || typeof terrain.sampleAt !== 'function') throw new TypeError('Terrain must provide sampleAt');
    if (!Number.isFinite(clearance) || clearance < 0) throw new RangeError('Clearance must be non-negative');
    const path = new THREE.CatmullRomCurve3(vectors(points));
    const lookPath = new THREE.CatmullRomCurve3(vectors(targets));

    return Object.freeze({
      samplePose(seconds) {
        const act = timeline.getActAt(seconds);
        const time = Math.max(0, Math.min(timeline.DURATION, seconds));
        // Decelerate during the final 20 seconds without a velocity jump at 160.
        const s = Math.max(0, (time - 160) / 20);
        const pathTime = time <= 160 ? time : 160 + 20 * (s + s * s - s * s * s);
        const progress = pathTime / timeline.DURATION;
        const position = path.getPoint(progress);
        const ground = terrain.sampleAt(position.x, position.z).height;
        if (!Number.isFinite(ground)) throw new TypeError('Terrain height must be finite');
        position.y = Math.max(position.y, ground + clearance);
        const target = lookPath.getPoint(progress);
        const bank = 0.045 * Math.sin(progress * Math.PI * 4) * Math.sin(progress * Math.PI);
        const quaternion = new THREE.Quaternion().setFromRotationMatrix(
          new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
        ).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), bank));
        return { time, act: act.id, position, target, quaternion, bank };
      }
    });
  }

  return { createCameraFlight };
});

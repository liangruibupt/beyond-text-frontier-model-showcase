(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.CopilotFleet = Object.assign(window.CopilotFleet || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function createTerrain(seed = 2026) {
    if (!Number.isFinite(seed)) throw new TypeError('Seed must be a finite number');
    const key = seed >>> 0;
    function hash(x, z) {
      let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + key | 0;
      n = Math.imul(n ^ n >>> 13, 1274126177);
      return ((n ^ n >>> 16) >>> 0) / 4294967295;
    }
    function noise(x, z) {
      const ix = Math.floor(x), iz = Math.floor(z);
      const fx = x - ix, fz = z - iz;
      const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
      const a = hash(ix, iz) * (1 - u) + hash(ix + 1, iz) * u;
      const b = hash(ix, iz + 1) * (1 - u) + hash(ix + 1, iz + 1) * u;
      return a * (1 - v) + b * v;
    }
    function mound(x, z, cx, cz, rx, rz, height, power) {
      const d = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2;
      return height * Math.exp(-Math.pow(d, power));
    }
    function terrainHeight(x, z) {
      const detail = (noise(x / 28, z / 28) - 0.5) * 5
        + (noise(x / 9, z / 9) - 0.5) * 2
        + (noise(x / 3, z / 3) - 0.5) * 0.5;
      const cliffs = mound(x, z, -84, -25, 30, 25, 39, 2.8);
      const ridges = mound(x, z, -12, -42, 43, 16, 29, 1)
        + mound(x, z, 25, -57, 42, 17, 34, 1)
        + mound(x, z, 48, -32, 38, 15, 23, 1);
      const spire = mound(x, z, 94, -43, 10, 10, 60, 0.72);
      const foothills = mound(x, z, -55, 6, 48, 24, 7, 1)
        + mound(x, z, 65, 0, 48, 25, 8, 1);
      const land = cliffs + ridges + spire + foothills;
      return -2 + land + detail * (0.25 + Math.min(1, land / 12));
    }
    function sampleAt(x, z) {
      const step = 0.1;
      const dx = (terrainHeight(x + step, z) - terrainHeight(x - step, z)) / (2 * step);
      const dz = (terrainHeight(x, z + step) - terrainHeight(x, z - step)) / (2 * step);
      const length = Math.hypot(dx, 1, dz);
      return { height: terrainHeight(x, z), slope: Math.atan(Math.hypot(dx, dz)),
        normal: { x: -dx / length, y: 1 / length, z: -dz / length } };
    }
    return Object.freeze({ terrainHeight, sampleAt });
  }
  const defaultTerrain = createTerrain();
  return { createTerrain, terrainHeight: defaultTerrain.terrainHeight, sampleAt: defaultTerrain.sampleAt };
});

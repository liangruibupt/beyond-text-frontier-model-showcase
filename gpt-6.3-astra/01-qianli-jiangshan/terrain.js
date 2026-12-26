(function () {
  const commonJS = typeof module !== 'undefined' && module.exports;
  const { createRng } = commonJS ? require('./contracts/rng.js') : window.ShowcaseRng;
  const HEROES = {
    cliff: { x: -54, z: 68 },
    ridge: { x: 62, z: 12 },
    spire: { x: -36, z: -76 },
  };
  const lake = { x: 24, z: -192 };
  const riverX = z => 14 * Math.sin(z / 38);
  const mix = (a, b, t) => a + (b - a) * t;
  function smooth(t) {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  }

  function createTerrain(seed = 42) {
    const rng = createRng(seed);
    const values = Float32Array.from({ length: 256 * 256 }, () => rng() * 2 - 1);
    const sample = (x, z) => values[(x & 255) + ((z & 255) << 8)];
    function noise(x, z) {
      const i = Math.floor(x), j = Math.floor(z);
      const u = smooth(x - i), v = smooth(z - j);
      return mix(mix(sample(i, j), sample(i + 1, j), u),
        mix(sample(i, j + 1), sample(i + 1, j + 1), u), v);
    }

    function heightAt(x, z) {
      let relief = 0;
      for (let scale = 64; scale >= 4; scale /= 2) {
        relief += scale * noise(x / scale, z / scale);
      }
      const crag = noise(x / 9, z / 9);
      const bank = Math.abs(x - riverX(z)) - 15 - 4 * Math.sin(z / 14);
      const shore = Math.hypot(x - lake.x, (z - lake.z) * 0.86) - 54;
      const inland = Math.min(bank, shore) + 2 * crag;
      const hills = Math.max(5, 35 + relief * 0.62) * smooth(inland / 58);
      const { cliff, ridge, spire } = HEROES;
      const wall = Math.hypot((x - cliff.x) / 22, (z - cliff.z) / 32);
      const cliffs = 84 * smooth((1.2 - wall + crag * 0.1) / 0.52);
      const dx = x - ridge.x, dz = z - ridge.z;
      let ridges = 0;
      for (let i = -2; i <= 2; i++) {
        const along = dz - i * 18;
        const across = dx + dz * 0.42 - 11 * Math.sin(i * 4);
        ridges = Math.max(ridges, 98 - Math.abs(i) * 9 -
          Math.hypot(across * 2.5, along * 3.1) + 8 * crag);
      }
      const radius = Math.hypot(x - spire.x, z - spire.z);
      const needle = 132 * smooth(1 - radius / 25 + 0.07 * crag);
      return Math.max(-5, Math.min(5, inland)) + Math.max(hills, cliffs, ridges, needle)
        * (1 + crag * 0.08 + relief * 0.001);
    }

    function clearance(x, y, z) {
      return y - Math.max(0, heightAt(x, z));
    }
    return { heightAt, clearance };
  }

  const terrain = { createTerrain, HEROES, lake, riverX, ...createTerrain() };
  if (commonJS) module.exports = terrain;
  else window.ShowcaseTerrain = terrain;
})();

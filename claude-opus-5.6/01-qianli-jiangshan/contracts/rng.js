(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.Qianli ??= {}).rng = factory();
})(globalThis, function () {
  // FNV-1a, so named streams such as 'terrain' and 'pines' are independent of each other.
  function hashSeed(text) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
    }
    return hash >>> 0;
  }

  // Returns a mulberry32 generator of floats in [0, 1).
  function createRng(seed) {
    if (!Number.isFinite(seed) && (typeof seed !== 'string' || seed === '')) {
      throw new TypeError('seed must be a finite number or a non-empty string');
    }
    let state = hashSeed(String(seed));
    return function random() {
      state = (state + 0x6d2b79f5) | 0;
      let z = Math.imul(state ^ (state >>> 15), state | 1);
      z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
      return ((z ^ (z >>> 14)) >>> 0) / 2 ** 32;
    };
  }

  return Object.freeze({ createRng });
});

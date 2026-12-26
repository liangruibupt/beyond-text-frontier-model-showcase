(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') {
    window.CopilotFleet = Object.assign(window.CopilotFleet || {}, api);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function createRng(seed) {
    if (!Number.isFinite(seed)) throw new TypeError('Seed must be a finite number');
    let state = seed >>> 0;

    return function next() {
      let value = state += 0x6D2B79F5;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  return { createRng };
});

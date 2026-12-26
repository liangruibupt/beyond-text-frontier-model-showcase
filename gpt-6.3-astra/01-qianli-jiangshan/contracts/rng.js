(function () {
  function createRng(seed) {
    let state = seed >>> 0;
    return function next() {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { createRng };
  else window.ShowcaseRng = { createRng };
})();

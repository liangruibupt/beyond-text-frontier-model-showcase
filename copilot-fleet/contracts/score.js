(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') {
    window.CopilotFleet = Object.assign(window.CopilotFleet || {}, api);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SCORE_CONTRACT = Object.freeze({
    state: Object.freeze({ score: 'number', streak: 'number', multiplier: 'number' }),
    methods: Object.freeze(['getState', 'award'])
  });

  return { SCORE_CONTRACT };
});

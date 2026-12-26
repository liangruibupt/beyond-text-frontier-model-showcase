(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') {
    window.CopilotFleet = Object.assign(window.CopilotFleet || {}, api);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const TERRAIN_CONTRACT = Object.freeze({
    sample: Object.freeze({ height: 'number', slope: 'number', normal: 'Vector3' }),
    methods: Object.freeze(['sampleAt'])
  });

  return { TERRAIN_CONTRACT };
});

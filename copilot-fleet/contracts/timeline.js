(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') {
    window.CopilotFleet = Object.assign(window.CopilotFleet || {}, api);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const ACTS = Object.freeze([
    Object.freeze({ id: 'opening', start: 0, end: 55 }),
    Object.freeze({ id: 'crossing', start: 55, end: 135 }),
    Object.freeze({ id: 'arrival', start: 135, end: 180 })
  ]);
  const DURATION = ACTS[ACTS.length - 1].end;

  function getActAt(seconds) {
    if (!Number.isFinite(seconds)) throw new TypeError('Time must be a finite number');
    const time = Math.max(0, Math.min(DURATION, seconds));
    return ACTS.find((act, index) => time < act.end || index === ACTS.length - 1);
  }

  return { ACTS, DURATION, getActAt };
});

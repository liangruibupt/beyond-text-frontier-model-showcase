(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') {
    window.CopilotFleet = Object.assign(window.CopilotFleet || {}, api);
    window.__showcase = api.createShowcase();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const { ACTS, DURATION, getActAt } = typeof module !== 'undefined' && module.exports
    ? require('./timeline.js')
    : window.CopilotFleet;

  function createShowcase() {
    let state = { time: 0, act: ACTS[0].id, playing: false };

    return Object.freeze({
      seek(seconds) {
        if (!Number.isFinite(seconds)) throw new TypeError('Time must be a finite number');
        const time = Math.max(0, Math.min(DURATION, seconds));
        state = { ...state, time, act: getActAt(time).id };
        return this.getState();
      },
      getState() {
        return { ...state, duration: DURATION };
      },
      pause() {
        state = { ...state, playing: false };
        return this.getState();
      },
      play() {
        state = { ...state, playing: true };
        return this.getState();
      }
    });
  }

  return { createShowcase };
});

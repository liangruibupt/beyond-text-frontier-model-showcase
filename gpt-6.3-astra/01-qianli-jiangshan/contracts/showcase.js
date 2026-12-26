(function () {
  const commonJS = typeof module !== 'undefined' && module.exports;
  const { DURATION, actAt } = commonJS ? require('./timeline.js') : window.ShowcaseTimeline;

  function createShowcase(now = () => performance.now() / 1000) {
    let time = 0;
    let startedAt = null;

    function syncTime() {
      if (startedAt !== null) {
        time = Math.min(DURATION, now() - startedAt);
        if (time === DURATION) startedAt = null;
      }
    }

    function getState() {
      syncTime();
      return { time, act: actAt(time), paused: startedAt === null };
    }

    function seek(seconds) {
      if (!Number.isFinite(seconds)) throw new TypeError('Expected finite seconds');
      syncTime();
      time = Math.max(0, Math.min(seconds, DURATION));
      if (time === DURATION) startedAt = null;
      else if (startedAt !== null) startedAt = now() - time;
    }

    function pause() {
      syncTime();
      startedAt = null;
    }

    function play() {
      if (startedAt === null && time < DURATION) startedAt = now() - time;
    }

    return { seek, getState, pause, play };
  }

  if (commonJS) module.exports = { createShowcase };
  else window.ShowcaseClock = { createShowcase };
})();

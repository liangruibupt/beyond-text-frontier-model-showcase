(function () {
  const DURATION = 180;
  const ACTS = Object.freeze([
    Object.freeze({ id: 1, start: 0, end: 55 }),
    Object.freeze({ id: 2, start: 55, end: 135 }),
    Object.freeze({ id: 3, start: 135, end: DURATION }),
  ]);

  function actAt(seconds) {
    return ACTS.find(act => seconds < act.end) ?? ACTS[ACTS.length - 1];
  }

  const timeline = { DURATION, ACTS, actAt };
  if (typeof module !== 'undefined' && module.exports) module.exports = timeline;
  else window.ShowcaseTimeline = timeline;
})();

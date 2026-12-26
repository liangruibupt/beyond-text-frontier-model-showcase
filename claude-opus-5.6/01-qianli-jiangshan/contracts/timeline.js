(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.Qianli ??= {}).timeline = factory();
})(globalThis, function () {
  // All times are absolute seconds. Acts are half-open [start, end); the last one also owns DURATION.
  const DURATION = 180;
  const ACTS = Object.freeze([
    Object.freeze({ id: 'rushan', name: '入山', start: 0, end: 55 }),
    Object.freeze({ id: 'shenyou', name: '神游', start: 55, end: 135 }),
    Object.freeze({ id: 'guiyin', name: '归隐', start: 135, end: DURATION })
  ]);

  // Moments the camera reveals and the score cues, shared so both land together.
  const REVEALS = Object.freeze({
    bridge: 14,
    layeredPeaks: 42,
    cloudSea: 62,
    sheerCliffs: 80,
    spire: 106,
    cottageLantern: 150,
    mirrorLake: 162,
    stillness: 172
  });

  function clampTime(t) {
    if (!Number.isFinite(t)) throw new TypeError('time must be a finite number of seconds');
    return Math.min(DURATION, Math.max(0, t));
  }

  function actAt(t) {
    const time = clampTime(t);
    return ACTS.find(act => time < act.end) ?? ACTS[ACTS.length - 1];
  }

  return Object.freeze({ DURATION, ACTS, REVEALS, clampTime, actAt });
});

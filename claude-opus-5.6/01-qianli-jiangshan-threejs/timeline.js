(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.QJ ??= {}).timeline = factory();
})(globalThis, function () {
  // All times are absolute seconds. Acts are half-open [start, end); the last one also owns DURATION.
  const DURATION = 180;
  const ACTS = Object.freeze([
    Object.freeze({ index: 0, id: 'rushan', name: '入山', start: 0, end: 55 }),
    Object.freeze({ index: 1, id: 'shenyou', name: '神游', start: 55, end: 135 }),
    Object.freeze({ index: 2, id: 'guiyin', name: '归隐', start: 135, end: DURATION })
  ]);

  const QUALITY = Object.freeze({
    high: Object.freeze({
      terrainResolution: Object.freeze({ x: 512, z: 768 }), // grid cells across and along the journey
      octaves: 7, // of terrain and rock noise
      cloudLayers: 6,
      waterDetail: 4, // layers of ripples
      bloom: true,
      pixelRatioCap: 2,
      craneCount: 24
    }),
    low: Object.freeze({
      terrainResolution: Object.freeze({ x: 192, z: 288 }),
      octaves: 4,
      cloudLayers: 3,
      waterDetail: 2,
      bloom: false,
      pixelRatioCap: 1,
      craneCount: 8
    })
  });

  function clampTime(t) {
    if (!Number.isFinite(t)) throw new TypeError('time must be a finite number of seconds');
    return Math.min(DURATION, Math.max(0, t));
  }

  function actAt(t) {
    const time = clampTime(t);
    return ACTS.find(act => time < act.end) ?? ACTS[ACTS.length - 1];
  }

  function actStart(i) {
    if (!Number.isInteger(i) || !ACTS[i]) throw new RangeError(`act index must be 0 to ${ACTS.length - 1}`);
    return ACTS[i].start;
  }

  // How far the act playing at t has come, from 0 at its start to 1 at its end.
  function actProgress(t) {
    const { start, end } = actAt(t);
    return (clampTime(t) - start) / (end - start);
  }

  return Object.freeze({ DURATION, ACTS, QUALITY, clampTime, actAt, actStart, actProgress });
});

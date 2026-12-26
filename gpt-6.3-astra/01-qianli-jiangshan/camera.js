(function () {
  const commonJS = typeof module !== 'undefined' && module.exports;
  const T = commonJS ? require('three') : window.THREE;
  const { DURATION } = commonJS ? require('./contracts/timeline.js') : window.ShowcaseTimeline;
  const { riverX, HEROES, lake, heightAt } = commonJS ? require('./terrain.js') : window.ShowcaseTerrain;
  const river = (z, y) => [riverX(z), y, z];
  const spire = [HEROES.spire.x, 104, HEROES.spire.z];
  const shore = [lake.x - 61, heightAt(lake.x - 61, lake.z) + 5, lake.z];

  // Five seconds per row: eye, focus, bank and vertical field of view (degrees).
  const shots = [
    // 入山 — skim the river, lift over the bridge and turn toward the cliff.
    [river(252, 6), river(201, 7), 0, 54],
    [river(234, 7), river(184, 8), -1, 54],
    [river(215, 9), river(168, 9), -2, 53],
    [river(196, 13), [-6, 9, 163], -2, 52],
    [river(179, 17), [4, 9, 153], 0, 51],
    [river(163, 19), [8, 13, 133], 2, 52],
    [river(149, 20), [9, 20, 103], 2, 54],
    [river(136, 25), [1, 39, 77], 1, 56],
    [river(124, 37), [-19, 62, 65], 3, 59],
    [[-8, 55, 112], [-42, 79, 61], 4, 61],
    [[-19, 74, 99], [-54, 87, 61], 2, 62],
    // 神游 — bank past the wall, cross the ridges, then orbit the needle.
    [[-27, 91, 80], [-50, 87, 38], -2, 62],
    [[-24, 102, 60], [5, 75, 9], -5, 63],
    [[1, 111, 48], [57, 82, 12], -4, 64],
    [[34, 119, 43], [78, 90, 7], 1, 63],
    [[68, 115, 30], [73, 82, -20], 5, 61],
    [[80, 116, 4], [37, 78, -28], 4, 60],
    [[63, 108, -29], spire, 1, 59],
    [[25, 98, -36], spire, -2, 58],
    [[-15, 97, -34], spire, -4, 57],
    [[-52, 105, -35], spire, -4, 56],
    [[-78, 113, -59], spire, -4, 56],
    [[-75, 119, -96], spire, -4, 56],
    [[-43, 118, -115], spire, -4, 56],
    [[-7, 110, -102], spire, -4, 57],
    [[5, 100, -67], spire, -3, 58],
    [[13, 91, -49], spire, 0, 60],
    // 归隐 — descend across the lake and hold the far-shore pavilion.
    [[33, 82, -71], [1, 41, -151], 3, 61],
    [[54, 69, -99], [29, 20, -173], 2, 60],
    [[60, 53, -123], [25, 7, -195], 0, 58],
    [[58, 37, -143], [9, 4, -205], -2, 56],
    [[49, 23, -158], [-14, 5, -203], -2, 54],
    [[36, 14, -168], shore, -1, 52],
    [[23, 9, -174], shore, 0, 50],
    [[13, 7, -178], shore, 0, 48],
    [[7, 6, -180], shore, 0, 47],
    [[5, 6, -181], shore, 0, 47],
  ];

  // Uniform knots preserve the authored timing, including stationary focus points.
  const spline = points => new T.CatmullRomCurve3(
    points.map(point => new T.Vector3(...point)), false, 'catmullrom');
  const eye = spline(shots.map(row => row[0]));
  const focus = spline(shots.map(row => row[1]));
  const lens = spline(shots.map(([, , bank, fov]) => [T.MathUtils.degToRad(bank), fov, 0]));

  function progress(t) {
    if (t <= DURATION - 5) return t / DURATION;
    // End with zero slope while matching the incoming clock rate.
    const remaining = (DURATION - t) / 5;
    return 1 - 5 * remaining ** 2 * (2 - remaining) / DURATION;
  }

  function cameraAt(seconds) {
    if (!Number.isFinite(seconds)) throw new TypeError('Expected finite seconds');
    const t = T.MathUtils.clamp(seconds, 0, DURATION);
    const u = progress(t);
    const { x: roll, y: fov } = lens.getPoint(u);
    const a = Math.max(0, t - .001), b = Math.min(DURATION, t + .001);
    const speed = t === DURATION ? 0 :
      eye.getPoint(progress(a)).distanceTo(eye.getPoint(progress(b))) / (b - a);
    return { position: eye.getPoint(u), target: focus.getPoint(u), roll, fov, speed };
  }

  if (commonJS) module.exports = { cameraAt };
  else window.ShowcaseCamera = { cameraAt };
})();

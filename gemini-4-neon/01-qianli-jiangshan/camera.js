/**
 * 180-second continuous aerial camera spline and three-act choreography
 * for 《千里江山图》 (01-qianli-jiangshan).
 *
 * Dual-environment UMD module:
 *   - Node.js: `const camera = require('./01-qianli-jiangshan/camera.js');`
 *   - Browser classic `<script>`: attaches to `window.GeminiNeon.camera`
 *     (expects `vendor/three-bundle.js` and `contracts/timeline.js` loaded first).
 *
 * Acts (aligned with `contracts/timeline.js`):
 *   - Act 1 (入山, 0–55s): low glide over wide river past bridge & pavilion,
 *     rising to reveal layered blue-green peaks.
 *   - Act 2 (神游, 55–135s): soaring sweep through cloud seas, banking past
 *     sheer cliffs, weaving ridges, circling the cloud-piercing spire.
 *   - Act 3 (归隐, 135–180s): gentle descent into warm dusk valley toward
 *     cottage & mirror lake, settling into a still hold for the epilogue.
 *
 * Exported reveal cue list (`REVEALS` / `reveals`) uses the cue schema from
 * `contracts/score.js` (`time`, `type`, `label`, `act`, plus `id`, `landmark`,
 * `description`) so the score module can align musical accents directly.
 */
(function (root, factory) {
  var THREE = (root && root.THREE) || (typeof globalThis !== 'undefined' && globalThis.THREE) || null;
  var timeline = null;

  if (typeof module === 'object' && module.exports) {
    try {
      timeline = require('./contracts/timeline.js');
    } catch (_err) {
      timeline = null;
    }
    if (!THREE) {
      try {
        require('../vendor/three-bundle.js');
        THREE = (typeof globalThis !== 'undefined' && globalThis.THREE) || (root && root.THREE) || null;
      } catch (_err2) {
        try {
          THREE = require('three');
        } catch (_err3) {
          THREE = null;
        }
      }
    }
  } else if (root && root.GeminiNeon && root.GeminiNeon.timeline) {
    timeline = root.GeminiNeon.timeline;
  }

  var api = factory(THREE, timeline);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.GeminiNeon = root.GeminiNeon || {};
    root.GeminiNeon.camera = api;
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this, function (THREE, timeline) {
  'use strict';

  var DURATION = timeline ? timeline.DURATION : 180;
  var ACT_1_END = timeline ? timeline.ACT_1_END : 55;
  var ACT_2_END = timeline ? timeline.ACT_2_END : 135;

  var DEFAULT_MIN_CLEARANCE = 12;
  var DEFAULT_CLEARANCE_MARGIN = 4;
  var DEFAULT_MAX_ROLL = 0.28; // ~16 degrees gentle aerial banking
  var DEFAULT_VALIDATION_STEP = 0.05;
  var ARC_LENGTH_DIVISIONS = 2000;
  var TIME_TABLE_STEPS = 3600; // 0.05s resolution across 180s

  /**
   * Default landmark coordinates in world units.
   * Can be overridden via `createCameraTimeline({ landmarks })` as either an
   * array of `{ id, x, y?, z }` objects or a map keyed by `id`.
   */
  var DEFAULT_LANDMARKS = Object.freeze([
    Object.freeze({ id: 'riverStart', name: '广江入口', x: -240, y: 0, z: 185 }),
    Object.freeze({ id: 'bridge', name: '虹桥', x: -170, y: 4, z: 125 }),
    Object.freeze({ id: 'pavilion', name: '临水亭', x: -108, y: 10, z: 72 }),
    Object.freeze({ id: 'peaks', name: '青绿层峦', x: -24, y: 62, z: -18 }),
    Object.freeze({ id: 'cloudSea', name: '云海', x: 74, y: 74, z: -84 }),
    Object.freeze({ id: 'cliffs', name: '绝壁', x: 158, y: 88, z: -36 }),
    Object.freeze({ id: 'ridges', name: '连绵山脊', x: 124, y: 82, z: 68 }),
    Object.freeze({ id: 'spire', name: '入云主峰', x: 34, y: 122, z: 18 }),
    Object.freeze({ id: 'duskValley', name: '暮色幽谷', x: -66, y: 24, z: -96 }),
    Object.freeze({ id: 'cottage', name: '水畔草堂', x: -138, y: 8, z: -154 }),
    Object.freeze({ id: 'mirrorLake', name: '明镜湖', x: -176, y: 0, z: -182 })
  ]);

  /**
   * Documented reveal cue times across the 180-second timeline.
   * Compatible with `contracts/score.js` (`validateCueEvent`).
   */
  var REVEALS = Object.freeze([
    Object.freeze({ id: 'bridge_pass', time: 14, type: 'camera', label: 'Bridge pass', act: '入山', landmark: 'bridge',
      description: 'Low aerial glide over the wide river passing the arched bridge' }),
    Object.freeze({ id: 'pavilion_pass', time: 26, type: 'camera', label: 'Pavilion pass', act: '入山', landmark: 'pavilion',
      description: 'Skimming past the waterside pavilion as the valley opens' }),
    Object.freeze({ id: 'peaks_reveal', time: 42, type: 'camera', label: 'Peaks reveal', act: '入山', landmark: 'peaks',
      description: 'Rising above the river mist to reveal layered blue-green peaks' }),
    Object.freeze({ id: 'cloud_sea_entry', time: 58, type: 'camera', label: 'Cloud sea entry', act: '神游', landmark: 'cloudSea',
      description: 'Soaring sweep out into the sunlit cloud sea' }),
    Object.freeze({ id: 'cliff_bank', time: 80, type: 'camera', label: 'Cliff bank', act: '神游', landmark: 'cliffs',
      description: 'Banking sweep past sheer vertical cliffs' }),
    Object.freeze({ id: 'ridge_weave', time: 96, type: 'camera', label: 'Ridge weave', act: '神游', landmark: 'ridges',
      description: 'Weaving between undulating blue-green mountain ridges' }),
    Object.freeze({ id: 'spire_reveal', time: 108, type: 'camera', label: 'Spire reveal', act: '神游', landmark: 'spire',
      description: 'Circling the cloud-piercing spire with waterfalls and cranes' }),
    Object.freeze({ id: 'dusk_arrival', time: 142, type: 'camera', label: 'Dusk arrival', act: '归隐', landmark: 'duskValley',
      description: 'Gentle descent into the warm dusk valley' }),
    Object.freeze({ id: 'cottage_lake_reveal', time: 158, type: 'camera', label: 'Cottage and mirror lake reveal', act: '归隐', landmark: 'cottage',
      description: 'Approaching the secluded cottage and still mirror lake' }),
    Object.freeze({ id: 'epilogue_hold', time: 172, type: 'camera', label: 'Epilogue still hold', act: '归隐', landmark: 'mirrorLake',
      description: 'Gentle settle into a still hold for the title and seal epilogue' })
  ]);

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function clampTime(t) {
    if (timeline && typeof timeline.clampTime === 'function') return timeline.clampTime(t);
    if (typeof t !== 'number' || !Number.isFinite(t)) {
      throw new TypeError('Camera time t must be a finite number (seconds)');
    }
    return clamp(t, 0, DURATION);
  }

  function getActInfo(t) {
    if (timeline && typeof timeline.actAt === 'function') return timeline.actAt(t);
    var time = clampTime(t);
    if (time < ACT_1_END) return { index: 0, number: 1, name: '入山', start: 0, end: ACT_1_END };
    if (time < ACT_2_END) return { index: 1, number: 2, name: '神游', start: ACT_1_END, end: ACT_2_END };
    return { index: 2, number: 3, name: '归隐', start: ACT_2_END, end: DURATION };
  }

  function smootherstep(edge0, edge1, x) {
    if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
    var u = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return u * u * u * (u * (u * 6 - 15) + 10);
  }

  // C^infinity smooth maximum: strictly >= max(a, b) for all k > 0.
  function smoothMax(a, b, k) {
    var diff = a - b;
    return 0.5 * (a + b + Math.sqrt(diff * diff + k * k));
  }

  // Smooth C^2 speed-weight profile w(t) >= 0 across [0, 180], settling to 0 by t=177s.
  function speedWeightAt(t) {
    var w = 0.86;
    w += 0.36 * smootherstep(36, 62, t);
    w -= 0.14 * smootherstep(102, 114, t);
    w += 0.08 * smootherstep(122, 132, t);
    w -= 0.42 * smootherstep(128, 148, t);
    return Math.max(0, w * (1 - smootherstep(156, 177, t)));
  }

  // High-resolution C^1-exact cumulative integral table mapping t in [0, 180] -> u in [0, 1].
  function buildTimeParameterTable() {
    var n = TIME_TABLE_STEPS;
    var dt = DURATION / n;
    var weights = new Float64Array(n + 1);
    var cum = new Float64Array(n + 1);

    weights[0] = speedWeightAt(0);
    cum[0] = 0;

    for (var i = 1; i <= n; i += 1) {
      var wMid = speedWeightAt((i - 0.5) * dt);
      var wCurr = speedWeightAt(i * dt);
      weights[i] = wCurr;
      cum[i] = cum[i - 1] + (dt / 6) * (weights[i - 1] + 4 * wMid + wCurr);
    }

    var total = cum[n];
    var uTable = new Float64Array(n + 1);
    var duTable = new Float64Array(n + 1);
    for (var j = 0; j <= n; j += 1) {
      uTable[j] = total > 0 ? cum[j] / total : j / n;
      duTable[j] = total > 0 ? weights[j] / total : 1 / DURATION;
    }
    uTable[0] = 0;
    uTable[n] = 1;

    function uAt(t) {
      var time = clampTime(t);
      if (time <= 0) return 0;
      if (time >= DURATION) return 1;
      var f = time / dt;
      var idx = Math.floor(f);
      if (idx >= n) return 1;
      var s = f - idx;
      // Cubic Hermite interpolation using exact derivatives duTable
      var s2 = s * s;
      var s3 = s2 * s;
      var h00 = 2 * s3 - 3 * s2 + 1;
      var h10 = s3 - 2 * s2 + s;
      var h01 = -2 * s3 + 3 * s2;
      var h11 = s3 - s2;
      var val = h00 * uTable[idx] + h10 * dt * duTable[idx] + h01 * uTable[idx + 1] + h11 * dt * duTable[idx + 1];
      return clamp(val, 0, 1);
    }

    return { uAt: uAt };
  }

  /**
   * Smooth FOV curve (degrees) across [0, 180].
   * Intimate river framing (~46°) -> soaring vistas (~54°) -> composed scroll epilogue (~44°).
   */
  function fovAt(t) {
    var time = clampTime(t);
    var fov = 46;
    fov += 8 * smootherstep(34, 64, time);
    fov -= 2 * smootherstep(104, 120, time);
    fov -= 8 * smootherstep(132, 166, time);
    return fov;
  }

  function defaultHeightAt() {
    return 0;
  }

  function safeHeightAt(heightFn, x, z) {
    var h = heightFn(x, z);
    if (typeof h !== 'number' || !Number.isFinite(h)) {
      throw new TypeError('heightAt(' + x + ', ' + z + ') must return a finite number');
    }
    return h;
  }

  /**
   * Normalize default + injected landmarks into a map keyed by id.
   * Accepts an array of `{ id, x, y?, z }` or an object map `{ [id]: { x, y?, z } }`.
   */
  function resolveLandmarks(injected, heightFn) {
    var map = {};
    var i;
    function apply(id, entry) {
      if (!entry || typeof entry !== 'object') return;
      var base = map[id] || { id: id, name: entry.name || id, x: 0, y: 0, z: 0 };
      var nx = typeof entry.x === 'number' && Number.isFinite(entry.x) ? entry.x : base.x;
      var nz = typeof entry.z === 'number' && Number.isFinite(entry.z) ? entry.z : base.z;
      var ground = safeHeightAt(heightFn, nx, nz);
      var ny = typeof entry.y === 'number' && Number.isFinite(entry.y) ? entry.y : Math.max(base.y, ground);
      map[id] = { id: id, name: entry.name || base.name, x: nx, y: ny, z: nz };
    }

    for (i = 0; i < DEFAULT_LANDMARKS.length; i += 1) {
      var def = DEFAULT_LANDMARKS[i];
      var defGround = safeHeightAt(heightFn, def.x, def.z);
      map[def.id] = { id: def.id, name: def.name, x: def.x, y: Math.max(def.y, defGround), z: def.z };
    }

    if (Array.isArray(injected)) {
      for (i = 0; i < injected.length; i += 1) {
        if (injected[i] && typeof injected[i].id === 'string') {
          apply(injected[i].id, injected[i]);
        }
      }
    } else if (injected && typeof injected === 'object') {
      var keys = Object.keys(injected);
      for (i = 0; i < keys.length; i += 1) {
        apply(keys[i], injected[keys[i]]);
      }
    }

    return map;
  }

  /**
   * Build raw choreography position & look-target waypoints anchored to landmarks.
   * Waypoints are ordered continuously across all three acts with no seam at 55s or 135s.
   */
  function buildWaypoints(lm, ThreeLib) {
    var V = ThreeLib.Vector3;

    var pos = [
      // --- Act 1: 入山 (0–55s) — low glide over wide river past bridge & pavilion, rising to peaks ---
      new V(lm.riverStart.x, lm.riverStart.y + 18, lm.riverStart.z),
      new V(lm.bridge.x - 36, lm.bridge.y + 16, lm.bridge.z + 30),
      new V(lm.bridge.x + 8, lm.bridge.y + 18, lm.bridge.z - 8),
      new V(lm.pavilion.x - 24, lm.pavilion.y + 20, lm.pavilion.z + 24),
      new V(lm.pavilion.x + 18, lm.pavilion.y + 28, lm.pavilion.z - 18),
      new V(lm.peaks.x - 42, lm.peaks.y + 22, lm.peaks.z + 44),
      new V(lm.peaks.x + 6, lm.peaks.y + 34, lm.peaks.z - 10),

      // --- Act 2: 神游 (55–135s) — cloud sea, bank past cliffs, weave ridges, circle spire ---
      new V(lm.cloudSea.x - 24, lm.cloudSea.y + 34, lm.cloudSea.z + 18),
      new V(lm.cloudSea.x + 28, lm.cloudSea.y + 38, lm.cloudSea.z - 14),
      new V(lm.cliffs.x - 22, lm.cliffs.y + 34, lm.cliffs.z - 28),
      new V(lm.cliffs.x + 22, lm.cliffs.y + 30, lm.cliffs.z + 16),
      new V(lm.ridges.x + 24, lm.ridges.y + 28, lm.ridges.z - 18),
      new V(lm.ridges.x - 16, lm.ridges.y + 32, lm.ridges.z + 24),
      // Circle around the cloud-piercing spire (waterfalls & cranes)
      new V(lm.spire.x + 56, lm.spire.y + 16, lm.spire.z + 44),
      new V(lm.spire.x + 62, lm.spire.y + 22, lm.spire.z - 32),
      new V(lm.spire.x - 10, lm.spire.y + 26, lm.spire.z - 62),
      new V(lm.spire.x - 62, lm.spire.y + 18, lm.spire.z - 12),
      new V(lm.spire.x - 44, lm.spire.y + 6, lm.spire.z - 58),

      // --- Act 3: 归隐 (135–180s) — gentle descent into warm dusk valley to cottage & mirror lake ---
      new V(lm.duskValley.x + 12, lm.duskValley.y + 42, lm.duskValley.z + 24),
      new V(lm.duskValley.x - 24, lm.duskValley.y + 28, lm.duskValley.z - 18),
      new V(lm.cottage.x + 28, lm.cottage.y + 22, lm.cottage.z + 22),
      new V(lm.cottage.x - 12, lm.cottage.y + 18, lm.cottage.z - 10),
      new V(lm.mirrorLake.x + 10, lm.mirrorLake.y + 16, lm.mirrorLake.z + 16),
      new V(lm.mirrorLake.x - 18, lm.mirrorLake.y + 16, lm.mirrorLake.z - 12)
    ];

    var target = [
      // --- Act 1 look targets ---
      new V(lm.bridge.x, lm.bridge.y + 6, lm.bridge.z),
      new V(lm.bridge.x + 14, lm.bridge.y + 8, lm.bridge.z - 12),
      new V(lm.pavilion.x, lm.pavilion.y + 10, lm.pavilion.z),
      new V(lm.pavilion.x + 18, lm.pavilion.y + 14, lm.pavilion.z - 16),
      new V(lm.peaks.x - 12, lm.peaks.y + 4, lm.peaks.z + 12),
      new V(lm.peaks.x + 8, lm.peaks.y + 12, lm.peaks.z - 8),
      new V(lm.cloudSea.x, lm.cloudSea.y + 6, lm.cloudSea.z),

      // --- Act 2 look targets ---
      new V(lm.cloudSea.x + 30, lm.cloudSea.y + 10, lm.cloudSea.z - 12),
      new V(lm.cliffs.x, lm.cliffs.y + 12, lm.cliffs.z),
      new V(lm.cliffs.x + 8, lm.cliffs.y + 10, lm.cliffs.z + 10),
      new V(lm.ridges.x, lm.ridges.y + 8, lm.ridges.z),
      new V(lm.ridges.x - 14, lm.ridges.y + 12, lm.ridges.z + 14),
      new V(lm.spire.x, lm.spire.y - 6, lm.spire.z),
      // Gaze steadily toward the cloud-piercing spire during the orbit
      new V(lm.spire.x, lm.spire.y - 2, lm.spire.z),
      new V(lm.spire.x, lm.spire.y + 2, lm.spire.z),
      new V(lm.spire.x, lm.spire.y - 4, lm.spire.z),
      new V(lm.spire.x - 10, lm.spire.y - 12, lm.spire.z - 14),
      new V(lm.duskValley.x, lm.duskValley.y + 8, lm.duskValley.z),

      // --- Act 3 look targets ---
      new V(lm.duskValley.x - 18, lm.duskValley.y + 6, lm.duskValley.z - 18),
      new V(lm.cottage.x, lm.cottage.y + 8, lm.cottage.z),
      new V(lm.cottage.x - 10, lm.cottage.y + 6, lm.cottage.z - 8),
      new V(lm.mirrorLake.x, lm.mirrorLake.y + 6, lm.mirrorLake.z),
      new V(lm.cottage.x + 16, lm.cottage.y + 12, lm.cottage.z + 12),
      // Final epilogue framing: cottage, mirror lake foreground, distant spire silhouette
      new V(lm.cottage.x + 28, lm.cottage.y + 18, lm.cottage.z + 24)
    ];

    return { pos: pos, target: target };
  }

  /**
   * Enforce terrain clearance (+ construction margin) directly on the
   * CatmullRomCurve3 control points via iterative spline sampling and lifting.
   */
  function enforceControlPointClearance(posPoints, heightFn, requiredClearance, ThreeLib) {
    var i;
    // Initial pass: lift every control point above terrain + requiredClearance
    for (i = 0; i < posPoints.length; i += 1) {
      var p = posPoints[i];
      var g = safeHeightAt(heightFn, p.x, p.z);
      if (p.y < g + requiredClearance) {
        p.y = g + requiredClearance;
      }
    }

    // Iterative spline refinement: sample densely between control points and
    // smoothly lift nearby control points if the interpolated spline dips too low.
    var maxIterations = 8;
    var sampleCount = 720;
    var segCount = posPoints.length - 1;

    for (var iter = 0; iter < maxIterations; iter += 1) {
      var curve = new ThreeLib.CatmullRomCurve3(posPoints, false, 'centripetal');
      var maxDeficit = 0;
      var lifts = new Float64Array(posPoints.length);

      for (var s = 0; s <= sampleCount; s += 1) {
        var u = s / sampleCount;
        var pt = curve.getPoint(u);
        var ground = safeHeightAt(heightFn, pt.x, pt.z);
        var deficit = ground + requiredClearance - pt.y;
        if (deficit > 0) {
          if (deficit > maxDeficit) maxDeficit = deficit;
          var idxFloat = u * segCount;
          var idx0 = Math.floor(idxFloat);
          var idx1 = Math.min(segCount, idx0 + 1);
          var frac = idxFloat - idx0;
          var w0 = 1 - frac;
          var w1 = frac;
          // Distribute lift smoothly to bracketing control points
          var lift0 = deficit * (0.65 + 0.45 * w0);
          var lift1 = deficit * (0.65 + 0.45 * w1);
          if (lift0 > lifts[idx0]) lifts[idx0] = lift0;
          if (lift1 > lifts[idx1]) lifts[idx1] = lift1;
        }
      }

      if (maxDeficit <= 1e-3) {
        break;
      }
      for (i = 0; i < posPoints.length; i += 1) {
        posPoints[i].y += lifts[i];
      }
    }
  }

  function requireNonNegative(val, fallback, name) {
    var n = val === undefined ? fallback : val;
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) {
      throw new TypeError(name + ' must be a non-negative finite number');
    }
    return n;
  }

  /**
   * Create a deterministic 180-second camera timeline controller.
   * Options: `{ heightAt, landmarks, minClearance, clearanceMargin, maxRoll, THREE }`.
   */
  function createCameraTimeline(options) {
    var opts = options || {};
    var ThreeLib = opts.THREE || THREE;
    if (!ThreeLib || typeof ThreeLib.CatmullRomCurve3 !== 'function' || typeof ThreeLib.Vector3 !== 'function') {
      throw new Error('THREE.CatmullRomCurve3 and THREE.Vector3 are required to create the camera timeline');
    }

    var heightFn = opts.heightAt === undefined ? defaultHeightAt : opts.heightAt;
    if (typeof heightFn !== 'function') {
      throw new TypeError('options.heightAt must be a function (x, z) => number');
    }

    var minClearance = requireNonNegative(opts.minClearance, DEFAULT_MIN_CLEARANCE, 'options.minClearance');
    var clearanceMargin = requireNonNegative(opts.clearanceMargin, DEFAULT_CLEARANCE_MARGIN, 'options.clearanceMargin');
    var maxRoll = requireNonNegative(opts.maxRoll, DEFAULT_MAX_ROLL, 'options.maxRoll');

    var landmarks = resolveLandmarks(opts.landmarks, heightFn);
    var waypoints = buildWaypoints(landmarks, ThreeLib);
    enforceControlPointClearance(waypoints.pos, heightFn, minClearance + clearanceMargin, ThreeLib);

    var positionCurve = new ThreeLib.CatmullRomCurve3(waypoints.pos, false, 'centripetal');
    positionCurve.arcLengthDivisions = ARC_LENGTH_DIVISIONS;
    positionCurve.updateArcLengths();

    var targetCurve = new ThreeLib.CatmullRomCurve3(waypoints.target, false, 'centripetal');
    targetCurve.arcLengthDivisions = ARC_LENGTH_DIVISIONS;
    targetCurve.updateArcLengths();

    var timeParam = buildTimeParameterTable();
    var smoothFloorK = Math.max(0.5, clearanceMargin * 0.5);

    function positionAt(t) {
      var pt = positionCurve.getPointAt(timeParam.uAt(t));
      var ground = safeHeightAt(heightFn, pt.x, pt.z);
      // Smooth analytical floor guarantees y >= ground + minClearance without derivative kinks.
      pt.y = smoothMax(pt.y, ground + minClearance, smoothFloorK);
      return pt;
    }

    function targetAt(t) {
      return targetCurve.getPointAt(timeParam.uAt(t));
    }

    function velocityAt(t, dt) {
      var h = dt === undefined ? 0.05 : dt;
      var t0 = Math.max(0, t - h);
      var t1 = Math.min(DURATION, t + h);
      var span = t1 - t0;
      if (span <= 0) return new ThreeLib.Vector3(0, 0, 0);
      return positionAt(t1).sub(positionAt(t0)).divideScalar(span);
    }

    function rollAt(t, speed) {
      if (maxRoll === 0 || speed <= 1e-4) return 0;
      var t0 = Math.max(0, t - 0.5);
      var t1 = Math.min(DURATION, t + 0.5);
      var span = t1 - t0;
      if (span <= 1e-6) return 0;

      var vPrev = velocityAt(t0, 0.1);
      var vNext = velocityAt(t1, 0.1);
      var vMid = velocityAt(t, 0.1);
      var horizLen = Math.hypot(vMid.x, vMid.z);
      if (horizLen <= 1e-4) return 0;

      // Horizontal right vector = forward x up(0,1,0) = (-fwdZ, 0, fwdX)
      var rightX = -vMid.z / horizLen;
      var rightZ = vMid.x / horizLen;
      var lateralAcc = ((vNext.x - vPrev.x) * rightX + (vNext.z - vPrev.z) * rightZ) / span;
      var vFade = (speed * speed) / (speed * speed + 9.0);
      return clamp(-maxRoll * Math.tanh(lateralAcc * 0.22) * vFade, -maxRoll, maxRoll);
    }

    function cameraPoseAt(t) {
      var time = clampTime(t);
      var act = getActInfo(time);
      var pos = positionAt(time);
      var tgt = targetAt(time);
      var speed = velocityAt(time, 0.05).length();
      var roll = rollAt(time, speed);
      var fov = fovAt(time);
      var clearance = pos.y - safeHeightAt(heightFn, pos.x, pos.z);
      var dir = tgt.clone().sub(pos);
      if (dir.lengthSq() > 1e-12) dir.normalize();
      else dir.set(0, 0, -1);

      return {
        time: time,
        act: act.name,
        actIndex: act.index,
        position: pos,
        target: tgt,
        direction: dir,
        roll: roll,
        fov: fov,
        speed: speed,
        clearance: clearance
      };
    }

    function validateClearance(validateOptions) {
      var vOpts = validateOptions || {};
      var step = vOpts.step === undefined ? DEFAULT_VALIDATION_STEP : vOpts.step;
      if (typeof step !== 'number' || !Number.isFinite(step) || step <= 0) {
        throw new TypeError('validateClearance step must be a positive finite number');
      }
      var required = vOpts.minClearance === undefined ? minClearance : vOpts.minClearance;
      var steps = Math.ceil(DURATION / step);
      var minFound = Infinity;
      var minTime = 0;
      var violations = [];

      for (var i = 0; i <= steps; i += 1) {
        var t = i === steps ? DURATION : Math.min(DURATION, i * step);
        var pose = cameraPoseAt(t);
        if (pose.clearance < minFound) {
          minFound = pose.clearance;
          minTime = t;
        }
        if (pose.clearance < required) {
          violations.push({
            time: t,
            clearance: pose.clearance,
            required: required,
            position: { x: pose.position.x, y: pose.position.y, z: pose.position.z }
          });
        }
      }

      return {
        ok: violations.length === 0,
        minClearanceFound: minFound,
        minClearanceRequired: required,
        minClearanceTime: minTime,
        sampleCount: steps + 1,
        violations: violations
      };
    }

    return Object.freeze({
      DURATION: DURATION,
      minClearance: minClearance,
      clearanceMargin: clearanceMargin,
      maxRoll: maxRoll,
      landmarks: Object.freeze(landmarks),
      reveals: REVEALS,
      REVEALS: REVEALS,
      positionCurve: positionCurve,
      targetCurve: targetCurve,
      cameraPoseAt: cameraPoseAt,
      validateClearance: validateClearance
    });
  }

  var defaultInstance = null;
  function getDefaultInstance() {
    if (!defaultInstance) defaultInstance = createCameraTimeline();
    return defaultInstance;
  }

  return Object.freeze({
    DURATION: DURATION,
    DEFAULT_MIN_CLEARANCE: DEFAULT_MIN_CLEARANCE,
    DEFAULT_CLEARANCE_MARGIN: DEFAULT_CLEARANCE_MARGIN,
    DEFAULT_MAX_ROLL: DEFAULT_MAX_ROLL,
    DEFAULT_LANDMARKS: DEFAULT_LANDMARKS,
    REVEALS: REVEALS,
    reveals: REVEALS,
    createCameraTimeline: createCameraTimeline,
    cameraPoseAt: function (t) { return getDefaultInstance().cameraPoseAt(t); },
    validateClearance: function (opts) { return getDefaultInstance().validateClearance(opts); }
  });
});

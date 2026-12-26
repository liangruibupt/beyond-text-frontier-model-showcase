/**
 * Deterministic procedural terrain, hero peaks, clearance helpers, landmarks,
 * and seeded scenic prop layouts for《千里江山》(01-qianli-jiangshan).
 *
 * Pure JS (no DOM / Three.js dependency). Works in Node (`require`) and as a
 * classic browser `<script>` attaching to `window.GeminiNeon.terrain`.
 */
(function (root, factory) {
  var rngMod = null;
  if (typeof module === 'object' && module.exports) {
    try {
      rngMod = require('./contracts/rng.js');
    } catch (_err) {
      rngMod = null;
    }
  } else if (root && root.GeminiNeon && root.GeminiNeon.rng) {
    rngMod = root.GeminiNeon.rng;
  }

  var api = factory(rngMod);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.GeminiNeon = root.GeminiNeon || {};
    root.GeminiNeon.terrain = api;
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this, function (rngMod) {
  'use strict';

  var DEFAULT_SEED = rngMod ? rngMod.DEFAULT_SEED : 0x514c4a53;
  var WORLD_SIZE = 720;
  var HALF_WORLD = WORLD_SIZE * 0.5;
  var WATER_LEVEL = 0.0;
  var CLOUD_SEA_Y = 48.0;

  function fallbackCreateRng(seed) {
    var s = (typeof seed === 'number' && Number.isFinite(seed) ? seed : DEFAULT_SEED) >>> 0;
    function next() {
      s = (s + 0x6d2b79f5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      seed: s,
      next: next,
      range: function (min, max) { return min + next() * (max - min); },
      int: function (min, max) { return min + Math.floor(next() * (max - min + 1)); },
      chance: function (p) { return next() < (p === undefined ? 0.5 : p); },
      pick: function (arr) { return arr[Math.floor(next() * arr.length)]; },
      fork: function (salt) {
        var h = 0x811c9dc5;
        var str = String(salt);
        for (var i = 0; i < str.length; i += 1) {
          h ^= str.charCodeAt(i);
          h = Math.imul(h, 0x01000193);
        }
        return fallbackCreateRng(((Math.imul(s ^ (h >>> 0), 0x9e3779b1)) ^ (h >>> 13)) >>> 0);
      }
    };
  }

  function makeRng(seed) {
    if (rngMod && typeof rngMod.createRng === 'function') {
      return rngMod.createRng(seed);
    }
    return fallbackCreateRng(seed);
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    if (edge0 === edge1) return x < edge0 ? 0 : 1;
    var t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  /**
   * Build deterministic 2D gradient noise from a seeded RNG.
   */
  function buildNoise2D(rng) {
    var perm = new Uint8Array(512);
    var p = new Uint8Array(256);
    var i;
    for (i = 0; i < 256; i += 1) {
      p[i] = i;
    }
    for (i = 255; i > 0; i -= 1) {
      var j = Math.floor(rng.next() * (i + 1));
      var tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    for (i = 0; i < 512; i += 1) {
      perm[i] = p[i & 255];
    }

    var gradX = new Float64Array(16);
    var gradZ = new Float64Array(16);
    for (i = 0; i < 16; i += 1) {
      var ang = (i / 16) * Math.PI * 2;
      gradX[i] = Math.cos(ang);
      gradZ[i] = Math.sin(ang);
    }

    function noise2D(x, z) {
      var xi = Math.floor(x);
      var zi = Math.floor(z);
      var xf = x - xi;
      var zf = z - zi;

      var X = xi & 255;
      var Z = zi & 255;

      var u = fade(xf);
      var v = fade(zf);

      var aa = perm[perm[X] + Z] & 15;
      var ab = perm[perm[X] + Z + 1] & 15;
      var ba = perm[perm[X + 1] + Z] & 15;
      var bb = perm[perm[X + 1] + Z + 1] & 15;

      var x1 = lerp(
        gradX[aa] * xf + gradZ[aa] * zf,
        gradX[ba] * (xf - 1) + gradZ[ba] * zf,
        u
      );
      var x2 = lerp(
        gradX[ab] * xf + gradZ[ab] * (zf - 1),
        gradX[bb] * (xf - 1) + gradZ[bb] * (zf - 1),
        u
      );
      return lerp(x1, x2, v);
    }

    function fbm(x, z, octaves, lacunarity, gain) {
      var sum = 0;
      var amp = 0.5;
      var freq = 1.0;
      var norm = 0;
      var lac = lacunarity || 2.04;
      var g = gain || 0.5;
      for (var o = 0; o < octaves; o += 1) {
        sum += amp * noise2D(x * freq, z * freq);
        norm += amp;
        freq *= lac;
        amp *= g;
      }
      return norm > 0 ? sum / norm : 0;
    }

    function ridgedFbm(x, z, octaves, lacunarity, gain) {
      var sum = 0;
      var amp = 0.5;
      var freq = 1.0;
      var weight = 1.0;
      var norm = 0;
      var lac = lacunarity || 2.12;
      var g = gain || 0.52;
      for (var o = 0; o < octaves; o += 1) {
        var n = 1.0 - Math.abs(noise2D(x * freq, z * freq));
        n = n * n * weight;
        weight = clamp(n * 1.8, 0.15, 1.0);
        sum += n * amp;
        norm += amp;
        freq *= lac;
        amp *= g;
      }
      return norm > 0 ? sum / norm : 0;
    }

    return {
      noise2D: noise2D,
      fbm: fbm,
      ridgedFbm: ridgedFbm
    };
  }

  /**
   * Create a deterministic terrain + landmarks + scenic prop layout for a seed.
   *
   * @param {number|string} [seed]
   */
  function createTerrain(seed) {
    var rootRng = makeRng(seed);
    var noiseRng = rootRng.fork('terrain-noise');
    var peakRng = rootRng.fork('hero-peaks');
    var propRng = rootRng.fork('scenic-props');

    var noise = buildNoise2D(noiseRng);

    // Subtle seeded phase offsets keep the river & motifs reproducible per seed
    // while preserving the 3-act spatial composition.
    var riverPhaseA = peakRng.range(-0.18, 0.18);
    var riverPhaseB = peakRng.range(-0.22, 0.22);
    var spireFlutePhase = peakRng.range(0, Math.PI * 2);

    // Winding river centerline from Act 1 (+Z) to Act 3 (-Z)
    function riverCenterX(z) {
      return (
        34.0 * Math.sin(z * 0.0115 + 0.35 + riverPhaseA) +
        16.0 * Math.sin(z * 0.0235 - 0.75 + riverPhaseB)
      );
    }

    function riverTangentAngle(z) {
      var dz = 1.5;
      var dx = riverCenterX(z - dz) - riverCenterX(z + dz);
      return Math.atan2(dx, -2 * dz);
    }

    // Mirror lake center in Act 3 dusk valley
    var mirrorLakeX = 22.0;
    var mirrorLakeZ = -222.0;
    var mirrorLakeRadius = 66.0;

    function riverHalfWidth(z) {
      // Base channel width ~22–26; widens slightly in central basin around z=-20
      var basinWiden = 14.0 * Math.exp(-Math.pow((z + 20.0) / 55.0, 2));
      var entryWiden = 6.0 * smoothstep(195, 290, z);
      var bridgeNarrow = -4.0 * Math.exp(-Math.pow((z - 175.0) / 26.0, 2));
      return 23.0 + basinWiden + entryWiden + bridgeNarrow;
    }

    // Authored hero feature coordinates
    var spirePos = { x: -12.0, z: -36.0 };
    var spireShoulder = { x: -34.0, z: -48.0 };

    // 拔地而起 sheer rising cliffs framing the Act 1 -> Act 2 mountain gate
    var sheerCliffs = [
      { x: -72.0, z: 92.0, radius: 34.0, height: 84.0, steepness: 3.8, phase: peakRng.range(0, 6.28) },
      { x: 82.0, z: 62.0, radius: 36.0, height: 78.0, steepness: 3.5, phase: peakRng.range(0, 6.28) },
      { x: 96.0, z: -14.0, radius: 38.0, height: 88.0, steepness: 3.6, phase: peakRng.range(0, 6.28) }
    ];

    // 峰峦叠错 overlapping jagged ridge peaks (layered depth bands)
    var ridgePeaks = [
      // Western overlapping range
      { x: -145, z: 165, rx: 48, rz: 42, h: 66 },
      { x: -175, z: 75, rx: 56, rz: 50, h: 86 },
      { x: -142, z: -25, rx: 46, rz: 48, h: 78 },
      { x: -225, z: -70, rx: 64, rz: 58, h: 94 },
      { x: -158, z: -155, rx: 52, rz: 48, h: 74 },
      { x: -195, z: -245, rx: 62, rz: 54, h: 84 },
      // Eastern overlapping range
      { x: 148, z: 185, rx: 48, rz: 42, h: 62 },
      { x: 182, z: 95, rx: 58, rz: 52, h: 84 },
      { x: 215, z: -10, rx: 64, rz: 56, h: 92 },
      { x: 168, z: -115, rx: 52, rz: 48, h: 80 },
      { x: 188, z: -215, rx: 58, rz: 52, h: 76 },
      // Northern amphitheater backdrop behind Mirror Lake
      { x: -72, z: -312, rx: 58, rz: 44, h: 82 },
      { x: 18, z: -326, rx: 64, rz: 42, h: 88 },
      { x: 112, z: -308, rx: 58, rz: 46, h: 78 }
    ];

    // Seeded jitter on ridge peaks (small, bounded so spire always dominates)
    for (var rp = 0; rp < ridgePeaks.length; rp += 1) {
      ridgePeaks[rp].x += peakRng.range(-6, 6);
      ridgePeaks[rp].z += peakRng.range(-6, 6);
      ridgePeaks[rp].h += peakRng.range(-4, 4);
      ridgePeaks[rp].angle = peakRng.range(0, Math.PI);
    }

    // Authored architectural landmark X/Z footprints
    var riverStartZ = 252.0;
    var riverStartX = riverCenterX(riverStartZ);

    var bridgeZ = 175.0;
    var bridgeX = riverCenterX(bridgeZ);
    var bridgeHalfSpan = riverHalfWidth(bridgeZ) + 4.5;

    var pavilionZ = 152.0;
    var pavilionX = riverCenterX(pavilionZ) + riverHalfWidth(pavilionZ) + 15.0;

    // Dusk valley warm-lantern cottage on a gentle lakeside peninsula
    var cottageX = -34.0;
    var cottageZ = -212.0;

    /**
     * Pure deterministic terrain height at world coordinates (x, z).
     * Water sits at WATER_LEVEL = 0.0; submerged beds return negative values.
     */
    function heightAt(x, z) {
      if (typeof x !== 'number' || typeof z !== 'number' || !Number.isFinite(x) || !Number.isFinite(z)) {
        throw new TypeError('heightAt(x, z) requires finite numbers');
      }

      // Domain-warped coordinates for painterly brushstroke folds
      var wx = x + 18.0 * noise.fbm(x * 0.0065 + 3.1, z * 0.0065 - 1.7, 3);
      var wz = z + 18.0 * noise.fbm(x * 0.0065 - 5.4, z * 0.0065 + 2.9, 3);

      // 1. Multi-scale ochre foothills (rolling base)
      var foothills = (noise.fbm(wx * 0.0055, wz * 0.0055, 4) * 0.5 + 0.5) * 24.0;
      var microDetail = noise.fbm(x * 0.032, z * 0.032, 3) * 3.2;

      // 2. Overlapping jagged ridges (峰峦叠错)
      var ridgeVal = noise.ridgedFbm(wx * 0.0075, wz * 0.0075, 5);
      // Corridor mask keeps the central river valley lower while outer flanks rise
      var rcX = riverCenterX(z);
      var distRiver = Math.abs(x - rcX);
      var corridorMask = smoothstep(26.0, 125.0, distRiver);

      // Reduce background ridges inside the immediate Spire cloud-sea basin
      var dxSpire = x - spirePos.x;
      var dzSpire = z - spirePos.z;
      var distSpire = Math.sqrt(dxSpire * dxSpire + dzSpire * dzSpire);
      var spireBasinMask = smoothstep(42.0, 105.0, distSpire);

      var h = foothills * (0.45 + 0.55 * corridorMask) +
              ridgeVal * 46.0 * corridorMask * (0.45 + 0.55 * spireBasinMask) +
              microDetail;

      // Add authored overlapping jagged ridge peaks
      for (var i = 0; i < ridgePeaks.length; i += 1) {
        var pk = ridgePeaks[i];
        var pdx = x - pk.x;
        var pdz = z - pk.z;
        var cosA = Math.cos(pk.angle);
        var sinA = Math.sin(pk.angle);
        var rx = (pdx * cosA - pdz * sinA) / pk.rx;
        var rz = (pdx * sinA + pdz * cosA) / pk.rz;
        var r2 = rx * rx + rz * rz;
        if (r2 < 5.5) {
          var peakNoise = 0.78 + 0.35 * noise.ridgedFbm(x * 0.018 + i * 1.7, z * 0.018 - i * 1.1, 3);
          var falloff = Math.exp(-Math.pow(r2, 0.85));
          h += pk.h * falloff * peakNoise * 0.72;
        }
      }

      // 3. Sheer rising cliffs (拔地而起)
      for (var c = 0; c < sheerCliffs.length; c += 1) {
        var cf = sheerCliffs[c];
        var cdx = x - cf.x;
        var cdz = z - cf.z;
        var cr = Math.sqrt(cdx * cdx + cdz * cdz);
        if (cr < cf.radius * 2.2) {
          var cAng = Math.atan2(cdz, cdx);
          var cFlute = 1.0 + 0.12 * Math.sin(3.0 * cAng + cf.phase) + 0.07 * Math.cos(5.0 * cAng);
          var nr = cr / (cf.radius * cFlute);
          // Steep flat-topped / serrated cliff silhouette
          var cliffBody = 1.0 / (1.0 + Math.pow(nr, cf.steepness));
          var crest = 0.84 + 0.28 * noise.ridgedFbm(x * 0.024 + c * 2.3, z * 0.024, 3);
          h = Math.max(h, cf.height * cliffBody * crest);
        }
      }

      // Cap non-spire terrain gently so the solitary spire always dominates
      if (h > 106.0) {
        h = 106.0 + (h - 106.0) * 0.15;
      }

      // 4. Carve winding river channel & Act 3 Mirror Lake
      var rhw = riverHalfWidth(z);
      var riverFactor = 1.0 - smoothstep(rhw * 0.55, rhw * 1.35, distRiver);

      var ldx = (x - mirrorLakeX) / (mirrorLakeRadius * 1.08);
      var ldz = (z - mirrorLakeZ) / (mirrorLakeRadius * 0.94);
      var lakeDist = Math.sqrt(ldx * ldx + ldz * ldz);
      // Organic shoreline wobble
      var lakeAng = Math.atan2(ldz, ldx);
      var lakeWobble = 1.0 + 0.08 * Math.sin(lakeAng * 3.0 + 0.5) + 0.05 * Math.cos(lakeAng * 5.0 - 0.9);
      var lakeFactor = 1.0 - smoothstep(0.68 * lakeWobble, 1.18 * lakeWobble, lakeDist);

      var waterCarve = Math.max(riverFactor, lakeFactor);
      if (waterCarve > 0) {
        var bedDepth = -4.2 - 1.6 * lakeFactor;
        h = lerp(h, bedDepth, waterCarve);
      }

      // 5. Solitary Spire (孤峰插云) — rises dramatically above the cloud sea
      if (distSpire < 82.0) {
        var sAng = Math.atan2(dzSpire, dxSpire);
        var flute = 1.0 + 0.13 * Math.sin(3.0 * sAng + spireFlutePhase) + 0.07 * Math.cos(5.0 * sAng - 0.6);
        var sr = distSpire / (31.0 * flute);
        var spireBody = 126.0 * Math.exp(-Math.pow(sr, 1.48));
        var pinnacle = 28.0 * Math.exp(-Math.pow(distSpire / 11.5, 1.75));
        var spireTexture = 0.94 + 0.12 * noise.ridgedFbm(x * 0.035, z * 0.035, 3);
        var spireH = (spireBody + pinnacle) * spireTexture;
        h = Math.max(h, spireH);
      }

      // Secondary shoulder crag beside the spire for classical Song composition
      var shDx = x - spireShoulder.x;
      var shDz = z - spireShoulder.z;
      var shR = Math.sqrt(shDx * shDx + shDz * shDz);
      if (shR < 42.0) {
        var shH = 74.0 * Math.exp(-Math.pow(shR / 17.5, 1.7));
        h = Math.max(h, shH);
      }

      // 6. Sculpt authored terraces for scenic architecture
      // 6a. Pavilion bluff overlooking river & bridge (Act 1)
      var pvDx = x - pavilionX;
      var pvDz = z - pavilionZ;
      var pvR = Math.sqrt(pvDx * pvDx + pvDz * pvDz);
      if (pvR < 22.0) {
        var pvBlend = 1.0 - smoothstep(8.5, 22.0, pvR);
        h = lerp(h, 15.5, pvBlend);
      }

      // 6b. Warm-lantern cottage lakeside peninsula in dusk valley (Act 3)
      var ctDx = x - cottageX;
      var ctDz = z - cottageZ;
      var ctR = Math.sqrt(ctDx * ctDx + ctDz * ctDz);
      if (ctR < 24.0) {
        var ctBlend = 1.0 - smoothstep(9.0, 24.0, ctR);
        h = lerp(h, 4.8, ctBlend);
      }

      // 6c. Stone bridge bank abutments so the arch lands cleanly on dry ground
      var brDz = Math.abs(z - bridgeZ);
      if (brDz < 14.0) {
        var bankSideDist = Math.abs(Math.abs(x - bridgeX) - (bridgeHalfSpan + 2.0));
        if (bankSideDist < 12.0) {
          var abutBlend = (1.0 - smoothstep(4.0, 12.0, bankSideDist)) * (1.0 - smoothstep(5.0, 14.0, brDz));
          h = Math.max(h, lerp(h, 3.6, abutBlend));
        }
      }

      return h;
    }

    /**
     * Approximate surface normal at (x, z) via central finite differences.
     */
    function normalAt(x, z, step) {
      var eps = step || 1.25;
      var hL = heightAt(x - eps, z);
      var hR = heightAt(x + eps, z);
      var hD = heightAt(x, z - eps);
      var hU = heightAt(x, z + eps);
      var nx = hL - hR;
      var ny = 2.0 * eps;
      var nz = hD - hU;
      var len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1.0;
      return { x: nx / len, y: ny / len, z: nz / len };
    }

    /**
     * Terrain slope magnitude |grad h| at (x, z).
     */
    function slopeAt(x, z, step) {
      var eps = step || 1.25;
      var dx = (heightAt(x + eps, z) - heightAt(x - eps, z)) / (2.0 * eps);
      var dz = (heightAt(x, z + eps) - heightAt(x, z - eps)) / (2.0 * eps);
      return Math.sqrt(dx * dx + dz * dz);
    }

    function waterDepthAt(x, z) {
      var d = WATER_LEVEL - heightAt(x, z);
      return d > 0 ? d : 0;
    }

    function isWater(x, z) {
      return heightAt(x, z) <= WATER_LEVEL + 0.05;
    }

    /**
     * Vertical clearance of a point (x, y, z) above max(terrain, water).
     */
    function clearanceAt(x, y, z) {
      var floorY = Math.max(heightAt(x, z), WATER_LEVEL);
      return y - floorY;
    }

    /**
     * Maximum surface height (terrain or water) within a horizontal radius.
     * Useful for camera spline clearance verification.
     */
    function maxHeightInRadius(x, z, radius) {
      var r = radius === undefined ? 0 : Math.max(0, radius);
      var maxY = Math.max(heightAt(x, z), WATER_LEVEL);
      if (r <= 0) return maxY;
      var rings = [r * 0.5, r];
      for (var ri = 0; ri < rings.length; ri += 1) {
        var rad = rings[ri];
        for (var k = 0; k < 8; k += 1) {
          var a = (k / 8) * Math.PI * 2;
          var sy = Math.max(heightAt(x + Math.cos(a) * rad, z + Math.sin(a) * rad), WATER_LEVEL);
          if (sy > maxY) maxY = sy;
        }
      }
      return maxY;
    }

    /**
     * Minimum safe camera Y at (x, z) with vertical margin and optional radius check.
     */
    function minSafeY(x, z, margin, radius) {
      var m = margin === undefined ? 6.0 : margin;
      return maxHeightInRadius(x, z, radius || 0) + m;
    }

    // Compute exact landmark heights from heightAt so camera/scene agree 100%
    var spirePeakY = heightAt(spirePos.x, spirePos.z);
    var pavilionY = heightAt(pavilionX, pavilionZ);
    var cottageY = heightAt(cottageX, cottageZ);
    var sheerCliffPeakY = heightAt(sheerCliffs[0].x, sheerCliffs[0].z);

    // Primary hero waterfall plunging off the eastern face of the West Sheer Cliff
    var wfTopX = sheerCliffs[0].x + 21.0;
    var wfTopZ = sheerCliffs[0].z - 3.0;
    var wfTopY = Math.max(heightAt(wfTopX, wfTopZ), 46.0);
    var wfBotX = riverCenterX(wfTopZ) - riverHalfWidth(wfTopZ) * 0.65;
    var wfBotZ = wfTopZ;

    // Secondary waterfall cascading from northern amphitheater into Mirror Lake
    var wf2TopX = 18.0;
    var wf2TopZ = -298.0;
    var wf2TopY = Math.max(heightAt(wf2TopX, wf2TopZ), 52.0);
    var wf2BotX = 20.0;
    var wf2BotZ = -278.0;

    /**
     * Exported world landmarks for the camera path (T3) and scene builder.
     */
    var landmarks = Object.freeze({
      riverStart: Object.freeze({
        x: riverStartX,
        y: WATER_LEVEL,
        z: riverStartZ,
        heading: riverTangentAngle(riverStartZ),
        description: 'Act 1 river entrance framed by ochre foothills'
      }),
      bridge: Object.freeze({
        x: bridgeX,
        y: WATER_LEVEL,
        z: bridgeZ,
        deckY: WATER_LEVEL + 7.2,
        span: bridgeHalfSpan * 2,
        angle: riverTangentAngle(bridgeZ),
        description: 'Arched stone bridge spanning the river near Act 1 start'
      }),
      pavilion: Object.freeze({
        x: pavilionX,
        y: pavilionY,
        z: pavilionZ,
        description: 'Riverside viewing pavilion overlooking the stone bridge and gorge'
      }),
      sheerCliff: Object.freeze({
        x: sheerCliffs[0].x,
        y: sheerCliffPeakY,
        z: sheerCliffs[0].z,
        description: '拔地而起 monumental sheer cliff with cascading waterfall'
      }),
      waterfall: Object.freeze({
        x: (wfTopX + wfBotX) * 0.5,
        y: wfTopY * 0.5,
        z: wfTopZ,
        topY: wfTopY,
        bottomY: WATER_LEVEL,
        description: 'Hero waterfall cascading from the sheer cliff into the river'
      }),
      spire: Object.freeze({
        x: spirePos.x,
        y: spirePeakY,
        z: spirePos.z,
        baseY: WATER_LEVEL,
        peakY: spirePeakY,
        cloudSeaY: CLOUD_SEA_Y,
        orbitRadius: 96.0,
        orbitY: Math.min(spirePeakY - 22.0, CLOUD_SEA_Y + 52.0),
        description: '孤峰插云 solitary spire piercing the cloud sea (Act 2 circling target)'
      }),
      mirrorLake: Object.freeze({
        x: mirrorLakeX,
        y: WATER_LEVEL,
        z: mirrorLakeZ,
        radius: mirrorLakeRadius,
        description: 'Tranquil reflective mirror lake in the Act 3 dusk valley'
      }),
      cottage: Object.freeze({
        x: cottageX,
        y: cottageY,
        z: cottageZ,
        facingAngle: Math.atan2(mirrorLakeX - cottageX, mirrorLakeZ - cottageZ),
        description: 'Warm-lantern riverside cottage & pavilion on the dusk mirror lake'
      })
    });

    // ---- Deterministic seeded scenic props ----
    function isNearArchitecture(x, z) {
      var dPv = Math.hypot(x - pavilionX, z - pavilionZ);
      if (dPv < 14.0) return true;
      var dCt = Math.hypot(x - cottageX, z - cottageZ);
      if (dCt < 16.0) return true;
      var dBr = Math.hypot(x - bridgeX, z - bridgeZ);
      if (dBr < bridgeHalfSpan + 8.0) return true;
      return false;
    }

    // 1. Gnarled mountain pines (placed on rocky foothills & ridge shoulders)
    var pines = [];
    var targetPines = 280;
    var attempts = 0;
    while (pines.length < targetPines && attempts < 2400) {
      attempts += 1;
      var px = propRng.range(-295, 295);
      var pz = propRng.range(-305, 295);
      var py = heightAt(px, pz);
      if (py < WATER_LEVEL + 2.6 || py > 92.0) continue;
      if (isNearArchitecture(px, pz)) continue;
      var sl = slopeAt(px, pz, 1.5);
      if (sl > 1.75) continue;

      pines.push({
        x: px,
        y: py - 0.35,
        z: pz,
        scale: propRng.range(0.72, 1.65),
        rotationY: propRng.range(0, Math.PI * 2),
        leanX: propRng.range(-0.16, 0.16),
        leanZ: propRng.range(-0.16, 0.16)
      });
    }

    // Add 3 iconic cliffside/summit pines near the pavilion, cottage, and spire shoulder
    pines.push(
      { x: pavilionX + 7.5, y: heightAt(pavilionX + 7.5, pavilionZ + 4.5) - 0.2, z: pavilionZ + 4.5, scale: 1.45, rotationY: 0.7, leanX: -0.14, leanZ: 0.06 },
      { x: cottageX - 9.0, y: heightAt(cottageX - 9.0, cottageZ - 5.5) - 0.2, z: cottageZ - 5.5, scale: 1.55, rotationY: 2.1, leanX: 0.12, leanZ: 0.08 },
      { x: spireShoulder.x + 2.0, y: heightAt(spireShoulder.x + 2.0, spireShoulder.z) - 0.3, z: spireShoulder.z, scale: 1.35, rotationY: 1.2, leanX: 0.18, leanZ: -0.08 }
    );

    // 2. Distant wooden river boats (pure function of t along river centerline)
    var boats = [
      { id: 'boat-entry', zStart: 258, zEnd: 112, speed: 0.0085, phase: propRng.range(0, 1), lateral: -5.5, scale: 1.15 },
      { id: 'boat-gorge', zStart: 135, zEnd: -15, speed: 0.0072, phase: propRng.range(0, 1), lateral: 6.0, scale: 1.05 },
      { id: 'boat-basin', zStart: 20, zEnd: -130, speed: 0.0065, phase: propRng.range(0, 1), lateral: -8.0, scale: 1.0 },
      { id: 'boat-lake-1', lakeOrbit: true, cx: mirrorLakeX + 8, cz: mirrorLakeZ + 6, rx: 28, rz: 19, speed: 0.022, phase: propRng.range(0, Math.PI * 2), scale: 1.1 },
      { id: 'boat-lake-2', lakeOrbit: true, cx: mirrorLakeX - 6, cz: mirrorLakeZ - 14, rx: 22, rz: 16, speed: -0.018, phase: propRng.range(0, Math.PI * 2), scale: 0.95 }
    ];

    // 3. Soaring cranes (circling the spire, gorge, and dusk valley)
    var cranes = [];
    for (var cr = 0; cr < 12; cr += 1) {
      var group = cr < 6 ? 'spire' : cr < 9 ? 'gorge' : 'dusk';
      var cx = group === 'spire' ? spirePos.x : group === 'gorge' ? 10.0 : mirrorLakeX - 8.0;
      var cz = group === 'spire' ? spirePos.z : group === 'gorge' ? 115.0 : mirrorLakeZ;
      var baseY = group === 'spire' ? propRng.range(64, 118) : group === 'gorge' ? propRng.range(36, 58) : propRng.range(24, 44);
      cranes.push({
        group: group,
        centerX: cx + propRng.range(-18, 18),
        centerZ: cz + propRng.range(-18, 18),
        baseY: baseY,
        radiusX: propRng.range(28, 68),
        radiusZ: propRng.range(24, 60),
        angularSpeed: (cr % 2 === 0 ? 1 : -1) * propRng.range(0.08, 0.16),
        phase: propRng.range(0, Math.PI * 2),
        bobAmp: propRng.range(1.2, 3.4),
        flapFreq: propRng.range(2.6, 3.8),
        scale: propRng.range(0.85, 1.25)
      });
    }

    // 4. Cloud sea around the spire + drifting ink-wash valley cloud ribbons
    var cloudRibbons = [];
    // Ring of silk cloud sea around the solitary spire (孤峰插云)
    for (var cs = 0; cs < 12; cs += 1) {
      var ringAng = (cs / 12) * Math.PI * 2 + propRng.range(-0.15, 0.15);
      var ringDist = propRng.range(36, 98);
      cloudRibbons.push({
        layer: 'cloud-sea',
        x: spirePos.x + Math.cos(ringAng) * ringDist,
        y: CLOUD_SEA_Y + propRng.range(-5.5, 6.0),
        z: spirePos.z + Math.sin(ringAng) * ringDist,
        width: propRng.range(68, 128),
        length: propRng.range(34, 64),
        rotationY: ringAng + Math.PI * 0.5 + propRng.range(-0.3, 0.3),
        driftSpeed: propRng.range(0.4, 1.1),
        phase: propRng.range(0, Math.PI * 2),
        opacity: propRng.range(0.42, 0.68)
      });
    }
    // Valley mist ribbons in Act 1 gorge and Act 3 dusk hills
    for (var vm = 0; vm < 10; vm += 1) {
      var mz = propRng.range(-260, 230);
      var mx = riverCenterX(mz) + propRng.range(-75, 75);
      cloudRibbons.push({
        layer: 'valley-mist',
        x: mx,
        y: propRng.range(15, 38),
        z: mz,
        width: propRng.range(60, 115),
        length: propRng.range(24, 48),
        rotationY: propRng.range(0, Math.PI),
        driftSpeed: propRng.range(0.3, 0.85),
        phase: propRng.range(0, Math.PI * 2),
        opacity: propRng.range(0.28, 0.5)
      });
    }

    // 5. Waterfalls
    var waterfalls = [
      {
        id: 'hero-cliff-waterfall',
        topX: wfTopX,
        topY: wfTopY,
        topZ: wfTopZ,
        bottomX: wfBotX,
        bottomY: WATER_LEVEL - 0.5,
        bottomZ: wfBotZ,
        width: 5.5,
        speed: 0.42
      },
      {
        id: 'dusk-lake-waterfall',
        topX: wf2TopX,
        topY: wf2TopY,
        topZ: wf2TopZ,
        bottomX: wf2BotX,
        bottomY: WATER_LEVEL - 0.5,
        bottomZ: wf2BotZ,
        width: 4.2,
        speed: 0.34
      }
    ];

    // 6. Warm lanterns around the Act 3 cottage, pavilion, and jetty
    var lanterns = [
      { x: cottageX + 3.4, y: cottageY + 3.1, z: cottageZ + 2.2, radius: 0.42, phase: 0.0 },
      { x: cottageX + 3.4, y: cottageY + 3.1, z: cottageZ - 2.2, radius: 0.42, phase: 1.4 },
      { x: cottageX + 8.8, y: WATER_LEVEL + 2.9, z: cottageZ - 0.4, radius: 0.38, phase: 2.7 },
      { x: pavilionX - 2.6, y: pavilionY + 3.8, z: pavilionZ + 2.6, radius: 0.36, phase: 0.9 },
      { x: pavilionX - 2.6, y: pavilionY + 3.8, z: pavilionZ - 2.6, radius: 0.36, phase: 2.1 }
    ];

    var props = Object.freeze({
      pines: Object.freeze(pines),
      boats: Object.freeze(boats),
      cranes: Object.freeze(cranes),
      cloudRibbons: Object.freeze(cloudRibbons),
      waterfalls: Object.freeze(waterfalls),
      lanterns: Object.freeze(lanterns)
    });

    return Object.freeze({
      seed: rootRng.seed,
      WORLD_SIZE: WORLD_SIZE,
      HALF_WORLD: HALF_WORLD,
      WATER_LEVEL: WATER_LEVEL,
      CLOUD_SEA_Y: CLOUD_SEA_Y,
      heightAt: heightAt,
      normalAt: normalAt,
      slopeAt: slopeAt,
      riverCenterX: riverCenterX,
      riverHalfWidth: riverHalfWidth,
      riverTangentAngle: riverTangentAngle,
      waterDepthAt: waterDepthAt,
      isWater: isWater,
      clearanceAt: clearanceAt,
      maxHeightInRadius: maxHeightInRadius,
      minSafeY: minSafeY,
      landmarks: landmarks,
      props: props
    });
  }

  var defaultTerrain = createTerrain(DEFAULT_SEED);

  return Object.freeze({
    DEFAULT_SEED: DEFAULT_SEED,
    WORLD_SIZE: WORLD_SIZE,
    HALF_WORLD: HALF_WORLD,
    WATER_LEVEL: WATER_LEVEL,
    CLOUD_SEA_Y: CLOUD_SEA_Y,
    createTerrain: createTerrain,
    heightAt: defaultTerrain.heightAt,
    normalAt: defaultTerrain.normalAt,
    slopeAt: defaultTerrain.slopeAt,
    riverCenterX: defaultTerrain.riverCenterX,
    riverHalfWidth: defaultTerrain.riverHalfWidth,
    riverTangentAngle: defaultTerrain.riverTangentAngle,
    waterDepthAt: defaultTerrain.waterDepthAt,
    isWater: defaultTerrain.isWater,
    clearanceAt: defaultTerrain.clearanceAt,
    maxHeightInRadius: defaultTerrain.maxHeightInRadius,
    minSafeY: defaultTerrain.minSafeY,
    landmarks: defaultTerrain.landmarks,
    props: defaultTerrain.props
  });
});

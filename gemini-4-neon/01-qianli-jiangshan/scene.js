/**
 * Three.js world & ink-wash shader scene builder for《千里江山》(01-qianli-jiangshan).
 *
 * Works with `vendor/three-bundle.js` (`window.THREE`) as a classic `<script>`
 * (attaching to `window.GeminiNeon.scene`) and in Node via `require()` for
 * headless smoke verification. All animation is a pure function of absolute
 * time `t` in seconds via `setTime(t)`.
 */
(function (root, factory) {
  var terrainMod = null;
  var timelineMod = null;
  var rngMod = null;

  if (typeof module === 'object' && module.exports) {
    try { terrainMod = require('./terrain.js'); } catch (_e) { terrainMod = null; }
    try { timelineMod = require('./contracts/timeline.js'); } catch (_e) { timelineMod = null; }
    try { rngMod = require('./contracts/rng.js'); } catch (_e) { rngMod = null; }
  } else if (root && root.GeminiNeon) {
    terrainMod = root.GeminiNeon.terrain || null;
    timelineMod = root.GeminiNeon.timeline || null;
    rngMod = root.GeminiNeon.rng || null;
  }

  var api = factory(root, terrainMod, timelineMod, rngMod);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.GeminiNeon = root.GeminiNeon || {};
    root.GeminiNeon.scene = api;
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this, function (root, defaultTerrainMod, defaultTimelineMod, defaultRngMod) {
  'use strict';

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

  function resolveTHREE(options) {
    if (options && options.THREE) return options.THREE;
    if (root && root.THREE) return root.THREE;
    if (typeof globalThis !== 'undefined' && globalThis.THREE) return globalThis.THREE;
    throw new Error('THREE is required to build the scene (load vendor/three-bundle.js or pass options.THREE)');
  }

  /**
   * Compute act lighting & atmosphere parameters as a pure function of absolute time t (seconds).
   * Act 1 (0..55s): Morning aged-silk mist
   * Act 2 (55..135s): Bright mid-day mineral brilliance
   * Act 3 (135..180s): Warm golden-amber dusk & glowing lanterns
   */
  function evaluateAtmosphere(t, timeline) {
    var duration = timeline ? timeline.DURATION : 180;
    var act1End = timeline ? timeline.ACT_1_END : 55;
    var act2End = timeline ? timeline.ACT_2_END : 135;
    var time = clamp(typeof t === 'number' && Number.isFinite(t) ? t : 0, 0, duration);

    // Smooth 10-second crossfade windows centered on act boundaries
    var wMid = smoothstep(act1End - 7.0, act1End + 7.0, time);
    var wDusk = smoothstep(act2End - 7.0, act2End + 9.0, time);
    var lateDusk = smoothstep(act2End + 10.0, duration, time);

    function mix3(a, b, c) {
      var ab = lerp(a, b, wMid);
      return lerp(ab, c, wDusk);
    }

    function mixRGB(c1, c2, c3) {
      return [
        mix3(c1[0], c2[0], c3[0]),
        mix3(c1[1], c2[1], c3[1]),
        mix3(c1[2], c2[2], c3[2])
      ];
    }

    // Sun direction evolves smoothly from morning East -> high Midday -> low Dusk West
    var sx = mix3(0.68, 0.42, -0.78);
    var sy = mix3(0.36, 0.84, 0.21 - 0.05 * lateDusk);
    var sz = mix3(0.64, 0.34, -0.59);
    var slen = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1.0;

    return {
      time: time,
      actWeights: { morning: 1.0 - wMid, mid: wMid * (1.0 - wDusk), dusk: wDusk },
      sunDir: [sx / slen, sy / slen, sz / slen],
      sunColor: mixRGB([1.0, 0.90, 0.74], [1.0, 0.96, 0.86], [1.0, 0.63, 0.35]),
      sunIntensity: mix3(1.25, 1.65, 1.32 - 0.15 * lateDusk),
      skyZenith: mixRGB([0.70, 0.78, 0.82], [0.59, 0.72, 0.80], [0.34, 0.39, 0.52]),
      skyHorizon: mixRGB([0.92, 0.86, 0.75], [0.94, 0.89, 0.78], [0.89, 0.64, 0.43]),
      fogColor: mixRGB([0.88, 0.83, 0.72], [0.89, 0.85, 0.75], [0.83, 0.65, 0.48]),
      fogDensity: mix3(0.00235, 0.00165, 0.00255),
      hemiSky: mixRGB([0.84, 0.89, 0.90], [0.82, 0.89, 0.93], [0.56, 0.48, 0.55]),
      hemiGround: mixRGB([0.65, 0.52, 0.35], [0.60, 0.49, 0.34], [0.42, 0.30, 0.22]),
      hemiIntensity: mix3(0.75, 0.88, 0.64),
      lanternGlow: clamp(mix3(0.14, 0.06, 0.82) + 0.18 * lateDusk, 0, 1),
      mistOpacity: mix3(1.05, 0.92, 1.0)
    };
  }

  // ---- GLSL Shaders ----

  var SKY_VERT = [
    'varying vec3 vWorldDir;',
    'void main() {',
    '  vec4 wp = modelMatrix * vec4(position, 1.0);',
    '  vWorldDir = normalize(position);',
    '  gl_Position = projectionMatrix * viewMatrix * wp;',
    '}'
  ].join('\n');

  var SKY_FRAG = [
    'uniform vec3 uZenithColor;',
    'uniform vec3 uHorizonColor;',
    'uniform vec3 uSunDir;',
    'uniform vec3 uSunColor;',
    'uniform float uTime;',
    'varying vec3 vWorldDir;',
    '',
    'float hash21(vec2 p) {',
    '  p = fract(p * vec2(123.34, 456.21));',
    '  p += dot(p, p + 45.32);',
    '  return fract(p.x * p.y);',
    '}',
    '',
    'void main() {',
    '  vec3 d = normalize(vWorldDir);',
    '  float h = clamp(d.y, 0.0, 1.0);',
    '  // Aged-silk parchment sky gradient',
    '  vec3 col = mix(uHorizonColor, uZenithColor, pow(h, 0.58));',
    '  // Subtle silk weave & paper grain',
    '  float weave = (hash21(floor(d.xz * 240.0)) - 0.5) * 0.018;',
    '  col += weave;',
    '  // Sun disc & soft ink-wash solar halo',
    '  float sunDot = max(dot(d, normalize(uSunDir)), 0.0);',
    '  float halo = pow(sunDot, 12.0) * 0.32 + pow(sunDot, 96.0) * 0.45;',
    '  float disc = smoothstep(0.9985, 0.9996, sunDot) * 0.85;',
    '  col += uSunColor * (halo + disc);',
    '  // Warm aged-silk haze band right along the horizon',
    '  float band = exp(-abs(d.y) * 14.0) * 0.16;',
    '  col = mix(col, uHorizonColor * 1.04, band);',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  var TERRAIN_VERT = [
    'varying vec3 vWorldPos;',
    'varying vec3 vWorldNormal;',
    'varying float vElevation;',
    'void main() {',
    '  vec4 wp = modelMatrix * vec4(position, 1.0);',
    '  vWorldPos = wp.xyz;',
    '  vWorldNormal = normalize(mat3(modelMatrix) * normal);',
    '  vElevation = wp.y;',
    '  gl_Position = projectionMatrix * viewMatrix * wp;',
    '}'
  ].join('\n');

  var TERRAIN_FRAG = [
    'uniform vec3 uSunDir;',
    'uniform vec3 uSunColor;',
    'uniform float uSunIntensity;',
    'uniform vec3 uFogColor;',
    'uniform float uFogDensity;',
    'uniform vec3 uHemiSky;',
    'uniform vec3 uHemiGround;',
    'uniform float uCloudSeaY;',
    'uniform vec3 uCottagePos;',
    'uniform float uLanternGlow;',
    'varying vec3 vWorldPos;',
    'varying vec3 vWorldNormal;',
    'varying float vElevation;',
    '',
    'float hash(vec2 p) {',
    '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);',
    '}',
    'float vnoise(vec2 p) {',
    '  vec2 i = floor(p);',
    '  vec2 f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  float a = hash(i);',
    '  float b = hash(i + vec2(1.0, 0.0));',
    '  float c = hash(i + vec2(0.0, 1.0));',
    '  float d = hash(i + vec2(1.0, 1.0));',
    '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
    '}',
    '',
    'void main() {',
    '  vec3 N = normalize(vWorldNormal);',
    '  vec3 V = normalize(cameraPosition - vWorldPos);',
    '  vec3 L = normalize(uSunDir);',
    '  float slope = 1.0 - clamp(N.y, 0.0, 1.0);',
    '  float elev = vElevation;',
    '',
    '  // Painterly axe-cut rock strokes (斧劈皴)',
    '  float strata = vnoise(vec2(vWorldPos.x * 0.08 + vWorldPos.z * 0.06, elev * 0.22));',
    '  float fineGrain = vnoise(vWorldPos.xz * 0.25 + elev * 0.12);',
    '  float brush = mix(strata, fineGrain, 0.4);',
    '',
    '  // Authentic《千里江山图》mineral pigment palette:',
    '  // 赭石 ochre foothills, 石绿 malachite mid-slopes, 石青 azurite peaks & sheer cliffs',
    '  vec3 ochreDark  = vec3(0.56, 0.38, 0.22);',
    '  vec3 ochreLight = vec3(0.76, 0.57, 0.35);',
    '  vec3 malachite1 = vec3(0.19, 0.49, 0.36);',
    '  vec3 malachite2 = vec3(0.33, 0.65, 0.48);',
    '  vec3 azurite1   = vec3(0.10, 0.30, 0.46);',
    '  vec3 azurite2   = vec3(0.17, 0.44, 0.60);',
    '  vec3 inkDark    = vec3(0.08, 0.12, 0.15);',
    '',
    '  vec3 ochre = mix(ochreDark, ochreLight, brush);',
    '  vec3 malachite = mix(malachite1, malachite2, brush * 0.85 + 0.15 * N.y);',
    '  vec3 azurite = mix(azurite1, azurite2, 0.4 + 0.6 * brush);',
    '',
    '  // Elevation & slope pigment transitions',
    '  float malMask = smoothstep(5.0, 26.0, elev + (brush - 0.5) * 10.0);',
    '  float azuMask = smoothstep(38.0, 78.0, elev + slope * 28.0 + (brush - 0.5) * 12.0);',
    '  // Sheer cliffs expose azurite-ink mineral rock faces even at lower heights',
    '  float cliffFace = smoothstep(0.36, 0.72, slope);',
    '',
    '  vec3 albedo = mix(ochre, malachite, malMask);',
    '  albedo = mix(albedo, azurite, clamp(azuMask + cliffFace * 0.45, 0.0, 1.0));',
    '',
    '  // Subtle ochre riverbank sand right near water level',
    '  float shore = 1.0 - smoothstep(-0.5, 4.5, elev);',
    '  albedo = mix(albedo, ochreLight * 0.92, shore * 0.65);',
    '',
    '  // Ink-wash contour & crevice darkening (墨线勾勒)',
    '  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.8);',
    '  float inkCrevice = smoothstep(0.45, 0.85, slope) * (1.0 - brush) * 0.42;',
    '  albedo = mix(albedo, inkDark, clamp(inkCrevice + rim * 0.22, 0.0, 0.58));',
    '',
    '  // Directional + hemisphere illumination',
    '  float ndl = max(dot(N, L), 0.0);',
    '  // Soft cel/wash wrap lighting for painterly readability',
    '  float wrapDiff = clamp((dot(N, L) + 0.28) / 1.28, 0.0, 1.0);',
    '  vec3 hemi = mix(uHemiGround, uHemiSky, N.y * 0.5 + 0.5);',
    '  vec3 lit = albedo * (hemi * 0.68 + uSunColor * wrapDiff * uSunIntensity * 0.78);',
    '  // Mineral sheen on sunlit azurite/malachite crests',
    '  vec3 H = normalize(L + V);',
    '  float spec = pow(max(dot(N, H), 0.0), 28.0) * 0.10 * ndl;',
    '  lit += uSunColor * spec;',
    '',
    '  // Warm lantern glow around the Act 3 dusk cottage',
    '  float dCot = length(vWorldPos - uCottagePos);',
    '  float lanternAtten = exp(-dCot * 0.055) * uLanternGlow;',
    '  lit += vec3(1.0, 0.68, 0.30) * lanternAtten * 0.75;',
    '',
    '  // Layered ink-wash mist: distance haze + valley floor mist + cloud-sea veil',
    '  float dist = length(cameraPosition - vWorldPos);',
    '  float distFog = 1.0 - exp(-pow(dist * uFogDensity, 1.35));',
    '  float valleyMist = exp(-max(elev, 0.0) * 0.048) * smoothstep(55.0, 260.0, dist) * 0.46;',
    '  float cloudBand = exp(-pow((elev - uCloudSeaY) / 13.0, 2.0)) * smoothstep(70.0, 240.0, dist) * 0.36;',
    '  float totalFog = clamp(distFog + valleyMist + cloudBand, 0.0, 0.94);',
    '',
    '  vec3 finalCol = mix(lit, uFogColor, totalFog);',
    '  gl_FragColor = vec4(finalCol, 1.0);',
    '}'
  ].join('\n');

  var WATER_VERT = [
    'attribute float aBedDepth;',
    'varying vec3 vWorldPos;',
    'varying float vBedDepth;',
    'void main() {',
    '  vec4 wp = modelMatrix * vec4(position, 1.0);',
    '  vWorldPos = wp.xyz;',
    '  vBedDepth = aBedDepth;',
    '  gl_Position = projectionMatrix * viewMatrix * wp;',
    '}'
  ].join('\n');

  var WATER_FRAG = [
    'uniform float uTime;',
    'uniform vec3 uSunDir;',
    'uniform vec3 uSunColor;',
    'uniform vec3 uSkyZenith;',
    'uniform vec3 uSkyHorizon;',
    'uniform vec3 uFogColor;',
    'uniform float uFogDensity;',
    'uniform vec3 uCottagePos;',
    'uniform float uLanternGlow;',
    'uniform vec2 uMirrorLakeCenter;',
    'varying vec3 vWorldPos;',
    'varying float vBedDepth;',
    '',
    'void main() {',
    '  // Calmness factor: Mirror Lake is extra serene for crisp reflections',
    '  float lakeDist = length(vWorldPos.xz - uMirrorLakeCenter);',
    '  float mirrorCalm = 1.0 - smoothstep(25.0, 82.0, lakeDist);',
    '  float waveAmp = mix(1.0, 0.28, mirrorCalm);',
    '',
    '  // Pure time-driven silk-water ripples',
    '  vec2 p = vWorldPos.xz;',
    '  float w1 = sin(p.x * 0.22 + p.y * 0.14 + uTime * 1.15);',
    '  float w2 = cos(p.x * 0.17 - p.y * 0.27 + uTime * 0.85);',
    '  float w3 = sin((p.x + p.y) * 0.41 - uTime * 1.45) * 0.45;',
    '  vec3 N = normalize(vec3((w1 + w3) * 0.035 * waveAmp, 1.0, (w2 - w3) * 0.035 * waveAmp));',
    '',
    '  vec3 V = normalize(cameraPosition - vWorldPos);',
    '  vec3 L = normalize(uSunDir);',
    '  vec3 R = reflect(-V, N);',
    '',
    '  // Fresnel reflection of aged-silk sky + mountain mineral silhouette',
    '  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);',
    '  fresnel = clamp(0.18 + fresnel * 0.82, 0.0, 1.0);',
    '  vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, pow(clamp(R.y, 0.0, 1.0), 0.6));',
    '  // Subtle inverted mountain pigment reflection band along the water',
    '  float mtnWave = sin(p.x * 0.025 + 0.7) * 0.5 + 0.5;',
    '  vec3 mtnRefl = mix(vec3(0.15, 0.38, 0.44), vec3(0.24, 0.48, 0.41), mtnWave);',
    '  float mtnBand = smoothstep(0.0, 0.24, R.y) * (1.0 - smoothstep(0.18, 0.42, R.y));',
    '  vec3 reflCol = mix(skyRefl, mtnRefl, mtnBand * (0.35 + 0.25 * mirrorCalm));',
    '',
    '  // Deep mineral jade-azurite water body',
    '  vec3 shallowCol = vec3(0.32, 0.54, 0.49);',
    '  vec3 deepCol    = vec3(0.11, 0.28, 0.36);',
    '  float depthT = clamp(vBedDepth / 4.5, 0.0, 1.0);',
    '  vec3 waterBody = mix(shallowCol, deepCol, depthT);',
    '',
    '  vec3 col = mix(waterBody, reflCol, fresnel * (0.72 + 0.20 * mirrorCalm));',
    '',
    '  // Sun glitter path',
    '  vec3 H = normalize(L + V);',
    '  float spec = pow(max(dot(N, H), 0.0), mix(90.0, 180.0, mirrorCalm));',
    '  col += uSunColor * spec * 0.95;',
    '',
    '  // Warm lantern reflection on the Act 3 Mirror Lake',
    '  float dCot = length(vWorldPos.xz - uCottagePos.xz);',
    '  float lanternShimmer = (0.78 + 0.22 * sin(p.x * 0.9 + uTime * 2.4)) * exp(-dCot * 0.042);',
    '  col += vec3(1.0, 0.65, 0.25) * lanternShimmer * uLanternGlow * 0.85;',
    '',
    '  // Soft ink-silk shoreline edge',
    '  float shoreEdge = 1.0 - smoothstep(0.0, 0.85, vBedDepth);',
    '  col = mix(col, uSkyHorizon * 0.95, shoreEdge * 0.38);',
    '',
    '  // Distance ink-wash mist',
    '  float dist = length(cameraPosition - vWorldPos);',
    '  float fog = clamp(1.0 - exp(-pow(dist * uFogDensity, 1.35)), 0.0, 0.92);',
    '  col = mix(col, uFogColor, fog);',
    '',
    '  gl_FragColor = vec4(col, 0.94);',
    '}'
  ].join('\n');

  var CLOUD_VERT = [
    'varying vec2 vUv;',
    'varying vec3 vWorldPos;',
    'void main() {',
    '  vUv = uv;',
    '  vec4 wp = modelMatrix * vec4(position, 1.0);',
    '  vWorldPos = wp.xyz;',
    '  gl_Position = projectionMatrix * viewMatrix * wp;',
    '}'
  ].join('\n');

  var CLOUD_FRAG = [
    'uniform float uTime;',
    'uniform vec3 uCloudColor;',
    'uniform vec3 uSunColor;',
    'uniform float uOpacity;',
    'uniform float uPhase;',
    'varying vec2 vUv;',
    'varying vec3 vWorldPos;',
    '',
    'float hash(vec2 p) {',
    '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);',
    '}',
    'float vnoise(vec2 p) {',
    '  vec2 i = floor(p);',
    '  vec2 f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),',
    '             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);',
    '}',
    'void main() {',
    '  vec2 c = vUv * 2.0 - 1.0;',
    '  float radial = 1.0 - dot(c * vec2(0.95, 1.15), c * vec2(0.95, 1.15));',
    '  if (radial <= 0.0) discard;',
    '  vec2 p = vUv * vec2(3.6, 2.2) + vec2(uTime * 0.025 + uPhase, uPhase * 0.3);',
    '  float n = vnoise(p) * 0.62 + vnoise(p * 2.1 + 3.1) * 0.38;',
    '  float alpha = smoothstep(0.0, 0.65, radial) * smoothstep(0.24, 0.78, n) * uOpacity;',
    '  vec3 col = mix(uCloudColor, uSunColor, 0.18 * n);',
    '  gl_FragColor = vec4(col, alpha);',
    '}'
  ].join('\n');

  var WATERFALL_VERT = [
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = uv;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}'
  ].join('\n');

  var WATERFALL_FRAG = [
    'uniform float uTime;',
    'uniform float uSpeed;',
    'uniform vec3 uMistColor;',
    'varying vec2 vUv;',
    '',
    'float hash(vec2 p) {',
    '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);',
    '}',
    'float vnoise(vec2 p) {',
    '  vec2 i = floor(p);',
    '  vec2 f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),',
    '             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);',
    '}',
    'void main() {',
    '  float edgeFade = smoothstep(0.0, 0.22, vUv.x) * (1.0 - smoothstep(0.78, 1.0, vUv.x));',
    '  float topFade = smoothstep(1.0, 0.88, vUv.y);',
    '  float botSplash = smoothstep(0.0, 0.18, vUv.y);',
    '  vec2 uv1 = vec2(vUv.x * 7.0, vUv.y * 5.0 + uTime * uSpeed * 4.5);',
    '  vec2 uv2 = vec2(vUv.x * 13.0 + 1.7, vUv.y * 9.0 + uTime * uSpeed * 7.0);',
    '  float streak = vnoise(uv1) * 0.65 + vnoise(uv2) * 0.35;',
    '  float foam = smoothstep(0.28, 0.78, streak) + (1.0 - botSplash) * 0.45;',
    '  vec3 col = mix(uMistColor * 0.92, vec3(0.97, 0.96, 0.92), clamp(foam, 0.0, 1.0));',
    '  float alpha = clamp(edgeFade * (0.55 + 0.45 * foam) * (0.35 + 0.65 * topFade), 0.0, 0.92);',
    '  gl_FragColor = vec4(col, alpha);',
    '}'
  ].join('\n');

  // ---- Geometry Builders ----

  function buildTerrainMesh(THREE, terrain, sharedUniforms) {
    var segs = 192;
    var size = terrain.WORLD_SIZE;
    var geom = new THREE.PlaneGeometry(size, size, segs, segs);
    geom.rotateX(-Math.PI * 0.5);

    var pos = geom.attributes.position;
    for (var i = 0; i < pos.count; i += 1) {
      var x = pos.getX(i);
      var z = pos.getZ(i);
      pos.setY(i, terrain.heightAt(x, z));
    }
    pos.needsUpdate = true;
    geom.computeVertexNormals();

    var mat = new THREE.ShaderMaterial({
      vertexShader: TERRAIN_VERT,
      fragmentShader: TERRAIN_FRAG,
      uniforms: {
        uSunDir: sharedUniforms.uSunDir,
        uSunColor: sharedUniforms.uSunColor,
        uSunIntensity: sharedUniforms.uSunIntensity,
        uFogColor: sharedUniforms.uFogColor,
        uFogDensity: sharedUniforms.uFogDensity,
        uHemiSky: sharedUniforms.uHemiSky,
        uHemiGround: sharedUniforms.uHemiGround,
        uCloudSeaY: { value: terrain.CLOUD_SEA_Y },
        uCottagePos: { value: new THREE.Vector3(terrain.landmarks.cottage.x, terrain.landmarks.cottage.y, terrain.landmarks.cottage.z) },
        uLanternGlow: sharedUniforms.uLanternGlow
      }
    });

    var mesh = new THREE.Mesh(geom, mat);
    mesh.name = 'terrain';
    return mesh;
  }

  function buildWaterMesh(THREE, terrain, sharedUniforms) {
    var segs = 120;
    var size = terrain.WORLD_SIZE;
    var geom = new THREE.PlaneGeometry(size, size, segs, segs);
    geom.rotateX(-Math.PI * 0.5);

    var pos = geom.attributes.position;
    var bedDepth = new Float32Array(pos.count);
    for (var i = 0; i < pos.count; i += 1) {
      var x = pos.getX(i);
      var z = pos.getZ(i);
      bedDepth[i] = terrain.waterDepthAt(x, z);
    }
    geom.setAttribute('aBedDepth', new THREE.BufferAttribute(bedDepth, 1));

    var mat = new THREE.ShaderMaterial({
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      transparent: true,
      depthWrite: true,
      uniforms: {
        uTime: sharedUniforms.uTime,
        uSunDir: sharedUniforms.uSunDir,
        uSunColor: sharedUniforms.uSunColor,
        uSkyZenith: sharedUniforms.uSkyZenith,
        uSkyHorizon: sharedUniforms.uSkyHorizon,
        uFogColor: sharedUniforms.uFogColor,
        uFogDensity: sharedUniforms.uFogDensity,
        uCottagePos: { value: new THREE.Vector3(terrain.landmarks.cottage.x, terrain.landmarks.cottage.y, terrain.landmarks.cottage.z) },
        uLanternGlow: sharedUniforms.uLanternGlow,
        uMirrorLakeCenter: { value: new THREE.Vector2(terrain.landmarks.mirrorLake.x, terrain.landmarks.mirrorLake.z) }
      }
    });

    var mesh = new THREE.Mesh(geom, mat);
    mesh.position.y = terrain.WATER_LEVEL;
    mesh.name = 'water';
    return mesh;
  }

  function buildSkyDome(THREE, sharedUniforms) {
    var geom = new THREE.SphereGeometry(560, 32, 20);
    var mat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenithColor: sharedUniforms.uSkyZenith,
        uHorizonColor: sharedUniforms.uSkyHorizon,
        uSunDir: sharedUniforms.uSunDir,
        uSunColor: sharedUniforms.uSunColor,
        uTime: sharedUniforms.uTime
      }
    });
    var mesh = new THREE.Mesh(geom, mat);
    mesh.name = 'sky-dome';
    return mesh;
  }

  function buildStoneBridge(THREE, bridge) {
    var group = new THREE.Group();
    group.name = 'stone-bridge';
    group.position.set(bridge.x, bridge.y, bridge.z);
    // Align bridge span across the river (perpendicular to river tangent)
    group.rotation.y = bridge.angle;

    var stoneMat = new THREE.MeshStandardMaterial({ color: 0xb9aa90, roughness: 0.92, metalness: 0.02 });
    var darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x7c7364, roughness: 0.95, metalness: 0.02 });

    var span = bridge.span;
    var deckWidth = 5.4;
    var archHeight = 7.0;
    var segments = 14;
    var stepX = span / segments;

    var plankGeom = new THREE.BoxGeometry(1, 0.95, deckWidth);
    var railGeom = new THREE.BoxGeometry(1, 1.05, 0.42);
    var planks = new THREE.InstancedMesh(plankGeom, stoneMat, segments);
    var rails = new THREE.InstancedMesh(railGeom, darkStoneMat, segments * 2);
    var dummy = new THREE.Object3D();

    for (var i = 0; i < segments; i += 1) {
      var u0 = (i / segments) * 2 - 1;
      var u1 = ((i + 1) / segments) * 2 - 1;
      var um = (u0 + u1) * 0.5;
      var y0 = 1.6 + archHeight * (1 - u0 * u0);
      var y1 = 1.6 + archHeight * (1 - u1 * u1);
      var ym = (y0 + y1) * 0.5;
      var slopeAng = Math.atan2(y1 - y0, stepX);
      var segLen = Math.hypot(stepX, y1 - y0) + 0.12;

      dummy.position.set(um * span * 0.5, ym, 0);
      dummy.rotation.set(0, 0, slopeAng);
      dummy.scale.set(segLen, 1, 1);
      dummy.updateMatrix();
      planks.setMatrixAt(i, dummy.matrix);

      // Left and right stone parapets
      for (var sIdx = 0; sIdx < 2; sIdx += 1) {
        var side = sIdx === 0 ? -1 : 1;
        dummy.position.set(um * span * 0.5, ym + 0.95, side * (deckWidth * 0.5 - 0.22));
        dummy.rotation.set(0, 0, slopeAng);
        dummy.scale.set(segLen, 1, 1);
        dummy.updateMatrix();
        rails.setMatrixAt(i * 2 + sIdx, dummy.matrix);
      }
    }
    planks.instanceMatrix.needsUpdate = true;
    rails.instanceMatrix.needsUpdate = true;
    group.add(planks, rails);

    // Two river piers beneath the arch shoulders
    var pierGeom = new THREE.BoxGeometry(2.6, 8.0, deckWidth + 1.1);
    var piers = new THREE.InstancedMesh(pierGeom, darkStoneMat, 2);
    var pierOffsets = [-span * 0.34, span * 0.34];
    for (var p = 0; p < pierOffsets.length; p += 1) {
      dummy.position.set(pierOffsets[p], 1.2, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      piers.setMatrixAt(p, dummy.matrix);
    }
    piers.instanceMatrix.needsUpdate = true;
    group.add(piers);

    return group;
  }

  function buildPavilion(THREE, pos, name, scale) {
    var s = scale || 1.0;
    var group = new THREE.Group();
    group.name = name || 'pavilion';
    group.position.set(pos.x, pos.y, pos.z);
    group.scale.setScalar(s);

    var plinthMat = new THREE.MeshStandardMaterial({ color: 0xb7a78e, roughness: 0.92 });
    var timberMat = new THREE.MeshStandardMaterial({ color: 0x6c2e22, roughness: 0.78 });
    var roofMat = new THREE.MeshStandardMaterial({ color: 0x263842, roughness: 0.75, metalness: 0.08 });
    var goldMat = new THREE.MeshStandardMaterial({ color: 0xc99c4d, roughness: 0.45, metalness: 0.4 });

    var plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.2, 1.5, 6), plinthMat);
    plinth.position.y = 0.4;
    group.add(plinth);

    var colGeom = new THREE.CylinderGeometry(0.22, 0.25, 4.2, 8);
    var cols = new THREE.InstancedMesh(colGeom, timberMat, 6);
    var dummy = new THREE.Object3D();
    for (var i = 0; i < 6; i += 1) {
      var a = (i / 6) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 3.4, 3.1, Math.sin(a) * 3.4);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cols.setMatrixAt(i, dummy.matrix);
    }
    cols.instanceMatrix.needsUpdate = true;
    group.add(cols);

    // Double-eave hexagonal Song roof
    var lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(6.1, 2.3, 6), roofMat);
    lowerRoof.position.y = 6.0;
    group.add(lowerRoof);

    var upperRoof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 2.4, 6), roofMat);
    upperRoof.position.y = 8.1;
    group.add(upperRoof);

    var finial = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 8), goldMat);
    finial.position.y = 9.45;
    group.add(finial);

    return group;
  }

  function buildDuskCottage(THREE, cottage, waterLevel) {
    var group = new THREE.Group();
    group.name = 'dusk-cottage';
    group.position.set(cottage.x, cottage.y, cottage.z);
    group.rotation.y = cottage.facingAngle;

    var wallMat = new THREE.MeshStandardMaterial({ color: 0xd9cbb0, roughness: 0.92 });
    var timberMat = new THREE.MeshStandardMaterial({ color: 0x523121, roughness: 0.85 });
    var roofMat = new THREE.MeshStandardMaterial({ color: 0x2a353b, roughness: 0.8 });
    var windowMat = new THREE.MeshStandardMaterial({
      color: 0xffd79a,
      emissive: new THREE.Color(0xff9d3b),
      emissiveIntensity: 0.4,
      roughness: 0.5
    });

    // Raised stone foundation
    var base = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.4, 6.2), new THREE.MeshStandardMaterial({ color: 0x998b74, roughness: 0.94 }));
    base.position.y = 0.3;
    group.add(base);

    // Main cottage hall
    var body = new THREE.Mesh(new THREE.BoxGeometry(7.6, 3.6, 5.2), wallMat);
    body.position.y = 2.7;
    group.add(body);

    // Warm glowing paper-screen windows facing the Mirror Lake (+Z in local space)
    var winGeom = new THREE.PlaneGeometry(1.7, 1.4);
    var winL = new THREE.Mesh(winGeom, windowMat);
    winL.position.set(-1.9, 2.8, 2.63);
    group.add(winL);
    var winR = new THREE.Mesh(winGeom, windowMat);
    winR.position.set(1.9, 2.8, 2.63);
    group.add(winR);

    // Pitched overhanging roof
    var roof = new THREE.Mesh(new THREE.ConeGeometry(6.8, 3.2, 4), roofMat);
    roof.rotation.y = Math.PI * 0.25;
    roof.scale.set(1.18, 1.0, 0.86);
    roof.position.y = 5.95;
    group.add(roof);

    // Lakeside wooden jetty extending toward Mirror Lake
    var jettyY = waterLevel - cottage.y + 1.1;
    var jetty = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, 9.5), timberMat);
    jetty.position.set(0, jettyY, 7.6);
    group.add(jetty);

    // Jetty lantern post
    var post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 2.6, 6), timberMat);
    post.position.set(0.9, jettyY + 1.3, 11.6);
    group.add(post);

    return { group: group, windowMat: windowMat };
  }

  function buildInstancedPines(THREE, pines) {
    var count = pines.length;
    var trunkGeom = new THREE.CylinderGeometry(0.16, 0.34, 4.4, 6);
    trunkGeom.translate(0, 2.2, 0);
    var trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.92 });

    // Layered umbrella-like Song pine crown (two merged cones via simple geometry)
    var crownGeom = new THREE.ConeGeometry(2.35, 3.4, 7);
    crownGeom.translate(0, 5.2, 0);
    var crownMat = new THREE.MeshStandardMaterial({ color: 0x1e4d3a, roughness: 0.86 });

    var upperCrownGeom = new THREE.ConeGeometry(1.65, 2.4, 7);
    upperCrownGeom.translate(0, 6.9, 0);
    var upperCrownMat = new THREE.MeshStandardMaterial({ color: 0x173e31, roughness: 0.88 });

    var trunks = new THREE.InstancedMesh(trunkGeom, trunkMat, count);
    var crowns = new THREE.InstancedMesh(crownGeom, crownMat, count);
    var upperCrowns = new THREE.InstancedMesh(upperCrownGeom, upperCrownMat, count);
    trunks.name = 'pines-trunks';
    crowns.name = 'pines-crowns-lower';
    upperCrowns.name = 'pines-crowns-upper';

    var dummy = new THREE.Object3D();
    for (var i = 0; i < count; i += 1) {
      var p = pines[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.leanX, p.rotationY, p.leanZ);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      crowns.setMatrixAt(i, dummy.matrix);
      upperCrowns.setMatrixAt(i, dummy.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    upperCrowns.instanceMatrix.needsUpdate = true;

    var group = new THREE.Group();
    group.name = 'pines';
    group.add(trunks, crowns, upperCrowns);
    return group;
  }

  function buildBoatMesh(THREE, spec) {
    var group = new THREE.Group();
    group.name = spec.id;
    group.scale.setScalar(spec.scale);

    var hullMat = new THREE.MeshStandardMaterial({ color: 0x4b3321, roughness: 0.88 });
    var canopyMat = new THREE.MeshStandardMaterial({ color: 0xcab893, roughness: 0.92 });

    var hull = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.55, 5.8), hullMat);
    hull.position.y = 0.25;
    group.add(hull);

    var canopy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.72, 2.3, 8, 1, false, 0, Math.PI),
      canopyMat
    );
    canopy.rotation.z = Math.PI * 0.5;
    canopy.rotation.y = Math.PI * 0.5;
    canopy.position.set(0, 0.55, -0.2);
    group.add(canopy);

    return group;
  }

  function buildCraneMesh(THREE, spec, idx) {
    var group = new THREE.Group();
    group.name = 'crane-' + idx;
    group.scale.setScalar(spec.scale);

    var whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4efe3, roughness: 0.7 });

    var body = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.9, 6), whiteMat);
    body.rotation.x = Math.PI * 0.5;
    group.add(body);

    var wingGeom = new THREE.BoxGeometry(1.95, 0.06, 0.62);
    var leftPivot = new THREE.Group();
    var leftWing = new THREE.Mesh(wingGeom, whiteMat);
    leftWing.position.x = -0.98;
    leftPivot.add(leftWing);

    var rightPivot = new THREE.Group();
    var rightWing = new THREE.Mesh(wingGeom, whiteMat);
    rightWing.position.x = 0.98;
    rightPivot.add(rightWing);

    group.add(leftPivot, rightPivot);
    return { group: group, leftPivot: leftPivot, rightPivot: rightPivot, spec: spec };
  }

  function buildWaterfallMesh(THREE, wf, sharedUniforms) {
    var dx = wf.bottomX - wf.topX;
    var dy = wf.bottomY - wf.topY;
    var dz = wf.bottomZ - wf.topZ;
    var length = Math.sqrt(dx * dx + dy * dy + dz * dz);

    var geom = new THREE.PlaneGeometry(wf.width, length, 4, 16);
    var mat = new THREE.ShaderMaterial({
      vertexShader: WATERFALL_VERT,
      fragmentShader: WATERFALL_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: sharedUniforms.uTime,
        uSpeed: { value: wf.speed },
        uMistColor: sharedUniforms.uFogColor
      }
    });

    var mesh = new THREE.Mesh(geom, mat);
    mesh.name = wf.id;
    mesh.position.set(
      (wf.topX + wf.bottomX) * 0.5,
      (wf.topY + wf.bottomY) * 0.5,
      (wf.topZ + wf.bottomZ) * 0.5
    );
    // Orient plane to face outward along horizontal descent direction
    var horizAngle = Math.atan2(dx, dz);
    mesh.rotation.y = horizAngle;
    var horizDist = Math.hypot(dx, dz);
    var tilt = Math.atan2(horizDist, Math.abs(dy));
    mesh.rotation.x = -tilt;
    return mesh;
  }

  function buildCloudRibbons(THREE, cloudSpecs, sharedUniforms) {
    var group = new THREE.Group();
    group.name = 'cloud-ribbons';
    var items = [];
    var geom = new THREE.PlaneGeometry(1, 1, 2, 2);
    geom.rotateX(-Math.PI * 0.5);

    for (var i = 0; i < cloudSpecs.length; i += 1) {
      var spec = cloudSpecs[i];
      var mat = new THREE.ShaderMaterial({
        vertexShader: CLOUD_VERT,
        fragmentShader: CLOUD_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: sharedUniforms.uTime,
          uCloudColor: sharedUniforms.uFogColor,
          uSunColor: sharedUniforms.uSunColor,
          uOpacity: { value: spec.opacity },
          uPhase: { value: spec.phase }
        }
      });
      var mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(spec.x, spec.y, spec.z);
      mesh.rotation.y = spec.rotationY;
      mesh.scale.set(spec.width, 1, spec.length);
      group.add(mesh);
      items.push({ mesh: mesh, mat: mat, spec: spec });
    }
    return { group: group, items: items };
  }

  function buildLanterns(THREE, lanternSpecs) {
    var geom = new THREE.SphereGeometry(1, 8, 8);
    var mat = new THREE.MeshStandardMaterial({
      color: 0xffd28a,
      emissive: new THREE.Color(0xff9429),
      emissiveIntensity: 0.4,
      roughness: 0.4
    });

    var inst = new THREE.InstancedMesh(geom, mat, lanternSpecs.length);
    inst.name = 'lanterns';
    var dummy = new THREE.Object3D();
    for (var i = 0; i < lanternSpecs.length; i += 1) {
      var sp = lanternSpecs[i];
      dummy.position.set(sp.x, sp.y, sp.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(sp.radius, sp.radius * 1.25, sp.radius);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;

    return { group: inst, mat: mat };
  }

  /**
   * Build the complete《千里江山》Three.js scene.
   *
   * @param {object} [options]
   * @param {object} [options.THREE] - Three.js namespace (defaults to window.THREE / globalThis.THREE)
   * @param {number|string} [options.seed] - Deterministic seed
   * @param {object} [options.terrain] - Pre-built terrain instance from terrain.createTerrain()
   * @param {object} [options.timeline] - Timeline contract module
   */
  function createScene(options) {
    var opts = options || {};
    var THREE = resolveTHREE(opts);
    var timeline = opts.timeline || defaultTimelineMod;
    var terrainMod = defaultTerrainMod;
    var terrain = opts.terrain;
    if (!terrain) {
      if (!terrainMod || typeof terrainMod.createTerrain !== 'function') {
        throw new Error('terrain module is required (load terrain.js or pass options.terrain)');
      }
      var seed = opts.seed !== undefined ? opts.seed : (defaultRngMod ? defaultRngMod.DEFAULT_SEED : terrainMod.DEFAULT_SEED);
      terrain = terrainMod.createTerrain(seed);
    }

    var scene = new THREE.Scene();
    scene.name = 'qianli-jiangshan-world';

    // Shared GLSL uniforms updated deterministically by setTime(t)
    var sharedUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.68, 0.36, 0.64).normalize() },
      uSunColor: { value: new THREE.Color(1.0, 0.9, 0.74) },
      uSunIntensity: { value: 1.25 },
      uSkyZenith: { value: new THREE.Color(0.70, 0.78, 0.82) },
      uSkyHorizon: { value: new THREE.Color(0.92, 0.86, 0.75) },
      uFogColor: { value: new THREE.Color(0.88, 0.83, 0.72) },
      uFogDensity: { value: 0.00235 },
      uHemiSky: { value: new THREE.Color(0.84, 0.89, 0.90) },
      uHemiGround: { value: new THREE.Color(0.65, 0.52, 0.35) },
      uLanternGlow: { value: 0.14 }
    };

    // Fog & Lights
    scene.fog = new THREE.FogExp2(0xe0d4b8, 0.00235);
    scene.background = new THREE.Color(0xe8dac0);

    var sunLight = new THREE.DirectionalLight(0xffe6be, 1.25);
    sunLight.name = 'sun-light';
    scene.add(sunLight);

    var hemiLight = new THREE.HemisphereLight(0xd7e2e4, 0xa58458, 0.75);
    hemiLight.name = 'hemi-light';
    scene.add(hemiLight);

    var cottageLight = new THREE.PointLight(0xff9c3b, 0.4, 72, 1.6);
    cottageLight.name = 'cottage-lantern-light';
    cottageLight.position.set(
      terrain.landmarks.cottage.x + 2.5,
      terrain.landmarks.cottage.y + 4.2,
      terrain.landmarks.cottage.z + 2.0
    );
    scene.add(cottageLight);

    // Core world meshes
    var skyDome = buildSkyDome(THREE, sharedUniforms);
    var terrainMesh = buildTerrainMesh(THREE, terrain, sharedUniforms);
    var waterMesh = buildWaterMesh(THREE, terrain, sharedUniforms);
    scene.add(skyDome, terrainMesh, waterMesh);

    // Scenic architecture & props
    var bridgeGroup = buildStoneBridge(THREE, terrain.landmarks.bridge);
    var pavilionGroup = buildPavilion(THREE, terrain.landmarks.pavilion, 'river-pavilion', 1.0);
    var duskCottage = buildDuskCottage(THREE, terrain.landmarks.cottage, terrain.WATER_LEVEL);
    var pinesGroup = buildInstancedPines(THREE, terrain.props.pines);
    var clouds = buildCloudRibbons(THREE, terrain.props.cloudRibbons, sharedUniforms);
    var lanterns = buildLanterns(THREE, terrain.props.lanterns);

    scene.add(bridgeGroup, pavilionGroup, duskCottage.group, pinesGroup, clouds.group, lanterns.group);

    // Waterfalls
    var waterfallGroup = new THREE.Group();
    waterfallGroup.name = 'waterfalls';
    for (var w = 0; w < terrain.props.waterfalls.length; w += 1) {
      waterfallGroup.add(buildWaterfallMesh(THREE, terrain.props.waterfalls[w], sharedUniforms));
    }
    scene.add(waterfallGroup);

    // Distant boats
    var boatsGroup = new THREE.Group();
    boatsGroup.name = 'boats';
    var boatEntries = [];
    for (var b = 0; b < terrain.props.boats.length; b += 1) {
      var bSpec = terrain.props.boats[b];
      var bMesh = buildBoatMesh(THREE, bSpec);
      boatsGroup.add(bMesh);
      boatEntries.push({ mesh: bMesh, spec: bSpec });
    }
    scene.add(boatsGroup);

    // Soaring cranes
    var cranesGroup = new THREE.Group();
    cranesGroup.name = 'cranes';
    var craneEntries = [];
    for (var c = 0; c < terrain.props.cranes.length; c += 1) {
      var cEntry = buildCraneMesh(THREE, terrain.props.cranes[c], c);
      cranesGroup.add(cEntry.group);
      craneEntries.push(cEntry);
    }
    scene.add(cranesGroup);

    /**
     * Pure deterministic update for absolute time `t` in seconds [0, 180].
     */
    function setTime(t) {
      var atm = evaluateAtmosphere(t, timeline);
      var time = atm.time;

      // Update shared shader uniforms
      sharedUniforms.uTime.value = time;
      sharedUniforms.uSunDir.value.set(atm.sunDir[0], atm.sunDir[1], atm.sunDir[2]);
      sharedUniforms.uSunColor.value.setRGB(atm.sunColor[0], atm.sunColor[1], atm.sunColor[2]);
      sharedUniforms.uSunIntensity.value = atm.sunIntensity;
      sharedUniforms.uSkyZenith.value.setRGB(atm.skyZenith[0], atm.skyZenith[1], atm.skyZenith[2]);
      sharedUniforms.uSkyHorizon.value.setRGB(atm.skyHorizon[0], atm.skyHorizon[1], atm.skyHorizon[2]);
      sharedUniforms.uFogColor.value.setRGB(atm.fogColor[0], atm.fogColor[1], atm.fogColor[2]);
      sharedUniforms.uFogDensity.value = atm.fogDensity;
      sharedUniforms.uHemiSky.value.setRGB(atm.hemiSky[0], atm.hemiSky[1], atm.hemiSky[2]);
      sharedUniforms.uHemiGround.value.setRGB(atm.hemiGround[0], atm.hemiGround[1], atm.hemiGround[2]);
      sharedUniforms.uLanternGlow.value = atm.lanternGlow;

      // Update Three.js lights & fog
      sunLight.position.set(atm.sunDir[0] * 260, atm.sunDir[1] * 260, atm.sunDir[2] * 260);
      sunLight.color.setRGB(atm.sunColor[0], atm.sunColor[1], atm.sunColor[2]);
      sunLight.intensity = atm.sunIntensity;

      hemiLight.color.setRGB(atm.hemiSky[0], atm.hemiSky[1], atm.hemiSky[2]);
      hemiLight.groundColor.setRGB(atm.hemiGround[0], atm.hemiGround[1], atm.hemiGround[2]);
      hemiLight.intensity = atm.hemiIntensity;

      scene.fog.color.setRGB(atm.fogColor[0], atm.fogColor[1], atm.fogColor[2]);
      scene.fog.density = atm.fogDensity;
      scene.background.setRGB(atm.skyHorizon[0], atm.skyHorizon[1], atm.skyHorizon[2]);

      // Warm dusk lantern glow (gentle flicker is a pure function of time)
      var flicker = 0.94 + 0.06 * Math.sin(time * 4.3);
      var glow = atm.lanternGlow * flicker;
      cottageLight.intensity = glow * 3.8;
      lanterns.mat.emissiveIntensity = 0.25 + glow * 2.4;
      duskCottage.windowMat.emissiveIntensity = 0.15 + glow * 1.65;

      // Animate cloud ribbons (pure function of time)
      for (var i = 0; i < clouds.items.length; i += 1) {
        var ci = clouds.items[i];
        var drift = Math.sin(time * 0.055 * ci.spec.driftSpeed + ci.spec.phase) * 14.0;
        var bob = Math.cos(time * 0.08 + ci.spec.phase) * 1.2;
        ci.mesh.position.set(
          ci.spec.x + Math.cos(ci.spec.rotationY) * drift,
          ci.spec.y + bob,
          ci.spec.z + Math.sin(ci.spec.rotationY) * drift
        );
        ci.mat.uniforms.uOpacity.value = clamp(ci.spec.opacity * atm.mistOpacity, 0, 1);
      }

      // Animate boats along river centerline / Mirror Lake (pure function of time)
      for (var bi = 0; bi < boatEntries.length; bi += 1) {
        var be = boatEntries[bi];
        var sp = be.spec;
        if (sp.lakeOrbit) {
          var ang = sp.phase + time * sp.speed;
          var bx = sp.cx + Math.cos(ang) * sp.rx;
          var bz = sp.cz + Math.sin(ang) * sp.rz;
          var vx = -Math.sin(ang) * sp.rx * sp.speed;
          var vz = Math.cos(ang) * sp.rz * sp.speed;
          be.mesh.position.set(bx, terrain.WATER_LEVEL + Math.sin(time * 1.4 + bi) * 0.06, bz);
          be.mesh.rotation.set(Math.sin(time * 1.1 + bi) * 0.025, Math.atan2(vx, vz), Math.cos(time * 1.3 + bi) * 0.03);
        } else {
          var u = (sp.phase + time * sp.speed) % 1.0;
          var bz2 = lerp(sp.zStart, sp.zEnd, u);
          var bx2 = terrain.riverCenterX(bz2) + sp.lateral;
          var heading = terrain.riverTangentAngle(bz2);
          be.mesh.position.set(bx2, terrain.WATER_LEVEL + Math.sin(time * 1.6 + bi) * 0.08, bz2);
          be.mesh.rotation.set(Math.sin(time * 1.2 + bi) * 0.03, heading, Math.cos(time * 1.5 + bi) * 0.035);
        }
      }

      // Animate soaring cranes circling the spire & valleys (pure function of time)
      for (var ci2 = 0; ci2 < craneEntries.length; ci2 += 1) {
        var ce = craneEntries[ci2];
        var cs = ce.spec;
        var ca = cs.phase + time * cs.angularSpeed;
        var cx = cs.centerX + Math.cos(ca) * cs.radiusX;
        var cz = cs.centerZ + Math.sin(ca) * cs.radiusZ;
        var cy = cs.baseY + Math.sin(time * 0.7 + cs.phase) * cs.bobAmp;
        var dvx = -Math.sin(ca) * cs.radiusX * cs.angularSpeed;
        var dvz = Math.cos(ca) * cs.radiusZ * cs.angularSpeed;

        ce.group.position.set(cx, cy, cz);
        ce.group.rotation.set(0, Math.atan2(dvx, dvz), -Math.sign(cs.angularSpeed) * 0.16);

        var flap = Math.sin(time * cs.flapFreq + cs.phase) * 0.48;
        ce.leftPivot.rotation.z = flap;
        ce.rightPivot.rotation.z = -flap;
      }

      return atm;
    }

    /**
     * Compute scene draw-call & triangle budget stats for 1080p real-time verification.
     */
    function getStats() {
      var meshCount = 0;
      var instancedMeshCount = 0;
      var triangleCount = 0;

      scene.traverse(function (obj) {
        if (!obj || !obj.isMesh || !obj.geometry) return;
        var g = obj.geometry;
        var tris = 0;
        if (g.index) {
          tris = g.index.count / 3;
        } else if (g.attributes && g.attributes.position) {
          tris = g.attributes.position.count / 3;
        }
        if (obj.isInstancedMesh) {
          instancedMeshCount += 1;
          triangleCount += tris * obj.count;
        } else {
          meshCount += 1;
          triangleCount += tris;
        }
      });

      return {
        meshCount: meshCount,
        instancedMeshCount: instancedMeshCount,
        drawCallEstimate: meshCount + instancedMeshCount,
        triangleCount: Math.round(triangleCount)
      };
    }

    function dispose() {
      scene.traverse(function (obj) {
        if (obj.geometry && typeof obj.geometry.dispose === 'function') {
          obj.geometry.dispose();
        }
        if (obj.material) {
          if (Array.isArray(obj.material)) {
            for (var i = 0; i < obj.material.length; i += 1) {
              if (typeof obj.material[i].dispose === 'function') obj.material[i].dispose();
            }
          } else if (typeof obj.material.dispose === 'function') {
            obj.material.dispose();
          }
        }
      });
    }

    // Initialize at t = 0 so the scene is immediately valid before the first render
    setTime(0);

    return Object.freeze({
      scene: scene,
      terrain: terrain,
      landmarks: terrain.landmarks,
      uniforms: sharedUniforms,
      setTime: setTime,
      getStats: getStats,
      dispose: dispose
    });
  }

  return Object.freeze({
    createScene: createScene,
    evaluateAtmosphere: evaluateAtmosphere
  });
});

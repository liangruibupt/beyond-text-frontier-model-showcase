// Shader compile status: every program below compiles, links and draws in headless Chromium
// (WebGL 2 through ANGLE on SwiftShader, Three.js r187); evidence/v2/T3/capture.cjs repeats the check.
// Not tried on a physical GPU.
//
// The sources are GLSL ES 3.00 for THREE.ShaderMaterial with glslVersion GLSL3. Three.js writes the
// `#version 300 es` line, the precision and its built-in uniforms, so the sources must not.
// Colours are linear and may exceed 1; OutputPass applies the tone mapping and the sRGB transfer.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./timeline.js'));
  else (root.QJ ??= {}).shaders = factory(root.QJ.timeline);
})(globalThis, function ({ QUALITY }) {
  const FEATURES = Object.freeze([
    'mineral pigments: azurite, malachite, ochre',
    'gold-leaf highlights',
    'procedural rock micro-normals',
    'folded rock strata',
    'ink strokes and contours',
    'height-based aerial perspective',
    'derivative-based octave fade',
    'normal-variance specular filtering',
    'animated water ripples',
    'Fresnel water reflection',
    'sun shimmer on water',
    'layered cloud sea',
    'sunbeams',
    'vignette',
    'ACES Filmic tone mapping'
  ]);

  // What only looks like the real thing, worded for display in the page.
  const APPROXIMATIONS = Object.freeze([
    'Water reflection: a procedural sky and mountain gradient, not ray-traced and not a mirror of the actual scene',
    'Cloud sea: stacked translucent layers, not a true volume',
    'Sunbeams: additive translucent sheets, with no shadowing by the terrain',
    'Aerial perspective: a closed-form height haze with single-colour airlight, not simulated scattering'
  ]);

  const NOISE = `
    float hash(ivec3 cell) {
      uvec3 q = uvec3(cell) * uvec3(1597334673u, 3812015801u, 2798796415u);
      uint h = (q.x ^ q.y ^ q.z) * 1597334673u;
      h = (h ^ (h >> 15u)) * 2246822519u;
      return float(h ^ (h >> 13u)) / 4294967295.;
    }

    // Value noise from -1 to 1 in x, with its exact gradient in yzw.
    vec4 noise(vec3 p) {
      ivec3 i = ivec3(floor(p));
      vec3 w = fract(p);
      vec3 u = w * w * w * (w * (w * 6. - 15.) + 10.);
      vec3 du = 30. * w * w * (w * (w - 2.) + 1.);
      float a = hash(i), b = hash(i + ivec3(1, 0, 0)), c = hash(i + ivec3(0, 1, 0)), d = hash(i + ivec3(1, 1, 0));
      float e = hash(i + ivec3(0, 0, 1)), f = hash(i + ivec3(1, 0, 1)), g = hash(i + ivec3(0, 1, 1)), h = hash(i + ivec3(1, 1, 1));
      vec3 k = vec3(b, c, e) - a;
      float kxy = a - b - c + d, kyz = a - c - e + g, kzx = a - b - e + f;
      float kxyz = -a + b + c - d + e - f - g + h;
      float value = a + dot(k, u) + kxy * u.x * u.y + kyz * u.y * u.z + kzx * u.z * u.x + kxyz * u.x * u.y * u.z;
      vec3 slope = du * (k + kxy * vec3(u.y, u.x, 0.) + kyz * vec3(0., u.z, u.y) + kzx * vec3(u.z, 0., u.x) + kxyz * u.yzx * u.zxy);
      return vec4(value * 2. - 1., slope * 2.);
    }

    // How much of a noise whose cells are 1 / frequency wide survives at this pixel footprint.
    float visible(float footprint, float frequency) { return 1. - smoothstep(.3, .75, footprint * frequency); }

    // Octaves too fine for the pixel fade to their mean, 0, before they can shimmer. The slope variance
    // they would have added is returned in lost, for the highlights to widen by.
    vec4 fbm(vec3 p, float footprint, int octaves, out float lost) {
      const mat3 turn = mat3(0., .8, .6, -.8, .36, -.48, -.6, -.48, .64);
      mat3 jacobian = mat3(1.);
      vec4 sum = vec4(0.);
      float amplitude = .5, frequency = 1.;
      lost = 0.;
      for (int i = 0; i < octaves; i++) {
        float keep = visible(footprint, frequency);
        float steepness = amplitude * frequency;
        lost += (1. - keep * keep) * steepness * steepness * .4;
        if (keep > 0.) {
          vec4 n = noise(jacobian * p + float(i) * 17.3);
          sum += keep * amplitude * vec4(n.x, n.yzw * jacobian);
        }
        jacobian = 2. * turn * jacobian;
        frequency *= 2.;
        amplitude *= .5;
      }
      return sum;
    }`;

  // Shared by everything lit: the light of the moment, haze, and highlights that do not sparkle.
  const LIGHT = `
    uniform vec3 uSunDir, uSunColor, uSkyColor, uMistColor, uShadeColor;
    uniform float uHazeDensity, uHazeHeight, uAirDensity;

    vec3 airlight(vec3 ray) {
      float toSun = max(dot(ray, uSunDir), 0.);
      return mix(uMistColor, uSkyColor, smoothstep(0., .6, ray.y)) + uSunColor * .09 * pow(toSun, 8.);
    }

    // Haze thins exponentially with height, integrated exactly along the view ray. Thin air lies over it
    // and takes blue away faster than red.
    vec3 aerialPerspective(vec3 color, vec3 world) {
      vec3 ray = world - cameraPosition;
      float d = max(length(ray), .001);
      float rise = ray.y / uHazeHeight;
      float mean = abs(rise) < .001 ? 1. - .5 * rise : (1. - exp(-rise)) / rise;
      float haze = uHazeDensity * exp(-cameraPosition.y / uHazeHeight) * mean;
      vec3 through = exp(-d * (haze + uAirDensity * vec3(.7, .9, 1.2)));
      return mix(airlight(ray / d), color, through);
    }

    // Widens a highlight by how much the normal varies within the pixel (specular antialiasing).
    float filteredAlpha(float roughness, vec3 n, float lost) {
      vec3 dx = dFdx(n), dy = dFdy(n);
      float variance = min(.5 * (dot(dx, dx) + dot(dy, dy)) + 2. * lost, .35);
      float alpha = roughness * roughness;
      return sqrt(min(1., alpha * alpha + variance));
    }

    // GGX highlight of the sun, without the reflectance.
    float sunHighlight(vec3 n, vec3 v, float alpha) {
      vec3 h = normalize(v + uSunDir);
      float a2 = alpha * alpha;
      float nh = max(dot(n, h), 0.), lh = max(dot(uSunDir, h), .3);
      float t = nh * nh * (a2 - 1.) + 1.;
      return a2 / (3.14159 * t * t) * .25 / (lh * lh) * max(dot(n, uSunDir), 0.);
    }

    // Tone maps only when drawing straight to the canvas; in a composer this passes linear colour on.
    vec4 present(vec3 color, float alpha) {
      #ifdef TONE_MAPPING
        color = toneMapping(color);
      #endif
      return linearToOutputTexel(vec4(color, alpha));
    }`;

  const PIGMENT_VERTEX = `
    in float aSlope, aHeight, aStrata;
    in vec3 aMask;
    out vec3 vWorld, vNormal, vMask;
    out float vSlope, vHeight, vStrata;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.);
      vWorld = world.xyz;
      vNormal = mat3(modelMatrix) * normal;
      vSlope = aSlope;
      vHeight = aHeight;
      vStrata = aStrata;
      vMask = aMask;
      gl_Position = projectionMatrix * viewMatrix * world;
    }`;

  const PIGMENT_FRAGMENT = `
    uniform float uTime, uRelief, uStrataScale, uGold;
    uniform vec3 uAzurite, uMalachite, uOchre, uGoldColor, uInk;
    in vec3 vWorld, vNormal, vMask;
    in float vSlope, vHeight, vStrata;
    out vec4 fragColor;
    ${NOISE}
    ${LIGHT}
    void main() {
      vec3 n = normalize(vNormal);
      vec3 v = normalize(cameraPosition - vWorld);
      float footprint = length(fwidth(vWorld));
      float steep = smoothstep(.12, .6, vSlope);

      // Rock grain, as pigment texture and as a slope that bends the normal
      const float GRAIN = .036;
      float lost;
      vec4 rock = fbm(vWorld * GRAIN, footprint * GRAIN, OCTAVES, lost);
      vec4 broad = noise(vWorld * .009);
      float relief = GRAIN * uRelief * mix(.45, 1., steep);
      vec3 slope = rock.yzw * relief;
      vec3 bumped = normalize(n - (slope - n * dot(slope, n)));
      float alphaLost = lost * relief * relief;

      // Beds of rock, folded by broad noise; seams fade out before they are thinner than a pixel
      float bed = vStrata * uStrataScale + broad.x * 1.8 + rock.x * .9;
      float crisp = 1. - smoothstep(.12, .4, fwidth(bed));
      float wave = .5 + .5 * cos(6.28318 * bed);
      float seam = mix(.12, smoothstep(.84, 1., wave), crisp) * steep;

      // 赭石 at the foot, 石绿 on the shoulders, 石青 on the summits
      float h = vHeight + rock.x * .2 + broad.x * .12;
      vec3 pigment = mix(uOchre, uMalachite, smoothstep(.05, .26, h));
      pigment = mix(pigment, uAzurite, smoothstep(.36, .68, h));
      pigment = mix(pigment, uMalachite, clamp(vMask.y, 0., 1.) * .45);
      pigment = mix(pigment, uOchre, clamp(vMask.x, 0., 1.) * steep * .5 * (1. - smoothstep(.2, .75, h)));
      pigment *= 1. + rock.x * .8 + (wave - .5) * .3 * crisp * steep;

      // 皴法: ink drawn down the steep faces and along the seams
      const vec3 STROKE = vec3(.34, .035, .34);
      float drawn = visible(length(fwidth(vWorld * STROKE)), 1.);
      float stroke = mix(.25, smoothstep(-.1, .7, noise(vWorld * STROKE + rock.x * 1.5).x), drawn);
      pigment = mix(pigment, uInk, clamp(stroke * steep * .55 + seam * .45, 0., .8));

      // 泥金: gold leaf in broken patches along the seams and on the high crests
      float patches = smoothstep(.1, .5, broad.x * .7 + rock.x * 1.3);
      float crest = smoothstep(.55, .9, h) * (1. - steep) * .7;
      float gold = clamp((seam + crest) * patches * smoothstep(.2, .5, h) * uGold, 0., 1.);

      float lambert = dot(bumped, uSunDir);
      float sun = smoothstep(-.25, 1., lambert);
      vec3 ambient = mix(uShadeColor, uSkyColor, .5 + .5 * bumped.y);
      vec3 color = mix(pigment, uGoldColor * .5, gold) * (ambient + uSunColor * sun);
      color += uSunColor * sunHighlight(bumped, v, filteredAlpha(.72, bumped, alphaLost)) * .04;
      color += uSunColor * uGoldColor * gold * sunHighlight(bumped, v, filteredAlpha(.42, bumped, alphaLost));

      // 勾勒: a contour where the form turns away
      color = mix(color, uInk * ambient, (1. - smoothstep(.02, .3, abs(dot(n, v)))) * .5 * steep);

      // Slow cloud shadows
      vec2 drift = vWorld.xz * .0032 + uTime * vec2(.011, .004);
      color *= 1. - .22 * smoothstep(0., .6, noise(vec3(drift, uTime * .006)).x);
      fragColor = present(aerialPerspective(max(color, 0.), vWorld), 1.);
    }`;

  const WATER_VERTEX = `
    out vec3 vWorld;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.);
      vWorld = world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
    }`;

  const WATER_FRAGMENT = `
    uniform float uTime, uRipple;
    uniform vec3 uDeepColor, uShallowColor, uMountainColor;
    in vec3 vWorld;
    out vec4 fragColor;
    ${NOISE}
    ${LIGHT}

    // APPROXIMATE REFLECTION, NOT RAY-TRACED: a sky gradient with invented ranges along the horizon.
    // It follows the light but does not show the real terrain, props or clouds.
    vec3 reflectedEnvironment(vec3 ray) {
      vec3 color = airlight(ray);
      vec2 around = normalize(ray.xz + vec2(1e-5, 0.));
      for (int i = 0; i < 3; i++) {
        float nearness = float(i);
        float crest = .5 + .5 * noise(vec3(around * (2.5 + 2. * nearness), nearness * 7.3)).x;
        float top = (.5 - .13 * nearness) * (.25 + crest);
        float range = 1. - smoothstep(top - .05, top + .05, ray.y);
        color = mix(color, mix(uMistColor, uMountainColor, .3 + .22 * nearness), range * .85);
      }
      return color;
    }

    void main() {
      vec3 v = normalize(cameraPosition - vWorld);
      float footprint = length(fwidth(vWorld.xz));

      // Each layer of ripples is finer, faster and turned from the last
      vec2 slope = vec2(0.);
      float lost = 0., frequency = .06;
      for (int i = 0; i < WATER_LAYERS; i++) {
        float turn = float(i) * 2.4;
        float keep = visible(footprint, frequency);
        float strength = uRipple / (1. + float(i) * .35);
        lost += (1. - keep * keep) * strength * strength * .4;
        if (keep > 0.) {
          vec2 scroll = vec2(cos(turn), sin(turn)) * uTime * (.25 + .12 * float(i));
          vec4 wave = noise(vec3(vWorld.xz * frequency + scroll, uTime * .2 + turn));
          slope += keep * strength * wave.yz;
        }
        frequency *= 2.1;
      }
      vec3 n = normalize(vec3(-slope.x, 1., -slope.y));

      float fresnel = .02 + .98 * pow(1. - clamp(dot(n, v), 0., 1.), 5.);
      vec3 ray = reflect(-v, n);
      ray.y = abs(ray.y);
      float depth = smoothstep(-.6, .5, noise(vec3(vWorld.xz * .011, 3.)).x);
      vec3 body = mix(uShallowColor, uDeepColor, depth) * (uSkyColor + uSunColor * .4 * max(uSunDir.y, 0.));
      vec3 color = mix(body, reflectedEnvironment(ray), fresnel);
      float shimmer = sunHighlight(n, v, filteredAlpha(.24, n, lost));
      color += uSunColor * min(shimmer * (.04 + fresnel), 6.);
      fragColor = present(aerialPerspective(color, vWorld), 1.);
    }`;

  const CLOUD_VERTEX = `
    uniform float uThickness;
    out vec3 vWorld;
    out vec2 vUv;
    out float vLayer;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.);
      float gap = uThickness / float(CLOUD_LAYERS - 1);
      // Always back to front, even from inside: layers under the camera going up, then the rest coming down
      int below = clamp(int(ceil((cameraPosition.y - world.y) / gap)), 0, CLOUD_LAYERS);
      int layer = gl_InstanceID < below ? gl_InstanceID : CLOUD_LAYERS - 1 - (gl_InstanceID - below);
      world.y += float(layer) * gap;
      vLayer = float(layer) / float(CLOUD_LAYERS - 1);
      vWorld = world.xyz;
      vUv = uv;
      gl_Position = projectionMatrix * viewMatrix * world;
    }`;

  // APPROXIMATE VOLUME: each higher layer keeps only the peaks of one 3D noise, so the stack reads as billows.
  const CLOUD_FRAGMENT = `
    uniform float uTime, uThickness, uCoverage, uSoftness, uOpacity;
    in vec3 vWorld;
    in vec2 vUv;
    in float vLayer;
    out vec4 fragColor;
    ${NOISE}
    ${LIGHT}
    void main() {
      const float SCALE = .0085;
      vec3 p = vec3(vWorld.xz * SCALE + uTime * vec2(.012, .005), vLayer * uThickness * SCALE + uTime * .012);
      float lost;
      vec4 billow = fbm(p, length(fwidth(vWorld.xz)) * SCALE, CLOUD_OCTAVES, lost);
      float density = .5 + 1.1 * billow.x;

      vec2 inset = min(vUv, 1. - vUv);
      float rim = smoothstep(0., .22, min(inset.x, inset.y));
      float cut = mix(.95, .2, uCoverage) + .42 * vLayer * vLayer + (1. - rim) * .9;
      float alpha = smoothstep(cut - uSoftness, cut + uSoftness, density) * uOpacity * mix(1., .7, vLayer);
      // Close to the camera, or level with it, a layer would show as a sheet
      float d = distance(cameraPosition, vWorld);
      alpha *= rim * smoothstep(3., 70., d) * smoothstep(0., 16., abs(cameraPosition.y - vWorld.y) + d * .012);
      if (alpha < .003) discard;

      // Billows are lit on the side whose surface leans towards the sun, and higher layers more
      float lean = .5 - .7 * dot(billow.yz, uSunDir.xz);
      float lit = clamp(lean * .6 + vLayer * .55, 0., 1.);
      vec3 color = mix(mix(uShadeColor, uMistColor, .55), uMistColor * .75 + uSunColor * .3, lit);
      fragColor = present(aerialPerspective(color, vWorld), alpha);
    }`;

  const SUNBEAM_VERTEX = `
    out vec3 vWorld, vNormal;
    out vec2 vUv;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.);
      vWorld = world.xyz;
      vNormal = mat3(modelMatrix) * normal;
      vUv = uv;
      gl_Position = projectionMatrix * viewMatrix * world;
    }`;

  const SUNBEAM_FRAGMENT = `
    uniform float uTime, uIntensity;
    in vec3 vWorld, vNormal;
    in vec2 vUv;
    out vec4 fragColor;
    ${NOISE}
    ${LIGHT}
    void main() {
      vec3 toEye = cameraPosition - vWorld;
      float d = length(toEye);
      float across = smoothstep(0., 1., 1. - abs(vUv.x * 2. - 1.));
      float along = smoothstep(0., .6, vUv.y) * (1. - smoothstep(.8, 1., vUv.y));
      float shafts = .55 + .45 * noise(vec3(vUv.x * 9., vUv.y * .7, uTime * .1)).x;
      float dust = .85 + .15 * noise(vWorld * .03 + uTime * vec3(.05, -.08, .03)).x;
      float facing = smoothstep(.05, .45, abs(dot(normalize(vNormal), toEye / d)));
      float alpha = across * along * shafts * dust * facing * smoothstep(5., 90., d) * uIntensity;
      fragColor = present(uSunColor, clamp(alpha, 0., 1.));
    }`;

  const VIGNETTE_VERTEX = `
    out vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`;

  const VIGNETTE_FRAGMENT = `
    uniform sampler2D tDiffuse;
    uniform float uTime, uStrength, uRadius, uSoftness, uGrain;
    uniform vec3 uTint;
    in vec2 vUv;
    out vec4 fragColor;
    ${NOISE}
    void main() {
      vec4 frame = texture(tDiffuse, vUv);
      float reach = length(vUv - .5) * 1.41421; // 0 in the middle, 1 in the corners
      vec3 color = frame.rgb * mix(vec3(1.), uTint, smoothstep(uRadius, uRadius + uSoftness, reach) * uStrength);
      // Faint silk grain, 24 patterns a second; it also hides banding in the mist
      float grain = hash(ivec3(gl_FragCoord.xy, floor(uTime * 24.))) - .5;
      fragColor = vec4(color * (1. + grain * uGrain), frame.a);
    }`;

  const SOURCES = Object.freeze({
    pigment: Object.freeze({ vertexShader: PIGMENT_VERTEX, fragmentShader: PIGMENT_FRAGMENT }),
    water: Object.freeze({ vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT }),
    cloudSea: Object.freeze({ vertexShader: CLOUD_VERTEX, fragmentShader: CLOUD_FRAGMENT }),
    sunbeam: Object.freeze({ vertexShader: SUNBEAM_VERTEX, fragmentShader: SUNBEAM_FRAGMENT }),
    vignette: Object.freeze({ vertexShader: VIGNETTE_VERTEX, fragmentShader: VIGNETTE_FRAGMENT })
  });

  const numbers = values => Object.fromEntries(Object.entries(values).map(([name, value]) => [name, { value }]));
  // Colours are written as sRGB hex and held as linear values.
  const colors = (THREE, values) =>
    Object.fromEntries(Object.entries(values).map(([name, hex]) => [name, { value: new THREE.Color(hex) }]));

  // The uniforms every scene material reads. Make one set and pass it to each factory as
  // opts.uniforms; writing uTime, in absolute seconds, or the light then reaches all of them.
  function createSharedUniforms(THREE) {
    return {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.6, 0.55, 0.5).normalize() }, // unit vector towards the sun
      uSunColor: { value: new THREE.Color(0xfff0d0).multiplyScalar(1.9) },
      ...colors(THREE, { uSkyColor: 0xb9c3b4, uMistColor: 0xe9dcb9, uShadeColor: 0x6d8494 }),
      ...numbers({ uHazeDensity: 0.0013, uHazeHeight: 60, uAirDensity: 0.00028 })
    };
  }

  // quality is a name in QUALITY or one of its profiles.
  function profileOf(quality = 'high') {
    if (typeof quality === 'object' && quality) return quality;
    if (!Object.hasOwn(QUALITY, quality)) throw new RangeError(`quality must be one of ${Object.keys(QUALITY).join(', ')}`);
    return QUALITY[quality];
  }

  function createMaterial(THREE, name, uniforms, opts, settings) {
    return new THREE.ShaderMaterial({
      name: `qj-${name}`,
      glslVersion: THREE.GLSL3,
      ...SOURCES[name],
      uniforms: { ...uniforms, ...opts.uniforms },
      ...settings
    });
  }

  // All factories take opts = { quality, uniforms }. Entries of uniforms are used by reference.

  // Terrain. Needs normals and these attributes: aSlope, 0 flat to 1 vertical; aHeight, 0 at the water
  // to 1 at the highest summit; aStrata, a coordinate across the beds of rock, multiplied by uStrataScale
  // to give one bed per unit; aMask, weights from 0 to 1 of bare rock in x and forest in y.
  function createPigmentMaterial(THREE, opts = {}) {
    return createMaterial(THREE, 'pigment', {
      ...createSharedUniforms(THREE),
      ...colors(THREE, { uAzurite: 0x164f9c, uMalachite: 0x2b7f63, uOchre: 0xa86c38, uGoldColor: 0xf2c14e, uInk: 0x17242b }),
      ...numbers({ uRelief: 11, uStrataScale: 1, uGold: 0.8 })
    }, opts, { defines: { OCTAVES: profileOf(opts.quality).octaves } });
  }

  // Any horizontal surface facing up.
  function createWaterMaterial(THREE, opts = {}) {
    return createMaterial(THREE, 'water', {
      ...createSharedUniforms(THREE),
      ...colors(THREE, { uDeepColor: 0x1d5560, uShallowColor: 0x5f9584, uMountainColor: 0x2f6478 }),
      ...numbers({ uRipple: 0.075 })
    }, opts, { defines: { WATER_LAYERS: profileOf(opts.quality).waterDetail } });
  }

  // For an InstancedMesh of a flat horizontal plane with uv, one instance per layer:
  // new THREE.InstancedMesh(plane, material, material.defines.CLOUD_LAYERS). The mesh sits at the
  // underside of the clouds and the layers rise uThickness above it, whatever the instance matrices say.
  function createCloudSeaMaterial(THREE, opts = {}) {
    const layers = profileOf(opts.quality).cloudLayers;
    return createMaterial(THREE, 'cloudSea', {
      ...createSharedUniforms(THREE),
      ...numbers({ uThickness: 34, uCoverage: 0.85, uSoftness: 0.14, uOpacity: 0.8 })
    }, opts, {
      defines: { CLOUD_LAYERS: layers, CLOUD_OCTAVES: layers > 4 ? 5 : 3 },
      transparent: true, depthWrite: false, side: THREE.DoubleSide
    });
  }

  // For planes with uv that follow the light: uv.y is 1 at the source and 0 where the beam dies away.
  function createSunbeamMaterial(THREE, opts = {}) {
    return createMaterial(THREE, 'sunbeam', {
      ...createSharedUniforms(THREE),
      ...numbers({ uIntensity: 0.22 })
    }, opts, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  }

  // Use as new ShaderPass(createVignetteShaderPass(THREE)), before OutputPass. It is a material and not a
  // plain { uniforms, ... } definition because ShaderPass would drop glslVersion from the latter.
  function createVignetteShaderPass(THREE, opts = {}) {
    return createMaterial(THREE, 'vignette', {
      ...numbers({ tDiffuse: null, uTime: 0, uStrength: 0.55, uRadius: 0.45, uSoftness: 0.65, uGrain: 0.02 }),
      ...colors(THREE, { uTint: 0x6b5a45 })
    }, opts, { depthTest: false, depthWrite: false, toneMapped: false });
  }

  // Renderer settings: Object.assign(renderer, createToneMapping(THREE)). OutputPass reads them.
  function createToneMapping(THREE) {
    return { toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1, outputColorSpace: THREE.SRGBColorSpace };
  }

  // LIGHT is GLSL for other materials that must sit in the same air; it reads the shared uniforms.
  return Object.freeze({
    FEATURES, APPROXIMATIONS, SOURCES, LIGHT, createSharedUniforms, createPigmentMaterial, createWaterMaterial,
    createCloudSeaMaterial, createSunbeamMaterial, createVignetteShaderPass, createToneMapping
  });
});

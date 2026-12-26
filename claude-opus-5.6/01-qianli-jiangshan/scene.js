(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    require('./vendor/three-bundle.js');
    module.exports = factory(root.THREE, require('./contracts/rng.js'), require('./contracts/timeline.js'), require('./terrain.js'));
  } else {
    root.Qianli.scene = factory(root.THREE, root.Qianli.rng, root.Qianli.timeline, root.Qianli.terrain);
  }
})(globalThis, function (THREE, { createRng }, { clampTime }, defaultTerrain) {
  const { BOUNDS, LAKE, landmarks, riverCenter, riverHalfWidth } = defaultTerrain;
  const TAU = Math.PI * 2;
  const CLOUD_LAYERS = 9;

  // Pigments are authored and written in display space, so the renderer needs no tone mapping.
  const rgb = hex => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);

  // Morning, soaring day and warm dusk, blended across the act boundaries at 55 and 135 seconds.
  const light = (time, sky, mist, sun, shade, sunDir, lantern) => ({
    time, lantern, sky: rgb(sky), mist: rgb(mist), sun: rgb(sun), shade: rgb(shade),
    sunDir: new THREE.Vector3(...sunDir).normalize()
  });
  const MORNING = [0xc6b078, 0xe8dab2, 0xfff0cc, 0x768a94, [0.8, 0.42, -0.45], 0.15];
  const DAY = [0xc9b985, 0xefe6c9, 0xfffaea, 0x7f98a4, [0.42, 0.86, 0.3], 0];
  const DUSK = [0x9c7a62, 0xe0a673, 0xffc58a, 0x857a92, [-0.05, 0.16, -0.98], 1];
  const LIGHTS = [
    light(0, ...MORNING), light(42, ...MORNING), light(68, ...DAY), light(118, ...DAY), light(150, ...DUSK)
  ];

  function lightAt(t) {
    const time = clampTime(t);
    const next = LIGHTS.findIndex(key => key.time > time);
    const to = LIGHTS[next === -1 ? LIGHTS.length - 1 : next];
    const from = next === -1 ? to : LIGHTS[next - 1];
    const mix = from === to ? 0 : THREE.MathUtils.smoothstep(time, from.time, to.time);
    const blend = key => from[key].clone().lerp(to[key], mix);
    return {
      sky: blend('sky'), mist: blend('mist'), sun: blend('sun'), shade: blend('shade'),
      sunDir: blend('sunDir').normalize(), lantern: THREE.MathUtils.lerp(from.lantern, to.lantern, mix)
    };
  }

  // Seeded prop records; plain data, independent of Three.js.
  function placeProps(terrain = defaultTerrain, seed = 'qianli-props') {
    const { groundHeight, heroPeaks } = terrain;
    const stream = name => {
      const random = createRng(`${seed}/${name}`);
      return (from, to) => from + (to - from) * random();
    };
    const slope = (x, z) => Math.hypot(groundHeight(x + 2, z) - groundHeight(x - 2, z),
      groundHeight(x, z + 2) - groundHeight(x, z - 2)) / 4;
    const near = (x, z, list, distance) => list.some(item => Math.hypot(x - item.x, z - item.z) < distance);
    const riverTurn = z => Math.atan2(riverCenter(z + 2) - riverCenter(z - 2), 4);

    const pavilion = (x, z, scale) => ({ x, y: groundHeight(x, z), z, scale, rotation: 0.3 });
    const summit = id => heroPeaks.find(hero => hero.id === id);
    const pavilions = [
      pavilion(landmarks.pavilion.x, landmarks.pavilion.z, 1.5),
      pavilion(summit('cliff-west').x, summit('cliff-west').z, 1),
      pavilion(summit('ridge-east-middle').x, summit('ridge-east-middle').z, 0.7),
      pavilion(summit('dusk-east').x, summit('dusk-east').z, 1.1)
    ];
    for (const item of pavilions) item.y -= 1;

    const { cottage } = landmarks;
    const houses = [{ x: cottage.x, y: groundHeight(cottage.x, cottage.z), z: cottage.z, scale: 1.25, rotation: -0.25 }];
    const pickHouse = stream('houses');
    for (let i = 0; i < 4000 && houses.length < 22; i++) {
      const z = pickHouse(-820, 720);
      const x = riverCenter(z) + (pickHouse(0, 1) < 0.5 ? -1 : 1) * (riverHalfWidth(z) + pickHouse(22, 80));
      const y = groundHeight(x, z);
      if (y < 2.5 || slope(x, z) > 0.32 || near(x, z, houses, 17) || near(x, z, pavilions, 24)) continue;
      houses.push({ x, y: y - 0.8, z, scale: pickHouse(0.75, 1.05), rotation: pickHouse(-0.7, 0.7) });
    }

    const pines = [];
    const pickPine = stream('pines');
    for (let i = 0; i < 30000 && pines.length < 1900; i++) {
      const z = pickPine(BOUNDS.minZ + 30, BOUNDS.maxZ - 30);
      const x = riverCenter(z) + (pickPine(-1, 1) + pickPine(-1, 1)) * 250;
      const y = groundHeight(x, z);
      const grove = 0.5 + 0.5 * Math.sin(x / 31 + 2 * Math.sin(z / 43)) * Math.sin(z / 27);
      if (y < 2.5 || slope(x, z) > 1.1 || pickPine(0, 1) > grove * grove * 1.5) continue;
      if (near(x, z, houses, 13) || near(x, z, pavilions, 13)) continue;
      pines.push({ x, y: y - 0.5, z, scale: pickPine(0.65, 1.35), rotation: pickPine(0, TAU) });
    }

    const bridge = (z, scale) => ({ x: riverCenter(z), y: 0, z, scale, rotation: riverTurn(z) });
    const bridges = [bridge(landmarks.bridge.z, 1), bridge(landmarks.valleyBridge.z, 0.58)];

    // River boats keep to stretches between the bridges; speed is in units of z per second.
    const boat = (z, offset, speed, scale) => ({ z, offset, speed, scale });
    const boats = [
      boat(690, -14, -0.42, 1.2), boat(735, 16, -0.3, 1), boat(660, 22, 0.25, 0.9), boat(500, -12, -0.45, 1.1),
      boat(470, 10, -0.3, 1), boat(330, 5, 0.3, 0.9), boat(20, -4, -0.35, 1),
      boat(-895, -58, -0.05, 1.1), boat(-868, 38, 0.04, 0.9)
    ];

    const cranes = [];
    const pickCrane = stream('cranes');
    const flock = (count, x, y, z, radius, speed) => {
      for (let i = 0; i < count; i++) {
        cranes.push({
          x, z, y: y + pickCrane(-14, 14), radius: radius + pickCrane(-14, 14), speed: speed / radius,
          angle: i * 0.17 + pickCrane(0, 0.09), phase: pickCrane(0, TAU), scale: pickCrane(1.3, 1.9)
        });
      }
    };
    const spire = summit('spire');
    flock(11, spire.x, 215, spire.z, 105, 13);
    flock(7, spire.x, 285, spire.z, 75, -11);
    flock(7, -20, 75, 560, 120, 10);
    flock(6, -25, 270, -85, 80, 11);
    flock(5, LAKE.x, 66, LAKE.z - 20, 72, -8);

    const ribbons = [];
    const pickRibbon = stream('ribbons');
    for (let i = 0; i < 54; i++) {
      const width = pickRibbon(110, 250);
      ribbons.push({
        x: pickRibbon(-560, 560), y: pickRibbon(32, 175), z: pickRibbon(-1180, 480),
        width, height: width * pickRibbon(0.1, 0.17), speed: pickRibbon(0.6, 2.2), phase: pickRibbon(0, 1)
      });
    }

    // Falls leave the lip where the ground last drops below `lip` of the summit height along `angle`,
    // then follow it down to `to` peak radii.
    const fall = (id, angle, lip, to, width) => ({ id, angle, lip, to, width });
    const waterfalls = [
      fall('spire', 1.25, 0.62, 1.1, 6), fall('spire', 2.75, 0.55, 1.1, 4.5), fall('cliff-west', 0.15, 0.62, 1.05, 7),
      fall('cliff-east', 2.6, 0.62, 1.05, 8), fall('cliff-far', 0.7, 0.62, 1.05, 6), fall('ridge-east-middle', 2.2, 0.55, 1.3, 5)
    ];
    return { pines, pavilions, houses, bridges, boats, cranes, ribbons, waterfalls };
  }

  function boatPose({ z, offset, speed, scale }, t) {
    const at = z + speed * t;
    const onLake = z < LAKE.z + LAKE.radiusZ;
    const course = onLake ? 1.1 : Math.atan2(riverCenter(at + 2) - riverCenter(at - 2), 4);
    return {
      x: (onLake ? LAKE.x : riverCenter(at)) + offset, y: 0.12 * Math.sin(t * 0.9 + z), z: at,
      scale, rotation: course + (speed < 0 ? Math.PI : 0)
    };
  }

  function cranePose({ x, y, z, radius, speed, angle, phase, scale }, t) {
    const a = angle + speed * t;
    return {
      x: x + radius * Math.cos(a), y: y + 5 * Math.sin(t * 0.35 + phase), z: z + radius * Math.sin(a),
      scale, rotation: (speed > 0 ? Math.PI : 0) - a
    };
  }

  function ribbonPose({ x, y, z, width, height, speed }, t) {
    const drift = THREE.MathUtils.euclideanModulo(x + speed * t + 700, 1400) - 700;
    return { x: drift, y, z, width, height };
  }

  // Tileable fractal noise: r broad, g medium, b fine, a very fine.
  function noiseTexture(random) {
    const size = 256;
    const data = new Uint8Array(size * size * 4);
    [4, 8, 16, 32].forEach((base, channel) => {
      const values = new Float32Array(size * size);
      for (let period = base, gain = 1; period <= 128 && period <= base * 16; period *= 2, gain *= 0.5) {
        const lattice = Float32Array.from({ length: period * period }, random);
        for (let i = 0; i < values.length; i++) {
          const x = (i % size) * period / size;
          const y = Math.floor(i / size) * period / size;
          const [x0, y0] = [Math.floor(x), Math.floor(y)];
          const [x1, y1] = [(x0 + 1) % period, (y0 + 1) % period];
          const u = (x - x0) ** 2 * (3 - 2 * (x - x0));
          const v = (y - y0) ** 2 * (3 - 2 * (y - y0));
          const top = lattice[y0 * period + x0] * (1 - u) + lattice[y0 * period + x1] * u;
          const bottom = lattice[y1 * period + x0] * (1 - u) + lattice[y1 * period + x1] * u;
          values[i] += gain * (top * (1 - v) + bottom * v);
        }
      }
      const low = values.reduce((a, b) => Math.min(a, b));
      const high = values.reduce((a, b) => Math.max(a, b));
      values.forEach((value, i) => { data[i * 4 + channel] = 255 * (value - low) / (high - low); });
    });
    const texture = new THREE.DataTexture(data, size, size);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return texture;
  }

  const COMMON = `
    uniform float uTime, uClip, uLanternPower;
    uniform vec3 uSunDir, uSun, uShade, uMist, uSky, uLantern;
    uniform sampler2D uNoise, uGround;
    vec4 noiseAt(vec2 p) { return texture2D(uNoise, p); }
    float groundAt(vec2 p) {
      return texture2D(uGround, (p - vec2(${BOUNDS.minX}., ${BOUNDS.minZ}.)) / vec2(${BOUNDS.maxX - BOUNDS.minX}., ${BOUNDS.maxZ - BOUNDS.minZ}.)).r;
    }
    // 1 in open air, falling softly to 0 where cloud meets a slope or a sheer wall.
    float clearing(vec3 w) {
      float open = 0.;
      for (int i = 0; i < 6; i++) {
        float a = float(i) * 1.0472;
        open += smoothstep(-2., 16., w.y - groundAt(w.xz + vec2(cos(a), sin(a)) * (i % 2 == 0 ? 7. : 15.)));
      }
      return smoothstep(.25, 1., open / 6.);
    }
    float borderFade(vec3 w) { return smoothstep(530., 690., max(abs(w.x), abs(w.z + 200.) - 350.)); }
    vec3 atmosphere(vec3 c, vec3 w) {
      float d = distance(w, cameraPosition);
      float n = noiseAt(w.xz * .0017 + uTime * .0006).r;
      float haze = 1. - exp(-d * .00085);
      float pooled = (1. - smoothstep(0., 75., w.y + (n - .5) * 80.)) * smoothstep(140., 700., d) * .72;
      return mix(uMist, c, (1. - haze * .85) * (1. - pooled) * (1. - borderFade(w)));
    }
    vec3 lit(vec3 c, vec3 n, vec3 w) {
      float sun = smoothstep(-.35, .85, dot(n, uSunDir));
      vec3 glow = vec3(1., .5, .16) * uLanternPower * exp(-distance(w, uLantern) * .07);
      return c * (mix(uShade, uSun, sun) * 1.12 + glow * .85);
    }
    // Aged silk: woven threads and faint staining over everything painted.
    vec3 silk(vec3 c) {
      float weave = sin(gl_FragCoord.x * 1.7) * .5 + sin(gl_FragCoord.y * 1.9) * .5;
      float stain = noiseAt(gl_FragCoord.xy * .0011).g - .5;
      return c * (1. + weave * .012 + stain * .07);
    }`;

  const WORLD_VERTEX = `
    attribute float glow;
    uniform float uTime;
    varying vec3 vWorld, vNormal2, vColor2;
    varying float vGlow;
    void main() {
      vec4 p = vec4(position, 1.);
      vec3 n = normal;
      #ifdef FLAP
        float span = max(0., abs(p.x) - .2);
        p.y += span * (.15 + .55 * sin(uTime * 4.2 + float(gl_InstanceID) * 1.7 - span * .5));
      #endif
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
        n = mat3(instanceMatrix) * n;
      #endif
      vWorld = p.xyz;
      vNormal2 = n;
      vColor2 = color;
      vGlow = glow;
      gl_Position = projectionMatrix * viewMatrix * p;
    }`;

  const PROP_FRAGMENT = `
    varying vec3 vWorld, vNormal2, vColor2;
    varying float vGlow;
    void main() {
      if (vWorld.y < uClip) discard;
      vec3 n = normalize(vNormal2);
      float wash = noiseAt(vWorld.xz * .11 + vWorld.y * .07).b;
      vec3 c = lit(vColor2 * (.86 + .28 * wash), n, vWorld);
      c = mix(c, mix(vColor2, vec3(1., .74, .36), .72), vGlow * uLanternPower);
      gl_FragColor = vec4(silk(atmosphere(c, vWorld)), 1.);
    }`;

  const TERRAIN_VERTEX = `
    attribute float relief;
    varying vec3 vWorld, vNormal2;
    varying float vRelief;
    void main() {
      vWorld = position;
      vNormal2 = normal;
      vRelief = relief;
      gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
    }`;

  const TERRAIN_FRAGMENT = `
    varying vec3 vWorld, vNormal2;
    varying float vRelief;
    void main() {
      if (vWorld.y < uClip) discard;
      vec3 n = normalize(vNormal2);
      vec3 toEye = cameraPosition - vWorld;
      float d = length(toEye);
      float steep = 1. - smoothstep(.35, .85, n.y);
      vec4 broad = noiseAt(vWorld.xz * .0045);
      vec4 fine = noiseAt(vWorld.xz * .021);
      float r = vRelief + (broad.g - .5) * .34 + (fine.g - .5) * .16;

      // 赭石 at the foot, 石绿 on the shoulders, 石青 on the summits
      vec3 ochre = mix(vec3(.66, .44, .25), vec3(.80, .62, .38), fine.r);
      vec3 malachite = mix(vec3(.17, .50, .40), vec3(.42, .69, .52), fine.r);
      vec3 azurite = mix(vec3(.07, .27, .53), vec3(.20, .50, .70), fine.g);
      vec3 c = mix(ochre, malachite, smoothstep(.09, .27, r));
      c = mix(c, azurite, smoothstep(.40, .68, r));
      c = mix(c, vec3(.79, .66, .43), steep * .5 * (1. - smoothstep(.25, .75, r)));
      c = mix(vec3(.72, .60, .40), c, smoothstep(.3, 3.5, vWorld.y));

      // 皴法: long ink strokes running down the steep faces, dots on gentle ground
      vec2 weight = abs(n.xz) / max(.001, abs(n.x) + abs(n.z));
      float down = vWorld.y * .0042;
      float stroke = noiseAt(vec2(vWorld.z * .026, down)).b * weight.x + noiseAt(vec2(vWorld.x * .026, down)).b * weight.y;
      float thread = noiseAt(vec2(vWorld.z * .07, down * 2.)).a * weight.x + noiseAt(vec2(vWorld.x * .07, down * 2.)).a * weight.y;
      float detail = 1. - smoothstep(350., 1100., d);
      float ink = smoothstep(.52, .30, stroke) * .6 + smoothstep(.48, .28, thread) * .4 * detail;
      c *= 1. - ink * steep * .62;
      c *= 1. - smoothstep(.62, .78, noiseAt(vWorld.xz * .055).b) * (1. - steep) * .16 * detail;
      c = lit(c, n, vWorld);

      // Contour ink where a form turns away, with a mineral bloom along lit crests
      float facing = abs(dot(n, toEye / d));
      c = mix(c, vec3(.10, .14, .17), (1. - smoothstep(.02, .30, facing)) * .6 * smoothstep(2., 20., vWorld.y));
      c += vec3(.08, .12, .10) * smoothstep(.6, 1., n.y) * smoothstep(.3, .8, r);
      gl_FragColor = vec4(silk(atmosphere(c, vWorld)), 1.);
    }`;

  // Pinned to the far plane; the far ranges are painted as fading ink-wash silhouettes.
  const SKY_FRAGMENT = `
    varying vec3 vDirection;
    void main() {
      vec3 v = normalize(vDirection);
      float around = atan(v.x, -v.z) / ${TAU};
      vec3 c = mix(uMist, uSky, smoothstep(.02, .62, v.y));
      float sunAngle = distance(v, uSunDir);
      float low = 1. - smoothstep(.2, .6, uSunDir.y);
      c = mix(c, mix(vec3(1., .97, .86), vec3(.93, .33, .18), low * uLanternPower), (1. - smoothstep(.052, .056, sunAngle)) * mix(.45, .92, low));
      c += uSun * exp(-sunAngle * 4.5) * .16;
      float wisps = textureLod(uNoise, vec2(around * 3. + uTime * .0004, v.y * 2.6), 0.).r;
      c = mix(c, uMist * 1.05, smoothstep(.55, .8, wisps) * .5 * smoothstep(.03, .2, v.y));
      for (int i = 0; i < 4; i++) {
        float k = float(i);
        float crest = textureLod(uNoise, vec2(around * (2. + k), .13 + k * .23), 0.).g;
        float top = (.17 - k * .032) * (.35 + crest * crest * 1.25);
        float body = 1. - smoothstep(top - .004, top + .001, v.y);
        vec3 wash = mix(uMist, mix(vec3(.30, .47, .56), uShade, .35), .22 + k * .10);
        c = mix(c, mix(uMist, wash, smoothstep(-.01, top, v.y)), body);
      }
      gl_FragColor = vec4(silk(c), 1.);
    }`;

  const WATER_FRAGMENT = `
    uniform sampler2D uMirror;
    varying vec3 vWorld;
    varying vec4 vClip;
    void main() {
      vec3 toEye = cameraPosition - vWorld;
      float d = length(toEye);
      vec2 lake = (vWorld.xz - vec2(${LAKE.x}., ${LAKE.z}.)) / vec2(${LAKE.radiusX}., ${LAKE.radiusZ}.);
      float calm = 1. - smoothstep(.9, 1.5, length(lake));
      vec2 ripple = vec2(noiseAt(vWorld.xz * .012 + uTime * vec2(.004, .011)).b, noiseAt(vWorld.zx * .015 - uTime * vec2(.008, .003)).b) - .5;
      vec2 uv = vClip.xy / vClip.w * .5 + .5;
      uv += ripple * vec2(.035, .075) * mix(1., .13, calm);
      vec3 mirror = texture2D(uMirror, vec2(1. - uv.x, uv.y)).rgb;
      float depth = clamp(-groundAt(vWorld.xz) / 7., 0., 1.);
      float fresnel = .32 + .68 * pow(1. - clamp(toEye.y / d, 0., 1.), 2.5);
      vec3 body = lit(mix(vec3(.62, .66, .50), vec3(.20, .43, .44), depth), vec3(0., 1., 0.), vWorld);
      vec3 c = mix(body, mirror, fresnel * mix(.78, .93, calm));
      // 网巾水: fine drawn ripple lines on the moving river
      float line = abs(sin(vWorld.z * .55 + (noiseAt(vWorld.xz * .01).g - .5) * 26. + uTime * .5));
      c *= 1. - (1. - smoothstep(0., .16, line)) * .2 * (1. - calm) * (1. - smoothstep(60., 380., d));
      c = mix(c, uMist, (1. - smoothstep(0., .14, depth)) * .28);
      float far = max(borderFade(vWorld), (1. - exp(-d * .00085)) * .35);
      gl_FragColor = vec4(silk(mix(c, uMist, far)), 1.);
    }`;

  // Stacked shells: each higher shell keeps only the noise peaks, which reads as billowing volume.
  const CLOUD_VERTEX = `
    varying vec3 vWorld;
    varying float vLayer;
    void main() {
      float id = float(gl_InstanceID);
      float layer = cameraPosition.y > 85. ? id : ${CLOUD_LAYERS - 1}. - id; // always back to front
      vLayer = layer / ${CLOUD_LAYERS - 1}.;
      vWorld = vec3(position.x * 1400., 66. + layer * 4.6, position.y * 900. - 205.);
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
    }`;

  const CLOUD_FRAGMENT = `
    varying vec3 vWorld;
    varying float vLayer;
    float billow(vec2 p) {
      return noiseAt(p * .0021 + uTime * vec2(.0009, .0003)).r * .62 + noiseAt(p * .0052 - uTime * vec2(.0007, -.0011)).g * .38;
    }
    void main() {
      if (vWorld.y < uClip) discard;
      float n = billow(vWorld.xz);
      float region = 1. - smoothstep(.72, 1., length((vWorld.xz - vec2(0., -205.)) / vec2(900., 430.)));
      float cut = mix(.18, .68, vLayer) + (1. - region) * .8;
      float a = smoothstep(cut, cut + .16, n) * mix(.85, .55, vLayer);
      a *= clearing(vWorld);
      a *= smoothstep(1., 16., abs(cameraPosition.y - vWorld.y) + distance(cameraPosition, vWorld) * .04);
      a *= 1. - smoothstep(560., 690., abs(vWorld.x));
      if (a < .004) discard;
      float relief = clamp((n - billow(vWorld.xz + uSunDir.xz * 26.)) * 3.2 + .5, 0., 1.);
      vec3 c = mix(mix(uShade, uMist, .62), mix(uMist, vec3(1., .985, .94), .6), clamp(relief * .55 + vLayer * .6, 0., 1.));
      gl_FragColor = vec4(silk(mix(c, uMist, 1. - exp(-distance(cameraPosition, vWorld) * .0008))), a);
    }`;

  const RIBBON_VERTEX = `
    attribute float phase;
    varying vec3 vWorld;
    varying vec2 vUv2;
    varying float vPhase;
    void main() {
      vec3 center = instanceMatrix[3].xyz;
      vec3 side = normalize(vec3(cameraPosition.z - center.z, 0., center.x - cameraPosition.x) + vec3(1e-4, 0., 0.));
      vUv2 = position.xy;
      vPhase = phase;
      vWorld = center + side * position.x * instanceMatrix[0].x + vec3(0., position.y * instanceMatrix[1].y, 0.);
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
    }`;

  const RIBBON_FRAGMENT = `
    varying vec3 vWorld;
    varying vec2 vUv2;
    varying float vPhase;
    void main() {
      if (vWorld.y < uClip) discard;
      float n = noiseAt(vec2(vUv2.x * .55 + vPhase, vUv2.y * .16 + vPhase * 3. + uTime * .0012)).g;
      float spine = abs(vUv2.y + (noiseAt(vec2(vUv2.x * .3 + vPhase, vPhase)).r - .5) * .5);
      float a = smoothstep(.5, .05, spine) * smoothstep(.5, .22, abs(vUv2.x)) * smoothstep(.25, .62, n) * .8;
      a *= clearing(vWorld) * smoothstep(25., 130., distance(cameraPosition, vWorld));
      a *= 1. - borderFade(vWorld);
      if (a < .004) discard;
      vec3 c = mix(mix(uShade, uMist, .72), mix(uMist, vec3(1., .985, .94), .5), smoothstep(-.3, .3, vUv2.y + n - .5));
      gl_FragColor = vec4(silk(c), a);
    }`;

  const FALL_VERTEX = `
    varying vec3 vWorld;
    varying vec2 vUv2;
    void main() {
      vWorld = position;
      vUv2 = uv;
      gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
    }`;

  const FALL_FRAGMENT = `
    varying vec3 vWorld;
    varying vec2 vUv2;
    void main() {
      if (vWorld.y < uClip) discard;
      float strand = noiseAt(vec2(vUv2.x * .16, vUv2.y * .004 - uTime * .11)).b * .6 + noiseAt(vec2(vUv2.x * .4, vUv2.y * .011 - uTime * .19)).a * .4;
      float torn = noiseAt(vec2(.37, vUv2.y * .013 - uTime * .03)).b * .5;
      float edge = smoothstep(1. - torn, .35, abs(vUv2.x));
      vec3 c = mix(mix(uShade, vec3(.75, .88, .90), .6), vec3(1., .99, .95), smoothstep(.35, .6, strand)) * mix(vec3(1.), uSun, .5);
      gl_FragColor = vec4(silk(atmosphere(c, vWorld)), edge * smoothstep(.2, .5, strand + .15));
    }`;

  // Merges [geometry, hex, glow] parts into one vertex-coloured geometry.
  function merge(parts) {
    const arrays = { position: [], normal: [], color: [], glow: [] };
    for (const [geometry, hex, glow = 0] of parts) {
      const part = geometry.index ? geometry.toNonIndexed() : geometry;
      const { r, g, b } = rgb(hex);
      for (const key of ['position', 'normal']) for (const value of part.attributes[key].array) arrays[key].push(value);
      for (let i = 0; i < part.attributes.position.count; i++) {
        arrays.color.push(r, g, b);
        arrays.glow.push(glow);
      }
    }
    const merged = new THREE.BufferGeometry();
    for (const [key, array] of Object.entries(arrays)) {
      merged.setAttribute(key, new THREE.Float32BufferAttribute(array, key === 'glow' ? 1 : 3));
    }
    return merged;
  }

  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const post = (radius, h, x, y, z) => new THREE.CylinderGeometry(radius, radius, h, 6).translate(x, y, z);
  const lathe = (points, segments) =>
    new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segments).toNonIndexed();
  const flat = geometry => { geometry.computeVertexNormals(); return geometry; };
  const triangles = (...points) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    return flat(geometry);
  };

  function pineGeometry() {
    const tier = (radius, x, y, z) => new THREE.IcosahedronGeometry(radius, 0).scale(1, 0.3, 1).translate(x, y, z);
    return merge([
      [new THREE.CylinderGeometry(0.16, 0.42, 8, 5).translate(0, 4, 0), 0x5b4030],
      [tier(2.7, 0.9, 4.3, 0.2), 0x1e5145], [tier(2.3, -0.8, 5.9, -0.3), 0x28644f],
      [tier(1.7, 0.4, 7.3, 0.2), 0x2f7459], [tier(1, 0, 8.4, 0), 0x3b8464]
    ]);
  }

  function pavilionGeometry() {
    const parts = [
      [new THREE.CylinderGeometry(5.4, 6, 2.4, 6), 0xb9ab8c],
      [flat(lathe([[6.6, 6], [4.4, 6.9], [2.6, 8.2], [1.5, 9.3]], 6)), 0x2c6b74],
      [flat(lathe([[1.5, 9.1], [1.5, 10.4]], 6)), 0x9c3b2a],
      [flat(lathe([[3.6, 10.2], [2.2, 11], [1, 12.4], [0, 14.2]], 6)), 0x2c6b74],
      [new THREE.SphereGeometry(0.45, 6, 5).translate(0, 14.4, 0), 0xc9973f]
    ];
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU;
      parts.push([post(0.24, 5.4, 4.3 * Math.sin(a), 3.8, 4.3 * Math.cos(a)), 0x9c3b2a]);
      if (i) parts.push([box(4, 0.25, 0.2, 0, 2.3, 3.8).rotateY(a + TAU / 12), 0x7c3426]);
    }
    return merge(parts);
  }

  function houseGeometry() {
    const roof = side => triangles([-6, 8, 0], [-6.4, 4.1, side * 4.6], [6.4, 4.1, side * 4.6],
      [-6, 8, 0], [6.4, 4.1, side * 4.6], [6, 8, 0]);
    const gable = side => triangles([side * 5, 4.6, 3.4], [side * 5, 4.6, -3.4], [side * 5, 7.6, 0]);
    // The hanging lantern is at (6.6, 4.6, 5.2); createScene places the light there.
    return merge([
      [box(11.4, 1.4, 8, 0, 0.3, 0), 0x9d8a6a], [box(10, 4, 6.8, 0, 2.8, 0), 0xe0d0a8],
      [roof(1), 0x6c5a45], [roof(-1), 0x6c5a45], [gable(1), 0xd6c398], [gable(-1), 0xd6c398],
      [box(2, 3.1, 0.2, 0, 2.5, 3.45), 0x6a3a28, 0.45],
      [box(2, 1.5, 0.2, -3.2, 3, 3.45), 0xb88f55, 1], [box(2, 1.5, 0.2, 3.2, 3, 3.45), 0xb88f55, 1],
      [post(0.14, 6.2, 7.2, 3, 5.2), 0x4e3527], [box(1.4, 0.16, 0.16, 6.7, 5.9, 5.2), 0x4e3527],
      [new THREE.SphereGeometry(0.62, 8, 6).scale(1, 1.25, 1).translate(6.6, 4.6, 5.2), 0xc4482c, 1]
    ]);
  }

  function bridgeGeometry() {
    const half = 66;
    const deck = x => 5 + 9 * (1 - (x / half) ** 2);
    const span = new THREE.Shape().moveTo(-half, -7).lineTo(half, -7);
    for (let i = 0; i <= 32; i++) span.lineTo(half - i * half / 16, deck(half - i * half / 16));
    for (const [x, radius] of [[0, 9], [-21, 7.8], [21, 7.8], [-39, 5.8], [39, 5.8]]) {
      span.holes.push(new THREE.Path().moveTo(x - radius, -6).lineTo(x - radius, 1)
        .absarc(x, 1, radius, Math.PI, 0, true).lineTo(x + radius, -6));
    }
    const stone = new THREE.ExtrudeGeometry(span, { depth: 8, bevelEnabled: false, curveSegments: 10 });
    const parts = [[stone.translate(0, 0, -4), 0xc4b596]];
    for (let x = -64; x <= 64; x += 4) {
      for (const z of [-3.7, 3.7]) {
        parts.push([box(0.55, 2.2, 0.55, x, deck(x) + 0.9, z), 0xd8cbad]);
        if (x < 64) {
          const rail = box(Math.hypot(4, deck(x + 4) - deck(x)), 0.4, 0.3, 0, 0, 0)
            .rotateZ(Math.atan2(deck(x + 4) - deck(x), 4));
          parts.push([rail.translate(x + 2, (deck(x) + deck(x + 4)) / 2 + 1.4, z), 0xcbbd9d]);
        }
      }
    }
    return merge(parts);
  }

  function boatGeometry() {
    const hull = new THREE.BoxGeometry(2.6, 1.1, 11, 2, 1, 8);
    const { position } = hull.attributes;
    for (let i = 0; i < position.count; i++) {
      const s = Math.abs(position.getZ(i)) / 5.5;
      const bottom = position.getY(i) < 0 ? 0.7 : 1;
      position.setXYZ(i, position.getX(i) * bottom * (1 - 0.75 * s ** 3), position.getY(i) + 0.45 + 1.1 * s ** 3, position.getZ(i));
    }
    const canopy = new THREE.CylinderGeometry(1.25, 1.25, 4, 8, 1, true, -Math.PI / 2, Math.PI);
    return merge([
      [flat(hull), 0x5c4433], [canopy.rotateX(-Math.PI / 2).translate(0, 0.9, 0.6), 0xa98a58],
      [new THREE.CylinderGeometry(0.24, 0.42, 1.7, 6).translate(0, 1.9, -3.4), 0x34545c],
      [new THREE.ConeGeometry(0.62, 0.45, 8).translate(0, 3, -3.4), 0xc8a970], [post(0.05, 6, 0.8, 2.6, -3.8), 0x6b5138]
    ]);
  }

  // Faces -z with wings along x, flapped in the vertex shader.
  function craneGeometry() {
    const wing = side => triangles(
      [side * 0.15, 0.1, -0.6], [side * 1.7, 0.1, -0.75], [side * 1.6, 0.1, 0.45],
      [side * 0.15, 0.1, -0.6], [side * 1.6, 0.1, 0.45], [side * 0.15, 0.1, 0.6]);
    const tip = side => triangles([side * 1.7, 0.1, -0.75], [side * 3.1, 0.1, 0.1], [side * 1.6, 0.1, 0.45]);
    const limb = (radius, length, y, z) => new THREE.CylinderGeometry(radius, radius, length, 5).rotateX(Math.PI / 2).translate(0, y, z);
    return merge([
      [new THREE.SphereGeometry(0.34, 7, 5).scale(0.8, 0.8, 2.6), 0xfffaf0],
      [limb(0.08, 1.4, 0.08, -1.4), 0x2b2c30], [new THREE.SphereGeometry(0.15, 6, 4).translate(0, 0.12, -2.1), 0xc43d2a],
      [limb(0.03, 0.6, 0.1, -2.5), 0x6f6a4c], [limb(0.05, 1.7, 0, 1.6), 0x2b2c30],
      [wing(1), 0xfffdf6], [wing(-1), 0xfffdf6], [tip(1), 0x2b2c30], [tip(-1), 0x2b2c30]
    ]);
  }

  // One grid for the land plus a polar patch per hero peak, so sheer walls stay crisp.
  function terrainGeometry({ groundHeight, heroPeaks }) {
    const cell = 7;
    const columns = (BOUNDS.maxX - BOUNDS.minX) / cell + 1;
    const rows = (BOUNDS.maxZ - BOUNDS.minZ) / cell + 1;
    const position = [];
    const normal = [];
    const relief = [];
    const index = [];
    const heights = new Uint16Array(columns * rows);
    const n = new THREE.Vector3();
    const vertex = (x, z, hero) => {
      const y = groundHeight(x, z);
      const step = 1.3;
      n.set(y - groundHeight(x + step, z), step, y - groundHeight(x, z + step)).normalize();
      position.push(x, y, z);
      normal.push(n.x, n.y, n.z);
      const owner = hero ?? heroPeaks.reduce((a, b) =>
        Math.hypot(x - a.x, z - a.z) / a.radius < Math.hypot(x - b.x, z - b.z) / b.radius ? a : b);
      const away = THREE.MathUtils.smoothstep(Math.hypot(x - owner.x, z - owner.z) / owner.radius, 0.9, 1.7);
      relief.push(THREE.MathUtils.lerp(y / owner.height, y / 125, away));
      return y;
    };

    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const y = vertex(BOUNDS.minX + column * cell, BOUNDS.minZ + row * cell);
        heights[row * columns + column] = THREE.DataUtils.toHalfFloat(y);
      }
    }
    const covered = (row, column) => heroPeaks.some(hero => Math.hypot(BOUNDS.minX + (column + 0.5) * cell - hero.x,
      BOUNDS.minZ + (row + 0.5) * cell - hero.z) < hero.radius * 1.7 - cell);
    for (let row = 0; row < rows - 1; row++) {
      for (let column = 0; column < columns - 1; column++) {
        if (covered(row, column)) continue;
        const a = row * columns + column;
        index.push(a, a + columns, a + 1, a + 1, a + columns, a + columns + 1);
      }
    }

    const [rings, spokes] = [56, 96];
    for (const hero of heroPeaks) {
      const start = position.length / 3;
      for (let ring = 0; ring <= rings; ring++) {
        const distance = hero.radius * 1.7 * ring / rings;
        for (let spoke = 0; spoke <= spokes; spoke++) {
          const angle = (spoke % spokes) / spokes * TAU;
          vertex(hero.x + distance * Math.cos(angle), hero.z + distance * Math.sin(angle), hero);
          if (ring === rings || spoke === spokes) continue;
          const a = start + ring * (spokes + 1) + spoke;
          index.push(a, a + 1, a + spokes + 1, a + 1, a + spokes + 2, a + spokes + 1);
        }
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    geometry.setAttribute('relief', new THREE.Float32BufferAttribute(relief, 1));
    geometry.setIndex(index);
    const ground = new THREE.DataTexture(heights, columns, rows, THREE.RedFormat, THREE.HalfFloatType);
    ground.magFilter = ground.minFilter = THREE.LinearFilter;
    ground.needsUpdate = true;
    return { geometry, ground };
  }

  function waterfallGeometry(falls, { groundHeight, heroPeaks }) {
    const position = [];
    const uv = [];
    const index = [];
    const steps = 110;
    for (const { id, angle, lip, to, width } of falls) {
      const hero = heroPeaks.find(item => item.id === id);
      const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
      const start = position.length / 3;
      let from = to;
      while (from > 0 && groundHeight(hero.x + dx * hero.radius * from, hero.z + dz * hero.radius * from) < lip * hero.height) {
        from -= 0.01;
      }
      let run = 0;
      let last = null;
      for (let i = 0; i <= steps; i++) {
        const distance = hero.radius * (from + (to - from) * i / steps);
        const y = groundHeight(hero.x + dx * distance, hero.z + dz * distance);
        if (last !== null) run += Math.hypot(y - last, hero.radius * (to - from) / steps);
        last = y;
        const reach = width * (0.35 + 0.45 * i / steps);
        for (const side of [-1, 0, 1]) {
          const x = hero.x + dx * (distance + 0.9) - dz * side * reach;
          const z = hero.z + dz * (distance + 0.9) + dx * side * reach;
          position.push(x, Math.max(y, groundHeight(x, z)) + 0.5, z);
          uv.push(side, run);
        }
        if (i === steps) continue;
        const a = start + i * 3;
        for (const b of [a, a + 1]) index.push(b, b + 3, b + 1, b + 1, b + 3, b + 4);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    return geometry;
  }

  // Renders the world mirrored in y = 0 just before the water is drawn, for whichever camera is in use.
  function attachMirror(water, target, clip) {
    const camera = new THREE.PerspectiveCamera();
    camera.matrixAutoUpdate = camera.matrixWorldAutoUpdate = false;
    const flipY = new THREE.Matrix4().makeScale(1, -1, 1);
    const flipX = new THREE.Matrix4().makeScale(-1, 1, 1); // keeps triangle winding; undone when sampling
    water.onBeforeRender = (renderer, scene, viewer) => {
      const previous = renderer.getRenderTarget();
      camera.matrixWorld.multiplyMatrices(flipY, viewer.matrixWorld);
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      camera.projectionMatrix.multiplyMatrices(flipX, viewer.projectionMatrix);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      water.visible = false;
      clip.value = 0.02;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(previous);
      clip.value = -1e4;
      water.visible = true;
    };
  }

  // Returns { scene, update(t), props, dispose }. update(t) derives every moving thing from absolute seconds.
  function createScene({ terrain = defaultTerrain, seed = 'qianli-props', mirrorSize = [960, 540] } = {}) {
    const scene = new THREE.Scene();
    const props = placeProps(terrain, seed);
    const { geometry: land, ground } = terrainGeometry(terrain);
    const uniforms = {
      uTime: { value: 0 }, uClip: { value: -1e4 }, uLanternPower: { value: 0 }, uLantern: { value: new THREE.Vector3() },
      uSunDir: { value: new THREE.Vector3() }, uSun: { value: new THREE.Color() }, uShade: { value: new THREE.Color() },
      uMist: { value: new THREE.Color() }, uSky: { value: new THREE.Color() },
      uNoise: { value: noiseTexture(createRng(`${seed}/pigment`)) }, uGround: { value: ground }
    };
    const paint = (vertexShader, fragment, options = {}, extra = {}) => new THREE.ShaderMaterial({
      uniforms: { ...uniforms, ...extra }, vertexShader, fragmentShader: COMMON + fragment, side: THREE.DoubleSide, ...options
    });
    const veil = { transparent: true, depthWrite: false };
    const add = (name, object, renderOrder = 0) => {
      object.name = name;
      object.renderOrder = renderOrder;
      scene.add(object);
      return object;
    };

    const sky = add('sky', new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), paint(`
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = (projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.)).xyww;
      }`, SKY_FRAGMENT, { depthWrite: false })), -1);
    sky.frustumCulled = false;
    add('terrain', new THREE.Mesh(land, paint(TERRAIN_VERTEX, TERRAIN_FRAGMENT)));

    const mirror = new THREE.WebGLRenderTarget(...mirrorSize, { samples: 4 });
    const plane = new THREE.PlaneGeometry(BOUNDS.maxX - BOUNDS.minX, BOUNDS.maxZ - BOUNDS.minZ)
      .rotateX(-Math.PI / 2).translate(0, 0, (BOUNDS.maxZ + BOUNDS.minZ) / 2);
    const water = add('water', new THREE.Mesh(plane, paint(`
      varying vec3 vWorld;
      varying vec4 vClip;
      void main() {
        vWorld = position;
        gl_Position = vClip = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`, WATER_FRAGMENT, {}, { uMirror: { value: mirror.texture } })));
    attachMirror(water, mirror, uniforms.uClip);

    const matrix = new THREE.Matrix4();
    const place = (mesh, i, { x, y, z, scale = 1, rotation = 0, width = scale, height = scale }) =>
      mesh.setMatrixAt(i, matrix.makeRotationY(rotation).scale(new THREE.Vector3(width, height, scale)).setPosition(x, y, z));
    const instances = (name, geometry, material, records, order) => {
      const mesh = add(name, new THREE.InstancedMesh(geometry, material, records.length), order);
      mesh.frustumCulled = false;
      return mesh;
    };
    const solid = paint(WORLD_VERTEX, PROP_FRAGMENT, { vertexColors: true });
    for (const [name, geometry] of [['pines', pineGeometry()], ['pavilions', pavilionGeometry()],
      ['houses', houseGeometry()], ['bridges', bridgeGeometry()]]) {
      const mesh = instances(name, geometry, solid, props[name]);
      props[name].forEach((record, i) => place(mesh, i, record));
    }
    const boats = instances('boats', boatGeometry(), solid, props.boats);
    const cranes = instances('cranes', craneGeometry(),
      paint(WORLD_VERTEX, PROP_FRAGMENT, { vertexColors: true, defines: { FLAP: '' } }), props.cranes);
    const moving = [[boats, props.boats, boatPose], [cranes, props.cranes, cranePose]];

    add('waterfalls', new THREE.Mesh(waterfallGeometry(props.waterfalls, terrain), paint(FALL_VERTEX, FALL_FRAGMENT, veil)), 1);
    instances('cloudSea', new THREE.PlaneGeometry(1, 1), paint(CLOUD_VERTEX, CLOUD_FRAGMENT, veil), { length: CLOUD_LAYERS }, 2);
    const strip = new THREE.PlaneGeometry(1, 1);
    strip.setAttribute('phase', new THREE.InstancedBufferAttribute(Float32Array.from(props.ribbons, item => item.phase), 1));
    const ribbons = instances('cloudRibbons', strip, paint(RIBBON_VERTEX, RIBBON_FRAGMENT, veil), props.ribbons, 3);
    moving.push([ribbons, props.ribbons, ribbonPose]);

    const home = props.houses[0];
    uniforms.uLantern.value.set(6.6, 4.6, 5.2).multiplyScalar(home.scale)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), home.rotation).add(new THREE.Vector3(home.x, home.y, home.z));
    const halo = add('lanternHalo', new THREE.Mesh(new THREE.PlaneGeometry(1, 1), paint(`
      uniform vec3 uLantern;
      varying vec2 vUv2;
      void main() {
        vUv2 = position.xy * 2.;
        gl_Position = projectionMatrix * (viewMatrix * vec4(uLantern, 1.) + vec4(position.xy * 22., 0., 0.));
      }`, `
      varying vec2 vUv2;
      void main() {
        float a = pow(max(0., 1. - length(vUv2)), 2.6) * uLanternPower * (.92 + .08 * sin(uTime * 2.3) * sin(uTime * 3.7));
        gl_FragColor = vec4(vec3(1., .56, .22) * a * .6, 1.);
      }`, { ...veil, blending: THREE.AdditiveBlending })), 4);
    halo.frustumCulled = false;

    function update(t) {
      const time = clampTime(t);
      const { sky: skyColor, mist, sun, shade, sunDir, lantern } = lightAt(time);
      uniforms.uTime.value = time;
      uniforms.uSky.value.copy(skyColor);
      uniforms.uMist.value.copy(mist);
      uniforms.uSun.value.copy(sun);
      uniforms.uShade.value.copy(shade);
      uniforms.uSunDir.value.copy(sunDir);
      uniforms.uLanternPower.value = lantern;
      for (const [mesh, records, pose] of moving) {
        records.forEach((record, i) => place(mesh, i, pose(record, time)));
        mesh.instanceMatrix.needsUpdate = true;
      }
    }

    function dispose() {
      scene.traverse(object => {
        object.geometry?.dispose();
        object.material?.dispose();
        if (object.isInstancedMesh) object.dispose();
      });
      uniforms.uNoise.value.dispose();
      ground.dispose();
      mirror.dispose();
    }

    update(0);
    return Object.freeze({ scene, update, props, uniforms, dispose });
  }

  return Object.freeze({ createScene, placeProps, lightAt, boatPose, cranePose, ribbonPose });
});

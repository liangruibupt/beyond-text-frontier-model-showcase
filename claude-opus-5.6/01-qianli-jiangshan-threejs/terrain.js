(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./contracts/rng.js'), require('./timeline.js'));
  } else {
    root.QJ.terrain = factory(root.QJ.rng, root.QJ.timeline);
  }
})(globalThis, function ({ createRng }, { QUALITY }) {
  // World units, y up. The film travels towards -z, laid out as in the first edition: river and
  // bridge, overlapping ridges, cliffs and the spire in the cloud sea, then the dusk lake.
  // Mesh sizes: high is 512 x 768 cells (394,497 vertices), low is 192 x 288 (55,777).
  const waterLevel = 0;
  const BED_DEPTH = 9; // of the river and lake, below the water
  const bounds = Object.freeze({
    minX: -700, maxX: 700, minY: waterLevel - BED_DEPTH, maxY: 335, minZ: -1250, maxZ: 850
  });
  const lake = Object.freeze({ x: 0, z: -900, radiusX: 130, radiusZ: 85 });
  const BED_THICKNESS = 12; // of one rock stratum
  const CLIFF_BAND = 46; // height between the larger rock steps

  const peak = (id, shape, x, z, height, radius) => ({ id, shape, x, z, height, radius });
  const HERO_PEAKS = [
    // 峰峦叠错: horns in staggered rows
    peak('ridge-west-front', 'horn', -165, 290, 118, 62),
    peak('ridge-west-middle', 'horn', -115, 215, 156, 64),
    peak('ridge-west-back', 'horn', -205, 165, 188, 76),
    peak('ridge-east-front', 'horn', 185, 255, 132, 62),
    peak('ridge-east-middle', 'horn', 150, 170, 172, 68),
    peak('ridge-east-back', 'horn', 240, 115, 205, 80),
    // 拔地而起: walls rising straight from the river
    peak('cliff-west', 'cliff', -108, -70, 218, 62),
    peak('cliff-east', 'cliff', 72, -105, 246, 66),
    peak('cliff-far', 'cliff', -165, -190, 196, 58),
    // 孤峰插云: the camera circles the first; the others pierce the clouds in the distance
    peak('spire', 'spire', 95, -390, 330, 46),
    peak('spire-north-west', 'spire', -330, -430, 292, 48),
    peak('spire-west', 'spire', -390, -225, 276, 44),
    peak('spire-east', 'spire', 370, -270, 286, 46),
    peak('spire-north-east', 'spire', 345, -600, 298, 50),
    // Rounded hills behind the lake
    peak('dusk-west', 'dome', -120, -1095, 150, 105),
    peak('dusk-east', 'dome', 95, -1125, 118, 95)
  ];

  const clamp01 = value => Math.min(1, Math.max(0, value));
  const smoothstep = (from, to, value) => {
    const s = clamp01((value - from) / (to - from));
    return s * s * (3 - 2 * s);
  };

  // Share of a peak's height at u radii from its axis. Each falls from 1 at u = 0 to 0 by u = REACH.
  const REACH = 1.8;
  const MIN_WARP = 0.6; // least factor by which relief may scale the distance from a peak
  const PROFILES = {
    horn: u => 0.72 * Math.max(0, 1 - u / 1.15) ** 1.25 + 0.28 * (1 - smoothstep(0.3, REACH, u)),
    // A sloping top, the main wall, a ledge, a lower wall, then scree.
    cliff: u => 0.14 * (1 - Math.min(1, u / 0.7)) + 0.5 * (1 - smoothstep(0.6, 0.78, u))
      + 0.22 * (1 - smoothstep(0.84, 0.98, u)) + 0.14 * (1 - smoothstep(0.6, REACH, u)),
    spire: u => 0.3 * Math.max(0, 1 - u / 0.4) + 0.48 * (1 - smoothstep(0.3, 0.72, u))
      + 0.22 * (1 - smoothstep(0.55, REACH, u)),
    tower: u => 0.26 * (1 - Math.min(1, u / 0.7) ** 2) + 0.58 * (1 - smoothstep(0.5, 0.9, u))
      + 0.16 * (1 - smoothstep(0.7, REACH, u)),
    dome: u => 1 - smoothstep(0, 1.7, u)
  };

  function riverCenterAt(z) {
    const wander = smoothstep(-880, -640, z);
    return wander * (52 * Math.sin(z / 150) + 20 * Math.sin(z / 67 + 1.3));
  }

  // Before the shoreline's own irregularity of up to 8 units; see shoreDistanceAt.
  const riverHalfWidthAt = z => 22 + 26 * smoothstep(250, 600, z);

  const random = createRng('qianli-terrain-v2');
  const gradients = new Float64Array(512);
  for (let i = 0; i < 256; i++) {
    const angle = random() * Math.PI * 2;
    gradients[2 * i] = 1.5 * Math.cos(angle);
    gradients[2 * i + 1] = 1.5 * Math.sin(angle);
  }
  const order = Uint8Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }

  function corner(ix, iz, fx, fz) {
    const g = 2 * order[(order[ix & 255] + iz) & 255];
    return gradients[g] * fx + gradients[g + 1] * fz;
  }

  // Gradient noise in about [-1, 1].
  function noise(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const a = corner(ix, iz, fx, fz);
    const b = corner(ix + 1, iz, fx - 1, fz);
    const c = corner(ix, iz + 1, fx, fz - 1);
    const d = corner(ix + 1, iz + 1, fx - 1, fz - 1);
    const near = a + u * (b - a);
    return near + v * (c + u * (d - c) - near);
  }

  function fractal(x, z, octaves) {
    let sum = 0;
    for (let i = 0, gain = 1; i < octaves; i++, gain *= 0.5) {
      sum += gain * noise(x, z);
      [x, z] = [1.6 * x + 1.2 * z + 17.1, 1.6 * z - 1.2 * x - 9.7];
    }
    return sum;
  }

  // Sharp crests with detail gathered on them. Every octave after the first is centred on zero, so
  // fewer octaves give a smoother version of the same mountains, not lower ones.
  function ridged(x, z, octaves) {
    let sum = 0;
    let weight = 1;
    for (let i = 0, gain = 0.8; i < octaves; i++, gain *= 0.48) {
      const crest = (1 - Math.min(1, 1.5 * Math.abs(noise(x, z)))) ** 2;
      sum += gain * weight * (i === 0 ? crest : crest - 0.38);
      weight = clamp01(1.5 * crest + 0.15);
      [x, z] = [1.6 * x + 1.2 * z + 17.1, 1.6 * z - 1.2 * x - 9.7];
    }
    return Math.max(0, sum);
  }

  // Negative over water, positive on land, 0 on the shoreline; roughly in world units.
  function shoreDistanceAt(x, z) {
    const river = Math.abs(x - riverCenterAt(z)) - riverHalfWidthAt(z) + Math.max(0, lake.z - z);
    const basin = (Math.hypot((x - lake.x) / lake.radiusX, (z - lake.z) / lake.radiusZ) - 1) * lake.radiusZ;
    return Math.min(river, basin) + 6 * noise(x / 46, z / 46) + 1.5 * noise(x / 13, z / 13);
  }

  // Level ground for buildings, and where bridges cross.
  const landmark = (x, z, y, radius) => Object.freeze({ x, y, z, radius });
  const landmarks = Object.freeze({
    bridge: landmark(riverCenterAt(560), 560, waterLevel, 0),
    valleyBridge: landmark(riverCenterAt(-740), -740, waterLevel, 0),
    pavilion: landmark(riverCenterAt(440) + 66, 440, 7, 13),
    cottage: landmark(72, -1004, 4, 17)
  });
  const PADS = [landmarks.pavilion, landmarks.cottage];

  // 峰林: karst towers scattered over the flanks, clear of the river, the hero peaks and each other.
  function scatterTowers() {
    const pick = (from, to) => from + (to - from) * random();
    const towers = [];
    for (let i = 0; i < 1500 && towers.length < 56; i++) {
      const z = pick(-1020, 560);
      const x = pick(bounds.minX + 40, bounds.maxX - 40);
      const radius = pick(30, 54);
      const isolated = [...HERO_PEAKS, ...towers].every(other =>
        Math.hypot(x - other.x, z - other.z) > (other.shape === 'spire' ? 150 : 0.9 * (radius + other.radius)));
      if (!isolated || Math.abs(x - riverCenterAt(z)) < 200) continue;
      towers.push(peak(`tower-${towers.length + 1}`, 'tower', x, z, pick(105, 215), radius));
    }
    return towers;
  }
  const PEAKS = [...HERO_PEAKS, ...scatterTowers()];
  const SPIRE = HERO_PEAKS.find(({ id }) => id === 'spire');

  // Lower columns leaning on a peak, so that it breaks up into buttresses and shoulders.
  const FLANKS = {
    horn: { count: 2, shape: 'horn', reach: [0.6, 0.95], share: [0.5, 0.75], size: [0.45, 0.6] },
    cliff: { count: 5, shape: 'tower', reach: [0.6, 0.95], share: [0.4, 0.88], size: [0.3, 0.46] },
    spire: { count: 6, shape: 'tower', reach: [0.42, 0.85], share: [0.36, 0.86], size: [0.24, 0.38] },
    tower: { count: 2, shape: 'tower', reach: [0.6, 1], share: [0.45, 0.85], size: [0.4, 0.6] },
    dome: { count: 0 }
  };
  function flanksOf({ id, shape, x, z, height, radius }) {
    const pick = createRng(`qianli-terrain-v2/${id}`);
    const flank = FLANKS[shape];
    const within = ([from, to]) => from + (to - from) * pick();
    return Array.from({ length: flank.count }, (_, i) => {
      const angle = (i + 0.7 * pick()) / flank.count * Math.PI * 2;
      const distance = radius * within(flank.reach);
      return peak(`${id}/${i + 1}`, flank.shape, x + distance * Math.cos(angle), z + distance * Math.sin(angle),
        height * within(flank.share), radius * within(flank.size));
    });
  }
  const ROCKS = PEAKS.flatMap(item => [item, ...flanksOf(item)]);

  function peakHeight({ shape, x: centerX, z: centerZ, height, radius }, x, z, crag) {
    const dx = x - centerX;
    const dz = z - centerZ;
    const reach = radius * REACH / MIN_WARP;
    const square = dx * dx + dz * dz;
    if (square > reach * reach) return 0;
    if (square === 0) return height;
    const distance = Math.sqrt(square);
    // Scaling the distance carves flutes and buttresses down the walls without moving the summit.
    const flute = noise(centerX + 2.2 * dx / distance, centerZ + 2.2 * dz / distance)
      + 0.35 * noise(centerZ + 5.7 * dx / distance, centerX + 5.7 * dz / distance);
    const roughness = shape === 'dome' ? 0.35 : 1;
    const warp = Math.max(MIN_WARP, 1 + roughness * (0.28 * flute + 0.3 * crag));
    return height * PROFILES[shape](distance * warp / radius);
  }

  // How far the strata dip at a place, in world units.
  const dipAt = (x, z) => 16 * noise(x / 260 + 3, z / 260);

  // Gathers each band's rise into its upper part, leaving a ledge below a steep wall.
  function terrace(height, dip, band) {
    const level = (height + dip) / band;
    const base = Math.floor(level);
    return (base + smoothstep(0.45, 1, level - base)) * band - dip;
  }

  function surfaceHeight(rawX, rawZ, octaves) {
    const x = Math.max(-1e5, Math.min(1e5, rawX));
    const z = Math.max(-1e5, Math.min(1e5, rawZ));
    const shore = shoreDistanceAt(x, z);
    if (shore <= 0) return waterLevel - BED_DEPTH * smoothstep(0, 18, -shore);

    // Crests run mostly across the journey, so they overlap in rows as the camera advances.
    const warpX = x + 42 * noise(x / 140 + 5, z / 140) + 9 * noise(x / 37, z / 37 + 4);
    const warpZ = z + 42 * noise(x / 140, z / 140 + 9) + 9 * noise(x / 37 + 8, z / 37);
    const solitude = smoothstep(80, 230, Math.hypot(x - SPIRE.x, z - SPIRE.z));
    const calm = 1 - 0.5 * smoothstep(-620, -780, z);
    const foothills = 3 + 15 * smoothstep(12, 120, shore) * (1 + noise(x / 62, z / 62));
    const ridges = 190 * smoothstep(35, 260, shore) * ridged(warpX / 290, warpZ / 190, octaves) ** 1.4;
    let height = foothills + ridges * solitude * calm;

    const crag = fractal(x / 30, z / 30, Math.max(1, octaves - 3));
    for (const rock of ROCKS) height = Math.max(height, peakHeight(rock, x, z, crag));

    const dip = dipAt(x, z);
    const hardness = smoothstep(10, 45, height) * smoothstep(-0.45, 0.5, noise(x / 120, z / 120 + 7));
    height += 0.5 * hardness * (terrace(height, dip, CLIFF_BAND) - height);
    height += 0.65 * hardness * (terrace(height, dip, BED_THICKNESS) - height);

    for (const pad of PADS) {
      const blend = smoothstep(pad.radius * 2, pad.radius, Math.hypot(x - pad.x, z - pad.z));
      height += (pad.y - height) * blend;
    }
    return waterLevel + height * smoothstep(0, 9, shore);
  }

  // Ground height in full detail, including the river and lake beds: below waterLevel exactly where
  // shoreDistanceAt is negative. The high mesh has these heights at its vertices. The low mesh is
  // smoother: typically within 2 units on gentle ground, but far off on sheer walls.
  const heightAt = (x, z) => surfaceHeight(x, z, QUALITY.high.octaves);

  // Peaks with the height the finished ground really has at their centres.
  const peaks = Object.freeze(PEAKS.map(item => Object.freeze({ ...item, height: heightAt(item.x, item.z) })));

  // quality is a key of QUALITY or one of its profiles.
  function profileOf(quality) {
    const profile = typeof quality === 'string' ? QUALITY[quality] : quality;
    if (!profile?.terrainResolution) throw new RangeError(`unknown terrain quality: ${quality}`);
    return profile;
  }

  // resolution counts grid cells; there is one more vertex than cells along each axis.
  function describe(quality) {
    const { terrainResolution: { x, z }, octaves } = profileOf(quality);
    return { resolution: { x, z }, vertices: (x + 1) * (z + 1), octaves };
  }

  // An indexed grid over bounds, in world space, facing up. Besides position and normal it has:
  //   aSlope   0 on level ground to 1 on a vertical wall (1 - normal.y)
  //   aHeight  0 at the water to 1 at bounds.maxY; negative on the beds
  //   aStrata  rock layers counted from the water up; fract() is the place within a layer
  //   aMask    pigment weights that add up to 1: bare rock, forest, open mineral green or blue.
  //            There is no snow.
  function buildTerrainGeometry(THREE, quality) {
    const { resolution, vertices, octaves } = describe(quality);
    const columns = resolution.x + 1;
    const rows = resolution.z + 1;
    const stepX = (bounds.maxX - bounds.minX) / resolution.x;
    const stepZ = (bounds.maxZ - bounds.minZ) / resolution.z;

    // One extra sample all round, so normals at the border are central differences too.
    const stride = columns + 2;
    const heights = new Float32Array(stride * (rows + 2));
    for (let row = 0; row < rows + 2; row++) {
      for (let column = 0; column < stride; column++) {
        heights[row * stride + column] = surfaceHeight(
          bounds.minX + (column - 1) * stepX, bounds.minZ + (row - 1) * stepZ, octaves);
      }
    }

    const position = new Float32Array(vertices * 3);
    const normal = new Float32Array(vertices * 3);
    const slope = new Float32Array(vertices);
    const height = new Float32Array(vertices);
    const strata = new Float32Array(vertices);
    const mask = new Float32Array(vertices * 3);
    for (let row = 0, i = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++, i++) {
        const x = bounds.minX + column * stepX;
        const z = bounds.minZ + row * stepZ;
        const at = (row + 1) * stride + column + 1;
        const y = heights[at];
        const gradientX = (heights[at + 1] - heights[at - 1]) / (2 * stepX);
        const gradientZ = (heights[at + stride] - heights[at - stride]) / (2 * stepZ);
        const up = 1 / Math.hypot(gradientX, 1, gradientZ);
        position.set([x, y, z], i * 3);
        normal.set([-gradientX * up, up, -gradientZ * up], i * 3);
        slope[i] = 1 - up;
        height[i] = (y - waterLevel) / (bounds.maxY - waterLevel);
        strata[i] = (y - waterLevel + dipAt(x, z)) / BED_THICKNESS;

        const rock = y < waterLevel ? 1 : smoothstep(0.2, 0.5, 1 - up);
        const grove = smoothstep(-0.35, 0.35, fractal(x / 48, z / 48, 3)) * (1 - smoothstep(110, 230, y));
        const forest = (1 - rock) * grove * smoothstep(1, 6, y);
        mask.set([rock, forest, 1 - rock - forest], i * 3);
      }
    }

    const index = new (vertices > 65535 ? Uint32Array : Uint16Array)(resolution.x * resolution.z * 6);
    for (let row = 0, i = 0; row < resolution.z; row++) {
      for (let column = 0; column < resolution.x; column++, i += 6) {
        const a = row * columns + column;
        const b = a + 1;
        const c = a + columns;
        const d = c + 1;
        // Splitting along the more level diagonal keeps crests from looking like saw teeth.
        const alongAd = Math.abs(height[a] - height[d]) < Math.abs(height[b] - height[c]);
        index.set(alongAd ? [a, c, d, a, d, b] : [a, c, b, b, c, d], i);
      }
    }

    const geometry = new THREE.BufferGeometry();
    const attributes = {
      position: [position, 3], normal: [normal, 3], aSlope: [slope, 1], aHeight: [height, 1],
      aStrata: [strata, 1], aMask: [mask, 3]
    };
    for (const [name, [array, size]] of Object.entries(attributes)) {
      geometry.setAttribute(name, new THREE.BufferAttribute(array, size));
    }
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    return geometry;
  }

  return Object.freeze({
    waterLevel, bounds, lake, landmarks, peaks, heightAt, riverCenterAt, riverHalfWidthAt, shoreDistanceAt,
    describe, buildTerrainGeometry
  });
});

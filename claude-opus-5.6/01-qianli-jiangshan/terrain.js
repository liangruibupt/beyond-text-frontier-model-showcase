(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./contracts/rng.js'));
  else (root.Qianli ??= {}).terrain = factory(root.Qianli.rng);
})(globalThis, function ({ createRng }) {
  // The journey runs towards -z: river and bridge, jagged ridges, cliffs and spire in the cloud
  // sea, then the dusk valley. All water lies at y = 0.
  const BOUNDS = Object.freeze({ minX: -700, maxX: 700, minZ: -1250, maxZ: 850 });
  const LAKE = Object.freeze({ x: 0, z: -900, radiusX: 130, radiusZ: 85 });

  const peak = (id, shape, x, z, height, radius) => Object.freeze({ id, shape, x, z, height, radius });
  const heroPeaks = Object.freeze([
    // 峰峦叠错: overlapping horns in staggered rows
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
    // 孤峰插云: nothing else rises near it
    peak('spire', 'spire', 95, -390, 330, 46),
    // Rounded hills behind the mirror lake
    peak('dusk-west', 'dome', -120, -1095, 150, 105),
    peak('dusk-east', 'dome', 95, -1125, 118, 95)
  ]);

  const clamp01 = value => Math.min(1, Math.max(0, value));
  const smoothstep = (from, to, value) => {
    const s = clamp01((value - from) / (to - from));
    return s * s * (3 - 2 * s);
  };

  // Each falls monotonically from 1 at u = 0, so an authored summit is always the peak's maximum.
  const PROFILES = {
    horn: u => 0.72 * Math.max(0, 1 - u / 1.15) ** 1.25 + 0.28 * (1 - smoothstep(0.3, 1.8, u)),
    cliff: u => 0.86 * (1 - 0.34 * Math.min(u, 1)) * (1 - smoothstep(0.62, 0.88, u))
      + 0.14 * (1 - smoothstep(0.6, 1.8, u)),
    spire: u => 0.3 * Math.max(0, 1 - u / 0.4) + 0.48 * (1 - smoothstep(0.3, 0.72, u))
      + 0.22 * (1 - smoothstep(0.55, 1.8, u)),
    dome: u => 1 - smoothstep(0, 1.7, u)
  };

  function riverCenter(z) {
    const wander = smoothstep(-880, -640, z);
    return wander * (52 * Math.sin(z / 150) + 20 * Math.sin(z / 67 + 1.3));
  }

  const riverHalfWidth = z => 22 + 26 * smoothstep(250, 600, z);

  // Signed distance-like value: negative over water, growing inland.
  function bankDistance(x, z) {
    const river = Math.abs(x - riverCenter(z)) - riverHalfWidth(z) + Math.max(0, LAKE.z - z);
    const lake = (Math.hypot((x - LAKE.x) / LAKE.radiusX, (z - LAKE.z) / LAKE.radiusZ) - 1) * LAKE.radiusZ;
    return Math.min(river, lake);
  }

  const pad = (x, z, y, radius) => Object.freeze({ x, y, z, radius });
  const landmarks = Object.freeze({
    bridge: pad(riverCenter(560), 560, 0, 0),
    valleyBridge: pad(riverCenter(-740), -740, 0, 0),
    pavilion: pad(riverCenter(440) + 62, 440, 7, 13),
    cottage: pad(72, -994, 4, 17),
    mirrorLake: pad(LAKE.x, LAKE.z, 0, 0)
  });
  const PADS = [landmarks.pavilion, landmarks.cottage];

  function createTerrain(seed = 'qianli-terrain') {
    const random = createRng(seed);
    const gradients = Array.from({ length: 256 }, () => {
      const angle = random() * Math.PI * 2;
      return [Math.cos(angle), Math.sin(angle)];
    });
    const order = Array.from({ length: 256 }, (_, index) => index);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }

    // Gradient noise in about [-1, 1].
    function noise(x, z) {
      const ix = Math.floor(x);
      const iz = Math.floor(z);
      const fx = x - ix;
      const fz = z - iz;
      const corner = (dx, dz) => {
        const g = gradients[order[(order[(ix + dx) & 255] + iz + dz) & 255]];
        return g[0] * (fx - dx) + g[1] * (fz - dz);
      };
      const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
      const v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
      const near = corner(0, 0) + u * (corner(1, 0) - corner(0, 0));
      const far = corner(0, 1) + u * (corner(1, 1) - corner(0, 1));
      return 1.5 * (near + v * (far - near));
    }

    function ridged(x, z) {
      let sum = 0;
      let amplitude = 0.56;
      for (let octave = 0; octave < 4; octave++) {
        sum += amplitude * (1 - Math.min(1, Math.abs(noise(x, z)) * 1.5)) ** 2;
        amplitude *= 0.46;
        [x, z] = [x * 2.03 + 17.1, z * 2.03 - 9.7];
      }
      return sum;
    }

    function peakHeight(hero, x, z) {
      const dx = x - hero.x;
      const dz = z - hero.z;
      const distance = Math.hypot(dx, dz);
      if (distance > hero.radius * 3) return 0;
      if (distance === 0) return hero.height;
      // Scaling the distance carves buttresses and gullies without moving the summit.
      const flute = noise(hero.x + 2.2 * dx / distance, hero.z + 2.2 * dz / distance)
        + 0.55 * noise(hero.z + 5.7 * dx / distance, hero.x + 5.7 * dz / distance);
      const crag = noise(x / 19, z / 19) + 0.5 * noise(x / 8, z / 8);
      const roughness = hero.shape === 'dome' ? 0.35 : 1;
      const warp = Math.max(0.55, 1 + roughness * (0.42 * flute + 0.24 * crag));
      return hero.height * PROFILES[hero.shape](distance * warp / hero.radius);
    }

    // Ground including river and lake beds, which lie below y = 0.
    function groundHeight(rawX, rawZ) {
      const x = Math.max(-1e5, Math.min(1e5, rawX));
      const z = Math.max(-1e5, Math.min(1e5, rawZ));
      const bank = bankDistance(x, z) + 7 * noise(x / 46, z / 46);
      if (bank <= 0) return -7 * smoothstep(0, 16, -bank);

      const spire = heroPeaks.find(hero => hero.id === 'spire');
      const solitude = smoothstep(80, 230, Math.hypot(x - spire.x, z - spire.z));
      const calm = 1 - 0.5 * smoothstep(-620, -780, z);
      const warpX = x + 34 * noise(x / 130 + 5, z / 130);
      const warpZ = z + 34 * noise(x / 130, z / 130 + 9);
      const foothills = 3 * smoothstep(0, 14, bank)
        + 17 * smoothstep(12, 120, bank) * (1 + noise(x / 62, z / 62));
      const ridges = 165 * smoothstep(35, 260, bank) * ridged(warpX / 230, warpZ / 230) ** 1.5;
      let height = foothills + ridges * solitude * calm;

      const shore = smoothstep(0, 9, bank);
      for (const hero of heroPeaks) height = Math.max(height, shore * peakHeight(hero, x, z));
      for (const { x: padX, z: padZ, y, radius } of PADS) {
        const blend = smoothstep(radius * 2, radius, Math.hypot(x - padX, z - padZ));
        height += (y - height) * blend;
      }
      return height;
    }

    const sampleHeight = (x, z) => Math.max(0, groundHeight(x, z));
    return Object.freeze({ seed, sampleHeight, groundHeight, heroPeaks });
  }

  return Object.freeze({
    ...createTerrain(), createTerrain, BOUNDS, LAKE, landmarks, riverCenter, riverHalfWidth, bankDistance
  });
});

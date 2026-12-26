(function () {
  const commonJS = typeof module !== 'undefined' && module.exports;
  const { createRng } = commonJS ? require('./contracts/rng.js') : window.ShowcaseRng;
  const { ACTS, actAt } = commonJS ? require('./contracts/timeline.js') : window.ShowcaseTimeline;
  const { createTerrain, riverX, lake, HEROES } = commonJS ? require('./terrain.js') : window.ShowcaseTerrain;
  const { createMaterials } = commonJS ? require('./shaders.js') : window.ShowcaseShaders;

  function buildScene(T, seed = 42) {
    const scene = new T.Scene();
    const terrain = createTerrain(seed);
    const { heightAt } = terrain;
    const rng = createRng(seed);
    const materials = createMaterials(T);
    const { seconds, sun, silk, light } = materials.uniforms;
    const props = { rivers: 1, lakes: 1, reflections: 1, cloudRibbons: 0, waterfalls: 0,
      stoneBridges: 0, pavilions: 0, pines: 0, boats: 0, cranes: 0 };
    function add(name, geometry, material) {
      const mesh = new T.Mesh(geometry, material);
      mesh.name = name;
      scene.add(mesh);
      return mesh;
    }
    const sky = add('silk', new T.SphereGeometry(100, 32, 16), materials.sky);
    sky.frustumCulled = false;
    sky.renderOrder = -1;
    const land = new T.PlaneGeometry(480, 640, 240, 320).rotateX(-Math.PI / 2);
    const vertices = land.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      vertices.setY(i, heightAt(vertices.getX(i), vertices.getZ(i)));
    }
    land.computeVertexNormals();
    add('terrain', land, materials.terrain);
    const mirror = add('reflections', land, materials.reflection);
    mirror.frustumCulled = false;
    const water = add('river and lake', new T.PlaneGeometry(480, 640), materials.water);
    water.rotation.x = -Math.PI / 2;
    water.renderOrder = -1;

    const ambient = new T.HemisphereLight(0xfff4d8, 0x567465, 1.7);
    const key = new T.DirectionalLight(0xffffff, 2);
    scene.add(ambient, key);
    scene.fog = new T.Fog(0xffffff, 55, 320);
    const pigment = new T.MeshLambertMaterial({ side: T.DoubleSide });
    const box = new T.BoxGeometry();
    const cone = new T.ConeGeometry(1, 1, 7);
    const batches = new Map();
    function stamp(shape, color, x, y, z, w, h, d, tilt = 0) {
      if (!batches.has(shape)) batches.set(shape, []);
      const matrix = new T.Matrix4().makeRotationZ(tilt);
      matrix.scale(new T.Vector3(w, h, d)).setPosition(x, y, z);
      batches.get(shape).push({ matrix, color: new T.Color(color) });
    }

    const stone = 0xb1a381, ink = 0x183637, red = 0xa43f23;
    for (const z of [168, -124]) {
      const center = riverX(z);
      for (let i = -24; i <= 24; i++) {
        const y = 9 - i * i / 75;
        const tilt = Math.atan(-2 * i / 75);
        stamp(box, stone, center + i, y, z, 1.2, 1.3, 3.6, tilt);
        for (const side of [-1, 1]) {
          const edge = z + side * 1.6;
          if (i % 3 === 0) stamp(box, stone, center + i, y + 1.1, edge, .3, 1.5, .3);
          stamp(box, stone, center + i, y + 1.7, edge, 1.2, .2, .23, tilt);
        }
      }
      for (const side of [-1, 1]) stamp(box, stone, center + side * 17, 2, z, 4, 6, 4);
      props.stoneBridges++;
    }

    for (const [x, z] of [[8, 160], [-54, 68], [lake.x - 61, lake.z]]) {
      const y = heightAt(x, z);
      stamp(box, stone, x, y - 2, z, 8, 6, 7);
      for (const a of [-2.6, 2.6]) for (const b of [-2, 2]) {
        stamp(box, red, x + a, y + 3, z + b, .38, 4, .38);
      }
      for (const tier of [0, 1]) {
        const r = 6 - tier * 2;
        stamp(box, red, x, y + 5 + tier * 2, z, r, .55, r);
        stamp(cone, ink, x, y + 6.6 + tier * 2, z, r, 3, r);
      }
      stamp(cone, 0xd89b42, x, y + 10, z, .4, 2, .4);
      props.pavilions++;
    }
    for (let i = 0; i < 900; i++) {
      const z = rng() * 480 - 240;
      const x = riverX(z) + (rng() - .5) * 220;
      const y = heightAt(x, z);
      if (y < 3 || y > 66 || Math.abs(heightAt(x + 2, z) - y) > 2) continue;
      const s = .6 + rng() * 1.2;
      stamp(box, 0x56392a, x, y + s, z, .24, 4 * s, .24, .15);
      for (let k = 0; k < 3; k++) {
        const r = s * (1.6 - .33 * k);
        stamp(cone, k === 2 ? 0x276651 : ink, x - k * .2, y + (2 + k) * s, z, r, 1.5 * s, r);
      }
      props.pines++;
    }
    for (const [shape, instances] of batches) {
      const mesh = new T.InstancedMesh(shape, pigment, instances.length);
      instances.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color);
      });
      scene.add(mesh);
    }

    // Trace the cliff face down to the river, keeping the cascade above ledges.
    for (const z of [60, 66]) {
      const strip = new T.PlaneGeometry(1, 1, 1, 56);
      const pos = strip.attributes.position;
      let y = 0;
      for (let row = 56; row >= 0; row--) {
        const x = HEROES.cliff.x + 10 + row;
        y = Math.max(y, heightAt(x, z) + .7, heightAt(x, z - 2) + .7, heightAt(x, z + 2) + .7);
        for (let i = 0; i < 2; i++) pos.setXYZ(row * 2 + i, x, y, z + (i ? 1 : -1));
      }
      add('waterfall', strip, materials.falls);
      props.waterfalls++;
    }

    const ribbons = [];
    const plane = new T.PlaneGeometry();
    for (let i = 0; i < 28; i++) {
      const mesh = add('cloud ribbon', plane, materials.mist);
      mesh.scale.set(125 + rng() * 105, 13 + rng() * 21, 1);
      mesh.rotation.y = rng() * Math.PI;
      const x = i ? rng() * 260 - 130 : HEROES.spire.x;
      const z = i ? rng() * 400 - 200 : HEROES.spire.z;
      ribbons.push({ mesh, x, z, y: i % 3 ? 16 + rng() * 40 : 64 });
      props.cloudRibbons++;
    }

    const dark = new T.MeshLambertMaterial({ color: ink, side: T.DoubleSide });
    const ivory = new T.MeshLambertMaterial({ color: 0xffe7ad, side: T.DoubleSide });
    function part(parent, shape, mat, x, y, z, w, h, d) {
      const mesh = new T.Mesh(shape, mat);
      mesh.position.set(x, y, z);
      mesh.scale.set(w, h, d);
      parent.add(mesh);
      return mesh;
    }
    const boats = [202, 108, -175, -209].map(z => {
      const boat = new T.Group();
      scene.add(boat);
      part(boat, box, dark, 0, .25, 0, 5, .55, 1.35);
      part(boat, box, dark, 0, 2.2, 0, .12, 4.4, .12);
      part(boat, plane, ivory, .91, 2.7, 0, 1.8, 2.8, 1).rotation.y = -.4;
      props.boats++;
      return { boat, z };
    });
    const wingShapes = [-1, 1].map(side => plane.clone().translate(side * .5, 0, 0));
    const cranes = Array.from({ length: 6 }, (_, i) => {
      const bird = new T.Group();
      scene.add(bird);
      part(bird, cone, dark, 0, 0, 0, .2, 2.8, .2).rotation.x = Math.PI / 2;
      const wings = wingShapes.map(shape => {
        const wing = part(bird, shape, ivory, 0, 0, 0, 1.65, .65, 1);
        wing.rotation.x = Math.PI / 2;
        return wing;
      });
      props.cranes++;
      return { bird, wings, offset: i - 2.5 };
    });

    const palette = [0xffdbab, 0xfff9e2, 0xff9a69].map(c => new T.Color(c));
    const skies = [0xffedc9, 0xe1ede4, 0xeaa581].map(c => new T.Color(c));
    function update(t) {
      seconds.value = t;
      const act = actAt(t);
      const i = act.id - 1;
      const blend = T.MathUtils.smoothstep(t, act.start, act.start + 16);
      const previous = Math.max(0, i - 1);
      light.value.lerpColors(palette[previous], palette[i], blend);
      silk.value.lerpColors(skies[previous], skies[i], blend);
      const angle = Math.PI * (.08 + .89 * t / ACTS.at(-1).end);
      sun.value.set(Math.cos(angle), Math.sin(angle), -.55).normalize();
      key.position.copy(sun.value);
      key.color.copy(light.value);
      ambient.color.copy(silk.value);
      scene.fog.color.copy(silk.value);
      ribbons.forEach(({ mesh, x, y, z }, j) => {
        mesh.position.set(x + 17 * Math.sin(t * .035 + j), y + 2 * Math.cos(t * .08 + j), z);
      });
      boats.forEach(({ boat, z }, j) => {
        const phase = t * .044 + j;
        boat.position.set(riverX(z) + 7 * Math.sin(phase), .07 * Math.sin(t + j), z);
        boat.rotation.y = .45 * Math.cos(phase);
      });
      cranes.forEach(({ bird, wings, offset }) => {
        const a = t * .052;
        const radius = 24 + offset * 4;
        bird.position.set(radius * Math.cos(a), 49 + offset, 112 + radius * Math.sin(a) - Math.abs(offset) * 4);
        bird.rotation.y = -a;
        wings[0].rotation.y = .64 * Math.sin(t * 4 + offset);
        wings[1].rotation.y = -wings[0].rotation.y;
      });
    }
    update(0);
    return { scene, update, props, ...terrain };
  }

  if (commonJS) module.exports = { buildScene };
  else window.ShowcaseScene = { buildScene };
})();

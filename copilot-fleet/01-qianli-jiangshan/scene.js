(function (root, factory) {
  const terrain = typeof module !== 'undefined' && module.exports
    ? require('./terrain.js') : window.CopilotFleet;
  const rng = typeof module !== 'undefined' && module.exports
    ? require('../contracts/rng.js') : window.CopilotFleet;
  const api = factory(terrain, rng);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.CopilotFleet = Object.assign(window.CopilotFleet || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (terrainApi, rngApi) {
  function createScene(THREE, seed = 2026) {
    const terrain = terrainApi.createTerrain(seed);
    const random = rngApi.createRng(seed);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdacda6);
    scene.fog = new THREE.FogExp2(0xdacda6, 0.0038);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vDirection;
        void main() {
          vDirection = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec3 vDirection;
        void main() {
          float height = normalize(vDirection).y;
          float fiber = sin(vDirection.x * 0.8) * sin(vDirection.y * 1.2) * 0.012;
          vec3 silk = mix(vec3(0.82, 0.78, 0.65), vec3(0.91, 0.85, 0.70), smoothstep(-0.2, 0.8, height));
          gl_FragColor = vec4(silk + fiber, 1.0);
        }`
    }));
    scene.add(sky);
    scene.add(new THREE.HemisphereLight(0xffefd0, 0x375c54, 2));
    const sun = new THREE.DirectionalLight(0xffe6b2, 2);
    sun.position.set(-80, 120, 80);
    scene.add(sun);

    const pigment = new THREE.ShaderMaterial({
      uniforms: {},
      vertexShader: `
        varying vec3 vPosition;
        varying vec3 vNormal;
        void main() {
          vPosition = position;
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec3 vPosition;
        varying vec3 vNormal;
        void main() {
          float grain = sin(vPosition.x * 2.3 + sin(vPosition.z * 1.7)) * 0.025;
          vec3 ochre = vec3(0.55, 0.43, 0.25);
          vec3 malachite = vec3(0.12, 0.43, 0.32);
          vec3 azurite = vec3(0.10, 0.30, 0.42);
          vec3 color = mix(ochre, malachite, smoothstep(0.0, 14.0, vPosition.y));
          color = mix(color, azurite, smoothstep(17.0, 42.0, vPosition.y));
          float wash = 0.68 + 0.32 * abs(vNormal.y);
          gl_FragColor = vec4(color * wash + grain, 1.0);
        }`
    });
    const ground = new THREE.PlaneGeometry(360, 220, 240, 150);
    ground.rotateX(-Math.PI / 2);
    const points = ground.attributes.position;
    for (let i = 0; i < points.count; i++) {
      points.setY(i, terrain.terrainHeight(points.getX(i), points.getZ(i)));
    }
    ground.computeVertexNormals();
    scene.add(new THREE.Mesh(ground, pigment));

    const water = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec3 vWorld;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: `
        uniform float time;
        varying vec3 vWorld;
        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorld);
          float fresnel = pow(1.0 - abs(viewDir.y), 2.0);
          float ripple = sin(vWorld.x * 0.35 + vWorld.z * 0.21 + time * 0.7)
                       * sin(vWorld.z * 0.47 - time * 0.4);
          vec3 reflection = mix(vec3(0.16, 0.37, 0.39), vec3(0.78, 0.77, 0.62), 0.3 + 0.6 * fresnel);
          gl_FragColor = vec4(reflection + ripple * 0.035, 1.0);
        }`
    });
    function ellipse(x, z, rx, rz) {
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 64), water);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0, z);
      mesh.scale.set(rx, rz, 1);
      scene.add(mesh);
    }
    ellipse(0, 43, 75, 23);
    const riverVertices = [];
    for (let i = 0; i <= 100; i++) {
      const x = -180 + i * 3.6;
      const z = 45 + 12 * Math.sin(x / 38);
      riverVertices.push(x, 0.05, z - 7, x, 0.05, z + 7);
    }
    const riverGeometry = new THREE.BufferGeometry();
    riverGeometry.setAttribute('position', new THREE.Float32BufferAttribute(riverVertices, 3));
    const riverIndices = [];
    for (let i = 0; i < 100; i++) {
      const n = i * 2;
      riverIndices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
    riverGeometry.setIndex(riverIndices);
    scene.add(new THREE.Mesh(riverGeometry, water));

    const stone = new THREE.MeshStandardMaterial({ color: 0xa39a7b, roughness: 1 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x574332, roughness: 1 });
    const roof = new THREE.MeshStandardMaterial({ color: 0x344e48, roughness: 0.85 });
    const foliage = new THREE.MeshStandardMaterial({ color: 0x234f40, roughness: 1 });
    const ivory = new THREE.MeshStandardMaterial({ color: 0xe9e5d1, roughness: 0.8 });
    function mesh(geometry, material, parent, x, y, z) {
      const object = new THREE.Mesh(geometry, material);
      object.position.set(x, y, z);
      parent.add(object);
      return object;
    }
    function pine(x, z, scale) {
      const tree = new THREE.Group();
      tree.position.set(x, terrain.terrainHeight(x, z), z);
      tree.scale.setScalar(scale);
      mesh(new THREE.CylinderGeometry(0.18, 0.35, 4, 6), wood, tree, 0, 2, 0);
      for (let i = 0; i < 3; i++) {
        mesh(new THREE.ConeGeometry(2.4 - i * 0.4, 2.1, 7), foliage, tree, 0, 3.3 + i * 1.05, 0);
      }
      scene.add(tree);
    }
    let pines = 0;
    for (let i = 0; i < 180; i++) {
      const x = random() * 300 - 150, z = random() * 95 - 65;
      const height = terrain.terrainHeight(x, z);
      if (height > 2 && height < 30 && terrain.sampleAt(x, z).slope < 0.9) {
        pine(x, z, 0.65 + random() * 0.8);
        pines++;
      }
    }
    function pavilion(x, z) {
      const group = new THREE.Group();
      group.position.set(x, terrain.terrainHeight(x, z), z);
      mesh(new THREE.BoxGeometry(6, 0.8, 6), stone, group, 0, 0.4, 0);
      for (const px of [-2, 2]) for (const pz of [-2, 2]) {
        mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.2, 6), wood, group, px, 2.4, pz);
      }
      const cap = mesh(new THREE.ConeGeometry(5, 2.2, 4), roof, group, 0, 4.8, 0);
      cap.rotation.y = Math.PI / 4;
      scene.add(group);
    }
    pavilion(-57, -1);
    pavilion(65, -7);
    const bridge = new THREE.Group();
    bridge.position.set(-32, 1.6, 41);
    for (let i = 0; i < 12; i++) {
      const z = (i - 5.5) * 2;
      mesh(new THREE.BoxGeometry(4, 0.6, 2.1), stone, bridge, 0, 2 * (1 - (z / 12) ** 2), z);
    }
    for (const x of [-2, 2]) {
      for (let i = 0; i < 6; i++) {
        const z = (i - 2.5) * 4;
        mesh(new THREE.BoxGeometry(0.25, 1.3, 0.25), stone, bridge, x, 1.6 + 2 * (1 - (z / 12) ** 2), z);
      }
    }
    scene.add(bridge);

    const mistMaterial = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec2 vUv;
        void main() {
          float edge = 1.0 - smoothstep(0.2, 0.5, length(vUv - 0.5));
          float wash = 0.5 + 0.5 * sin(vUv.x * 24.0 + sin(vUv.y * 13.0));
          vec3 ink = mix(vec3(0.47, 0.55, 0.52), vec3(0.87, 0.87, 0.80), wash);
          gl_FragColor = vec4(ink, edge * 0.42);
        }`
    });
    const clouds = [];
    for (let i = 0; i < 9; i++) {
      const cloud = new THREE.Mesh(new THREE.CircleGeometry(1, 40), mistMaterial);
      cloud.rotation.x = -Math.PI / 2;
      cloud.scale.set(18 + random() * 22, 3 + random() * 4, 1);
      cloud.position.set(-125 + i * 31, 16 + random() * 23, -42 + random() * 35);
      clouds.push({ object: cloud, x: cloud.position.x, phase: random() * Math.PI * 2 });
      scene.add(cloud);
    }
    const falls = [];
    const fallMaterial = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      transparent: true, side: THREE.DoubleSide, depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float time;
        varying vec2 vUv;
        void main() {
          float streak = 0.65 + 0.35 * sin(vUv.x * 36.0 + sin(vUv.y * 25.0 + time * 3.0));
          gl_FragColor = vec4(vec3(0.76, 0.88, 0.83) * streak, 0.82);
        }`
    });
    for (const [x, start, end] of [[-84, -19, 12], [23, -49, -19]]) {
      const vertices = [], uvs = [], indices = [];
      for (let i = 0; i <= 40; i++) {
        const z = start + (end - start) * i / 40;
        for (const side of [-1, 1]) {
          const px = x + side * 1.5;
          vertices.push(px, terrain.terrainHeight(px, z) + 0.35, z);
          uvs.push((side + 1) / 2, i / 40);
        }
        if (i < 40) {
          const n = i * 2;
          indices.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geometry.setIndex(indices);
      const fall = mesh(geometry, fallMaterial, scene, 0, 0, 0);
      falls.push(fall);
    }
    const boats = [];
    for (let i = 0; i < 3; i++) {
      const boat = new THREE.Group();
      mesh(new THREE.BoxGeometry(5, 0.6, 1.7), wood, boat, 0, 0.5, 0);
      mesh(new THREE.ConeGeometry(1.5, 1.2, 4), roof, boat, 0, 1.4, 0).rotation.y = Math.PI / 4;
      scene.add(boat);
      boats.push(boat);
    }
    const cranes = [];
    for (let i = 0; i < 5; i++) {
      const crane = new THREE.Group();
      mesh(new THREE.SphereGeometry(0.65, 8, 6), ivory, crane, 0, 0, 0);
      const left = mesh(new THREE.ConeGeometry(0.35, 2.8, 4), ivory, crane, -1.3, 0, 0);
      const right = mesh(new THREE.ConeGeometry(0.35, 2.8, 4), ivory, crane, 1.3, 0, 0);
      left.rotation.z = -Math.PI / 2;
      right.rotation.z = Math.PI / 2;
      scene.add(crane);
      cranes.push({ object: crane, left, right });
    }
    const counts = Object.freeze({ cliffs: 1, ridges: 3, spire: 1, rivers: 1, lakes: 1,
      cloudRibbons: clouds.length, waterfalls: falls.length, bridges: 1, pavilions: 2,
      pines, boats: boats.length, cranes: cranes.length });
    let time = 0;
    function update(t) {
      if (!Number.isFinite(t)) throw new TypeError('Time must be a finite number');
      time = t;
      water.uniforms.time.value = t;
      fallMaterial.uniforms.time.value = t;
      clouds.forEach(({ object, x, phase }) => { object.position.x = x + 5 * Math.sin(t * 0.025 + phase); });
      boats.forEach((boat, i) => {
        const x = -48 + i * 36 + 8 * Math.sin(t * 0.025 + i);
        boat.position.set(x, 0.15 + 0.12 * Math.sin(t + i), 45 + 6 * Math.sin(x / 38));
      });
      cranes.forEach(({ object, left, right }, i) => {
        object.position.set(-60 + i * 24 + 10 * Math.sin(t * 0.06 + i), 39 + i * 2 + 2 * Math.sin(t * 0.3 + i), -5 + i * 4);
        left.rotation.z = -Math.PI / 2 + 0.45 * Math.sin(t * 3 + i);
        right.rotation.z = Math.PI / 2 - 0.45 * Math.sin(t * 3 + i);
      });
    }
    function getState() {
      return { time, counts: { ...counts },
        clouds: clouds.map(({ object }) => object.position.toArray()),
        waterfalls: falls.map(() => fallMaterial.uniforms.time.value),
        boats: boats.map(boat => boat.position.toArray()),
        cranes: cranes.map(({ object, left, right }) => [...object.position.toArray(), left.rotation.z, right.rotation.z]) };
    }
    update(0);
    return Object.freeze({ scene, counts, terrainHeight: terrain.terrainHeight,
      sampleAt(x, z) {
        const sample = terrain.sampleAt(x, z);
        return { ...sample, normal: new THREE.Vector3(sample.normal.x, sample.normal.y, sample.normal.z) };
      }, update, getState });
  }
  return { createScene };
});

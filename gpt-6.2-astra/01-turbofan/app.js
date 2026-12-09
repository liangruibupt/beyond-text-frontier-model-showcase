(() => {
  'use strict';

  const { THREE, GLTFLoader, RoomEnvironment, OrbitControls } = window.SHOWCASE_THREE;
  const spec = window.TURBOFAN_SPEC;
  const catalogue = new Map(spec.parts.map(part => [part.id, part]));
  const parts = new Map();
  const canvas = document.querySelector('canvas');
  const tooltip = document.querySelector('#tooltip');
  const status = document.querySelector('#status');
  const viewButtons = [...document.querySelectorAll('[data-view]')];
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf0f2ed);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.82;
  const studio = new RoomEnvironment();
  const generator = new THREE.PMREMGenerator(renderer);
  scene.environment = generator.fromScene(studio, 0.04).texture;
  generator.dispose();
  studio.dispose();

  const key = new THREE.DirectionalLight(0xfff3dc, 2.1);
  key.position.set(-2, 5, 3);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
  key.shadow.radius = 3;
  key.shadow.normalBias = 0.012;
  scene.add(key, key.target);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80),
    new THREE.ShadowMaterial({ opacity: 0.15 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const camera = new THREE.PerspectiveCamera(33, 1, 0.025, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.53;
  const center = new THREE.Vector3();
  const directions = {
    front: new THREE.Vector3(-1, 0, 0),
    side: new THREE.Vector3(0, 0, 1),
    rear: new THREE.Vector3(1, 0, 0),
    isometric: new THREE.Vector3(-0.64, 0.35, 1).normalize()
  };
  let radius = 1;
  let framingView = 'isometric';
  let transition;
  let fps = 0;
  let context;
  const pending = [];
  window.registerFeature = fn => {
    if (context) fn(context);
    else pending.push(fn);
  };

  function distance() {
    const halfAngle = THREE.MathUtils.degToRad(camera.fov / 2);
    return radius * 1.04 / Math.sin(Math.atan(Math.tan(halfAngle) * Math.min(1, camera.aspect)));
  }

  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    if (canvas.width !== Math.floor(width * renderer.getPixelRatio()) ||
        canvas.height !== Math.floor(height * renderer.getPixelRatio())) renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
    controls.minDistance = distance() * 0.56;
    controls.maxDistance = distance() * 2;
    if (framingView && !transition) {
      camera.position.copy(center).addScaledVector(directions[framingView], distance());
      controls.target.copy(center);
      controls.update();
    }
  }
  new ResizeObserver(resize).observe(canvas);

  const sideSection = [new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)];

  function sectionCut(active) {
    renderer.clippingPlanes = active ? sideSection : [];
    document.querySelector('#section').setAttribute('aria-pressed', String(active));
  }

  function markView(name) {
    sectionCut(name === 'side');
    framingView = name;
    for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.view === name));
  }

  function view(name) {
    if (!Object.hasOwn(directions, name)) return;
    // Flush residual damping before interpolating the spherical camera offset.
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = true;
    const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    const to = new THREE.Spherical().setFromVector3(directions[name].clone().multiplyScalar(distance()));
    to.theta = from.theta + Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta));
    transition = { start: performance.now(), target: controls.target.clone(), from, to };
    markView(name);
  }
  controls.addEventListener('start', () => { transition = null; framingView = null; });
  for (const button of viewButtons) button.addEventListener('click', () => view(button.dataset.view));

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pickable = [];
  const owners = new WeakMap();
  const highlights = new Map();
  let highlighted = null;

  function highlight(id) {
    if (id === highlighted) return;
    for (const material of highlights.get(highlighted) || []) material.emissive.setHex(0);
    for (const material of highlights.get(id) || []) material.emissive.setHex(0x22786c);
    highlighted = id;
  }

  function hover(x, y) {
    const rect = canvas.getBoundingClientRect();
    let id = null;
    if (x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom) {
      pointer.set(2 * (x - rect.left) / rect.width - 1, 1 - 2 * (y - rect.top) / rect.height);
      ray.setFromCamera(pointer, camera);
      for (const hit of ray.intersectObjects(pickable, false)) {
        if (renderer.clippingPlanes.some(plane => plane.distanceToPoint(hit.point) < 0)) continue;
        let object = hit.object;
        while (object && object.visible) object = object.parent;
        if (!object) { id = owners.get(hit.object); break; }
      }
    }
    highlight(id);
    tooltip.hidden = !id;
    if (id) {
      const { zh, en } = catalogue.get(id);
      tooltip.textContent = zh + ' · ' + en;
      tooltip.style.left = Math.max(0, Math.min(x - rect.left + 12, rect.width - tooltip.offsetWidth)) + 'px';
      tooltip.style.top = Math.max(0, Math.min(y - rect.top + 12, rect.height - tooltip.offsetHeight)) + 'px';
    }
    return id;
  }
  canvas.addEventListener('pointermove', event => { if (!event.buttons) hover(event.clientX, event.clientY); });
  canvas.addEventListener('pointerleave', () => hover(-1, -1));
  canvas.addEventListener('pointerdown', () => hover(-1, -1));

  window.__showcase = {
    ready: false,
    bladesPerStage: () => Object.fromEntries(Object.entries(spec.bladesPerStage).map(([id, stages]) =>
      [id, stages.value.map((_, i) => parts.get(id).getObjectByName(`${id}-rotor-${i + 1}`).count)])),
    parts: () => [...parts.keys()], hover, view,
    perf: () => ({ drawCalls: renderer.info.render.calls, fps })
  };

  function loaded({ scene: model }) {
    scene.add(model);
    for (const id of catalogue.keys()) {
      const group = model.getObjectByName(id);
      if (!group) continue;
      parts.set(id, group);
      const materials = new Map();
      group.traverse(object => {
        if (!object.isMesh) return;
        pickable.push(object);
        owners.set(object, id);
        object.castShadow = true;
        const own = original => {
          if (!materials.has(original)) materials.set(original, original.clone());
          return materials.get(original);
        };
        object.material = Array.isArray(object.material) ? object.material.map(own) : own(object.material);
      });
      highlights.set(id, [...materials.values()]);
    }
    const bounds = new THREE.Box3().setFromObject(model);
    bounds.getCenter(center);
    radius = bounds.getBoundingSphere(new THREE.Sphere()).radius;
    floor.position.y = bounds.min.y - 0.035;
    key.target.position.copy(center);
    controls.cursor.copy(center);
    controls.maxTargetRadius = radius * 0.24;
    resize();
    const assembledRadius = radius;
    function setFramingScale(scale) {
      const ratio = assembledRadius * scale / radius;
      radius = assembledRadius * scale;
      if (transition) transition.from.radius *= ratio;
      camera.position.sub(controls.target).multiplyScalar(ratio).add(controls.target);
      resize();
    }
    const updates = [];
    context = { scene, renderer, camera, controls, parts, setFramingScale, sectionCut, onFrame: fn => updates.push(fn) };
    for (const fn of pending.splice(0)) fn(context);
    status.hidden = true;

    let previous = performance.now();
    let frames = 0;
    renderer.setAnimationLoop(now => {
      if (transition) {
        const { start, target, from, to } = transition;
        const t = THREE.MathUtils.clamp((now - start) / 650, 0, 1);
        const smooth = t * t * (3 - 2 * t);
        const mix = (a, b) => THREE.MathUtils.lerp(a, b, smooth);
        controls.target.lerpVectors(target, center, smooth);
        camera.position.setFromSphericalCoords(mix(from.radius,distance()), mix(from.phi,to.phi),
          mix(from.theta,to.theta)).add(controls.target);
        if (t === 1) transition = null;
      }
      controls.update();
      for (const update of updates) update(now);
      renderer.render(scene, camera);
      window.__showcase.ready = true;
      frames++;
      if (now - previous >= 500) {
        fps = frames * 1000 / (now - previous);
        previous = now;
        frames = 0;
      }
    });
  }

  document.querySelector('#dimensions').textContent =
    '发动机长度 ' + spec.facts.lengthM.value.toFixed(2) + ' m　 /　 风扇直径 ' + spec.facts.fanDiameterM.value + ' m';
  const bytes = Uint8Array.from(atob(window.TURBOFAN_GLTF), char => char.charCodeAt(0));
  new GLTFLoader().parse(bytes.buffer, '', loaded, error => {
    status.textContent = '发动机模型加载失败';
    console.error(error);
  });
})();

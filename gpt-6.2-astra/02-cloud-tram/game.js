(() => {
  const { THREE, OrbitControls } = window.SHOWCASE_THREE;
  const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('canvas'), antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd5e3e0);
  scene.add(new THREE.HemisphereLight(0xfff5df, 0xafbab7, 2));
  const sunlight = new THREE.DirectionalLight(0xffe5b7, 2.4);
  sunlight.position.set(-40, 65, 32);
  scene.add(sunlight);

  const track = window.CloudTramTrack.create(THREE);
  scene.add(track.mesh);
  const camera = new THREE.PerspectiveCamera(39, 1, 0.1, 1400);
  const controls = new OrbitControls(camera, renderer.domElement);
  new THREE.Box3().setFromObject(track.mesh).getCenter(controls.target);
  camera.position.copy(controls.target).add(new THREE.Vector3(64, 40, 168));
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 5;
  controls.maxDistance = 380;
  controls.enableDamping = true;
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.zoom = Math.min(1, camera.aspect / 1.65);
    camera.updateProjectionMatrix();
  }
  resize();
  addEventListener('resize', resize);

  const fixedDt = 1 / 60;
  const systems = new Set();
  function registerSystem(fn) {
    systems.add(fn);
    return () => systems.delete(fn);
  }
  function step(dt) {
    if (window.CloudTramWorkshop?.active) return window.CloudTramWorkshop.update(dt);
    for (const update of systems) update(dt);
  }
  function render() {
    if (controls.enabled) controls.update();
    renderer.render(scene, camera);
  }
  // Future systems share the same simulation clock as manual test steps.
  window.CloudTramGame = { scene, camera, controls, track, registerSystem };
  render();
  window.__showcase = {
    ready: true,
    step(n = 1) {
      if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('Expected a nonnegative tick count');
      for (let i = 0; i < n; i++) step(fixedDt);
      render();
    },
    track: { length: track.length, sectionAt: track.sectionAt, safeSpeedAt: track.safeSpeedAt }
  };
  let last = performance.now();
  let accumulator = 0;
  renderer.setAnimationLoop(now => {
    accumulator += Math.min((now - last) / 1000, 0.1);
    last = now;
    while (accumulator >= fixedDt) {
      step(fixedDt);
      accumulator -= fixedDt;
    }
    render();
  });
})();

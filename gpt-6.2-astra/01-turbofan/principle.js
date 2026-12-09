window.registerFeature(({ parts, scene, renderer, sectionCut, onFrame }) => {
  const { THREE } = window.SHOWCASE_THREE;
  const { facts } = window.TURBOFAN_SPEC;
  const length = facts.lengthM.value;
  const toggle = document.querySelector('#principle');
  const section = document.querySelector('#section');
  const legend = document.querySelector('#cycle');
  const lowRate = 1.3; // Slow-motion radians per second.
  const highRate = lowRate * facts.maxHighSpoolRpm.value / facts.maxLowSpoolRpm.value;
  function spool(ids, rate) {
    const rotors = [];
    for (const id of ids) {
      parts.get(id).traverse(mesh => {
        if (mesh.isMesh && !mesh.name.includes('stator')) rotors.push(mesh);
      });
    }
    return { rotors, rate };
  }
  const low = spool(['spinner', 'fan', 'booster', 'lpt', 'lp-shaft'], lowRate);
  const high = spool(['hpc', 'hpt', 'hp-shaft'], highRate);
  const cold = new THREE.Color(0x008eae);
  const hot = new THREE.Color(0xff571a);
  const color = new THREE.Color();
  function stream(name, count) {
    const geometry = new THREE.BufferGeometry();
    for (const field of ['position', 'color']) {
      geometry.setAttribute(field, new THREE.BufferAttribute(new Float32Array(3 * count), 3));
    }
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
      size: 0.024, vertexColors: true, depthTest: false, depthWrite: false, toneMapped: false
    }));
    points.name = name;
    points.renderOrder = 5;
    points.visible = false;
    points.frustumCulled = false;
    scene.add(points);
    return points;
  }
  const bypass = stream('bypass', 240);
  const core = stream('core', 96);
  function moveFlow(points, time) {
    const { position, color: colors } = points.geometry.attributes;
    const isCore = points === core;
    for (let i = 0; i < position.count; i++) {
      const t = (i / position.count + time * 0.23) % 1;
      const x = t * 1.35 - 0.15;
      const split = THREE.MathUtils.smoothstep(x, 0.13, 0.32);
      const expansion = THREE.MathUtils.smoothstep(x, 0.68, 1.1);
      const turbine = THREE.MathUtils.smoothstep(x, 0.725, 0.91);
      const plume = THREE.MathUtils.smoothstep(x, 0.99, 1.15);
      const radius = isCore
        ? 0.48 - split * 0.22 + turbine * 0.05 + plume * 0.08
        : 0.48 + split * 0.23;
      const angle = i * 2.39996;
      position.setXYZ(i, x * length, radius * Math.cos(angle), radius * Math.sin(angle));
      color.copy(cold).lerp(hot, isCore ? THREE.MathUtils.smoothstep(x, 0.6, 0.72) * (1 - expansion * 0.4) : 0);
      colors.setXYZ(i, color.r, color.g, color.b);
    }
    position.needsUpdate = colors.needsUpdate = true;
  }

  let start = 0;
  let active = false;
  function animate(seconds) {
    for (const { rotors, rate } of [low, high]) {
      for (const mesh of rotors) mesh.rotation.x = seconds * rate;
    }
    for (const path of [bypass, core]) moveFlow(path, seconds);
  }
  toggle.onclick = () => {
    active = !active;
    start = performance.now();
    legend.hidden = !active;
    bypass.visible = core.visible = active;
    toggle.setAttribute('aria-pressed', String(active));
    animate(0);
  };
  section.onclick = () => sectionCut(!renderer.clippingPlanes.length);
  onFrame(now => { if (active) animate((now - start) / 1000); });
  window.__showcase.principle = () => ({
    active, lowRate: active ? low.rate : 0, highRate: active ? high.rate : 0,
    flowPaths: [bypass, core].filter(path => path.visible).map(path => path.name),
    sectionCut: renderer.clippingPlanes.length > 0
  });
});

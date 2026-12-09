window.registerFeature(({ parts, renderer }) => {
  const panel = document.querySelector('#part-panel');
  const canvas = renderer.domElement;
  const catalogue = new Map(window.TURBOFAN_SPEC.parts.map(part => [part.id, part]));
  const surfaces = new Map();
  for (const [id, group] of parts) {
    group.traverse(mesh => {
      if (!mesh.isMesh) return;
      for (const material of [mesh.material].flat()) {
        surfaces.set(material, { id, opacity: material.opacity, transparent: material.transparent,
          depthWrite: material.depthWrite });
      }
    });
  }

  let selected = null;
  function select(id) {
    const part = catalogue.get(id);
    selected = part || null;
    panel.hidden = !part;
    if (part) {
      panel.querySelector('h2').textContent = part.zh;
      panel.querySelector('p').textContent = part.en;
      const values = [part.function, part.material, part.principle];
      panel.querySelectorAll('dd').forEach((field, index) => { field.textContent = values[index]; });
    }
    for (const [material, original] of surfaces) {
      const fade = part && id !== original.id;
      material.opacity = fade ? 0.12 : original.opacity;
      material.transparent = fade || original.transparent;
      material.depthWrite = fade ? false : original.depthWrite;
    }
  }

  let press;
  canvas.addEventListener('pointerdown', event => {
    press = event.isPrimary && event.button === 0 ? event : null;
  });
  canvas.addEventListener('pointercancel', () => { press = null; });
  canvas.addEventListener('pointerup', event => {
    if (press?.pointerId === event.pointerId &&
        Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) < 5) {
      select(window.__showcase.hover(event.clientX, event.clientY));
    }
    press = null;
  });
  panel.querySelector('button').onclick = () => select(null);
  window.addEventListener('keydown', event => { if (event.key === 'Escape') select(null); });
  window.__showcase.selectedPart = () => selected && { ...selected };
});

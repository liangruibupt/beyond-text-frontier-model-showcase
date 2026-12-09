const assert = require('node:assert/strict');
const path = require('node:path');

module.exports = async (page, outputDir) => {
  assert.equal(new URL(page.url()).protocol, 'file:');
  await page.waitForFunction(() => window.__showcase?.ready);
  await page.evaluate(() => window.registerFeature(context => { window.viewerProbe = context; }));

  const listed = await page.evaluate(() => window.__showcase.parts());
  const expected = await page.evaluate(() => window.TURBOFAN_SPEC.parts.map(part => part.id));
  assert.deepEqual(await page.evaluate(() => window.__showcase.bladesPerStage()),
    await page.evaluate(() => Object.fromEntries(Object.entries(window.TURBOFAN_SPEC.bladesPerStage).map(([id, stages]) => [id, stages.value]))));
  assert.deepEqual(listed.sort(), expected.sort());
  assert.ok(listed.includes('spinner'));

  const clippingPlaneCount = () => page.evaluate(() => window.viewerProbe.renderer.clippingPlanes.length);
  for (const preset of ['front', 'side', 'rear', 'isometric']) {
    const before = await page.evaluate(() => window.viewerProbe.camera.position.toArray());
    await page.locator(`button[data-view="${preset}"]`).click();
    assert.equal(await page.locator(`[data-view="${preset}"]`).getAttribute('aria-pressed'), 'true');
    await page.waitForFunction(previous =>
      window.viewerProbe.camera.position.toArray().some((v, i) => Math.abs(v - previous[i]) > 0.05), before);
    await page.waitForFunction(name => {
      const { camera, controls } = window.viewerProbe;
      const { x, y, z } = camera.position.clone().sub(controls.target).normalize();
      if (name === 'front') return x < -0.9999;
      if (name === 'side') return z > 0.9999;
      if (name === 'rear') return x > 0.9999;
      return x < -0.45 && y > 0.25 && z > 0.75;
    }, preset);
    assert.equal(await clippingPlaneCount(), preset === 'side' ? 1 : 0);
    if (preset === 'side') {
      await page.locator('canvas').click();
      assert.equal(await clippingPlaneCount(), 1, 'stationary click preserves the Side cutaway');
      const distance = await page.evaluate(() => window.viewerProbe.controls.getDistance());
      await page.mouse.wheel(0, -100);
      await page.waitForFunction(before => window.viewerProbe.controls.getDistance() < before, distance);
      assert.equal(await clippingPlaneCount(), 1, 'wheel zoom preserves the Side cutaway');
      await page.screenshot({ path: path.join(outputDir, 'side-cutaway.png') });
    }
    if (preset === 'front') {
      const point = await page.evaluate(() => {
        const { camera, parts, renderer } = window.viewerProbe;
        const { Box3, Vector3 } = window.SHOWCASE_THREE.THREE;
        const bounds = new Box3().setFromObject(parts.get('spinner'));
        const center = bounds.getCenter(new Vector3());
        center.y += (bounds.max.y - center.y) / 2;
        center.project(camera);
        const rect = renderer.domElement.getBoundingClientRect();
        return [rect.left + (center.x + 1) * rect.width / 2, rect.top + (1 - center.y) * rect.height / 2];
      });
      await page.mouse.move(...point);
      const tooltip = page.locator('#tooltip');
      await tooltip.waitFor({ state: 'visible' });
      assert.match(await tooltip.innerText(), /Spinner/i);
      assert.equal(await page.evaluate(([x, y]) => window.__showcase.hover(x, y), point), 'spinner');
      await page.screenshot({ path: path.join(outputDir, 'spinner-hover.png') });
      assert.equal(await page.evaluate(() => window.__showcase.hover(-1, -1)), null);
      assert.equal(await tooltip.isVisible(), false);
    }
  }
  await page.keyboard.press('Escape');
  await page.mouse.move(0, 0);
  await page.screenshot({ path: path.join(outputDir, 'assembled.png') });
  const perf = await page.evaluate(() => window.__showcase.perf());
  assert.ok(perf.drawCalls > 0 && perf.drawCalls <= 300);
  assert.ok(Number.isFinite(perf.fps) && perf.fps > 0);
  console.log('Assembled turbofan in headless Chromium (SwiftShader):', listed.length, 'parts;', perf);
  await checkDisassembly(page, outputDir);
  await page.keyboard.press('r');
  await checkPrinciple(page, outputDir);
  await checkKeyboardAndTouch(page);
};

async function checkDisassembly(page, outputDir) {
  const set = (id,value) => page.locator(id).fill(String(value));
  const snapshot = () => page.evaluate(() => [...window.viewerProbe.parts].map(([id,p]) => ({id, position:p.position.toArray(),visible:p.visible})));
  const shot = name => page.screenshot({path:path.join(outputDir,`${name}.png`)});
  const original = await snapshot();
  // Probe one blade of the rotationally symmetric fan against the actual cowl mesh.
  await page.evaluate(() => {
    const { Raycaster, Vector3, Matrix4, DoubleSide } = window.SHOWCASE_THREE.THREE;
    window.checkClearance = () => {
      const blade = window.viewerProbe.parts.get('fan').getObjectByProperty('isInstancedMesh', true);
      const shell = window.viewerProbe.parts.get('nacelle').getObjectByName('composite-cowling');
      shell.updateWorldMatrix(true, false);
      blade.updateWorldMatrix(true, false);
      const matrix = new Matrix4();
      blade.getMatrixAt(0, matrix);
      const ray = new Raycaster(), point = new Vector3();
      const positions = blade.geometry.attributes.position;
      const side = shell.material.side;
      shell.material.side = DoubleSide;
      try {
        for (let i = 0; i < positions.count; i++) {
          point.fromBufferAttribute(positions, i).applyMatrix4(matrix).applyMatrix4(blade.matrixWorld);
          ray.ray.origin.set(point.x, 0, 0);
          ray.ray.direction.set(0, point.y, point.z).normalize();
          const [wall] = ray.intersectObject(shell, false);
          if (wall && wall.distance <= Math.hypot(point.y, point.z)) return false;
        }
        return true;
      } finally { shell.material.side = side; }
    };
  });
  for (const progress of [.01, .1, .2, .26, .4, .7, .99]) {
    await set('#scrub', progress);
    assert.ok(await page.evaluate(() => window.checkClearance()), `fan clearance at ${progress}`);
  }
  await set('#scrub', 0);
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(() => {
    document.querySelector('[data-view="side"]').click();
    const slider = document.querySelector('#explode');
    slider.value = 1;
    slider.dispatchEvent(new Event('input'));
  });
  await page.waitForFunction(() => {
    const {camera, controls} = window.viewerProbe;
    return camera.position.clone().sub(controls.target).normalize().z > .999999;
  });
  const outside = await page.evaluate(() => {
    const {camera, parts} = window.viewerProbe;
    const {Box3, Vector3} = window.SHOWCASE_THREE.THREE;
    return [...parts].filter(([, part]) => {
      const box = new Box3().setFromObject(part);
      for (const x of [box.min.x,box.max.x]) for (const y of [box.min.y,box.max.y]) {
        for (const z of [box.min.z,box.max.z]) {
          const p = new Vector3(x,y,z).project(camera);
          if (Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z)) > 1) return true;
        }
      }
      return false;
    }).map(([id]) => id);
  });
  assert.deepEqual(outside, []);
  await shot('narrow-side');
  await page.setViewportSize({width:1280,height:720});
  await set('#explode',0);
  await page.evaluate(() => window.__showcase.view('isometric'));
  let previous = original.map(() => 0);
  for (const f of [.25,.5,.75,1]) {
    await set('#explode', f);
    assert.equal(await page.evaluate(() => window.__showcase.disassembly().factor), f);
    const current = await snapshot();
    previous = current.map((r,i) => {
      const distance = Math.hypot(...r.position.map((v,j) => v-original[i].position[j]));
      assert.ok(distance > previous[i], r.id); return distance;
    });
  }
  assert.deepEqual(await page.evaluate(() => {
    const boxes = [...window.viewerProbe.parts].map(([id,p]) => [id,new window.SHOWCASE_THREE.THREE.Box3().setFromObject(p)]);
    return boxes.flatMap(([id,b],i) => boxes.slice(i+1).filter(([,other]) => b.intersectsBox(other)).map(([other]) => [id,other]));
  }), []);
  await shot('exploded');
  await checkSelectableParts(page);

  await set('#explode',0); assert.deepEqual(await snapshot(),original);
  let prior = original;
  for (let step = 1; step <= 11; step++) {
    await page.locator('#next').click();
    await page.waitForFunction(s => window.__showcase.disassembly().progress === s,step);
    const state = await snapshot();
    const removed = state.filter((r,i) => prior[i].visible && !r.visible).map(r => r.id);
    assert.ok(removed.length);
    const names = await page.evaluate(ids => window.TURBOFAN_SPEC.parts.filter(p => ids.includes(p.id)).map(p => p.zh),removed);
    const caption = await page.locator('#caption').innerText();
    assert.deepEqual(caption.split('。')[0].slice(2).split('、').sort(),names.sort());
    if ([1,5,11].includes(step)) await shot(`step-${step}`);
    await page.locator('#prev').click();
    await page.waitForFunction(s => window.__showcase.disassembly().progress === s,step-1);
    assert.deepEqual(await snapshot(),prior);
    await set('#scrub',step); prior = state;
  }
  assert.deepEqual(prior.filter(p => p.visible).map(p => p.id).sort(),['hp-shaft','lp-shaft']);
  await page.locator('#steps').selectOption('9');
  await page.waitForFunction(() => window.__showcase.disassembly().progress === 9);
  await page.locator('#play').click();
  await page.waitForFunction(() => window.__showcase.disassembly().progress > 9);
  await page.locator('#play').click();
  assert.equal(await page.evaluate(() => window.__showcase.disassembly().playing),false);
}

async function checkPrinciple(page, outputDir) {
  const canvas = page.locator('canvas');
  await canvas.click();
  const selected = await page.evaluate(() => window.__showcase.selectedPart());
  assert.ok(selected);
  const panel = page.locator('#part-panel');
  for (const field of ['zh', 'en', 'function', 'material', 'principle']) {
    assert.ok(selected[field]?.trim());
    assert.ok((await panel.innerText()).includes(selected[field]));
  }
  const faded = () => page.evaluate(() => [...window.viewerProbe.parts.values()].some(group =>
    group.children.some(mesh => mesh.material?.opacity < 1)));
  assert.equal(await faded(), true);
  const capture = name => page.screenshot({ path: path.join(outputDir, name + '.png') });
  await page.mouse.move(0, 0);
  await capture('panel');
  await page.keyboard.press('Escape');
  assert.equal(await panel.isVisible(), false);
  assert.equal(await faded(), false);
  await canvas.click();
  await canvas.click({ position: { x: 5, y: 5 } });
  assert.equal(await panel.isVisible(), false);
  await page.locator('#principle').click();
  const state = () => page.evaluate(() => window.__showcase.principle());
  const active = await state();
  assert.ok(active.lowRate > 0 && active.highRate > active.lowRate);
  assert.deepEqual(active.flowPaths, ['bypass', 'core']);
  const samples = await page.evaluate(async () => {
    const meshes = ['fan-rotor-1', 'hpc-rotor-1', 'hpc-stator-1']
      .map(name => window.viewerProbe.scene.getObjectByName(name));
    const frames = [];
    for (let i = 0; i < 4; i++) {
      await new Promise(requestAnimationFrame);
      frames.push(meshes.map(mesh => mesh.rotation.x));
    }
    return frames;
  });
  for (const [i, [low, high, stator]] of samples.entries()) {
    assert.equal(Math.abs(stator), 0, `stator moved at frame ${i}`);
    if (i === 0) continue;
    const lowDelta = low - samples[i - 1][0];
    const highDelta = high - samples[i - 1][1];
    assert.ok(highDelta > lowDelta && lowDelta > 0, `spool advancement at frame ${i}`);
    assert.ok(Math.abs(highDelta / lowDelta - active.highRate / active.lowRate) < 1e-5);
  }
  const firstX = await page.evaluate(() => ['core', 'bypass'].map(name =>
    window.viewerProbe.scene.getObjectByName(name).geometry.attributes.position.getX(0)));
  await page.waitForFunction(previous => ['core', 'bypass'].every((name, index) =>
    window.viewerProbe.scene.getObjectByName(name).geometry.attributes.position.getX(0) !== previous[index]),
  firstX);
  const streams = await page.evaluate(() => {
    const length = window.TURBOFAN_SPEC.facts.lengthM.value;
    return Object.fromEntries(['core', 'bypass'].map(name => {
      const positions = window.viewerProbe.scene.getObjectByName(name).geometry.attributes.position;
      const samples = Array.from({ length: positions.count }, (_, i) => ({
        x: positions.getX(i) / length,
        radius: Math.hypot(positions.getY(i), positions.getZ(i))
      }));
      return [name, samples];
    }));
  });
  const radii = (stream, start, end) => {
    const samples = streams[stream].filter(p => p.x >= start && p.x <= end);
    assert.ok(samples.length, `no ${stream} samples between ${start} and ${end}`);
    return samples.map(p => p.radius);
  };
  // The streams share an intake radius, then pass on opposite sides of the booster.
  const intake = [...radii('core', -0.1, 0.12), ...radii('bypass', -0.1, 0.12)];
  assert.ok(Math.max(...intake) - Math.min(...intake) < 0.01);
  assert.ok(Math.max(...radii('core', 0.32, 0.40)) < Math.min(...intake));
  assert.ok(Math.min(...radii('bypass', 0.32, 0.40)) > Math.max(...intake));
  // build_engine.py: tightest inner skirt radius is 0.337 m, widest cone is 0.20 m.
  const passage = radii('core', 0.906, 0.99);
  assert.ok(passage.every(r => r > 0.20 && r < 0.337), 'core flow crosses nozzle geometry');
  assert.ok(Math.min(...radii('core', 1.12, 1.18)) > Math.max(...passage));
  await capture('principle');
  await page.locator('#principle').click();
  assert.equal((await state()).active, false);
  await page.locator('#section').click();
  assert.equal((await state()).sectionCut, true);
  await capture('section');
  await page.locator('#section').click();
  assert.equal((await state()).sectionCut, false);
}

async function checkKeyboardAndTouch(page) {
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => window.__showcase.disassembly().progress === 1);
  await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => window.__showcase.disassembly().progress === 0);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__showcase.disassembly().progress > 0);
  await page.keyboard.press('Space');
  assert.equal(await page.evaluate(() => window.__showcase.disassembly().playing), false);
  await page.keyboard.press('r');
  await page.setViewportSize({width: 390, height: 844});
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', {enabled: true});
  async function tap(selector) {
    const control = page.locator(selector);
    await control.scrollIntoViewIfNeeded();
    const box = await control.boundingBox();
    const point = {x: box.x + box.width / 2, y: box.y + box.height / 2};
    await session.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [point]});
    await session.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  }
  await tap('canvas');
  assert.ok(await page.evaluate(() => window.__showcase.selectedPart()));
  await tap('#principle');
  await tap('#section');
  assert.ok(await page.evaluate(() => window.__showcase.principle().active && window.__showcase.principle().sectionCut));
  await tap('#next');
  await page.waitForFunction(() => window.__showcase.disassembly().progress === 1);
  await page.locator('#explode').focus();
  await page.keyboard.press('r');
  assert.deepEqual(await page.evaluate(() => window.__showcase.disassembly()), {factor: 0, progress: 0, playing: false});
  assert.equal(await page.evaluate(() => window.__showcase.selectedPart()), null);
  assert.equal(await page.evaluate(() => window.__showcase.principle().active), false);
  assert.equal(await page.evaluate(() => window.__showcase.principle().sectionCut), false);
  const slider = page.locator('#explode');
  await tap('[data-view="rear"]');
  await slider.fill('0.5');
  assert.equal(await page.evaluate(() => window.__showcase.disassembly().factor), 0.5);
  await page.waitForFunction(() => {
    const { camera, controls } = window.viewerProbe;
    return camera.position.clone().sub(controls.target).normalize().x > 0.99999;
  });
  await slider.focus();
  await page.keyboard.press('r');
  assert.equal(await slider.inputValue(), '0');
  assert.equal(await page.evaluate(() => window.__showcase.disassembly().factor), 0);
  await page.waitForFunction(() => {
    const { camera, controls } = window.viewerProbe;
    const isometric = new window.SHOWCASE_THREE.THREE.Vector3(-0.64, 0.35, 1).normalize();
    return camera.position.clone().sub(controls.target).normalize().distanceTo(isometric) < 1e-5;
  });
  await session.detach();
  await page.setViewportSize({width: 1280, height: 720});
}

async function checkSelectableParts(page) {
  for (const id of await page.evaluate(() => window.__showcase.parts())) {
    const hit = await page.evaluate(id => {
      const {camera, renderer, parts} = window.viewerProbe;
      const {Vector3, Matrix4} = window.SHOWCASE_THREE.THREE;
      const rect = renderer.domElement.getBoundingClientRect();
      const meshes = [];
      parts.get(id).traverse(object => { if (object.isMesh) meshes.push(object); });
      for (const mesh of meshes) {
        const vertices = mesh.geometry.attributes.position;
        const instance = new Matrix4();
        if (mesh.isInstancedMesh) mesh.getMatrixAt(0, instance);
        for (let i = 0; i < vertices.count; i += Math.max(1, Math.floor(vertices.count / 64))) {
          const point = new Vector3().fromBufferAttribute(vertices, i)
            .applyMatrix4(instance).applyMatrix4(mesh.matrixWorld).project(camera);
          const x = rect.left + (point.x + 1) * rect.width / 2;
          const y = rect.top + (1 - point.y) * rect.height / 2;
          if (window.__showcase.hover(x, y) === id) return true;
        }
      }
      return false;
    }, id);
    assert.ok(hit, `exploded assembly can be picked: ${id}`);
  }
  await page.evaluate(() => window.__showcase.hover(-1, -1));
}

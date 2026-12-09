const assert = require('node:assert/strict');
const path = require('node:path');

module.exports = async (page, outputDir) => {
  assert.equal(new URL(page.url()).protocol, 'file:');
  await page.waitForFunction(() => window.__showcase?.ready);
  await page.evaluate(() => window.registerFeature(context => { window.viewerProbe = context; }));

  const listed = await page.evaluate(() => window.__showcase.parts());
  const expected = await page.evaluate(() => {
    const binary = atob(window.TURBOFAN_GLTF);
    const length = new DataView(Uint8Array.from(binary.slice(12, 16), c => c.charCodeAt(0)).buffer)
      .getUint32(0, true);
    const gltf = JSON.parse(binary.slice(20, 20 + length));
    const names = new Set(gltf.nodes.map(node => node.name));
    return window.TURBOFAN_SPEC.parts.filter(part => names.has(part.id)).map(part => part.id);
  });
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
  await page.mouse.move(0, 0);
  await page.screenshot({ path: path.join(outputDir, 'assembled.png') });
  const perf = await page.evaluate(() => window.__showcase.perf());
  assert.ok(perf.drawCalls > 0 && perf.drawCalls <= 300);
  assert.ok(Number.isFinite(perf.fps) && perf.fps > 0);
  console.log('Assembled turbofan in headless Chromium (SwiftShader):', listed.length, 'parts;', perf);
};

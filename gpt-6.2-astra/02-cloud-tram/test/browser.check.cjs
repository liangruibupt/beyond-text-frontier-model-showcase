const path = require('node:path');
const assert = require('node:assert/strict');

module.exports = async (page, outputDir) => {
  assert.equal(new URL(page.url()).protocol, 'file:');
  await page.waitForFunction(() => window.__showcase?.ready);
  const result = await page.evaluate(() => {
    const { step, track } = window.__showcase;
    const ticks = [];
    const detach = window.CloudTramGame.registerSystem(dt => ticks.push(dt));
    step(4);
    detach();
    step(1);
    const sections = new Set();
    for (let d = 0; d < track.length; d++) sections.add(track.sectionAt(d));
    return { ticks, sections: [...sections], startSpeed: track.safeSpeedAt(0) };
  });
  assert.deepEqual(result.ticks, Array(4).fill(1 / 60));
  assert.equal(result.sections.length, 5);
  assert.ok(result.startSpeed > 0);

  await require('./drive.check.cjs')(page, outputDir);
  await require('./stations.check.cjs')(page, outputDir);
  await require('./workshop.check.cjs')(page, outputDir);
  await page.reload();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.evaluate(() => window.__showcase.tram.camera), 'overview');
  await page.evaluate(() => window.__showcase.world.timeOfDay(1));
  await page.mouse.move(640, 360);
  await page.mouse.wheel(0, 10000);
  await page.waitForFunction(() => {
    const { camera, controls } = window.CloudTramGame;
    return Math.abs(camera.position.distanceTo(controls.target) - controls.maxDistance) < 0.01;
  });
  const backgroundPixels = await page.evaluate(() => {
    window.__showcase.step(0);
    const gl = document.querySelector('canvas').getContext('webgl2');
    const width = gl.drawingBufferWidth;
    const row = new Uint8Array(width * 4);
    gl.readPixels(0, Math.floor(gl.drawingBufferHeight * 0.95), width, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
    const background = window.CloudTramGame.scene.background.getHex();
    let matches = 0;
    for (let i = 0; i < row.length; i += 4) {
      const rgb = (row[i] << 16) | (row[i + 1] << 8) | row[i + 2];
      if (rgb === background) matches++;
    }
    return matches;
  });
  assert.equal(backgroundPixels, 0, 'Upper night sky exposes the scene background at maximum zoom-out');
  await page.screenshot({ path: path.join(outputDir, 'night-max-zoom.png') });
};

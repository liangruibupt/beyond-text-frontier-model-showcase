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

  await checkRide(page, outputDir);
  await page.reload();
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

async function checkRide(page, output) {
  await page.screenshot({ path: path.join(output, 'G7-departure.png') });
  const fps = await page.evaluate(() => new Promise(resolve => {
    let first, frames = 0;
    function sample(now) {
      first ??= now;
      if (frames === 30) resolve(frames * 1000 / (now - first));
      else { frames++; requestAnimationFrame(sample); }
    }
    requestAnimationFrame(sample);
  }));
  console.log('Departure FPS (30 frame intervals, 1280x720 Chromium SwiftShader):', fps.toFixed(1));

  // Observe the actual oscillators while the regular controls drive the tram.
  await page.evaluate(() => {
    const NativeAudio = window.AudioContext;
    window.AudioContext = class extends NativeAudio {
      constructor() {
        super();
        window.audioSuspended = this.suspend();
        window.releaseAudio = () => super.resume();
      }
      resume() { return Promise.resolve(); }
    };
    window.sounds = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      window.sounds.push({ hz: this.frequency.value, distance: window.__showcase.tram.distance, phase: window.__showcase.stations.phase });
      return start.apply(this, args);
    };
  });
  const mute = page.locator('#mute');
  await page.keyboard.down('w');
  await page.evaluate(() => window.audioSuspended);
  const speed = await page.evaluate(() => {
    window.__showcase.step(150);
    return window.__showcase.tram.speedKmh;
  });
  assert.ok(speed > 0);
  assert.equal(await page.evaluate(() => window.sounds.length), 0);
  await page.evaluate(() => window.releaseAudio());
  await page.evaluate(() => window.__showcase.step(2));
  assert.deepEqual(await page.evaluate(() => window.sounds.filter(s => s.hz !== 150).map(s => s.hz)), [1046]);
  const brake = await page.evaluate(() => {
    const { comfort, step, tram } = window.__showcase;
    const initial = comfort.comfort;
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS' }));
    step(45);
    dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyS' }));
    return { loss: comfort.comfort < initial, acceleration: tram.acceleration,
      message: document.querySelector('#notice').textContent };
  });
  assert.ok(brake.loss && brake.acceleration < -3);
  assert.match(brake.message, /Streak broken/);

  const losses = await page.evaluate(() => {
    const { track, comfort, tram, step, world } = window.__showcase;
    let previous = comfort.comfort;
    const seen = { wind: false, curve: false };
    const detach = window.CloudTramGame.registerSystem(() => {
      if (comfort.comfort < previous) {
        if (comfort.road === 'Crosswind') seen.wind = true;
        if (track.sectionAt(tram.distance) === 'banked-curve' &&
            tram.speedKmh > track.safeSpeedAt(tram.distance)) seen.curve = true;
      }
      previous = comfort.comfort;
    });
    for (let i = 0; i < 300 && !seen.curve; i++) step(6);
    world.timeOfDay(1);
    step(0);
    detach();
    return { ...seen, section: track.sectionAt(tram.distance) };
  });
  assert.ok(losses.curve);
  assert.equal(losses.section, 'banked-curve');
  await page.screenshot({ path: path.join(output, 'G7-night-curve.png') });
  const ride = await page.evaluate(() => {
    const { comfort, stations, step } = window.__showcase;
    let windLoss = false, previous = comfort.comfort;
    const detach = window.CloudTramGame.registerSystem(() => {
      if (comfort.road === 'Crosswind' && comfort.comfort < previous) windLoss = true;
      previous = comfort.comfort;
    });
    for (let i = 0; i < 300 && stations.phase === 'driving'; i++) step(12);
    const arrivalPhase = stations.phase;
    detach();
    return { windLoss, arrivalPhase, sounds: window.sounds };
  });
  assert.ok(losses.wind || ride.windLoss);
  const joints = ride.sounds.filter(sound => sound.hz === 150);
  assert.ok(joints.length > 3);
  assert.ok(Math.abs(joints[2].distance - joints[1].distance - 4) < 0.4);
  assert.equal(ride.arrivalPhase, 'opening');
  assert.deepEqual(ride.sounds.filter(s => s.phase === 'driving' && s.hz !== 150).map(s => s.hz), [1046]);
  assert.deepEqual(ride.sounds.filter(s => s.phase === 'opening').map(s => s.hz), [880, 660, 495]);
  await page.evaluate(() => {
    const { stations, step } = window.__showcase;
    for (let i = 0; i < 20 && stations.phase !== 'closing'; i++) step(30);
  });
  assert.deepEqual(await page.evaluate(() => window.sounds.filter(s => s.phase === 'closing').map(s => s.hz)), [660, 495]);

  await mute.click();
  assert.equal(await mute.getAttribute('aria-pressed'), 'true');
  const muted = await page.evaluate(() => {
    const before = window.sounds.length;
    window.__showcase.step(300);
    return { silent: window.sounds.length === before, speed: window.__showcase.tram.speedKmh };
  });
  assert.ok(muted.silent && muted.speed > 0);
  const beforeUnmute = await page.evaluate(() => window.sounds.length);
  await mute.click();
  assert.equal(await mute.getAttribute('aria-pressed'), 'false');
  const resumed = await page.evaluate(before => {
    window.__showcase.step(60);
    return window.sounds.slice(before).map(s => s.hz);
  }, beforeUnmute);
  assert.ok(resumed.length > 0 && resumed.every(hz => hz === 150));
  await page.keyboard.up('w');
}

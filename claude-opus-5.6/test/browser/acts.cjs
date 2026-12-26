const assert = require('node:assert/strict');
const path = require('node:path');
const { DURATION, ACTS } = require('../../01-qianli-jiangshan/contracts/timeline.js');
const { cameraPose, MARGIN } = require('../../01-qianli-jiangshan/camera.js');
const { sampleHeight } = require('../../01-qianli-jiangshan/terrain.js');

const MOMENTS = [['rushan', 20], ['shenyou', 90], ['guiyin', 160]];

// Saves a screenshot and makes sure there is a picture above the controls, not a flat colour.
async function shoot(page, file) {
  const jpeg = await page.screenshot({ path: file, quality: 80 });
  const colours = await page.evaluate(async base64 => {
    const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes]));
    const context = new OffscreenCanvas(image.width, image.height / 2).getContext('2d');
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height / 2);
    const found = new Set();
    for (let i = 0; i < data.length; i += 4) found.add(data[i] >> 3 << 10 | data[i + 1] >> 3 << 5 | data[i + 2] >> 3);
    return found.size;
  }, jpeg.toString('base64'));
  assert.ok(colours > 200, `${path.basename(file)} is not blank: ${colours} colours`);
  return `${path.basename(file)} ${Math.round(jpeg.length / 1024)} KB, ${colours} colours`;
}

function assertCamera({ time, camera, clearance }) {
  const { position, target, roll, fov } = cameraPose(time);
  const near = (name, actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${name} at ${time} s is ${actual}, expected ${expected}`);
  for (const axis of ['x', 'y', 'z']) {
    near(`camera ${axis}`, camera.position[axis], position[axis]);
    near(`target ${axis}`, camera.target[axis], target[axis]);
  }
  near('roll', camera.roll, roll);
  near('fov', camera.fov, fov);
  near('clearance', clearance, position.y - sampleHeight(position.x, position.z));
  assert.ok(clearance >= MARGIN, `clearance at ${time} s is ${clearance}, below ${MARGIN}`);
}

// Stops in each act, compares the page with the modules run in Node, and operates every control there.
// Expects the start overlay to have been clicked already, so that sound is available.
module.exports = async function checkActs(page, output) {
  const state = () => page.evaluate(() => __showcase.getState());
  const isPlaying = value => page.waitForFunction(value => {
    const { playing, score } = __showcase.getState();
    return playing === value && score.playing === value;
  }, value);
  const shown = () => page.evaluate(() => ({
    act: document.querySelector('#acts [aria-current=true]').dataset.act,
    time: scrubber.valueAsNumber,
    clock: clock.textContent,
    play: play.textContent
  }));
  await page.setViewportSize({ width: 960, height: 540 });

  for (const [act, t] of MOMENTS) {
    const { start, name } = ACTS.find(({ id }) => id === act);
    const [first, again] = await page.evaluate(t => {
      __showcase.pause();
      const first = __showcase.seek(t);
      __showcase.seek(180 - t);
      __showcase.renderFrameAt(t); // so that the screenshot below shows this moment
      return [first, __showcase.seek(t)];
    }, t);
    assert.deepEqual(again, first, `seek(${t}) always gives the same state`);
    assert.deepEqual([first.time, first.act, first.playing], [t, act, false]);
    assert.deepEqual(first.score, { time: t, playing: false, audio: 'running' });
    assertCamera(first);

    await page.waitForSelector('#hud', { state: 'visible' }); // renderFrameAt hid it until the next frame
    await page.waitForFunction(t => scrubber.valueAsNumber === t && getComputedStyle(hud).opacity === '1', t);
    const clock = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} / 3:00`;
    assert.deepEqual(await shown(), { act, time: t, clock, play: '播放' });
    for (const control of ['#play', '#scrubber', '#mute', '#volume', ...ACTS.map(({ id }) => `#acts [data-act=${id}]`)]) {
      assert.ok(await page.isVisible(control) && await page.isEnabled(control), `${control} is usable at ${t} s`);
    }
    const picture = await shoot(page, path.join(output, `act-${act}.jpg`));

    await page.click('#play');
    await isPlaying(true);
    await page.waitForFunction(t => __showcase.getState().time > t + 0.3, t);
    const moving = await state();
    assert.deepEqual([moving.act, moving.playing, moving.score.playing], [act, true, true]);
    assert.ok(Math.abs(moving.score.time - moving.time) < 0.15, `score is at ${moving.score.time}, film at ${moving.time}`);
    assertCamera(moving);
    assert.notDeepEqual(moving.camera.position, first.camera.position, 'the camera flies while playing');
    await page.mouse.move(300, 200);
    await page.click('#play');
    await isPlaying(false);
    const paused = await state();
    assert.deepEqual([paused.act, paused.score.time], [act, paused.time]);

    await page.locator('#volume').fill('0.35');
    await page.click('#mute');
    const muted = await state();
    assert.deepEqual([muted.volume, muted.muted], [0.35, true]);
    await page.click('#mute');
    assert.equal((await state()).muted, false);
    await page.locator('#volume').fill('0.8');
    assert.equal((await state()).volume, 0.8);

    await page.locator('#scrubber').fill(String(t + 5));
    const scrubbed = await state();
    assert.deepEqual([scrubbed.time, scrubbed.score.time, scrubbed.playing], [t + 5, t + 5, false]);
    await page.click(`#acts [data-act=${act}]`);
    await isPlaying(true);
    const jumped = await state();
    assert.ok(jumped.act === act && jumped.time >= start && jumped.time < t, `${name} jumps to ${jumped.time}`);
    await page.evaluate(() => __showcase.pause());
    console.log(`${act} at ${t} s: state, camera, score and controls agree, clearance ${first.clearance.toFixed(1)} (margin ${MARGIN}); ${picture}`);
  }

  // The film must reach its last frame by itself and then hold it.
  await page.evaluate(() => {
    __showcase.renderFrameAt(180);
    window.lastFrame = view.toDataURL();
    __showcase.seek(179);
    __showcase.play();
  });
  const atRest = () => __showcase.getState().time === 180 && view.toDataURL() === window.lastFrame;
  await page.waitForFunction(atRest);
  const ended = await state();
  assert.deepEqual([ended.time, ended.act, ended.playing, ended.score.playing], [DURATION, 'guiyin', false, false]);
  assertCamera(ended);
  await page.waitForTimeout(1500);
  assert.deepEqual(await state(), ended, 'the state holds at the end');
  assert.equal(await page.evaluate(atRest), true, 'the last picture holds');
  assert.deepEqual(await shown(), { act: 'guiyin', time: DURATION, clock: '3:00 / 3:00', play: '重播' });
  await page.waitForFunction(() => getComputedStyle(hud).opacity === '0');
  console.log(`ending: settles on the frame for 180 s and holds; ${await shoot(page, path.join(output, 'ending.jpg'))}`);
  await page.evaluate(() => __showcase.seek(0));
};

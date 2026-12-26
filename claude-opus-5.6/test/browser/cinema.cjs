const assert = require('node:assert/strict');
const path = require('node:path');

// Uses the page as a viewer would: start overlay, controls, ending, then frame stepping.
module.exports = async function checkCinema(page, output) {
  const state = () => page.evaluate(() => __showcase.getState());
  const inSync = () => page.waitForFunction(() => {
    const { time, score } = __showcase.getState();
    return score.playing && Math.abs(score.time - time) < 0.15;
  });

  for (const [width, height] of [[1000, 1000], [1600, 500], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    const box = await page.locator('.stage').boundingBox();
    assert.ok(Math.abs(box.width / box.height - 16 / 9) < 0.01, `16:9 at ${width}x${height}`);
    assert.ok(Math.abs(box.x * 2 + box.width - width) < 2 && Math.abs(box.y * 2 + box.height - height) < 2, 'centred');
    assert.ok(Math.abs(box.width - width) < 1 || Math.abs(box.height - height) < 1, 'fills the window');
  }

  await page.evaluate(() => { __showcase.pause(); __showcase.seek(0); });
  await page.waitForSelector('#start:not(.prompt)');
  await page.screenshot({ path: path.join(output, 'page-start.jpg'), quality: 88 });
  assert.equal((await state()).score.audio, 'locked');
  await page.click('#start');
  await inSync();
  assert.equal(await page.isVisible('#start'), false);

  for (const [name, act, start] of [['归隐', 'guiyin', 135], ['入山', 'rushan', 0], ['神游', 'shenyou', 55]]) {
    await page.click(`#acts button:text("${name}")`);
    await inSync();
    const { time, ...jumped } = await state();
    assert.equal(jumped.act, act);
    assert.ok(time >= start && time < start + 30, `${name} is at ${time}`);
  }
  await page.keyboard.press('Space');
  const held = await state();
  assert.deepEqual([held.playing, held.act], [false, 'shenyou'], 'Space pauses after an act button was clicked');
  await page.focus('#play');
  await page.keyboard.press('Space');
  assert.equal((await state()).playing, true, 'Space presses a button focused from the keyboard');
  // The focus keeps the idle controls visible until the mouse takes it away; that click must still count.
  await page.waitForSelector('body.idle');
  await page.click('#mute');
  assert.equal((await state()).muted, true, 'the first click after a pause reaches its button');
  await page.click('#mute');
  await page.locator('#scrubber').fill('100');
  await inSync();
  assert.ok((await state()).time >= 100);

  const hudOpacity = value => page.waitForFunction(value => getComputedStyle(hud).opacity === value, value);
  await hudOpacity('0');
  await page.mouse.move(300, 300);
  await hudOpacity('1');
  await page.click('#play');
  const paused = await state();
  assert.deepEqual([paused.playing, paused.score.playing, paused.score.time], [false, false, paused.time]);
  await page.screenshot({ path: path.join(output, 'page-hud.jpg'), quality: 88 });

  await page.evaluate(() => { __showcase.seek(179); __showcase.play(); });
  await page.waitForFunction(() => __showcase.getState().time === 180);
  await page.waitForTimeout(500);
  const ended = await state();
  assert.deepEqual([ended.time, ended.playing, ended.score.playing], [180, false, false]);
  await hudOpacity('0');
  await page.screenshot({ path: path.join(output, 'page-ending.jpg'), quality: 88 });
  await page.mouse.move(310, 310);
  await page.click('#play');
  await inSync();
  assert.ok((await state()).time < 60, 'replays from the start');

  const frames = await page.evaluate(() => {
    const canvas = document.getElementById('view');
    const frame = t => ({ state: __showcase.renderFrameAt(t), pixels: canvas.toDataURL() });
    const [first, other, again] = [frame(106), frame(180), frame(106)];
    return {
      state: first.state,
      size: [canvas.width, canvas.height],
      sameState: JSON.stringify(first.state) === JSON.stringify(again.state),
      samePixels: first.pixels === again.pixels,
      changed: first.pixels !== other.pixels,
      hud: getComputedStyle(document.getElementById('hud')).display
    };
  });
  const { ready, playing, time } = frames.state;
  assert.deepEqual([ready, playing, time], [true, false, 106]);
  assert.deepEqual(frames.size, [1920, 1080]);
  assert.deepEqual([frames.sameState, frames.samePixels, frames.changed, frames.hud], [true, true, true, 'none']);
  await page.evaluate(() => __showcase.seek(0));
  console.log('cinema: start gesture, act jumps, scrubbing, mute, HUD hiding, ending and replay work; stepped frames are pixel-identical');
};

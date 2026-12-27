// Opens the finished page from file:// in headless Chromium and checks the picture, the hooks and the controls.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const pageUrl = pathToFileURL(path.resolve(__dirname, '../../../01-qianli-jiangshan-threejs/index.html')).href;
const VIEWPORT = { width: 960, height: 540 };

// Runs in the page: draws t, returns the state, a hash of every pixel and the spread of brightness.
async function frameAt(t) {
  const { lastFrameMs, ...state } = window.__qj.seek(t);
  const canvas = document.querySelector('#view');
  const copy = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d');
  copy.drawImage(canvas, 0, 0);
  const { data } = copy.getImageData(0, 0, canvas.width, canvas.height);
  let [hash, sum, squares] = [2166136261, 0, 0];
  for (let i = 0; i < data.length; i++) hash = Math.imul(hash ^ data[i], 16777619);
  for (let i = 0; i < data.length; i += 4) {
    const light = (data[i] + data[i + 1] + data[i + 2]) / 3;
    sum += light;
    squares += light * light;
  }
  const count = data.length / 4;
  return { state, hash, mean: sum / count, deviation: Math.sqrt(squares / count - (sum / count) ** 2), lastFrameMs };
}

async function openPage(browser, init) {
  const page = await browser.newPage({ viewport: VIEWPORT });
  const [errors, remote, warnings] = [[], [], []];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => ({ error: errors, warning: warnings })[message.type()]?.push(message.text()));
  page.on('request', request => { if (!/^(file|data|blob):/.test(request.url())) remote.push(request.url()); });
  if (init) await page.addInitScript(init);
  await page.goto(pageUrl);
  return { page, errors, remote, warnings };
}

async function main() {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const { page, errors, remote, warnings } = await openPage(browser);
    await page.waitForFunction(() => window.__qj, null, { polling: 100, timeout: 60000 });
    const state = () => page.evaluate(() => window.__qj.getState());
    const report = () => page.evaluate(() => window.__qj.report());
    const shot = name => page.screenshot({ path: path.join(__dirname, name), type: 'jpeg', quality: 80 });

    // Picture: not blank, and the same for the same time whatever was drawn before
    for (const quality of ['high', 'low']) {
      const { throughput, features, approximations, ...detail } = await page.evaluate(q => { window.__qj.setQuality(q); return window.__qj.report(); }, quality);
      console.log(`\n${quality}: ${JSON.stringify(detail)}`);
      const times = [0, 20, 55, 90, 135, 165, 180];
      const first = [];
      for (const t of times) {
        const frame = await page.evaluate(frameAt, t);
        console.log(`  t=${t} ${frame.state.act} clearance ${frame.state.clearance.toFixed(1)} brightness ${frame.mean.toFixed(1)} ± ${frame.deviation.toFixed(1)}, ${frame.lastFrameMs.toFixed(0)} ms`);
        assert.ok(frame.deviation > 10, `the frame at ${t} is blank`);
        assert.ok(frame.state.clearance >= 25);
        first.push(frame);
      }
      assert.equal(new Set(first.map(({ hash }) => hash)).size, times.length, 'every time has its own picture');
      for (const i of [5, 1, 3]) {
        const { state: again, hash } = await page.evaluate(frameAt, times[i]);
        assert.deepEqual(again, first[i].state);
        assert.equal(hash, first[i].hash, `pixels at ${times[i]} repeat exactly`);
      }
      console.log('  state and every pixel repeat for 165, 20 and 90 s, drawn in another order');
      const { terrain, cloudLayers, craneCount, bloom, pixelRatio } = await report();
      if (quality === 'high') {
        assert.deepEqual([terrain.vertices, cloudLayers, craneCount, bloom], [394497, 6, 24, true]);
        console.log(`  features: ${features.join('; ')}`);
      } else assert.deepEqual([terrain.vertices, cloudLayers, craneCount, bloom, pixelRatio], [55777, 3, 8, false, 1]);
    }

    // Live playback at low quality, for the measured throughput
    await page.evaluate(() => { window.__qj.seek(150); window.__qj.play(); });
    await page.waitForFunction(() => window.__qj.report().throughput.frames >= 10, null, { polling: 250, timeout: 120000 });
    await page.evaluate(() => window.__qj.pause());
    console.log(`\nlive playback, low, 960x540, software GL: ${JSON.stringify((await report()).throughput)}`);

    // Step mode
    await page.evaluate(() => window.__qj.seek(170));
    const stepped = await page.evaluate(() => { window.__qj.step(); return window.__qj.step(); });
    assert.deepEqual([stepped.time, stepped.stepping, stepped.playing], [5102 / 30, true, false]);

    // Controls, by mouse and by keyboard
    await page.click('#acts button:nth-child(3)');
    assert.equal((await state()).time, 135);
    await page.waitForFunction(() => document.querySelector('#acts [aria-current=true]').textContent === '归隐');
    await page.locator('#scrubber').fill('172');
    assert.equal((await state()).time, 172);
    await page.click('#mute');
    assert.equal((await state()).muted, true);
    await page.locator('#volume').fill('0.5');
    assert.deepEqual([(await state()).volume, (await state()).muted], [0.5, false]);
    await page.keyboard.press('3');
    await page.keyboard.press('ArrowRight');
    assert.deepEqual([(await state()).time, (await state()).volume], [135, 0.55], 'the volume slider keeps its arrows');
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press('ArrowRight');
    assert.equal((await state()).time, 140);
    await page.keyboard.press('1');
    await page.keyboard.press('Space');
    assert.deepEqual([(await state()).playing, (await state()).act], [true, 'rushan']);
    const opacity = () => page.evaluate(() => Number(getComputedStyle(document.querySelector('#hud')).opacity));
    await page.mouse.move(480, 100);
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#hud')).opacity === '0', null, { polling: 250 });
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#hud')).opacity === '1', null, { polling: 250 });
    assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid');
    await page.evaluate(() => { document.activeElement.blur(); window.__qj.pause(); });
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#hud')).opacity === '1', null, { polling: 250 });
    assert.equal(await opacity(), 1);
    const audio = (await state()).audio;
    assert.equal(audio, 'running');
    await page.click('#quality');
    await page.waitForFunction(() => window.__qj.getState().quality === 'high', null, { polling: 100 });
    assert.equal((await state()).terrainVertices, 394497);
    await page.waitForFunction(() => document.querySelector('#status').textContent === '');
    console.log('controls: act buttons, scrubber, volume, mute, quality, keyboard, focus and fading all respond');

    // Screenshots
    await page.evaluate(() => window.__qj.seek(20));
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => document.querySelector('#clock').textContent.startsWith('0:20'));
    await shot('hud-20s.jpg');
    await page.click('summary');
    await page.waitForFunction(() => document.querySelector('#stats').textContent.includes('394,497'));
    assert.equal(await page.locator('#approximations li:visible').count(), 4);
    await page.evaluate(() => window.__qj.seek(165));
    await shot('info-165s.jpg');
    await page.click('summary');
    await page.addStyleTag({ content: '#hud { display: none; }' });
    await page.evaluate(() => window.__qj.seek(66));
    await shot('view-66s.jpg');

    const glError = await page.evaluate(() => document.querySelector('#view').getContext('webgl2').getError());
    console.log(`errors ${JSON.stringify(errors)}, remote requests ${JSON.stringify(remote)}, glError ${glError}`);
    console.log(`warnings: ${[...new Set(warnings.map(text => text.replace(/^\[.*?\]/, '')))].join(' | ') || 'none'}`);
    assert.deepEqual([errors, remote, glError], [[], [], 0]);
    await page.close();

    // A browser without WebGL 2
    const bare = await openPage(browser, () => {
      const { getContext } = HTMLCanvasElement.prototype;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return type === 'webgl2' ? null : getContext.call(this, type, ...rest); };
    });
    await bare.page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('无法显示'));
    console.log(`without WebGL 2: ${await bare.page.textContent('#status')}`);
    assert.equal(await bare.page.evaluate(() => typeof window.__qj), 'undefined');
    await bare.page.screenshot({ path: path.join(__dirname, 'no-webgl2.jpg'), type: 'jpeg', quality: 80 });
    console.log('\nall checks passed');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

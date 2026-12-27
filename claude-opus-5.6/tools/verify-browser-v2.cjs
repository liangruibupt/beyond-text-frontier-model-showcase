// Browser acceptance for the Three.js edition: opens it from file://, uses its controls, measures its live frame
// rate, and photographs it next to the first edition. Rewrites screens/, compare/ and report.json in evidence/v2/.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { ACTS, DURATION, QUALITY } = require('../01-qianli-jiangshan-threejs/timeline.js');
const terrain = require('../01-qianli-jiangshan-threejs/terrain.js');

const root = path.resolve(__dirname, '..');
const EVIDENCE = path.join(root, 'evidence/v2');
const CONTROLS_SIZE = { width: 960, height: 540 }; // small, so that software rendering answers soon
const FILM_SIZE = { width: 1920, height: 1080 };
const LOAD_TIMEOUT = 120000;

// [name, seconds, part of the 1920x1080 picture to keep]
const SCREENS = [
  ['act-1-rushan', 16],
  ['act-2-shenyou', 112],
  ['act-3-guiyin', 165],
  ['closeup-mountains', 75],
  ['closeup-water', 174, { x: 480, y: 540, width: 960, height: 540 }],
  ['closeup-cranes', 160.5, { x: 800, y: 0, width: 960, height: 540 }]
];
const COMPARE_TIMES = [16, 75, 112, 165];

// Problems on any page: thrown errors, console errors, and requests that leave the machine.
function watch(page, problems) {
  page.on('pageerror', error => problems.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') problems.errors.push(message.text()); });
  page.on('request', request => { if (!/^(file|data|blob):/.test(request.url())) problems.remote.push(request.url()); });
  page.on('websocket', socket => problems.remote.push(socket.url()));
}

const open = (page, directory) => page.goto(pathToFileURL(path.join(root, directory, 'index.html')).href);
const getState = page => page.evaluate(() => window.__qj.getState());
const until = (page, condition, argument) =>
  page.waitForFunction(condition, argument, { polling: 100, timeout: LOAD_TIMEOUT });

async function checkControls(page) {
  const contexts = () => page.evaluate(() => window.audioContexts);
  await page.evaluate(() => { window.__qj.play(); window.__qj.pause(); });
  assert.deepEqual([await contexts(), (await getState(page)).audio], [0, 'locked'], 'no sound before a gesture');

  await page.click('#play');
  await until(page, () => window.__qj.getState().audio === 'running');
  assert.equal(await contexts(), 1, 'the gesture opens one AudioContext');
  const started = await getState(page);
  assert.equal(started.playing, true);
  await until(page, from => window.__qj.getState().time > from, started.time);
  await page.click('#play');
  const paused = await getState(page);
  await page.waitForTimeout(500);
  const later = await getState(page);
  assert.deepEqual([paused.playing, later.playing, later.time], [false, false, paused.time], 'paused time stands still');
  console.log(`play and pause: ran to ${paused.time.toFixed(2)} s and held; AudioContext opened by the click, not before`);

  assert.deepEqual(ACTS.map(({ start }) => start), [0, 55, 135]);
  for (const { index, id, start, end } of ACTS.toReversed()) {
    await page.click(`#acts button:nth-child(${index + 1})`);
    const { time, act, actIndex } = await getState(page);
    assert.deepEqual([time, act, actIndex], [start, id, index]);
    await until(page, index => document.querySelector('#acts [aria-current=true]') === document.querySelector('#acts').children[index], index);
    const last = await page.evaluate(t => window.__qj.seek(t).act, end === DURATION ? end : end - 0.001);
    assert.equal(last, id, `${id} lasts until ${end}`);
  }
  console.log('acts: the buttons jump to 0, 55 and 135 s, and each act lasts until the next one starts');

  await page.click('#mute');
  assert.equal((await getState(page)).muted, true);
  await until(page, () => document.querySelector('#mute').getAttribute('aria-pressed') === 'true');
  await page.click('#mute');
  assert.equal((await getState(page)).muted, false);
  await page.locator('#volume').fill('0.35');
  assert.equal((await getState(page)).volume, 0.35);
  assert.equal(await contexts(), 1, 'later gestures reuse the AudioContext');
  console.log('audio: mute, unmute and volume change the state');

  const vertices = [];
  for (const quality of ['high', 'low', 'high']) {
    if (vertices.length) await page.click('#quality');
    await until(page, quality => window.__qj.getState().quality === quality && !document.querySelector('#status').textContent, quality);
    const { terrainVertices } = await getState(page);
    assert.equal(terrainVertices, terrain.describe(quality).vertices);
    vertices.push(terrainVertices);
  }
  assert.ok(vertices[0] > vertices[1]);
  console.log(`quality: the button switches the terrain through ${vertices.join(', ')} vertices`);
}

// Plays live from 10 s. The clock is real time, so a slow machine skips ahead between frames.
async function measure(page, quality) {
  await page.evaluate(quality => { window.__qj.setQuality(quality); window.__qj.seek(10); window.__qj.play(); }, quality);
  await until(page, () => window.__qj.report().throughput.frames >= 10);
  const { report, time } = await page.evaluate(() => ({ time: window.__qj.pause().time, report: window.__qj.report() }));
  assert.deepEqual([report.width, report.height], Object.values(FILM_SIZE));
  assert.deepEqual(report.terrain.resolution, QUALITY[quality].terrainResolution);
  assert.ok(report.throughput.fps > 0 && time < DURATION);
  console.log(`${quality}: ${report.throughput.fps.toFixed(2)} fps live at ${report.width}x${report.height}, `
    + `terrain ${report.terrain.resolution.x} x ${report.terrain.resolution.z} cells`);
  return { ...report, playedSeconds: [10, time] };
}

// Reads the saved file back, so an empty or flat picture on disk fails.
async function checkPicture(page, file, { width, height }) {
  const picture = await page.evaluate(async data => {
    const image = new Image();
    image.src = `data:image/jpeg;base64,${data}`;
    await image.decode();
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    const colours = new Set();
    let [sum, squares] = [0, 0];
    for (let i = 0; i < pixels.length; i += 4) {
      const light = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
      sum += light;
      squares += light * light;
      colours.add(pixels[i] >> 3 << 10 | pixels[i + 1] >> 3 << 5 | pixels[i + 2] >> 3);
    }
    const count = pixels.length / 4;
    return { width: image.width, height: image.height, colours: colours.size, deviation: Math.sqrt(squares / count - (sum / count) ** 2) };
  }, fs.readFileSync(file).toString('base64'));
  const name = path.relative(EVIDENCE, file);
  assert.deepEqual([picture.width, picture.height], [width, height], name);
  assert.ok(picture.deviation > 10 && picture.colours > 200, `${name} is blank: ${JSON.stringify(picture)}`);
  console.log(`${name}: ${width}x${height}, ${picture.colours} colours, brightness spread ${picture.deviation.toFixed(1)}`);
}

async function main() {
  for (const directory of ['screens', 'compare']) {
    fs.rmSync(path.join(EVIDENCE, directory), { recursive: true, force: true });
    fs.mkdirSync(path.join(EVIDENCE, directory), { recursive: true });
  }
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const problems = { errors: [], remote: [] };
    const openPage = async viewport => {
      const page = await browser.newPage({ viewport });
      watch(page, problems);
      return page;
    };
    const pictures = [];
    const shoot = async (page, name, clip) => {
      const file = path.join(EVIDENCE, `${name}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 80, clip });
      pictures.push([file, clip ?? FILM_SIZE]);
      return path.relative(EVIDENCE, file);
    };

    const page = await openPage(CONTROLS_SIZE);
    await page.addInitScript(() => {
      window.audioContexts = 0;
      window.AudioContext = class extends AudioContext {
        constructor(...options) { super(...options); window.audioContexts++; }
      };
    });
    await open(page, '01-qianli-jiangshan-threejs');
    await until(page, () => window.__qj);
    await checkControls(page);

    await page.setViewportSize(FILM_SIZE);
    const quality = {};
    for (const name of ['low', 'high']) quality[name] = await measure(page, name);
    const { features, approximations, toneMapping } = quality.high;
    for (const name in quality) for (const shared of ['features', 'approximations', 'toneMapping']) delete quality[name][shared];

    await page.addStyleTag({ content: '#hud { display: none; }' });
    const screens = [];
    for (const [name, t, clip] of SCREENS) {
      await page.evaluate(t => window.__qj.seek(t), t);
      screens.push({ file: await shoot(page, `screens/${name}`, clip), t, clip });
    }
    const compare = [];
    for (const t of COMPARE_TIMES) {
      const { camera } = await page.evaluate(t => window.__qj.seek(t), t);
      compare.push({ t, threejs: { file: await shoot(page, `compare/${t}s-threejs`), camera } });
    }
    const gpu = await page.evaluate(() => {
      const gl = document.querySelector('#view').getContext('webgl2');
      return { error: gl.getError(), renderer: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL) };
    });
    assert.equal(gpu.error, 0);
    await page.close();

    const baseline = await openPage(FILM_SIZE);
    await open(baseline, '01-qianli-jiangshan');
    await baseline.waitForSelector('#start:enabled', { timeout: LOAD_TIMEOUT });
    for (const row of compare) {
      const { ready, camera } = await baseline.evaluate(t => window.__showcase.renderFrameAt(t), row.t);
      assert.equal(ready, true);
      row.baseline = { file: await shoot(baseline, `compare/${row.t}s-baseline`), camera };
      // The same world from the new edition's camera; the first edition's files stay as they are.
      const clearance = await baseline.evaluate(({ t, camera: { position, target, fov } }) => {
        const { Qianli, THREE } = window;
        const own = Qianli.camera;
        const pose = { position: new THREE.Vector3().copy(position), target: new THREE.Vector3().copy(target), roll: 0, fov };
        Qianli.camera = { ...own, cameraPose: () => pose };
        window.__showcase.renderFrameAt(t);
        Qianli.camera = own;
        return position.y - Qianli.terrain.sampleHeight(position.x, position.z);
      }, { t: row.t, camera: row.threejs.camera });
      assert.ok(clearance > 0, `the camera at ${row.t} s is inside the first edition's terrain`);
      row.baselineFromThreejsCamera = { file: await shoot(baseline, `compare/${row.t}s-baseline-same-camera`), clearance };
    }
    await baseline.close();

    const viewer = await openPage();
    for (const [file, size] of pictures) await checkPicture(viewer, file, size);
    assert.deepEqual(problems, { errors: [], remote: [] });

    const report = {
      environment: { chromium: browser.version(), renderer: gpu.renderer, cpuCores: os.cpus().length, node: process.version },
      note: 'Frame rates are software rendering on this machine and say nothing about a real GPU.',
      quality, toneMapping, features, approximations, screens, compare, problems
    };
    fs.writeFileSync(path.join(EVIDENCE, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
    console.log('verify:v2 passed: no page errors, no console errors, no remote requests');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

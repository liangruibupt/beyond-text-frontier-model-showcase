const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const caseDir = path.join(__dirname, '../01-qianli-jiangshan-threejs');
const { ACTS, DURATION, QUALITY } = require('../01-qianli-jiangshan-threejs/timeline.js');
const { FEATURES, APPROXIMATIONS } = require('../01-qianli-jiangshan-threejs/shaders.js');
const { describe: describeTerrain } = require('../01-qianli-jiangshan-threejs/terrain.js');
const { CLEARANCE } = require('../01-qianli-jiangshan-threejs/camera.js');
const { lookAt, createView } = require('../01-qianli-jiangshan-threejs/scene.js');
const { createFilm, mount } = require('../01-qianli-jiangshan-threejs/app.js');

const html = fs.readFileSync(path.join(caseDir, 'index.html'), 'utf8');

// Stands in for scene.createView: records what it is asked to draw.
function stubView() {
  let quality = 'high';
  const drawn = [];
  return {
    drawn,
    renderAt: t => drawn.push(t),
    setQuality(name) {
      if (!QUALITY[name]) throw new RangeError(name);
      quality = name;
    },
    describe: () => ({ quality, terrain: describeTerrain(quality), width: 960, height: 540, antialiasing: 'none', lastFrameMs: 5 })
  };
}

function setup(options) {
  const view = stubView();
  const clock = { now: 100 };
  return { view, clock, film: createFilm({ view, now: () => clock.now, ...options }) };
}

// Stands in for audio.createPlayer and its context.
function stubAudio() {
  const context = { state: 'suspended', resume: async () => { context.state = 'running'; } };
  const calls = [];
  const score = { time: 0, playing: false };
  const player = {
    play() { calls.push('play'); score.playing = true; },
    pause() { score.playing = false; },
    seek(t) { calls.push(`seek ${t}`); score.time = t; },
    setVolume(value) { score.volume = value; },
    mute(value) { score.muted = value; },
    getState: () => ({ ...score })
  };
  return { context, player, calls, score };
}

test('index.html loads local classic scripts, each after what it needs', () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>/g)].map(([, attributes]) => attributes.trim());
  assert.deepEqual(scripts, [
    'vendor/three-bundle.js', 'contracts/rng.js', 'timeline.js', 'camera.js', 'terrain.js',
    'shaders.js', 'props.js', 'audio.js', 'scene.js', 'app.js'
  ].map(file => `src="${file}"`).concat(''));
  for (const [, file] of html.matchAll(/src="([^"]+)"/g)) assert.ok(fs.existsSync(path.join(caseDir, file)), file);
  assert.doesNotMatch(html, /<link|@import|url\(/);
});

test('the case sources reach for nothing outside the page', () => {
  const sources = fs.readdirSync(caseDir, { recursive: true })
    .filter(file => /\.(js|html)$/.test(file) && !file.startsWith('vendor'));
  assert.ok(sources.length >= 10);
  for (const file of sources) {
    const source = fs.readFileSync(path.join(caseDir, file), 'utf8');
    assert.doesNotMatch(source, /https?:\/\/|\bfetch\(|XMLHttpRequest|\bimport\(|^\s*import\s/m, file);
  }
});

test('the page names every act and every approximation', () => {
  const labels = [...html.matchAll(/<button [^>]*aria-label="([^"]+)"[^>]*>([^<]+)</g)];
  assert.equal(labels.length, ACTS.length);
  ACTS.forEach(({ index, name, start }, i) => {
    const clock = `${Math.floor(start / 60)}:${String(start % 60).padStart(2, '0')}`;
    assert.deepEqual(labels[i].slice(1), [`第 ${index + 1} 幕 ${name}，跳到 ${clock}`, name]);
  });
  assert.equal(html.match(/<ul id="approximations">([^]*?)<\/ul>/)[1].match(/<li>/g).length, APPROXIMATIONS.length);
  assert.match(html, new RegExp(`id="scrubber"[^>]* max="${DURATION}"`));
});

test('the light is continuous, repeatable, and has no cloud sea before the ascent or at the lake', () => {
  for (const t of [0, 42, 62, 124, 148, 172]) {
    const [before, after] = [lookAt(Math.max(0, t - 0.001)), lookAt(t + 0.001)];
    for (const key in before.air) {
      const [a, b] = [before, after].map(({ air }) => air[key].toArray());
      a.forEach((value, i) => assert.ok(Math.abs(value - b[i]) < 1e-3, `${key} at ${t}`));
    }
    assert.ok(Math.abs(before.cloud - after.cloud) < 1e-3 && Math.abs(before.beam - after.beam) < 1e-3, `at ${t}`);
  }
  assert.deepEqual(lookAt(90), lookAt(90));
  assert.equal(lookAt(0).cloud, 0);
  assert.ok(lookAt(90).cloud > 0.5);
  assert.equal(lookAt(DURATION).cloud, 0);
  assert.throws(() => lookAt(NaN), TypeError);
});

test('state depends only on the time, whatever came before', () => {
  const { film: { hooks }, view } = setup();
  const first = hooks.seek(70);
  hooks.seek(3);
  hooks.step(5);
  hooks.play();
  hooks.pause();
  assert.deepEqual(hooks.seek(70), first);
  assert.equal(view.drawn.at(-1), 70, 'seek draws before it returns');
  assert.equal(first.act, 'shenyou');
  assert.equal(first.terrainVertices, describeTerrain('high').vertices);
  assert.deepEqual(Object.keys(first.camera.position), ['x', 'y', 'z']);
  assert.equal(JSON.stringify(first), JSON.stringify(JSON.parse(JSON.stringify(first))));
  for (let t = 0; t <= DURATION; t += 5) assert.ok(hooks.seek(t).clearance >= CLEARANCE, `at ${t}`);
});

test('seek clamps to the film and refuses what is not a time', () => {
  const { film: { hooks } } = setup();
  assert.equal(hooks.seek(-4).time, 0);
  assert.equal(hooks.seek(999).time, DURATION);
  for (const bad of [NaN, Infinity, '5', undefined]) assert.throws(() => hooks.seek(bad), TypeError);
  assert.equal(hooks.getState().time, DURATION);
});

test('playback follows the clock, stops at the end and starts over', () => {
  const { film, clock, view } = setup();
  film.play();
  clock.now += 12.5;
  assert.equal(film.getState().time, 12.5);
  film.tick();
  assert.deepEqual(view.drawn, [12.5]);
  assert.equal(film.pause().playing, false);
  clock.now += 50;
  film.tick();
  assert.equal(film.getState().time, 12.5);
  assert.equal(view.drawn.length, 1, 'a paused picture is not drawn again');
  film.redraw();
  film.tick();
  assert.equal(view.drawn.length, 2);
  film.play();
  clock.now += 500;
  assert.deepEqual([film.getState().time, film.getState().playing], [DURATION, false]);
  assert.deepEqual([film.play().time, film.getState().playing], [0, true]);
});

test('step moves by whole frames without drift, and play or seek leaves the mode', () => {
  const { film: { hooks }, view } = setup();
  hooks.play();
  const state = hooks.step();
  assert.deepEqual([state.time, state.playing, state.stepping], [1 / 30, false, true]);
  for (let i = 0; i < 299; i++) hooks.step();
  assert.equal(hooks.getState().time, 10);
  assert.equal(view.drawn.at(-1), 10);
  assert.equal(hooks.step(-60).time, 8);
  assert.equal(hooks.step(1, 60).time, 481 / 60);
  assert.equal(hooks.step(-1e6).time, 0);
  assert.throws(() => hooks.step(1, 0), TypeError);
  assert.equal(hooks.play().stepping, false);
});

test('changing quality keeps the time and redraws; an unknown one changes nothing', () => {
  const { film: { hooks }, view } = setup();
  hooks.seek(60);
  const low = hooks.setQuality('low');
  assert.deepEqual([low.time, low.quality, low.terrainVertices], [60, 'low', describeTerrain('low').vertices]);
  assert.deepEqual(view.drawn, [60, 60]);
  assert.throws(() => hooks.setQuality('ultra'), RangeError);
  assert.equal(hooks.getState().quality, 'low');
});

test('report lists the features and the throughput of live playback', () => {
  const { film, clock } = setup();
  assert.deepEqual(film.report().throughput, { frames: 0, seconds: 0, fps: null });
  film.play();
  for (let i = 0; i < 200; i++) {
    clock.now += 0.0625;
    film.tick();
  }
  const report = film.report();
  assert.deepEqual(report.throughput, { frames: 120, seconds: 7.5, fps: 16 });
  assert.deepEqual(report.features, FEATURES);
  assert.deepEqual(report.approximations, APPROXIMATIONS);
  assert.deepEqual(report.terrain.resolution, describeTerrain('high').resolution);
});

test('the score follows the film, and settings made before it exists reach it', async () => {
  const audio = stubAudio();
  const { film, clock } = setup({ openAudio: () => audio });
  film.setVolume(0.3);
  film.setMuted(true);
  film.seek(20);
  film.play();
  assert.equal(film.getState().audio, 'locked');
  await film.unlockAudio();
  assert.deepEqual(audio.calls, ['seek 20', 'play']);
  assert.deepEqual([audio.score.volume, audio.score.muted], [0.3, true]);
  clock.now += 0.1;
  film.tick();
  assert.equal(audio.calls.length, 2, 'a small drift is left alone');
  clock.now += 0.1;
  film.tick();
  assert.equal(audio.calls.length, 3, 'a larger one is corrected');
  assert.ok(Math.abs(audio.score.time - 20.2) < 1e-9);
  film.seek(90);
  assert.equal(audio.calls.at(-1), 'seek 90');
  film.pause();
  assert.equal(audio.score.playing, false);
  assert.equal(film.setVolume(7).volume, 1);
});

// A document with just what mount touches.
function stubPage(t) {
  const elements = {};
  const listeners = {};
  const element = id => (elements[id] ??= {
    id, tagName: 'DIV', textContent: '', hidden: id === 'hud', attributes: {}, handlers: {}, parentElement: { open: false }, children: [],
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(type, handler) { this.handlers[type] = handler; },
    matches: () => false
  });
  element('acts').children = ACTS.map(({ id }) => element(id));
  let queue = [];
  const globals = {
    document: { getElementById: element, addEventListener: (type, handler) => { listeners[type] = handler; }, body: { classList: { toggle() {} } } },
    window: { addEventListener() {} },
    requestAnimationFrame: callback => queue.push(callback),
    AudioContext: class { constructor() { throw new Error('no sound here'); } }
  };
  for (const [name, value] of Object.entries(globals)) globalThis[name] = value;
  t.mock.method(console, 'warn', () => {});
  t.after(() => { for (const name in globals) delete globalThis[name]; });
  async function nextFrame() {
    const callbacks = queue;
    queue = [];
    callbacks.forEach(callback => callback());
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  const press = (key, target = elements.view) => listeners.keydown({ key, target, preventDefault() {} });
  return { elements, window: globals.window, nextFrame, press };
}

test('mount wires the controls and the keyboard, and works without sound', async t => {
  const page = stubPage(t);
  const { elements } = page;
  mount({ createView: stubView });
  assert.equal(page.window.__qj, undefined);
  await page.nextFrame();
  const { __qj } = page.window;
  assert.equal(page.window.__showcase, __qj);
  assert.deepEqual([elements.hud.hidden, elements.status.textContent], [false, '']);

  elements.guiyin.handlers.click({});
  await page.nextFrame();
  assert.equal(__qj.getState().time, 135);
  assert.deepEqual(ACTS.map(({ id }) => elements[id].attributes['aria-current']), ['false', 'false', 'true']);
  assert.equal(elements.scrubber.attributes['aria-valuetext'], '2:15 归隐');

  page.press('2');
  page.press('ArrowLeft');
  assert.equal(__qj.getState().time, 50);
  page.press('.');
  assert.equal(__qj.getState().stepping, true);
  page.press(' ', { tagName: 'BUTTON' });
  assert.equal(__qj.getState().playing, false, 'Space on a button is left to the button');
  page.press(' ');
  assert.equal(__qj.getState().playing, true);
  page.press('M');
  assert.equal(__qj.getState().muted, true);
  page.press('q');
  await page.nextFrame();
  assert.equal(__qj.getState().quality, 'low');
});

test('without WebGL 2 the page says so and installs no hooks', async t => {
  const page = stubPage(t);
  t.mock.method(console, 'error', () => {});
  mount({ createView: () => createView({ getContext: () => null }) });
  await page.nextFrame();
  assert.match(page.elements.status.textContent, /不支持 WebGL 2/);
  assert.equal(page.elements.hud.hidden, true);
  assert.equal(page.window.__qj, undefined);
});

// Compiles every material of shaders.js in Chromium from file://, at both qualities, and draws them in a
// stand-in landscape through the composer. The terrain and its attributes come from the first edition.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const modelDir = path.resolve(__dirname, '../../..');
const scripts = [
  '01-qianli-jiangshan-threejs/vendor/three-bundle.js',
  '01-qianli-jiangshan-threejs/timeline.js',
  '01-qianli-jiangshan-threejs/shaders.js',
  '01-qianli-jiangshan/contracts/rng.js',
  '01-qianli-jiangshan/terrain.js'
];

function draw() {
  const { THREE, EffectComposer, RenderPass, UnrealBloomPass, ShaderPass, OutputPass } = THREE_BUNDLE;
  const S = QJ.shaders;
  const { sampleHeight, groundHeight } = Qianli.terrain;
  const [WIDTH, HEIGHT] = [640, 360];

  const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true });
  renderer.setSize(WIDTH, HEIGHT);
  Object.assign(renderer, S.createToneMapping(THREE));
  const programErrors = [];
  renderer.debug.onShaderError = (gl, program, vertex, fragment) =>
    programErrors.push([gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment)].join('\n'));
  // Warnings count too: some drivers reject what others only warn about.
  const warnings = [];
  const gl = renderer.getContext();
  const compile = gl.compileShader.bind(gl);
  gl.compileShader = shader => { compile(shader); const log = gl.getShaderInfoLog(shader); if (log) warnings.push(log); };

  const land = new THREE.PlaneGeometry(1400, 2100, 466, 700).rotateX(-Math.PI / 2).translate(0, 0, -200);
  const { position } = land.attributes;
  for (let i = 0; i < position.count; i++) position.setY(i, groundHeight(position.getX(i), position.getZ(i)));
  land.computeVertexNormals();
  const { normal } = land.attributes;
  const attribute = (size, fill) => new THREE.Float32BufferAttribute(Array.from({ length: position.count }, (_, i) => fill(i)).flat(), size);
  land.setAttribute('aSlope', attribute(1, i => 1 - normal.getY(i)));
  land.setAttribute('aHeight', attribute(1, i => Math.max(0, position.getY(i)) / 260));
  land.setAttribute('aStrata', attribute(1, i => (position.getY(i) + 0.15 * position.getX(i)) / 14));
  land.setAttribute('aMask', attribute(3, i => [1 - normal.getY(i), normal.getY(i) ** 4, 0]));

  function build(quality) {
    const uniforms = S.createSharedUniforms(THREE);
    const opts = { quality, uniforms };
    const scene = new THREE.Scene();
    scene.background = uniforms.uMistColor.value;
    const terrain = new THREE.Mesh(land, S.createPigmentMaterial(THREE, opts));
    const water = new THREE.Mesh(new THREE.PlaneGeometry(1400, 2100).rotateX(-Math.PI / 2).translate(0, 0, -200), S.createWaterMaterial(THREE, opts));
    const cloudMaterial = S.createCloudSeaMaterial(THREE, opts);
    const clouds = new THREE.InstancedMesh(new THREE.PlaneGeometry(1400, 1000).rotateX(-Math.PI / 2), cloudMaterial, cloudMaterial.defines.CLOUD_LAYERS);
    clouds.position.set(0, 66, -205);
    clouds.frustumCulled = false;
    const beams = new THREE.Group();
    const beamMaterial = S.createSunbeamMaterial(THREE, opts);
    for (let i = 0; i < 4; i++) {
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(60, 330), beamMaterial);
      beam.position.set(-110 + i * 65, 150, 150 - i * 45);
      beam.rotation.z = -0.5;
      beam.renderOrder = 2;
      beams.add(beam);
    }
    clouds.renderOrder = 1;
    scene.add(terrain, water, clouds, beams);
    const camera = new THREE.PerspectiveCamera(50, WIDTH / HEIGHT, 1, 3000);
    const vignette = new ShaderPass(S.createVignetteShaderPass(THREE));
    vignette.uniforms.uTime = uniforms.uTime;
    const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(WIDTH, HEIGHT, { type: THREE.HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(WIDTH, HEIGHT), 0.15, 0.4, 1));
    composer.addPass(vignette);
    composer.addPass(new OutputPass());
    return { uniforms, terrain, water, clouds, beams, scene, camera, composer, vignette };
  }

  const sheet = document.querySelector('canvas');
  const paint = sheet.getContext('2d', { willReadFrequently: true });
  paint.fillStyle = '#fff';
  paint.fillRect(0, 0, sheet.width, sheet.height);
  paint.font = '15px sans-serif';
  const scratch = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT }).getContext('2d', { willReadFrequently: true });
  const pixels = () => { scratch.drawImage(renderer.domElement, 0, 0); return scratch.getImageData(0, 0, WIDTH, HEIGHT).data; };
  const difference = (a, b) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / (a.length * 0.75);
  const aim = (world, from, to) => { world.camera.position.set(...from); world.camera.lookAt(...to); };

  const DUSK = world => {
    world.uniforms.uSunDir.value.set(-0.05, 0.2, -0.98).normalize();
    world.uniforms.uSunColor.value.set(0xffb070).multiplyScalar(1.7);
    world.uniforms.uSkyColor.value.set(0x9c8794);
    world.uniforms.uMistColor.value.set(0xe3ab7c);
    world.uniforms.uShadeColor.value.set(0x655f80);
  };
  const views = [
    ['Whole valley, high', 'high', 12, [20, 175, 640], [0, 85, 100]],
    ['Whole valley, low', 'low', 12, [20, 175, 640], [0, 85, 100]],
    ['Rock close up, high', 'high', 44, [-40, 138, 262], [-115, 120, 215]],
    ['Rock close up, low', 'low', 44, [-40, 138, 262], [-115, 120, 215]],
    ['Spire over the cloud sea', 'high', 90, [-60, 215, -160], [95, 175, -390]],
    ['Inside the cloud layers', 'high', 95, [-20, 84, 60], [-20, 100, -200]],
    ['River ripples and reflection', 'high', 20, [-40, 22, 700], [-20, 4, 560]],
    ['Dusk shimmer on the lake', 'high', 165, [10, 26, -760], [8, 14, -1000], DUSK]
  ];
  const spreads = views.map(([label, quality, t, from, to, change], i) => {
    const world = build(quality);
    change?.(world);
    world.uniforms.uTime.value = t;
    aim(world, from, to);
    world.composer.render();
    const [x, y] = [i % 2 * WIDTH, Math.floor(i / 2) * (HEIGHT + 24)];
    paint.drawImage(renderer.domElement, x, y);
    paint.fillStyle = '#000';
    paint.fillText(`${label}, uTime ${t}`, x + 6, y + HEIGHT + 17);
    const data = pixels().filter((_, index) => index % 4 === 0);
    return data.reduce((a, b) => Math.max(a, b)) - data.reduce((a, b) => Math.min(a, b));
  });

  // Each material must show on its own, change with uTime alone, and repeat for the same uTime.
  const world = build('high');
  const parts = { terrain: views[0], water: views[6], clouds: views[4], beams: views[0], vignette: views[0] };
  const motion = Object.fromEntries(Object.entries(parts).map(([name, [, , , from, to]]) => {
    aim(world, from, to);
    const isPass = name === 'vignette';
    for (const part of ['terrain', 'water', 'clouds', 'beams']) world[part].visible = isPass ? part === 'terrain' : part === name;
    const at = t => {
      world.uniforms.uTime.value = t;
      if (isPass) world.composer.render(); else renderer.render(world.scene, world.camera);
      return pixels();
    };
    const first = at(30);
    const later = at(34);
    const again = at(30);
    if (!isPass) world[name].visible = false; else world.vignette.enabled = false;
    const without = at(30);
    if (isPass) world.vignette.enabled = true;
    return [name, { visible: difference(first, without), moves: difference(first, later), repeats: difference(first, again) }];
  }));

  // Shimmer: mean change of distant terrain when the camera turns by a fraction of a pixel, against the
  // same shader with its fades and highlight filtering switched off. No MSAA, so only the shader helps.
  function shimmer(unfiltered) {
    const { terrain, scene, camera } = world;
    for (const part of ['water', 'clouds', 'beams']) world[part].visible = false;
    terrain.visible = true;
    const filtered = terrain.material;
    if (unfiltered) {
      terrain.material = filtered.clone();
      const swap = (from, to) => {
        const { fragmentShader } = terrain.material;
        if (!fragmentShader.includes(from)) throw new Error(`capture.cjs is out of date: ${from}`);
        terrain.material.fragmentShader = fragmentShader.replace(from, to);
      };
      swap('return 1. - smoothstep(.3, .75, footprint * frequency);', 'return 1.;');
      swap('1. - smoothstep(.12, .4, fwidth(bed))', '1.');
      swap('min(.5 * (dot(dx, dx) + dot(dy, dy)) + 2. * lost, .35)', '0.');
      terrain.material.uniforms = filtered.uniforms;
    }
    world.uniforms.uTime.value = 30;
    // Far off, with the haze removed so that it cannot hide the detail
    world.uniforms.uHazeDensity.value = world.uniforms.uAirDensity.value = 0;
    aim(world, [0, 420, 1500], [0, 60, 0]);
    renderer.render(scene, camera);
    let before = pixels();
    let total = 0;
    for (let i = 1; i <= 6; i++) {
      camera.setViewOffset(WIDTH, HEIGHT, i * 0.25, i * 0.1, WIDTH, HEIGHT);
      renderer.render(scene, camera);
      const now = pixels();
      total += difference(before, now) / 6;
      before = now;
    }
    camera.clearViewOffset();
    terrain.material = filtered;
    return total;
  }
  const stability = { filtered: shimmer(false), unfiltered: shimmer(true) };
  return { programErrors, warnings, glError: gl.getError(), spreads, motion, stability, revision: THREE.REVISION };
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qj-'));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const tags = scripts.map(file => `<script src="${pathToFileURL(path.join(modelDir, file)).href}"></script>`);
    const file = path.join(dir, 'index.html');
    fs.writeFileSync(file, `<!doctype html><meta charset="utf-8"><style>body{margin:0}</style><canvas width="1280" height="1536"></canvas>${tags.join('')}`);
    const page = await browser.newPage({ viewport: { width: 1280, height: 1536 } });
    const errors = [];
    const remote = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('request', request => { if (!/^(file|data|blob):/.test(request.url())) remote.push(request.url()); });
    await page.goto(pathToFileURL(file).href);
    const result = await page.evaluate(draw);
    await page.screenshot({ path: path.join(__dirname, 'shaders.png') });
    console.log(JSON.stringify(result, null, 2));
    assert.deepEqual(result.programErrors, []);
    assert.deepEqual(result.warnings.filter(log => log.replace(/\0/g, '').trim()), []);
    assert.deepEqual(errors, []);
    assert.deepEqual(remote, []);
    assert.equal(result.glError, 0);
    assert.ok(result.spreads.every(spread => spread > 60), `a view is blank: ${result.spreads}`);
    for (const [name, { visible, moves, repeats }] of Object.entries(result.motion)) {
      assert.ok(visible > 0.3, `${name} does not show`);
      assert.ok(moves > 0.02, `${name} ignores uTime`);
      assert.equal(repeats, 0, `${name} differs for the same uTime`);
    }
    assert.ok(result.stability.filtered < result.stability.unfiltered * 0.7, 'the filtering does not reduce shimmer');
    console.log('All programs compile and link at both qualities; 0 errors, 0 remote requests');
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

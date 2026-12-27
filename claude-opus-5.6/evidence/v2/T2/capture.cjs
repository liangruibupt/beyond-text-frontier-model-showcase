// Loads the bundle and terrain.js with <script src> on file://, then draws views along the camera path
// and a plan of the terrain. The plain shader here only shows the geometry's attributes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const caseDir = path.resolve(__dirname, '../../../01-qianli-jiangshan-threejs');
const scripts = ['vendor/three-bundle.js', 'contracts/rng.js', 'timeline.js', 'camera.js', 'terrain.js'];

function draw() {
  const { THREE } = THREE_BUNDLE;
  const { cameraAt } = QJ.camera;
  const { bounds, waterLevel, heightAt, buildTerrainGeometry } = QJ.terrain;
  const [width, height] = [640, 360];

  const started = performance.now();
  const meshes = Object.fromEntries(['high', 'low'].map(quality => [quality, buildTerrainGeometry(THREE, quality)]));
  const buildMs = Math.round(performance.now() - started);

  const fog = `
    vec3 mist(vec3 c, vec3 w) { return mix(vec3(.87, .79, .6), c, exp(-distance(w, cameraPosition) * uFog)); }`;
  const uniforms = { uFog: { value: 0.0013 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute float aSlope, aHeight, aStrata;
      attribute vec3 aMask;
      varying float vSlope, vHeight, vStrata;
      varying vec3 vMask, vWorld, vNormal2;
      void main() {
        vSlope = aSlope; vHeight = aHeight; vStrata = aStrata; vMask = aMask;
        vWorld = position; vNormal2 = normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float uFog;
      varying float vSlope, vHeight, vStrata;
      varying vec3 vMask, vWorld, vNormal2;
      ${fog}
      void main() {
        vec3 mineral = mix(vec3(.25, .6, .48), vec3(.12, .34, .6), smoothstep(.2, .6, vHeight));
        vec3 rock = mix(vec3(.62, .5, .33), vec3(.3, .42, .45), smoothstep(.1, .7, vHeight));
        rock *= .86 + .14 * smoothstep(.0, .25, abs(fract(vStrata) - .5));
        vec3 c = rock * vMask.x + vec3(.1, .36, .28) * vMask.y + mineral * vMask.z;
        float sun = smoothstep(-.4, .9, dot(normalize(vNormal2), normalize(vec3(-.8, .7, .4))));
        gl_FragColor = vec4(mist(c * (.42 + .8 * sun) * (1. - .15 * vSlope), vWorld), 1.);
      }`
  });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color().setRGB(0.87, 0.79, 0.6, THREE.LinearSRGBColorSpace);
  const ground = new THREE.Mesh(meshes.high, material);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(1400, 2100).rotateX(-Math.PI / 2).translate(0, waterLevel, (bounds.minZ + bounds.maxZ) / 2),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: 'varying vec3 vWorld; void main() { vWorld = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uFog; varying vec3 vWorld; ${fog} void main() { gl_FragColor = vec4(mist(vec3(.5, .66, .62), vWorld), 1.); }`
    }));
  scene.add(ground, water);

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const sheet = document.querySelector('canvas');
  const paint = sheet.getContext('2d', { willReadFrequently: true });
  paint.fillStyle = '#fff';
  paint.fillRect(0, 0, sheet.width, sheet.height);
  paint.font = '16px sans-serif';

  const view = new THREE.PerspectiveCamera(50, width / height, 0.5, 4000);
  const cells = [[0], [26], [44], [55], [75], [91], [112], [135], [162], [112, 'low']];
  const spreads = cells.map(([t, quality = 'high'], i) => {
    const pose = cameraAt(t, heightAt);
    ground.geometry = meshes[quality];
    view.position.copy(pose.position);
    view.lookAt(pose.target);
    view.fov = pose.fov;
    view.updateProjectionMatrix();
    renderer.setSize(width, height);
    renderer.render(scene, view);
    const [x, y] = [i % 3 * width, Math.floor(i / 3) * (height + 24)];
    paint.drawImage(renderer.domElement, x, y);
    const reds = paint.getImageData(x, y, width, height).data.filter((_, index) => index % 4 === 0);
    paint.fillStyle = '#000';
    paint.fillText(`${t}s, ${quality}`, x + 8, y + height + 18);
    return reds.reduce((a, b) => Math.max(a, b)) - reds.reduce((a, b) => Math.min(a, b));
  });

  const plan = new THREE.OrthographicCamera(-1050, 1050, 700, -700, 1, 2000);
  plan.up.set(1, 0, 0);
  plan.position.set(0, 1000, -200);
  plan.lookAt(0, 0, -200);
  ground.geometry = meshes.high;
  uniforms.uFog.value = 0;
  renderer.setSize(540, 360);
  renderer.render(scene, plan);
  paint.drawImage(renderer.domElement, width, 3 * (height + 24));
  paint.fillText('Plan, high: the journey runs left to right', width + 8, 3 * (height + 24) + height + 18);
  return { buildMs, glError: renderer.getContext().getError(), spreads };
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qj-'));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const tags = scripts.map(file => `<script src="${pathToFileURL(path.join(caseDir, file)).href}"></script>`);
    const file = path.join(dir, 'index.html');
    fs.writeFileSync(file, `<!doctype html><meta charset="utf-8"><style>body{margin:0}</style><canvas width="1920" height="1536"></canvas>${tags.join('')}`);
    const page = await browser.newPage({ viewport: { width: 1920, height: 1536 } });
    const errors = [];
    const remote = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('request', request => { if (!/^(file|data|blob):/.test(request.url())) remote.push(request.url()); });
    await page.goto(pathToFileURL(file).href);
    const result = await page.evaluate(draw);
    assert.deepEqual(errors, []);
    assert.deepEqual(remote, []);
    assert.equal(result.glError, 0);
    assert.ok(result.spreads.every(spread => spread > 60), `a view is blank: ${result.spreads}`);
    await page.screenshot({ path: path.join(__dirname, 'terrain-views.jpg'), type: 'jpeg', quality: 85 });
    console.log(`file:// page: both geometries built in ${result.buildMs} ms`);
    console.log(`${result.spreads.length} views and a plan rendered, 0 errors, 0 remote requests`);
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

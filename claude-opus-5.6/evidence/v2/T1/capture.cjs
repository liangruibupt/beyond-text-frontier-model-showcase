// Loads the bundle, timeline.js and camera.js with <script src> on file://, then draws the camera path
// and views through the bloom pipeline. The terrain is the first edition's, in plain grey-green.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const modelDir = path.resolve(__dirname, '../../..');
const scripts = [
  '01-qianli-jiangshan-threejs/vendor/three-bundle.js',
  '01-qianli-jiangshan-threejs/contracts/rng.js',
  '01-qianli-jiangshan-threejs/timeline.js',
  '01-qianli-jiangshan-threejs/camera.js',
  '01-qianli-jiangshan/contracts/rng.js',
  '01-qianli-jiangshan/terrain.js'
];

function draw() {
  const { THREE, EffectComposer, RenderPass, UnrealBloomPass, ShaderPass, OutputPass } = THREE_BUNDLE;
  const { ACTS, DURATION, actAt } = QJ.timeline;
  const { PASSES, cameraAt } = QJ.camera;
  const { sampleHeight } = Qianli.terrain;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd9c79c);
  scene.fog = new THREE.Fog(0xd9c79c, 200, 1100);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6b4a2b, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(-1, 1, 1);
  scene.add(sun);
  const ground = new THREE.PlaneGeometry(1400, 2100, 350, 525).rotateX(-Math.PI / 2).translate(0, 0, -200);
  const vertices = ground.attributes.position;
  for (let i = 0; i < vertices.count; i++) vertices.setY(i, sampleHeight(vertices.getX(i), vertices.getZ(i)));
  ground.computeVertexNormals();
  scene.add(new THREE.Mesh(ground, new THREE.MeshLambertMaterial({ color: 0x3f8f7a })));

  const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true });
  renderer.setSize(320, 180);
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.5, 3000);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(320, 180), 0.2, 0.4, 0.9));
  composer.addPass(new ShaderPass(new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { gl_FragColor = texture2D(tDiffuse, vUv); }'
  })));
  composer.addPass(new OutputPass());

  const sheet = document.querySelector('canvas');
  const paint = sheet.getContext('2d', { willReadFrequently: true });
  paint.fillStyle = '#fff';
  paint.fillRect(0, 0, sheet.width, sheet.height);
  paint.font = '14px sans-serif';
  const spreads = [0, 17, PASSES.ridge.t, 62, PASSES.cliff.t, 98, PASSES.spire.t, 123, 135, 150, 162, DURATION].map((t, i) => {
    const pose = cameraAt(t, sampleHeight);
    camera.position.copy(pose.position);
    camera.lookAt(pose.target);
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    composer.render();
    const [x, y] = [i % 4 * 320, Math.floor(i / 4) * 200];
    paint.drawImage(renderer.domElement, x, y);
    const pixels = paint.getImageData(x, y, 320, 180).data;
    paint.fillStyle = '#000';
    paint.fillText(`${t}s`, x + 6, y + 195);
    const reds = pixels.filter((_, index) => index % 4 === 0);
    return reds.reduce((a, b) => Math.max(a, b)) - reds.reduce((a, b) => Math.min(a, b));
  });

  const colors = ['#2f7f6f', '#1f4e8f', '#b0602a'];
  const plan = ({ x, z }) => [40 + (850 - z) * 0.34, 740 + x * 0.34];
  const graph = (t, y) => [760 + t * 2.7, 880 - y * 0.6];
  for (let t = 0; t <= DURATION; t += 0.25) {
    const { position } = cameraAt(t, sampleHeight);
    paint.fillStyle = colors[ACTS.indexOf(actAt(t))];
    paint.fillRect(...plan(position), 3, 3);
    paint.fillRect(...graph(t, position.y), 3, 3);
    paint.fillStyle = '#999';
    paint.fillRect(...graph(t, sampleHeight(position.x, position.z)), 2, 2);
  }
  paint.fillStyle = '#c0301c';
  for (const [id, peak] of Object.entries(PASSES)) {
    const [x, y] = plan(peak);
    paint.fillRect(x - 3, y - 3, 6, 6);
    paint.fillText(id, x + 7, y + 5);
  }
  paint.fillStyle = '#000';
  paint.fillText('Plan: the journey runs left to right', 240, 905);
  paint.fillText('Camera height over 0-180 s; grey is the ground below it', 790, 905);
  return { bundle: Object.keys(THREE_BUNDLE), revision: THREE.REVISION, glError: renderer.getContext().getError(), spreads };
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qj-'));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const tags = scripts.map(file => `<script src="${pathToFileURL(path.join(modelDir, file)).href}"></script>`);
    const file = path.join(dir, 'index.html');
    fs.writeFileSync(file, `<!doctype html><meta charset="utf-8"><style>body{margin:0}</style><canvas width="1280" height="920"></canvas>${tags.join('')}`);
    const page = await browser.newPage({ viewport: { width: 1280, height: 920 } });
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
    assert.ok(result.spreads.every(spread => spread > 30), `a view is blank: ${result.spreads}`);
    await page.screenshot({ path: path.join(__dirname, 'camera-path.png') });
    console.log(`THREE_BUNDLE r${result.revision}: ${result.bundle.join(', ')}`);
    console.log(`file:// page: ${result.spreads.length} views rendered through the composer, 0 errors, 0 remote requests`);
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

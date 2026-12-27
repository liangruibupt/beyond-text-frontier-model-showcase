// Loads props.js with <script src> on file:// and draws each prop close up, then the props placed on the
// first edition's terrain as the film camera sees them. Colours and lights are stand-ins.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const modelDir = path.resolve(__dirname, '../../..');
const scripts = [
  ...['vendor/three-bundle.js', 'contracts/rng.js', 'timeline.js', 'camera.js', 'props.js'].map(file => `01-qianli-jiangshan-threejs/${file}`),
  '01-qianli-jiangshan/contracts/rng.js',
  '01-qianli-jiangshan/terrain.js'
];

function draw() {
  const { THREE } = THREE_BUNDLE;
  const { props, camera: { cameraAt } } = QJ;
  const { groundHeight, sampleHeight, riverCenter } = Qianli.terrain;
  const [width, height] = [420, 280];
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 3000);
  const paint = document.querySelector('canvas').getContext('2d', { willReadFrequently: true });
  paint.fillStyle = '#fff';
  paint.fillRect(0, 0, 1680, 1240);
  paint.font = '15px sans-serif';

  const stage = () => {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcdb98a);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7350, 2));
    const sun = new THREE.DirectionalLight(0xfff2d8, 3);
    sun.position.set(1, 1.2, 0.8);
    scene.add(sun);
    return scene;
  };
  const spreads = [];
  const shoot = (label, scene) => {
    renderer.render(scene, camera);
    const [x, y] = [spreads.length % 4 * width, Math.floor(spreads.length / 4) * 310];
    paint.drawImage(renderer.domElement, x, y);
    const reds = paint.getImageData(x, y, width, height).data.filter((_, i) => i % 4 === 0);
    spreads.push(reds.reduce((a, b) => Math.max(a, b)) - reds.reduce((a, b) => Math.min(a, b)));
    paint.fillStyle = '#000';
    paint.fillText(label, x + 6, y + height + 20);
  };
  const look = (position, target, fov = 40) => {
    camera.position.set(...position);
    camera.lookAt(...target);
    camera.fov = fov;
    camera.updateProjectionMatrix();
  };
  const closeUp = (label, object, position, target) => {
    const scene = stage();
    scene.add(object);
    look(position, target);
    shoot(label, scene);
  };

  closeUp('Pavilion', props.createPavilion(THREE), [19, 13, 30], [0, 7, 0]);
  closeUp('Arch bridge', props.createArchBridge(THREE), [35, 22, 95], [0, 0, 0]);
  const row = new THREE.Group();
  for (let seed = 0; seed < 4; seed++) {
    const pine = props.createPine(THREE, seed);
    pine.position.x = seed * 6.5 - 9.75;
    row.add(pine);
  }
  closeUp('Pines, seeds 0-3', row, [0, 8, 32], [0, 4.5, 0]);
  closeUp('Fishing boat', props.createFishingBoat(THREE).object, [13, 7, 12], [0, 1, 1.5]);

  const cranes = props.createCranes(THREE, 'high');
  const flying = stage();
  flying.add(cranes.object);
  const second = Array.from({ length: 200 }, (_, i) => 60 + i / 10);
  const angle = t => cranes.poseAt(t)[0].shoulder;
  const pick = better => second.reduce((a, b) => (better(angle(b), angle(a)) ? b : a));
  const gliding = second.reduce((a, b) => {
    const change = t => [0, 0.2, 0.4, 0.6].reduce((sum, dt) => sum + Math.abs(angle(t + dt) - angle(t + dt + 0.2)), 0);
    return change(b) < change(a) ? b : a;
  });
  for (const [label, t] of [['up', pick((a, b) => a > b)], ['down', pick((a, b) => a < b)], ['gliding', gliding]]) {
    cranes.update(t);
    const { x, y, z, heading } = cranes.poseAt(t)[0];
    const from = heading + 0.7;
    look([x + 13 * Math.sin(from), y + 5, z + 13 * Math.cos(from)], [x, y, z]);
    shoot(`Crane, wings ${label}, ${t.toFixed(1)} s`, flying);
  }
  const { x, y, z } = cranes.poseAt(100)[1];
  cranes.update(100);
  look([x + 45, y + 45, z + 30], [x, y, z]);
  shoot('One flock from above, 100 s', flying);

  // The film camera's views, over the first edition's terrain.
  const film = stage();
  film.fog = new THREE.Fog(0xcdb98a, 150, 1000);
  const ground = new THREE.PlaneGeometry(1400, 2100, 350, 525).rotateX(-Math.PI / 2).translate(0, 0, -200);
  const vertices = ground.attributes.position;
  for (let i = 0; i < vertices.count; i++) vertices.setY(i, groundHeight(vertices.getX(i), vertices.getZ(i)));
  ground.computeVertexNormals();
  film.add(new THREE.Mesh(ground, new THREE.MeshLambertMaterial({ color: 0x5f9a7c })));
  film.add(new THREE.Mesh(new THREE.PlaneGeometry(1400, 2100).rotateX(-Math.PI / 2).translate(0, 0, -200), new THREE.MeshLambertMaterial({ color: 0x4f8792 })));
  const flocks = props.createCranes(THREE, 'high', sampleHeight);
  film.add(flocks.object);
  const sites = props.placements(groundHeight, riverCenter);
  const put = (object, site) => {
    object.position.set(site.x, site.y, site.z);
    object.rotation.y = site.rotation;
    object.scale.setScalar(site.scale);
    film.add(object);
  };
  sites.pavilions.forEach(site => put(props.createPavilion(THREE), site));
  put(props.createArchBridge(THREE), sites.bridge);
  const boats = sites.boats.map(site => {
    const boat = props.createFishingBoat(THREE, site.phase);
    put(boat.object, site);
    return boat;
  });
  const pines = props.placePines(groundHeight, sites.pineClusters);
  film.add(props.createPineForest(THREE, pines));
  let triangles = 0;
  for (const t of [4, 15, 19, 157]) {
    [flocks, ...boats].forEach(prop => prop.update(t));
    const pose = cameraAt(t, sampleHeight);
    look(pose.position.toArray(), pose.target.toArray(), pose.fov);
    shoot(`Film camera, ${t} s`, film);
    triangles = Math.max(triangles, renderer.info.render.triangles);
  }
  const [pavilion] = sites.pavilions;
  look([pavilion.x - 50, pavilion.y + 16, pavilion.z + 38], [pavilion.x, pavilion.y + 7, pavilion.z]);
  shoot('Placed: pavilion', film);
  look([sites.bridge.x + 25, 32, sites.bridge.z + 105], [sites.bridge.x, 2, sites.bridge.z]);
  shoot('Placed: bridge', film);
  const [cluster] = sites.pineClusters;
  look([cluster.x + 30, cluster.y + 20, cluster.z + 40], [cluster.x, cluster.y + 4, cluster.z]);
  shoot('Placed: pine cluster', film);
  const [boat] = sites.boats;
  look([boat.x + 14, 7, boat.z + 16], [boat.x, 1, boat.z]);
  shoot('Placed: boat', film);
  return { spreads, glError: renderer.getContext().getError(), triangles, pines: pines.length };
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qj-'));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const tags = scripts.map(file => `<script src="${pathToFileURL(path.join(modelDir, file)).href}"></script>`);
    const file = path.join(dir, 'index.html');
    fs.writeFileSync(file, `<!doctype html><meta charset="utf-8"><style>body{margin:0}</style><canvas width="1680" height="1240"></canvas>${tags.join('')}`);
    const page = await browser.newPage({ viewport: { width: 1680, height: 1240 } });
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
    await page.screenshot({ path: path.join(__dirname, 'props.jpg'), type: 'jpeg', quality: 85 });
    console.log(`file:// page: ${result.spreads.length} views rendered, 0 errors, 0 remote requests`);
    console.log(`Placed scene: ${result.pines} pines, up to ${result.triangles} triangles drawn, terrain included`);
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

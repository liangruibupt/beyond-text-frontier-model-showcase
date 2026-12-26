// Draws the camera path and the view at each reveal over a stand-in terrain, in Chromium on file://.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const caseDir = path.resolve(__dirname, '../../01-qianli-jiangshan');

async function main() {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.join(caseDir, 'index.html')).href);
    await page.addScriptTag({ url: pathToFileURL(path.join(caseDir, 'camera.js')).href });

    const poses = await page.evaluate(() => {
      const { LANDMARKS, REVEALS, cameraPose } = Qianli.camera;
      const bump = (x, z, { x: cx, z: cz }, radius, height) =>
        height * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / radius ** 2);
      const sampleHeight = (x, z) => Math.max(0,
        12 * Math.sin(x / 31) * Math.cos(z / 27) * Math.min(1, Math.abs(x) / 60),
        bump(x, z, LANDMARKS.layeredPeaks, 90, 150), bump(x, z, LANDMARKS.spire, 26, 190),
        Math.hypot(x - LANDMARKS.sheerCliffs.x, z - LANDMARKS.sheerCliffs.z) < 45 ? 150 : 0);
      Qianli.terrain = { sampleHeight };

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xd9c79c);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x6b4a2b, 2));
      const sun = new THREE.DirectionalLight(0xffffff, 2);
      sun.position.set(-1, 1, 1);
      scene.add(sun);
      const ground = new THREE.PlaneGeometry(1100, 1100, 366, 366).rotateX(-Math.PI / 2).translate(250, 0, -120);
      const vertices = ground.attributes.position;
      for (let i = 0; i < vertices.count; i++) vertices.setY(i, sampleHeight(vertices.getX(i), vertices.getZ(i)));
      ground.computeVertexNormals();
      scene.add(new THREE.Mesh(ground, new THREE.MeshLambertMaterial({ color: 0x3f8f7a })));
      for (const { x, y, z } of Object.values(LANDMARKS)) {
        const marker = new THREE.Mesh(new THREE.SphereGeometry(2), new THREE.MeshBasicMaterial({ color: 0xc0301c, depthTest: false }));
        marker.position.set(x, y, z);
        scene.add(marker);
      }

      const sheet = document.createElement('canvas');
      sheet.width = 1280;
      sheet.height = 1000;
      sheet.style.cssText = 'position:fixed;inset:0';
      document.body.append(sheet);
      const draw = sheet.getContext('2d');
      draw.fillStyle = '#fff';
      draw.fillRect(0, 0, 1280, 1000);
      draw.font = '14px sans-serif';

      const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true });
      renderer.setSize(320, 180);
      const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.5, 2000);
      Object.entries(REVEALS).forEach(([id, t], i) => {
        const pose = cameraPose(t);
        camera.position.copy(pose.position);
        camera.lookAt(pose.target);
        camera.rotateZ(pose.roll);
        camera.fov = pose.fov;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        const [x, y] = [i % 4 * 320, Math.floor(i / 4) * 200];
        draw.drawImage(renderer.domElement, x, y);
        draw.fillStyle = '#000';
        draw.fillText(`${id} ${t}s`, x + 6, y + 195);
      });

      const colors = ['#2f7f6f', '#1f4e8f', '#b0602a'];
      const plan = ({ x, z }) => [40 + (x + 60) * 0.72, 430 + (z + 460) * 0.72];
      const graph = (t, y) => [620 + t * 3.5, 960 - y * 3];
      for (let t = 0; t <= 180; t += 0.25) {
        const { position } = cameraPose(t);
        draw.fillStyle = colors[Qianli.timeline.ACTS.indexOf(Qianli.timeline.actAt(t))];
        draw.fillRect(...plan(position), 3, 3);
        draw.fillRect(...graph(t, position.y), 3, 3);
        draw.fillStyle = '#999';
        draw.fillRect(...graph(t, sampleHeight(position.x, position.z)), 2, 2);
      }
      draw.fillStyle = '#c0301c';
      for (const [id, landmark] of Object.entries(LANDMARKS)) {
        const [x, y] = plan(landmark);
        draw.fillRect(x - 3, y - 3, 6, 6);
        draw.fillText(id, x + 7, y + 5);
      }
      draw.fillStyle = '#000';
      draw.fillText('Plan, north up', 300, 980);
      draw.fillText('Camera height over 0-180 s; grey is the ground below it', 640, 980);
      return JSON.parse(JSON.stringify([0, 55, 106, 135, 180].map(cameraPose)));
    });

    assert.deepEqual(errors, []);
    assert.ok(poses.flatMap(({ position, target, roll, fov }) =>
      [...Object.values(position), ...Object.values(target), roll, fov]).every(Number.isFinite));
    await page.screenshot({ path: path.join(__dirname, 'camera-path.png') });
    console.log('camera.js: file:// capture written to evidence/T3/camera-path.png');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

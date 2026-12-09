const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function main() {
  const browser = await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.resolve(__dirname,'../../01-turbofan/index.html')).href);
    await page.waitForFunction(() => window.__showcase.ready);
    await page.evaluate(() => window.registerFeature(ctx => {window.viewerProbe = ctx; window.modelParts = ctx.parts;}));
    const set = (id,value) => page.locator(id).fill(String(value));
    const snapshot = () => page.evaluate(() => [...window.modelParts].map(([id,p]) => ({id, position:p.position.toArray(),visible:p.visible})));
    const shot = name => page.screenshot({path:path.join(__dirname,`${name}.png`)});
    const original = await snapshot();
    // Probe one blade of the rotationally symmetric fan against the actual cowl mesh.
    await page.evaluate(() => {
      const { Raycaster, Vector3, Matrix4, DoubleSide } = window.SHOWCASE_THREE.THREE;
      window.checkClearance = () => {
        const blade = window.modelParts.get('fan').getObjectByProperty('isInstancedMesh', true);
        const shell = window.modelParts.get('nacelle').getObjectByName('composite-cowling');
        shell.updateWorldMatrix(true, false);
        blade.updateWorldMatrix(true, false);
        const matrix = new Matrix4();
        blade.getMatrixAt(0, matrix);
        const ray = new Raycaster(), point = new Vector3();
        const positions = blade.geometry.attributes.position;
        const side = shell.material.side;
        shell.material.side = DoubleSide;
        try {
          for (let i = 0; i < positions.count; i++) {
            point.fromBufferAttribute(positions, i).applyMatrix4(matrix).applyMatrix4(blade.matrixWorld);
            ray.ray.origin.set(point.x, 0, 0);
            ray.ray.direction.set(0, point.y, point.z).normalize();
            const [wall] = ray.intersectObject(shell, false);
            if (wall && wall.distance <= Math.hypot(point.y, point.z)) return false;
          }
          return true;
        } finally { shell.material.side = side; }
      };
    });
    for (const progress of [.01, .1, .2, .26, .4, .7, .99]) {
      await set('#scrub', progress);
      assert.ok(await page.evaluate(() => window.checkClearance()), `fan clearance at ${progress}`);
    }
    await set('#scrub', 0);
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(() => {
      document.querySelector('[data-view="side"]').click();
      const slider = document.querySelector('#explode');
      slider.value = 1;
      slider.dispatchEvent(new Event('input'));
    });
    await page.waitForFunction(() => {
      const {camera, controls} = window.viewerProbe;
      return camera.position.clone().sub(controls.target).normalize().z > .999999;
    });
    const outside = await page.evaluate(() => {
      const {camera, parts} = window.viewerProbe;
      const {Box3, Vector3} = window.SHOWCASE_THREE.THREE;
      return [...parts].filter(([, part]) => {
        const box = new Box3().setFromObject(part);
        for (const x of [box.min.x,box.max.x]) for (const y of [box.min.y,box.max.y]) {
          for (const z of [box.min.z,box.max.z]) {
            const p = new Vector3(x,y,z).project(camera);
            if (Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z)) > 1) return true;
          }
        }
        return false;
      }).map(([id]) => id);
    });
    assert.deepEqual(outside, []);
    await shot('narrow-side');
    await page.setViewportSize({width:1280,height:720});
    await set('#explode',0);
    await page.evaluate(() => window.__showcase.view('isometric'));
    let previous = original.map(() => 0);
    for (const f of [.25,.5,.75,1]) {
      await set('#explode', f);
      assert.equal(await page.evaluate(() => window.__showcase.disassembly().factor), f);
      const current = await snapshot();
      previous = current.map((r,i) => {
        const distance = Math.hypot(...r.position.map((v,j) => v-original[i].position[j]));
        assert.ok(distance > previous[i], r.id); return distance;
      });
    }
    assert.deepEqual(await page.evaluate(() => {
      const boxes = [...window.modelParts].map(([id,p]) => [id,new window.SHOWCASE_THREE.THREE.Box3().setFromObject(p)]);
      return boxes.flatMap(([id,b],i) => boxes.slice(i+1).filter(([,other]) => b.intersectsBox(other)).map(([other]) => [id,other]));
    }), []);
    await shot('exploded');
    await set('#explode',0); assert.deepEqual(await snapshot(),original);
    let prior = original;
    for (let step = 1; step <= 11; step++) {
      await page.locator('#next').click();
      await page.waitForFunction(s => window.__showcase.disassembly().progress === s,step);
      const state = await snapshot();
      const removed = state.filter((r,i) => prior[i].visible && !r.visible).map(r => r.id);
      assert.ok(removed.length);
      const names = await page.evaluate(ids => window.TURBOFAN_SPEC.parts.filter(p => ids.includes(p.id)).map(p => p.zh),removed);
      const caption = await page.locator('#caption').innerText();
      assert.deepEqual(caption.split('。')[0].slice(2).split('、').sort(),names.sort());
      if ([1,5,11].includes(step)) await shot(`step-${step}`);
      await page.locator('#prev').click();
      await page.waitForFunction(s => window.__showcase.disassembly().progress === s,step-1);
      assert.deepEqual(await snapshot(),prior);
      await set('#scrub',step); prior = state;
    }
    assert.deepEqual(prior.filter(p => p.visible).map(p => p.id).sort(),['hp-shaft','lp-shaft']);
    await page.locator('#steps').selectOption('9');
    await page.waitForFunction(() => window.__showcase.disassembly().progress === 9);
    await page.locator('#play').click();
    await page.waitForFunction(() => window.__showcase.disassembly().progress > 9);
    await page.locator('#play').click();
    assert.equal(await page.evaluate(() => window.__showcase.disassembly().playing),false);
    console.log('18 assembly displacements, pairwise bounds, 11 captions and reversals, step selection, scrub and playback passed. Fan clearance passed at seven intermediate positions. All 18 assembly bounds fit the 390x844 Side view. Saved five screenshots.');
  } finally { await browser.close(); }
}
main().catch(e => {console.error(e);process.exitCode=1;});

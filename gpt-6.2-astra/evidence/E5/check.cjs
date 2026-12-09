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
    await page.evaluate(() => window.registerFeature(({parts}) => {window.modelParts = parts;}));
    const set = (id,value) => page.locator(id).fill(String(value));
    const snapshot = () => page.evaluate(() => [...window.modelParts].map(([id,p]) => ({id, position:p.position.toArray(),visible:p.visible})));
    const shot = name => page.screenshot({path:path.join(__dirname,`${name}.png`)});
    const original = await snapshot();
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
    console.log('18 assembly displacements, pairwise bounds, 11 captions and reversals, step selection, scrub, playback and four screenshots passed.');
  } finally { await browser.close(); }
}
main().catch(e => {console.error(e);process.exitCode=1;});

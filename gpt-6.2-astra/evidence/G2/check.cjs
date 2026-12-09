const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({viewport:{width:1280,height:720}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    await page.goto(pathToFileURL(path.resolve(__dirname,'../../02-cloud-tram/index.html')).href);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.evaluate(() => window.__showcase.tram.camera), 'overview');
    const samples = [];
    for (const [label, phase] of [['dusk',0],['night',1]]) {
      samples.push(await page.evaluate(t => {
        const {scene} = window.CloudTramGame;
        for (const name of ['Saltlight Terminus','Mango Tide',"Oliver's Cloudworks"]) {
          if (!scene.getObjectByName(name)?.isMesh) throw Error(`Missing island ${name}`);
        }
        window.__showcase.world.timeOfDay(t);
        window.__showcase.step(1);
        const sky = scene.children.find(o => o.material?.uniforms?.zenith);
        const windows = scene.children.find(o => o.isInstancedMesh && o.material.emissive.getHex() === 0xffb644);
        return { sky: sky.material.uniforms.zenith.value.getHex(), glow: windows.material.emissiveIntensity,
          stars: scene.children.find(o => o.isPoints).material.opacity };
      },phase));
      await page.screenshot({path:path.join(__dirname,label+'.png')});
    }
    assert.notEqual(samples[0].sky,samples[1].sky);
    assert.ok(samples[0].glow < samples[1].glow && samples[0].stars < samples[1].stars);
    const fps = await page.evaluate(() => new Promise(resolve => {
      requestAnimationFrame(start => {
        let frames=0;
        function sample(now) {
          if (++frames === 30) resolve(30000/(now-start)); else requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      });
    }));
    assert.deepEqual(errors,[]);
    console.log({samples, nightFps: fps.toFixed(1), frames:30, viewport:'1280x720', renderer:'SwiftShader'});
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});

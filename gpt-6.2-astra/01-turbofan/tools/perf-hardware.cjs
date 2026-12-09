const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { parseArgs } = require('node:util');
const { chromium } = require('playwright');

const { values } = parseArgs({ options: {
  chromium: { type: 'boolean' },
  swiftshader: { type: 'boolean' },
  'allow-software': { type: 'boolean' },
} });
const scenarios = ['assembled-idle', 'assembled-orbit', 'exploded-orbit', 'principle-orbit', 'section-orbit'];

async function measure(scenario) {
  const { renderer, controls } = window.perfViewer;
  const slider = document.querySelector('#explode');
  slider.value = scenario === 'exploded-orbit' ? 1 : 0;
  slider.dispatchEvent(new Event('input'));
  for (const mode of ['principle', 'section']) {
    const button = document.getElementById(mode);
    if ((button.getAttribute('aria-pressed') === 'true') !== (scenario === `${mode}-orbit`)) button.click();
  }
  const state = window.__showcase.principle();
  if (state.active !== (scenario === 'principle-orbit') || state.sectionCut !== (scenario === 'section-orbit') ||
      window.__showcase.disassembly().factor !== Number(scenario === 'exploded-orbit')) {
    throw new Error(`Unexpected viewer state for ${scenario}`);
  }
  controls.autoRotate = scenario !== 'assembled-idle';
  const nextFrame = () => new Promise(requestAnimationFrame);
  const settleUntil = performance.now() + 1500;
  let start;
  do { start = await nextFrame(); } while (start < settleUntil);
  let previous = start;
  const intervals = [];
  do {
    const now = await nextFrame();
    intervals.push(now - previous);
    previous = now;
  } while (previous - start < 10000);
  intervals.sort((a, b) => b - a);
  const slowest = intervals.slice(0, Math.ceil(intervals.length / 100));
  return {
    scenario, dpr: window.devicePixelRatio, renderPixelRatio: renderer.getPixelRatio(), frames: intervals.length,
    averageFps: 1000 * intervals.length / (previous - start),
    onePercentLowFps: 1000 * slowest.length / slowest.reduce((sum, ms) => sum + ms, 0),
    worstFrameMs: intervals[0], drawCalls: renderer.info.render.calls,
  };
}

async function main() {
  const browser = await chromium.launch({
    headless: false, channel: values.chromium ? 'chromium' : 'chrome',
    args: values.swiftshader ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [],
  });
  try {
    console.error(`Browser ${browser.version()}`);
    for (const deviceScaleFactor of [1, 2]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor });
      await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
      await page.waitForFunction(() => window.__showcase?.ready);
      const renderer = await page.evaluate(() => {
        window.registerFeature(viewer => { window.perfViewer = viewer; });
        const gl = window.perfViewer.renderer.getContext();
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        if (!info) throw new Error('Cannot identify the WebGL renderer');
        return gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
      });
      console.error(`DPR ${deviceScaleFactor} renderer: ${renderer}`);
      if (/swiftshader/i.test(renderer) && !values['allow-software']) {
        throw new Error('SwiftShader detected. Use --allow-software for a software run.');
      }
      for (const scenario of scenarios) {
        const result = await page.evaluate(measure, scenario);
        console.log(JSON.stringify(result));
        if (result.averageFps < 60) process.exitCode = 1;
      }
      await page.close();
    }
    if (process.exitCode) console.error('Average below 60 fps in one or more scenarios.');
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });

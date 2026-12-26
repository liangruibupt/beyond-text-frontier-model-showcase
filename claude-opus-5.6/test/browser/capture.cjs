const assert = require('node:assert/strict');
const { captureFrames } = require('../../tools/render.cjs');

// A stand-in film page; the real one is too slow to draw for every case here.
const page = ({ setup = '', ready = 'true', time = 't', width = 1920 } = {}) => `data:text/html,${encodeURIComponent(`
  <button id="start">start</button><canvas id="view" width="${width}" height="1080"></canvas>
  <script>
    const context = view.getContext('2d');
    window.__showcase = { renderFrameAt(t) {
      ${setup}
      context.fillRect(0, 0, 1 + t * 300, 9);
      return { ready: ${ready}, time: ${time} };
    } };
  </script>`)}`;

async function capture(count, url) {
  const frames = [];
  for await (const png of captureFrames(count, url)) frames.push(png);
  return frames;
}

// The renderer must stop at the first frame it cannot trust.
module.exports = async function checkCapture() {
  const frames = await capture(3, page());
  assert.equal(new Set(frames.map(png => png.toString('base64'))).size, 3, 'each frame has its own time');

  for (const [options, message] of [
    [{ setup: 'if (t > 0) throw new Error("boom");' }, /capturing frame 1 \(0\.033 s\) failed: .*boom/],
    [{ setup: 'reportError(new Error("boom"));' }, /page error: .*boom/],
    [{ setup: 'console.error("shader broke");' }, /page error: shader broke/],
    [{ ready: 'false' }, /capturing frame 0 .* the WebGL context was lost/],
    [{ time: 't + 1' }, /capturing frame 0 .* the page drew 1 s/],
    [{ width: 1280 }, /capturing frame 0 .* the picture is 1280x1080, expected 1920x1080/],
    [{ width: 0 }, /capturing frame 0 .* the picture is empty/]
  ]) {
    await assert.rejects(capture(2, page(options)), message);
  }
  await assert.rejects(capture(1, 'file:///no/such/page.html'), /ERR_FILE_NOT_FOUND/);
  console.log('capture: frames step by exact time; page errors, bad frames and a missing page stop the render');
};

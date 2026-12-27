# T6 (Three.js edition) integration

Re-run from the repository root, after `npx playwright install chromium`:

```bash
cd claude-opus-5.6 && npm ci && npm test && node evidence/v2/T6/capture.cjs
```

Full output and exit codes of every command are in `T6/commands.log`.

## Results

| Command (in `claude-opus-5.6`) | Result |
| --- | --- |
| `npm run test:v2` | 101 of 101 pass, exit 0 |
| `npm test` (baseline and v2) | 172 of 172 pass, exit 0 |
| `node evidence/v2/T6/capture.cjs` | all checks passed, exit 0 |
| `npm run verify:browser` (baseline page) | exit 0 |

Output of `capture.cjs`:

```text
high: {"terrain":{"resolution":{"x":512,"z":768},"vertices":394497,"octaves":7},"cloudLayers":6,"craneCount":24,"quality":"high","bloom":true,"pixelRatio":1,"width":960,"height":540,"antialiasing":"MSAA 4x render target","lastFrameMs":2886.899999999907,"toneMapping":"ACES Filmic"}
  t=0 rushan clearance 101.0 brightness 145.4 ± 23.4, 2877 ms
  t=20 rushan clearance 43.5 brightness 160.8 ± 29.0, 2443 ms
  t=55 shenyou clearance 174.4 brightness 164.7 ± 46.3, 2875 ms
  t=90 shenyou clearance 228.3 brightness 181.8 ± 32.9, 853 ms
  t=135 guiyin clearance 302.3 brightness 178.4 ± 33.7, 2265 ms
  t=165 guiyin clearance 43.2 brightness 134.2 ± 38.2, 1098 ms
  t=180 guiyin clearance 37.4 brightness 127.7 ± 38.7, 1042 ms
  state and every pixel repeat for 165, 20 and 90 s, drawn in another order
  features: mineral pigments: azurite, malachite, ochre; gold-leaf highlights; procedural rock micro-normals; folded rock strata; ink strokes and contours; height-based aerial perspective; derivative-based octave fade; normal-variance specular filtering; animated water ripples; Fresnel water reflection; sun shimmer on water; layered cloud sea; sunbeams; vignette; ACES Filmic tone mapping

low: {"terrain":{"resolution":{"x":192,"z":288},"vertices":55777,"octaves":4},"cloudLayers":3,"craneCount":8,"quality":"low","bloom":false,"pixelRatio":1,"width":960,"height":540,"antialiasing":"MSAA 4x render target","lastFrameMs":866,"toneMapping":"ACES Filmic"}
  t=0 rushan clearance 101.0 brightness 145.9 ± 23.4, 1400 ms
  t=20 rushan clearance 43.5 brightness 161.9 ± 28.7, 1128 ms
  t=55 shenyou clearance 174.4 brightness 164.3 ± 41.4, 1216 ms
  t=90 shenyou clearance 228.3 brightness 183.1 ± 31.3, 366 ms
  t=135 guiyin clearance 302.3 brightness 172.3 ± 31.5, 1069 ms
  t=165 guiyin clearance 43.2 brightness 124.9 ± 37.4, 568 ms
  t=180 guiyin clearance 37.4 brightness 118.8 ± 38.0, 549 ms
  state and every pixel repeat for 165, 20 and 90 s, drawn in another order

live playback, low, 960x540, software GL: {"frames":11,"seconds":7.264499999999998,"fps":1.5142129534035382}
controls: act buttons, scrubber, volume, mute, quality, keyboard, focus and fading all respond
errors [], remote requests [], glError 0
warnings: GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels
without WebGL 2: 无法显示：此浏览器或显卡不支持 WebGL 2。请换用新版浏览器，或开启硬件加速后重试。

all checks passed
```

## Asserted

- The page opens from `file://` in headless Chromium (SwiftShader) with no console or page errors, no remote requests and no GL errors. Seven times per quality level are not blank.
- State and every pixel repeat when a time is drawn again in another order.
- High and low rebuild different terrain, cloud layers and crane counts, and switch bloom.
- Act buttons, scrubber, volume, mute, quality, keyboard, focus outline and HUD fading respond. Without WebGL 2 the page shows a message.
- Unit tests: script order, no http(s) URLs in the case sources, and the hooks with a stub view and DOM.

## Choices

- Antialiasing is a 4x MSAA half-float render target, at both quality levels.
- Contract fix: the T4 props had no haze, so `scene.js` patches their materials with the terrain's atmosphere, using `LIGHT`, now exported by `shaders.js`. T2-T5 had no shader compile errors.
- Each draw ends with a one-pixel `readPixels`, so `lastFrameMs` includes the GPU work. Chrome logs a performance warning for it.

Screenshots in `T6/`: `hud-20s.jpg`, `view-66s.jpg`, `info-165s.jpg`, `no-webgl2.jpg`.

## Not covered

- No physical GPU was tested. The 1.5 fps above is software rendering at low quality and says nothing about real hardware.
- The pixel ratio was 1 in every headless run, so its high/low difference was not seen in the browser.
- Other browsers were not tested, and nobody has listened to the audio in the page.
- The full acceptance suite, MP4 pipeline and README are later tasks.

# T3 verification

Run from the repository root:

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser
cd copilot-fleet && npm ci && npm test
```

`commands.log` contains full output and exit codes. The configured dependency installation and unit tests pass. The configured browser verifier did not pass: the PR CI `CI / verify` run fails in the existing cloud-tram workshop check at `gpt-6.2-astra/02-cloud-tram/test/workshop.check.cjs:64` (`fitting.newVisible && fitting.newHeight > 0`). The same assertion and implementation are present on the PR base (`24f72ae`), and this PR changes no files under `gpt-6.2-astra/02-cloud-tram/`; it is unrelated to T3. The captured local browser run timed out earlier in the existing turbofan browser check under SwiftShader.

The file-URL browser assertion confirms `window.CopilotFleet.createCameraFlight().samplePose(55)` works. The camera API is published on `window.CopilotFleet`, alongside the T1 contracts. `window.__showcase` remains the T1 playback state API (`seek`, `getState`, `pause`, `play`); it is not the camera contract. The camera unit tests cover both act boundaries, repeatable absolute-time sampling, clearance throughout the flight, and ending speed. `camera-file-url.png` is the captured offline-page screenshot.

Not covered: scene-level visual camera motion; this case still has no terrain renderer to attach the sampled pose to.

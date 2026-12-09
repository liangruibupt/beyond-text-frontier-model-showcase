# G8 verification

From the repository root, run `cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser`. The matching Playwright Chromium must be installed (`npx playwright install --with-deps chromium`).

The browser suite opens the local HTML files over `file://`. For Cloud Tram it reads `window.__showcase` to check keyboard and emulated touch driving, camera switching, comfort and tips, passenger exchange and workshop purchases. The full output and exit codes are in [commands.log](commands.log).

[readme.png](readme.png) shows the new introduction rendered with markdown-it in Chromium. [departure.png](departure.png) shows the controls at Saltlight Terminus from the browser run. [controls.md](controls.md) maps each documented input to its handler.

The README link resolves to the local game entry point. Both prompt sections match the base revision byte for byte. The overview gestures were checked against the installed OrbitControls source. Physical touch devices and browsers other than Chromium were outside this check.

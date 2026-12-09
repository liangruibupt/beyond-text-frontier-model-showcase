# S0 verification

With Node 22.14+ and Playwright Chromium installed (see the model README), run from the repository root:

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser
```

The smoke check asserts a `file:` URL, `window.__showcase.ready === true` and a WebGL renderer. Chromium reported WebGL 2 and captured `00-smoke.png`. The unit runner found zero case tests. The log also records a bundle rebuild and a negative control: inserting `throw new Error("S0 deliberate page error");` after `render();` caused browser verification to exit 1. Restoring the page returned exit 0.

Coverage is limited to the smoke page on Chromium with SwiftShader. Case 01 and 02 behavior, other browsers and hardware GPU performance are outside S0.

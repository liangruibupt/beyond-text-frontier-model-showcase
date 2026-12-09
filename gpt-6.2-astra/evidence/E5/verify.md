## Reproduce

From the repository root with Node 22.14+ and the matching Playwright Chromium installed, run

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser && node evidence/E5/check.cjs
```

The E5 check opens the local turbofan page, operates its controls, reads `window.__showcase.disassembly()` and inspects the real group transforms. It samples four increasing slider values, checks all 153 pairs of assembly bounds at full explosion and compares the restored transforms at zero. For all eleven steps it compares newly hidden assemblies with the caption and checks that Previous restores every group's position and visibility. It also exercises step selection, scrubbing and play/pause, and saves the exploded view and steps 1, 5 and 11 here.

Verification covers Chromium with SwiftShader. Intermediate animation paths have no swept-volume collision test. Hardware frame rate, touch devices and other browsers were outside this check.

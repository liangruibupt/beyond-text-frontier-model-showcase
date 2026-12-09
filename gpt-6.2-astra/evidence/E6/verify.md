# E6 verification

From the repository root, with the matching Playwright Chromium installed, run

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser && node evidence/E5/check.cjs && node evidence/E6/check.cjs
```

The E5 check exercises the same viewer. It verifies assembly separation, reversible disassembly steps, fan clearance and camera framing at full explosion on a narrow screen.

The E6 check opens the viewer over `file://`, clicks the model, reads the five catalogue fields from the panel, and checks fading and restoration. It dismisses the panel with Escape and by clicking empty space. In principle mode it compares the actual fan and compressor rotor angles with their reported rate ratio and checks that a compressor stator stays fixed. It samples both particle buffers, checks that their shared intake splits into inner and outer streams, verifies core particles clear the cone and stay inside the narrowest nozzle opening, checks for expansion downstream, and switches the section plane on and off.

The check saves `panel.png`, `principle.png`, and `section.png` beside this file. The animation illustrates the flow and relative spool speeds. It does not simulate thermodynamics. Verification covers headless Chromium with software rendering. Touch and other browsers were not exercised.

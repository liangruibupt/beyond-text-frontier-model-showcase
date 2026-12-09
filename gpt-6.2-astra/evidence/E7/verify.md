# E7 turbofan acceptance

From the repository root with the matching Playwright Chromium installed, run

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser
```

The browser opens the local HTML file. The regular browser check covers the following interactions.

| Check | Evidence |
| --- | --- |
| All 18 catalogue assemblies can be picked in the exploded view. Instanced rotor counts match each catalogue stage. | `assembled.png`, `exploded.png` |
| Each assembly moves outward at four increasing slider values. All 153 bounding-box pairs are disjoint at full explosion. | `exploded.png` |
| Each of the 11 captions names the newly hidden parts. Previous restores each part’s visibility and position. | `step-1.png`, `step-5.png`, `step-11.png` |
| Hover identifies the spinner. Clicking the model opens a bilingual panel with function, material and principle. Escape and clicking empty space dismiss it. | `panel.png` |
| The two spool angles follow their specified speed ratio. The stator stays fixed and the particle streams separate after intake. Section toggles clipping. | `principle.png`, `section.png` |
| Arrow keys step forward and back. Space plays and pauses. Emulated touch selects a part and operates controls. R restores the assembled view and clears active modes and selection from slider focus. | `commands.log` |

The assembled 1280 × 720 Chromium viewport reported 145 draw calls and 0.43 fps on SwiftShader. The model test counted 559,876 instanced triangles and 555,628 bytes of embedded GLB data. The SPEC budgets are 300 calls, 1.5 million triangles and 20 MB of model data.

## Not covered

The 60 fps target on a mid-range laptop requires a hardware GPU measurement. Firefox, Safari, Edge, physical touch devices and multitouch gestures were outside this run.

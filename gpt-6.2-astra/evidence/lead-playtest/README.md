# Lead playtest, 2026-12-09

The lead opened both cases from `file://` in headed Google Chrome 158 on an Apple M1 Pro laptop (WebGL through ANGLE Metal, a hardware GPU, not SwiftShader), at a 1280 × 720 viewport. A Playwright script sent real key presses, mouse clicks and drags. The lead looked at every screenshot. This is a check on top of the workers' automated browser tests, not a replacement for them.

## 01 Turbofan exploded view

| Check | Result | Screenshot |
|---|---|---|
| Page loads the assembled engine | pass | |
| A mouse click at the right end of 爆炸视图 opens the view to 100 %; assemblies move apart along the axis and the external parts move outward | pass | ![100 % exploded view](turbofan-exploded.png) |
| 工作原理, 剖切, 下一步 and R reset respond | pass | |
| Clicking the model centre opens the panel for 短舱 · Nacelle (function, material, principle) and fades the other parts | pass | ![Part panel](turbofan-part-panel.png) |
| Page errors | none | |

## 02 Cloud tram

| Check | Result | Screenshot |
|---|---|---|
| Hold W to power up, release to coast, S to brake; HUD shows speed, comfort, passengers 8/16, tips, streak and track section | pass | ![Chase view while driving](cloud-tram-chase-view.png) |
| ← / → cycle the chase, side, cab and overview cameras | pass | |
| Approaching the platform shows 站台内 · 请停车; after stopping, the doors open, passengers get off and on, the doors close | pass | ![Arrival at Mango Tide](cloud-tram-arrival.png) |
| After the doors close, holding W departs on the return leg, and speed stays within the curves' safe speed | pass | |
| Comfort and tips rules: rough scripted driving dropped comfort to 3, broke the streak and rated the stop 急停 +35 | rules behave as described in the README | |
| Page errors | none | |

## Not covered
- The workshop after a round trip (covered by the G6 browser check).
- Sound, and real touch devices.

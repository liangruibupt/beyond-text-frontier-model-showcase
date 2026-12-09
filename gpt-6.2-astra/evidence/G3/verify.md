# Verify G3

From the repository root, run:

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser
```

The browser runner opens the tram over file://. It presses W, checks that both speed and acceleration rise, holds Control while releasing W, then releases Control and checks that Power is released and acceleration drops after 12 ticks. It brakes with the down arrow, cycles the camera with the left and right arrows, and drives through all five section types. It compares the rendered tram group's position with the rail curve at its travelled distance and checks the rounded speed against the HUD. A touch-enabled Chromium context holds and releases each pedal.

The side-camera screenshot in `sea-bridge.png` shows the tram on the bridge. The runner regenerates it at `output/playwright/G3-sea-bridge.png`. The route currently has track and bridge geometry. Island and sea scenery are separate work.

## Not covered

Physical touch devices, other browser engines, and a frame-rate benchmark. Camera lag, passenger visibility and body sway have no numeric visual assertions.

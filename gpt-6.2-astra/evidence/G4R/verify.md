# G4R verification

Run this from the repository root with the matching Playwright Chromium installed. The temporary copy of the G4 drive writes screenshots to G4R.

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser && (
  runner=$(mktemp evidence/G4R/drive-XXXXXX.cjs) &&
  trap 'rm -f "$runner"' EXIT &&
  cp evidence/G4/drive.cjs "$runner" &&
  node "$runner"
)
```

The unit tests isolate jerk, hard braking, curve overspeed and crosswind. They also check comfort recovery, tip multiplication and streak loss. The Chromium drive opens the game over file:// and observes comfort falling on the curve, bridge and braking straight. It compares the HUD speed and gauge with the tram state, checks the streak notice, and holds the Power and Brake buttons.

The drive sets the island world to dusk and night and captures the HUD in each. It checks computed text contrast for the destination, comfort and speed against a 4.5:1 threshold. The screenshots show the layout at the browser's desktop viewport.

Coverage is limited to Chromium. The contrast check uses computed CSS colours. The suite does not measure frame rate or test station boarding.

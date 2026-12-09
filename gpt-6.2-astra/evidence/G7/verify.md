# G7 Cloud tram acceptance

Run from the repository root with the matching Playwright Chromium installed.

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser
```

The browser runner opens the games over file:// and writes fresh screenshots to `output/playwright/`. The Cloud Tram entry point is `02-cloud-tram/test/browser.check.cjs`.

| Requirement | Browser observation |
| --- | --- |
| Driving and rails | Hold Power, measure increasing acceleration and speed, brake and compare speed. Match the HUD and the tram position to the rail curve in all five section types. |
| Comfort | Drive above the corner limit, cross the windy bridge and brake hard. Observe the comfort loss and the streak-break caption. |
| Stations | Stop inside the Mango Tide platform, earn 75 tips, verify the door moves, the tram stays still and the HUD tracks boarding. Check opening and waiting captions. |
| Workshop | Buy a rack for 25 tips, inspect the fitted model, and read both rollout captions. Replace the factory roof on the next visit. |
| Touch | Send touch-start and touch-end events to each pedal in a phone viewport. Compare speed and verify release. |
| Sound | Observe Web Audio oscillator starts during the drive. Check four-metre rail joints, departure and arrival bells, door chimes and the mute toggle. |

## Frame rate

One run averaged 38.3 fps over 30 consecutive animation-frame intervals at Saltlight Terminus, at 1280 × 720 with Chromium SwiftShader. The hardware 60 fps target still needs a laptop run.

## Coverage limits

The browser run uses headless Chromium and software WebGL. Hardware laptop performance, other browsers, physical touchscreens and speaker playback remain unverified.

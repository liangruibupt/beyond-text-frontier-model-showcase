# G5 station service

From the repository root, run:

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser
```

The unit test checks the three arrival awards. The browser check opens the game over `file://`, drives to Mango Tide with keyboard events and reads the simulation through `window.__showcase`. It checks that a smooth stop adds 75 tips and displays the opening caption. With Power held, the tram stays still, the platform-side door slides open and the passenger HUD follows boarding. The check captures `output/playwright/G5-mango-boarding.png` during boarding. It then checks that the tram closes its doors with 12 aboard, travels back to Saltlight, earns 15 for overrunning the stop and starts the next leg with eight aboard.

The unit test covers the 35-tip hard-braking award. The browser check exercises the smooth stop and overrun in Chromium with SwiftShader. Passenger walking paths are covered visually by the boarding screenshot.

The log includes the first full browser run. Its automated approach overran Mango Tide and received 15 tips. The repeated run uses an earlier braking point for the smooth stop.

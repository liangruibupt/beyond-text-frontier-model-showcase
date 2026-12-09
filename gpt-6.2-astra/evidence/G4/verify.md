# G4 verification

From the repository root, run the following with the matching Playwright Chromium installed.

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser && node evidence/G4/drive.cjs
```

All four commands exited 0 on the head rebased onto `master` after #116 (island world). Full output is in `commands.log`.

The unit tests isolate the four comfort penalties and check tip multiplication, idle scoring, streak loss and recovery. The additional Chromium drive holds Power through a banked curve and onto the sea bridge, then starts a fresh drive and brakes on the departure straight. It checks comfort changes on simulation ticks, the streak message, Crosswind, and both HUD speed readings. It captures the bridge HUD in `hud.png`.

Checks added for the rebased page:

- `world.js`, `comfort.js` and `hud.js` all load after `tram.js`, and `window.__showcase.world` is present.
- At dusk (`timeOfDay(0)`) and night (`timeOfDay(1)`), the header title, the comfort reading and the speed readout keep a text contrast of at least 4.5:1. Each background is composited over both pure black and pure white, so the check holds whatever the scene shows behind it. The measured minimum was 10.1:1. Screenshots: `hud-dusk.png`, `hud-night.png`.
- Pressing and holding the on-screen Power button raises speed (43 km/h after 240 ticks), and holding Brake then stops the tram.

Not covered: only Chromium was tested. The contrast check reads computed CSS colours and does not sample rendered pixels. The HUD starts with the eight riders visible in the tram model. Passenger exchanges and arrival bonuses belong to the stations task.

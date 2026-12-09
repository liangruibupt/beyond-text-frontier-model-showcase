# Verify the cloud tram track

From the repository root, run:

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser
```

Use Node 22.14 or later with the matching Playwright Chromium installed. Install the browser if needed with `npx playwright install --with-deps chromium` after `npm ci`.

The unit tests sample the route to check its five section types, elevation changes, bridge span, curvature-based speed limits and banking direction. Chromium opens the page over `file://`, waits for readiness, reads the section types and departure speed limit, then verifies that four debug steps deliver four updates of 1/60 second and that detaching stops delivery. The runner also checks for browser errors.

[track.png](track.png) shows the initial view. The browser runner regenerates it at `output/playwright/02-cloud-tram.png`. [commands.log](commands.log) records the full verification output and exit codes.

Coverage is limited to the G1 railway skeleton in Chromium. Driving, passengers and scenery belong to later issues. Frame rate and other browsers were not tested.

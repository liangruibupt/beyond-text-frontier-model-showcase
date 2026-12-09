# Verify Oliver's Cloudworks

Run from the repository root with Node.js 22.14 or later and Playwright Chromium installed.

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser
```

The Chromium check drives to Mango Tide and back to Saltlight, opens the workshop over file://, and checks the four part choices. It buys the brass rack, checks the 25-tip debit, reads both installation captions and the progress bar, and checks that the rack is attached to the moving tram. It verifies both departure captions and finds the rack on the tram after driving resumes.

On a second round trip the check buys the green roof. Both factory roof panels lift together while the replacement is hidden. The factory roof leaves the tram before the replacement descends. After rollout the check finds the visible replacement at its fitted height and confirms the factory roof is absent.

The runner writes screenshots to `output/playwright/`. The evidence copies show the shop (`G6-workshop.png`), the departing tram with the rack (`G6-modified-tram.png`), the lifted factory roof (`G6-roof-lift.png`) and the replacement back in service (`G6-fitted-roof.png`).

The purchase checks cover the rack and roof in desktop Chromium. Lanterns, vines and other browsers are outside this run. Installed parts last for the current game session.

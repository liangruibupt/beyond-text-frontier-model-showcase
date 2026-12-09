# Verify Oliver's Cloudworks

Run from the repository root with Node.js 22.14 or later and Playwright Chromium installed.

```sh
cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser
```

The Chromium check drives to Mango Tide and back to Saltlight, opens the workshop over file://, and checks the four part choices. It buys the brass rack, checks the 25-tip debit, reads both installation captions and the progress bar, and checks that the rack is attached to the moving tram. It verifies both departure captions and finds the rack on the tram after driving resumes.

The browser runner writes G6-workshop.png and G6-modified-tram.png to output/playwright/. The evidence directory contains copies from the recorded run.

Coverage is limited to the rack purchase in desktop Chromium. Installed parts last for the current game session.

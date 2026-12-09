# D1 verification

Run this block from the repository root with Node 22.14+, npm 10 and the project's Playwright Chromium installed.

```bash
set -e
(cd opus-5.5/09-singles-day/shotcraft &&
  npm ci && npm ls cross-spawn terser ws zod && npm audit --json &&
  npx tsc --noEmit &&
  npm run still -- --frame=30 --output=../../../gpt-6.2-astra/evidence/D1/still.png)
(cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser)
```

`commands.log` records the baseline and patched dependency trees and audits. The baseline audit exits 1 when it finds vulnerabilities. The patched audit must exit 0. The still checks that Remotion can bundle the composition and render frame 30. The browser suite opens the Astra showcases from disk and exercises their existing interaction checks. Full video encoding and other operating systems were outside this check.

## Dependabot head checks

All four heads were mergeable into `47a54ad`. Each passed Shotcraft installation, TypeScript and the frame-30 render. The full command output follows the combined branch's checks in `commands.log`.

| PR and tested commit | Shotcraft alerts fixed | Audit and Astra checks on the PR head |
|---|---|---|
| #112 `1f47b07` | #41, #47, #48 | Audit still reports zod, ws and terser. Astra passes its smoke-only suite. |
| #87 `7ba4b54` | #43 | Audit still reports cross-spawn, ws and zod. This head predates Astra's package manifest. |
| #113 `491857b` | All six | Clean audit and passing smoke-only Astra suite. Remotion warns that the CLI and core versions differ. |
| #90 `2faae17` | #31, #41, #43, #47, #48 | Audit still reports ws. This head predates Astra's package manifest. Remotion warns that the CLI and core versions differ. |

The first Astra browser run failed at the Cloud Tram roof-fitting assertion. The full suite passed on an unchanged retry. Both runs appear in commands.log.

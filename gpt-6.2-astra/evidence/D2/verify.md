# D2 dependency verification

Run this block from the repository root with Node 22.14 or newer, npm 10 or newer, and the Playwright Chromium build installed.

```bash
(
  set -e
  cd opus-5.5/10-live-flash-sale/shotcraft
  npm ci
  npx tsc --noEmit
  npm ls cross-spawn terser fast-uri ws zod
  npm audit --json
  npx remotion still src/index.ts LiveFlashShowcase --frame=30 --output=../../../gpt-6.2-astra/evidence/D2/still.png
  cd ../../../gpt-6.2-astra
  npm ci
  npm test
  npm run verify:browser
)
```

The log includes the master audit, both Dependabot heads, and the combined update. The installed dependency tree shows all five patched versions. The final ShotCraft audit reports zero vulnerabilities. The Astra browser suite opens local files and checks behaviour through `window.__showcase`, including WebGL readiness, tram acceleration and braking.

The original `npm run still` command selects the unregistered composition `AiflPromo`. The direct Remotion command renders frame 30 of the registered composition. The still covers one frame. Full video export and audio playback were outside the check.

PR #88 and PR #89 both passed ShotCraft install and typecheck. Each failed the original still command and retained security findings in other packages. Their historical heads predate the Astra package, so the Astra clean install failed on each head. The combined branch includes the Astra verification suite from master.

The first Astra browser run timed out waiting for turbofan disassembly step 9. The log retains that attempt and the retry with the same command, assertions and timeout.

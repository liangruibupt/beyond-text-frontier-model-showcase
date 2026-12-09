const { globSync } = require('node:fs');
const { spawnSync } = require('node:child_process');

const files = globSync('*/test/*.test.cjs').sort();
// With no paths, node --test would also discover browser.check.cjs.
if (files.length) {
  const result = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} else {
  console.log('0 case unit tests');
}

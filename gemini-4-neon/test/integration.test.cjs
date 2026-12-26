'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const CASE_DIR = path.resolve(__dirname, '..', '01-qianli-jiangshan');
const INDEX_HTML_PATH = path.join(CASE_DIR, 'index.html');
const hud = require('../01-qianli-jiangshan/hud.js');

test('hud.formatTime formats seconds cleanly as M:SS', () => {
  assert.equal(hud.formatTime(0), '0:00');
  assert.equal(hud.formatTime(5), '0:05');
  assert.equal(hud.formatTime(55), '0:55');
  assert.equal(hud.formatTime(135), '2:15');
  assert.equal(hud.formatTime(179.9), '2:59');
  assert.equal(hud.formatTime(180), '3:00');
});

test('hud.epilogueOpacityAt is deterministic, 0 before 166s, smooth ramp, 1 at 172..180s', () => {
  assert.equal(hud.epilogueOpacityAt(0), 0);
  assert.equal(hud.epilogueOpacityAt(135), 0);
  assert.equal(hud.epilogueOpacityAt(165.9), 0);
  const mid = hud.epilogueOpacityAt(169);
  assert.ok(mid > 0.45 && mid < 0.55, `expected ~0.5 at 169s, got ${mid}`);
  assert.equal(hud.epilogueOpacityAt(172), 1);
  assert.equal(hud.epilogueOpacityAt(179.9), 1);
  assert.equal(hud.epilogueOpacityAt(180), 1);
  assert.equal(hud.epilogueOpacityAt(169), mid, 'repeated calls must be identical');
});

test('index.html is standalone file:// safe (classic scripts only, no network URLs, no fetch)', () => {
  const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');

  assert.equal(/type\s*=\s*["']module["']/i.test(html), false, 'index.html must not use ES modules');
  assert.equal(/https?:\/\//i.test(html), false, 'index.html must not reference remote http/https URLs');
  assert.equal(/\bfetch\s*\(/i.test(html), false, 'index.html must not call fetch()');

  // Verify every <script src="..."> resolves to an existing relative local file
  const scriptSrcMatches = [...html.matchAll(/<script\s+[^>]*src=["']([^"']+)["']/gi)];
  assert.ok(scriptSrcMatches.length >= 12, 'expected all classic script tags in index.html');
  for (const m of scriptSrcMatches) {
    const src = m[1];
    assert.equal(src.startsWith('/'), false, `script src must be relative: ${src}`);
    const resolved = path.resolve(CASE_DIR, src);
    assert.equal(fs.existsSync(resolved), true, `missing script target: ${src}`);
  }
});

test('main.js and hud.js do not use fetch() or remote URLs', () => {
  for (const file of ['main.js', 'hud.js']) {
    const content = fs.readFileSync(path.join(CASE_DIR, file), 'utf8');
    assert.equal(/\bfetch\s*\(/i.test(content), false, `${file} must not call fetch()`);
    assert.equal(/https?:\/\//i.test(content), false, `${file} must not contain remote URLs`);
  }
});

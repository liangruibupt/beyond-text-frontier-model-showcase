const { test, before } = require('node:test');
const assert = require('node:assert/strict');
require('../track.js');

let track;
before(async () => { track = globalThis.CloudTramTrack.create(await import('three')); });

test('route passes through the five sections with sustained grades and a long bridge', () => {
  const spans = new Map();
  const { length, curve, sectionAt } = track;
  for (let d = 0; d < length; d += 0.5) {
    const section = sectionAt(d);
    const span = spans.get(section) || { distance: 0, rise: 0 };
    span.distance += 0.5;
    span.rise += curve.getPointAt(Math.min(1, (d + 0.5) / length)).y - curve.getPointAt(d / length).y;
    spans.set(section, span);
  }
  assert.deepEqual([...spans.keys()], ['straight', 'climb', 'banked-curve', 'descent', 'sea-bridge']);
  assert.ok(spans.get('climb').rise > 4);
  assert.ok(spans.get('descent').rise < -4);
  assert.ok(spans.get('sea-bridge').distance > length / 5);
});

test('tighter measured bends have lower speed limits', () => {
  const { length, curve, safeSpeedAt } = track;
  const samples = [];
  for (let d = 2; d < length - 2; d += 1) {
    const a = curve.getTangentAt((d - 0.5) / length);
    const b = curve.getTangentAt((d + 0.5) / length);
    a.y = b.y = 0;
    samples.push({ turn: a.angleTo(b), speed: safeSpeedAt(d) });
  }
  samples.sort((a, b) => a.turn - b.turn);
  const straight = samples[0], gentle = samples[Math.floor(samples.length * 0.6)], tight = samples.at(-1);
  assert.ok(straight.speed > gentle.speed && gentle.speed > tight.speed);
  assert.ok(tight.speed > 0 && Number.isFinite(straight.speed));
});

test('inside rail is lower at the apex of a banked curve', () => {
  const { curve, length, mesh, sectionAt } = track;
  const [left, right] = mesh.children.filter(part => part.name === 'rail');
  const rings = left.geometry.attributes.position.count / 4;
  let maxBank = 0;
  for (let i = 1; i < rings - 1; i++) {
    const u = i / (rings - 1);
    if (sectionAt(u * length) !== 'banked-curve') continue;
    const a = curve.getTangentAt(u - 0.002), b = curve.getTangentAt(u + 0.002);
    const turn = a.z * b.x - a.x * b.z;
    const heightDifference = right.geometry.attributes.position.getY(i * 4) - left.geometry.attributes.position.getY(i * 4);
    maxBank = Math.max(maxBank, Math.abs(heightDifference));
    if (Math.abs(heightDifference) > 0.1) assert.ok(turn * heightDifference > 0);
  }
  assert.ok(maxBank > 0.15);
});

(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.GeminiNeon = root.GeminiNeon || {};
    root.GeminiNeon.rng = api;
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DEFAULT_SEED = 0x514c4a53; // "QLJS"

  function hashString(str) {
    var hash = 0x811c9dc5;
    for (var i = 0; i < str.length; i += 1) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return hash >>> 0;
  }

  function normalizeSeed(seed) {
    if (seed === undefined || seed === null) {
      return DEFAULT_SEED;
    }
    if (typeof seed === 'number') {
      if (!Number.isFinite(seed)) {
        throw new TypeError('RNG seed number must be finite');
      }
      return seed >>> 0;
    }
    if (typeof seed === 'string') {
      return hashString(seed);
    }
    throw new TypeError('RNG seed must be a finite number or string');
  }

  function mulberry32(seed) {
    var state = normalizeSeed(seed);
    return function next() {
      state = (state + 0x6d2b79f5) | 0;
      var t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createRng(seed) {
    var normalized = normalizeSeed(seed);
    var nextFloat = mulberry32(normalized);

    function next() {
      return nextFloat();
    }

    function range(min, max) {
      if (typeof min !== 'number' || typeof max !== 'number' || !Number.isFinite(min) || !Number.isFinite(max)) {
        throw new TypeError('range(min, max) requires finite numbers');
      }
      if (max < min) {
        throw new RangeError('range(min, max) requires max >= min');
      }
      return min + nextFloat() * (max - min);
    }

    function int(min, max) {
      if (!Number.isInteger(min) || !Number.isInteger(max)) {
        throw new TypeError('int(min, max) requires integers');
      }
      if (max < min) {
        throw new RangeError('int(min, max) requires max >= min');
      }
      return min + Math.floor(nextFloat() * (max - min + 1));
    }

    function chance(probability) {
      var p = probability === undefined ? 0.5 : probability;
      if (typeof p !== 'number' || !Number.isFinite(p)) {
        throw new TypeError('chance(probability) requires a finite number');
      }
      return nextFloat() < p;
    }

    function pick(items) {
      if (!Array.isArray(items) || items.length === 0) {
        throw new TypeError('pick(items) requires a non-empty array');
      }
      return items[Math.floor(nextFloat() * items.length)];
    }

    function fork(salt) {
      var saltHash = typeof salt === 'string' ? hashString(salt) : normalizeSeed(salt);
      var derived = (Math.imul(normalized ^ saltHash, 0x9e3779b1) ^ (saltHash >>> 13)) >>> 0;
      return createRng(derived);
    }

    return Object.freeze({
      seed: normalized,
      next: next,
      range: range,
      int: int,
      chance: chance,
      pick: pick,
      fork: fork
    });
  }

  return Object.freeze({
    DEFAULT_SEED: DEFAULT_SEED,
    hashString: hashString,
    normalizeSeed: normalizeSeed,
    mulberry32: mulberry32,
    createRng: createRng
  });
});

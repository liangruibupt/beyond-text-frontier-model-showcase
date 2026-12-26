(function (root, factory) {
  var timeline = null;
  if (typeof module === 'object' && module.exports) {
    try {
      timeline = require('./timeline.js');
    } catch (_err) {
      timeline = null;
    }
  } else if (root && root.GeminiNeon && root.GeminiNeon.timeline) {
    timeline = root.GeminiNeon.timeline;
  }

  var api = factory(timeline);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.GeminiNeon = root.GeminiNeon || {};
    root.GeminiNeon.showcase = api;
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this, function (timeline) {
  'use strict';

  var GLOBAL_KEY = '__showcase';
  var TIME_UNIT = 'seconds';
  var DURATION = timeline ? timeline.DURATION : 180;
  var ACT_NAMES = timeline ? timeline.ACT_NAMES : Object.freeze(['入山', '神游', '归隐']);

  var REQUIRED_METHODS = Object.freeze(['seek', 'getState', 'pause', 'play']);

  /**
   * API contract for `window.__showcase`.
   * All time values are expressed in seconds within [0, 180].
   *
   * - seek(seconds: number): void | state — jump deterministically to `seconds`
   * - getState(): { time, duration, paused, act, actIndex?, progress? }
   * - pause(): void — pause playback clock
   * - play(): void — resume playback clock
   */
  var API_SPEC = Object.freeze({
    globalKey: GLOBAL_KEY,
    timeUnit: TIME_UNIT,
    durationSeconds: DURATION,
    methods: Object.freeze({
      seek: 'seek(seconds: number) -> jumps deterministically to time in seconds [0, 180]',
      getState: 'getState() -> { time: number (s), duration: 180, paused: boolean, act: string, actIndex?: number, progress?: number }',
      pause: 'pause() -> pauses timeline playback',
      play: 'play() -> resumes timeline playback'
    })
  });

  function expectedAct(time) {
    if (timeline) {
      return timeline.actAt(time);
    }
    if (time < 55) return { index: 0, name: ACT_NAMES[0] };
    if (time < 135) return { index: 1, name: ACT_NAMES[1] };
    return { index: 2, name: ACT_NAMES[2] };
  }

  function validateShowcaseHandle(handle) {
    var errors = [];
    if (!handle || typeof handle !== 'object') {
      return { ok: false, errors: ['window.__showcase must be a non-null object'] };
    }
    for (var i = 0; i < REQUIRED_METHODS.length; i += 1) {
      var method = REQUIRED_METHODS[i];
      if (typeof handle[method] !== 'function') {
        errors.push('window.__showcase.' + method + ' must be a function');
      }
    }
    return { ok: errors.length === 0, errors: errors };
  }

  function validateShowcaseState(state) {
    var errors = [];
    if (!state || typeof state !== 'object') {
      return { ok: false, errors: ['showcase state must be a non-null object'] };
    }

    var validTime = typeof state.time === 'number' && Number.isFinite(state.time) && state.time >= 0 && state.time <= DURATION;
    if (!validTime) {
      errors.push('state.time must be a finite number in seconds within [0, ' + DURATION + ']');
    }

    if (state.duration !== DURATION) {
      errors.push('state.duration must equal ' + DURATION + ' (seconds)');
    }

    if (typeof state.paused !== 'boolean') {
      errors.push('state.paused must be a boolean');
    }

    if (typeof state.act !== 'string' || ACT_NAMES.indexOf(state.act) === -1) {
      errors.push('state.act must be one of: ' + ACT_NAMES.join(', '));
    } else if (validTime) {
      var expected = expectedAct(state.time);
      if (state.act !== expected.name) {
        errors.push('state.act ("' + state.act + '") does not match actAt(' + state.time + ') ("' + expected.name + '")');
      }
      if (state.actIndex !== undefined && state.actIndex !== expected.index) {
        errors.push('state.actIndex (' + state.actIndex + ') does not match actAt(' + state.time + ').index (' + expected.index + ')');
      }
    }

    if (state.actIndex !== undefined) {
      if (!Number.isInteger(state.actIndex) || state.actIndex < 0 || state.actIndex >= ACT_NAMES.length) {
        errors.push('state.actIndex must be an integer in [0, ' + (ACT_NAMES.length - 1) + ']');
      }
    }

    if (state.progress !== undefined) {
      if (typeof state.progress !== 'number' || !Number.isFinite(state.progress) || state.progress < 0 || state.progress > 1) {
        errors.push('state.progress must be a finite number in [0, 1]');
      }
    }

    return { ok: errors.length === 0, errors: errors };
  }

  function assertShowcaseHandle(handle) {
    var result = validateShowcaseHandle(handle);
    if (!result.ok) {
      throw new Error('Invalid showcase handle: ' + result.errors.join('; '));
    }
    return handle;
  }

  function assertShowcaseState(state) {
    var result = validateShowcaseState(state);
    if (!result.ok) {
      throw new Error('Invalid showcase state: ' + result.errors.join('; '));
    }
    return state;
  }

  return Object.freeze({
    GLOBAL_KEY: GLOBAL_KEY,
    TIME_UNIT: TIME_UNIT,
    DURATION: DURATION,
    REQUIRED_METHODS: REQUIRED_METHODS,
    API_SPEC: API_SPEC,
    validateShowcaseHandle: validateShowcaseHandle,
    validateShowcaseState: validateShowcaseState,
    assertShowcaseHandle: assertShowcaseHandle,
    assertShowcaseState: assertShowcaseState
  });
});

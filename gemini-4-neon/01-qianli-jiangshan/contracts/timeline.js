(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.GeminiNeon = root.GeminiNeon || {};
    root.GeminiNeon.timeline = api;
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DURATION = 180;
  var ACT_1_END = 55;
  var ACT_2_END = 135;
  var ACT_BOUNDARIES = Object.freeze([ACT_1_END, ACT_2_END]);
  var ACT_NAMES = Object.freeze(['入山', '神游', '归隐']);

  var ACTS = Object.freeze([
    Object.freeze({
      index: 0,
      number: 1,
      id: 'rushan',
      name: '入山',
      start: 0,
      end: ACT_1_END,
      duration: ACT_1_END
    }),
    Object.freeze({
      index: 1,
      number: 2,
      id: 'shenyou',
      name: '神游',
      start: ACT_1_END,
      end: ACT_2_END,
      duration: ACT_2_END - ACT_1_END
    }),
    Object.freeze({
      index: 2,
      number: 3,
      id: 'guiyin',
      name: '归隐',
      start: ACT_2_END,
      end: DURATION,
      duration: DURATION - ACT_2_END
    })
  ]);

  function clampTime(t) {
    if (typeof t !== 'number' || !Number.isFinite(t)) {
      throw new TypeError('Timeline time t must be a finite number (seconds)');
    }
    if (t < 0) return 0;
    if (t > DURATION) return DURATION;
    return t;
  }

  function actAt(t) {
    var time = clampTime(t);
    var act;
    if (time < ACT_1_END) {
      act = ACTS[0];
    } else if (time < ACT_2_END) {
      act = ACTS[1];
    } else {
      act = ACTS[2];
    }
    var localTime = time - act.start;
    var progress = act.duration > 0 ? Math.min(1, Math.max(0, localTime / act.duration)) : 1;
    return Object.freeze({
      index: act.index,
      number: act.number,
      id: act.id,
      name: act.name,
      start: act.start,
      end: act.end,
      duration: act.duration,
      time: time,
      localTime: localTime,
      progress: progress
    });
  }

  function actNameAt(t) {
    return actAt(t).name;
  }

  return Object.freeze({
    DURATION: DURATION,
    ACT_1_END: ACT_1_END,
    ACT_2_END: ACT_2_END,
    ACT_BOUNDARIES: ACT_BOUNDARIES,
    ACT_NAMES: ACT_NAMES,
    ACTS: ACTS,
    clampTime: clampTime,
    actAt: actAt,
    actNameAt: actNameAt
  });
});

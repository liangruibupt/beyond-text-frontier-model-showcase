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
    root.GeminiNeon.score = api;
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this, function (timeline) {
  'use strict';

  var TIME_UNIT = 'seconds';
  var DURATION = timeline ? timeline.DURATION : 180;
  var ACT_NAMES = timeline ? timeline.ACT_NAMES : Object.freeze(['入山', '神游', '归隐']);

  var INSTRUMENTS = Object.freeze([
    'guqin',
    'xiao',
    'guzheng',
    'pipa',
    'bell',
    'percussion',
    'pad'
  ]);

  var CUE_TYPES = Object.freeze([
    'act',
    'camera',
    'atmosphere',
    'lighting',
    'hud',
    'audio',
    'marker'
  ]);

  var NOTE_EVENT_SCHEMA = Object.freeze({
    time: 'number (seconds, [0, 180])',
    duration: 'number (seconds, > 0)',
    instrument: 'string (non-empty)',
    midi: 'number ([0, 127], required if freq omitted)',
    freq: 'number (Hz > 0, required if midi omitted)',
    velocity: 'number ([0, 1])',
    pan: 'number (optional, [-1, 1])',
    articulation: 'string (optional, non-empty)',
    voice: 'string (optional, non-empty)'
  });

  var CUE_EVENT_SCHEMA = Object.freeze({
    time: 'number (seconds, [0, 180])',
    type: 'string (non-empty)',
    label: 'string (non-empty)',
    act: 'string (optional, one of 入山/神游/归隐)',
    payload: 'object (optional, non-null plain object)'
  });

  function isFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
  }

  function isNonEmptyString(value) {
    return typeof value === 'string' && value.trim().length > 0;
  }

  function midiToFreq(midi) {
    if (!isFiniteNumber(midi)) {
      throw new TypeError('midiToFreq(midi) requires a finite number');
    }
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function validateNoteEvent(event) {
    var errors = [];
    if (!event || typeof event !== 'object' || Array.isArray(event)) {
      return { ok: false, errors: ['note event must be a non-null object'] };
    }

    if (!isFiniteNumber(event.time) || event.time < 0 || event.time > DURATION) {
      errors.push('note.time must be a finite number in [0, ' + DURATION + ']');
    }

    if (!isFiniteNumber(event.duration) || event.duration <= 0) {
      errors.push('note.duration must be a finite number > 0');
    }

    if (!isNonEmptyString(event.instrument)) {
      errors.push('note.instrument must be a non-empty string');
    }

    var hasMidi = event.midi !== undefined;
    var hasFreq = event.freq !== undefined;
    if (!hasMidi && !hasFreq) {
      errors.push('note must specify midi or freq');
    }
    if (hasMidi && (!isFiniteNumber(event.midi) || event.midi < 0 || event.midi > 127)) {
      errors.push('note.midi must be a finite number in [0, 127]');
    }
    if (hasFreq && (!isFiniteNumber(event.freq) || event.freq <= 0)) {
      errors.push('note.freq must be a finite number > 0');
    }

    if (!isFiniteNumber(event.velocity) || event.velocity < 0 || event.velocity > 1) {
      errors.push('note.velocity must be a finite number in [0, 1]');
    }

    if (event.pan !== undefined && (!isFiniteNumber(event.pan) || event.pan < -1 || event.pan > 1)) {
      errors.push('note.pan must be a finite number in [-1, 1]');
    }

    if (event.articulation !== undefined && !isNonEmptyString(event.articulation)) {
      errors.push('note.articulation must be a non-empty string when provided');
    }

    if (event.voice !== undefined && !isNonEmptyString(event.voice)) {
      errors.push('note.voice must be a non-empty string when provided');
    }

    return { ok: errors.length === 0, errors: errors };
  }

  function validateCueEvent(event) {
    var errors = [];
    if (!event || typeof event !== 'object' || Array.isArray(event)) {
      return { ok: false, errors: ['cue event must be a non-null object'] };
    }

    if (!isFiniteNumber(event.time) || event.time < 0 || event.time > DURATION) {
      errors.push('cue.time must be a finite number in [0, ' + DURATION + ']');
    }

    if (!isNonEmptyString(event.type)) {
      errors.push('cue.type must be a non-empty string');
    }

    if (!isNonEmptyString(event.label)) {
      errors.push('cue.label must be a non-empty string');
    }

    if (event.act !== undefined && (typeof event.act !== 'string' || ACT_NAMES.indexOf(event.act) === -1)) {
      errors.push('cue.act must be one of: ' + ACT_NAMES.join(', '));
    }

    if (event.payload !== undefined && (!event.payload || typeof event.payload !== 'object' || Array.isArray(event.payload))) {
      errors.push('cue.payload must be a plain object when provided');
    }

    return { ok: errors.length === 0, errors: errors };
  }

  function validateScore(score) {
    var errors = [];
    if (!score || typeof score !== 'object' || Array.isArray(score)) {
      return { ok: false, errors: ['score must be a non-null object'] };
    }

    if (score.duration !== DURATION) {
      errors.push('score.duration must equal ' + DURATION + ' (seconds)');
    }

    if (!Array.isArray(score.notes)) {
      errors.push('score.notes must be an array');
    } else {
      for (var i = 0; i < score.notes.length; i += 1) {
        var noteResult = validateNoteEvent(score.notes[i]);
        if (!noteResult.ok) {
          errors.push('notes[' + i + ']: ' + noteResult.errors.join(', '));
        }
      }
    }

    if (!Array.isArray(score.cues)) {
      errors.push('score.cues must be an array');
    } else {
      for (var j = 0; j < score.cues.length; j += 1) {
        var cueResult = validateCueEvent(score.cues[j]);
        if (!cueResult.ok) {
          errors.push('cues[' + j + ']: ' + cueResult.errors.join(', '));
        }
      }
    }

    return { ok: errors.length === 0, errors: errors };
  }

  function sortEvents(events) {
    if (!Array.isArray(events)) {
      throw new TypeError('sortEvents(events) requires an array');
    }
    return events
      .map(function (ev, idx) { return { ev: ev, idx: idx }; })
      .sort(function (a, b) {
        if (a.ev.time !== b.ev.time) return a.ev.time - b.ev.time;
        return a.idx - b.idx;
      })
      .map(function (entry) { return entry.ev; });
  }

  function eventsInRange(events, start, end, inclusiveEnd) {
    if (!Array.isArray(events)) {
      throw new TypeError('eventsInRange(events, start, end) requires an array');
    }
    if (!isFiniteNumber(start) || !isFiniteNumber(end)) {
      throw new TypeError('eventsInRange requires finite start and end numbers');
    }
    var result = [];
    for (var i = 0; i < events.length; i += 1) {
      var ev = events[i];
      if (!ev || !isFiniteNumber(ev.time)) continue;
      if (ev.time >= start && (inclusiveEnd ? ev.time <= end : ev.time < end)) {
        result.push(ev);
      }
    }
    return result;
  }

  return Object.freeze({
    TIME_UNIT: TIME_UNIT,
    DURATION: DURATION,
    INSTRUMENTS: INSTRUMENTS,
    CUE_TYPES: CUE_TYPES,
    NOTE_EVENT_SCHEMA: NOTE_EVENT_SCHEMA,
    CUE_EVENT_SCHEMA: CUE_EVENT_SCHEMA,
    midiToFreq: midiToFreq,
    validateNoteEvent: validateNoteEvent,
    validateCueEvent: validateCueEvent,
    validateScore: validateScore,
    sortEvents: sortEvents,
    eventsInRange: eventsInRange
  });
});

(function (root, factory) {
  var rng = null;
  var timeline = null;
  var scoreContract = null;
  var camera = null;

  if (typeof module === 'object' && module.exports) {
    rng = require('./contracts/rng.js');
    timeline = require('./contracts/timeline.js');
    scoreContract = require('./contracts/score.js');
  } else if (root && root.GeminiNeon) {
    rng = root.GeminiNeon.rng || null;
    timeline = root.GeminiNeon.timeline || null;
    scoreContract = root.GeminiNeon.score || null;
    camera = root.GeminiNeon.camera || null;
  }

  var api = factory(rng, timeline, scoreContract, camera);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.GeminiNeon = root.GeminiNeon || {};
    root.GeminiNeon.scoreEngine = api;
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this, function (rng, timeline, scoreContract, camera) {
  'use strict';

  var DEFAULT_DURATION = timeline ? timeline.DURATION : 180;
  var DEFAULT_SEED = rng ? rng.DEFAULT_SEED : 0x514c4a53;

  // D Gong pentatonic scale (D 宫五声调式): D(2), E(4), F#(6), A(9), B(11)
  var SCALE_ROOT = 2;
  var PENTATONIC_PITCH_CLASSES = Object.freeze([2, 4, 6, 9, 11]);
  var PENTATONIC_DEGREE_NAMES = Object.freeze(['宫', '商', '角', '徵', '羽']);

  /**
   * Single-source visual reveal cue times (seconds on the 180s timeline).
   * If T3 camera module exposes `GeminiNeon.camera.REVEAL_TIMES`, those values
   * are used; otherwise T3/T5 can read `GeminiNeon.scoreEngine.REVEAL_TIMES`.
   *
   * - peaksReveal:   48s (end of Act 1 入山 rise, unveiling the blue-green peaks)
   * - spireReveal:   95s (mid Act 2 神游, unveiling the central towering spire)
   * - duskArrival:  138s (early Act 3 归隐, warm dusk light settling over the river)
   * - titleEpilogue: 166s (late Act 3 归隐, serene calligraphy title epilogue)
   */
  var DEFAULT_REVEAL_TIMES = Object.freeze({
    peaksReveal: 48,
    spireReveal: 95,
    duskArrival: 138,
    titleEpilogue: 166
  });

  function resolveRevealTimes(duration) {
    var src = (camera && camera.REVEAL_TIMES) ? camera.REVEAL_TIMES : DEFAULT_REVEAL_TIMES;
    var scale = duration / DEFAULT_DURATION;
    function getTime(key) {
      var base = typeof src[key] === 'number' && Number.isFinite(src[key]) ? src[key] : DEFAULT_REVEAL_TIMES[key];
      return Math.max(0, Math.min(duration, Number((base * scale).toFixed(3))));
    }
    return Object.freeze({
      peaksReveal: getTime('peaksReveal'),
      spireReveal: getTime('spireReveal'),
      duskArrival: getTime('duskArrival'),
      titleEpilogue: getTime('titleEpilogue')
    });
  }

  var REVEAL_TIMES = resolveRevealTimes(DEFAULT_DURATION);

  var REVEAL_CUES = Object.freeze([
    Object.freeze({ key: 'peaksReveal', time: REVEAL_TIMES.peaksReveal, type: 'camera', label: 'peaks_reveal', act: '入山' }),
    Object.freeze({ key: 'spireReveal', time: REVEAL_TIMES.spireReveal, type: 'camera', label: 'spire_reveal', act: '神游' }),
    Object.freeze({ key: 'duskArrival', time: REVEAL_TIMES.duskArrival, type: 'lighting', label: 'dusk_arrival', act: '归隐' }),
    Object.freeze({ key: 'titleEpilogue', time: REVEAL_TIMES.titleEpilogue, type: 'hud', label: 'title_epilogue', act: '归隐' })
  ]);

  function isPentatonicMidi(midi) {
    if (typeof midi !== 'number' || !Number.isFinite(midi) || !Number.isInteger(midi)) {
      return false;
    }
    var pc = ((midi % 12) + 12) % 12;
    return PENTATONIC_PITCH_CLASSES.indexOf(pc) !== -1;
  }

  function buildScaleMidiRange(minMidi, maxMidi) {
    var list = [];
    for (var m = minMidi; m <= maxMidi; m += 1) {
      if (isPentatonicMidi(m)) {
        list.push(m);
      }
    }
    return Object.freeze(list);
  }

  var REGISTERS = Object.freeze({
    guqinLow: buildScaleMidiRange(38, 57),   // D2 .. A3
    guqinMid: buildScaleMidiRange(50, 71),   // D3 .. B4
    guqinHigh: buildScaleMidiRange(62, 81),  // D4 .. A5 (harmonics / 泛音)
    guzheng: buildScaleMidiRange(50, 86),    // D3 .. D6
    xiao: buildScaleMidiRange(62, 81),       // D4 .. A5
    padLow: buildScaleMidiRange(38, 57),     // D2 .. A3
    padMid: buildScaleMidiRange(50, 69),     // D3 .. A4
    bell: buildScaleMidiRange(74, 86)        // D5 .. D6
  });

  // Pentatonic chord voicings (all strictly D Gong pitch classes)
  var PAD_VOICINGS = Object.freeze([
    Object.freeze([50, 57, 62]), // D3, A3, D4 (open fifth + octave)
    Object.freeze([52, 59, 66]), // E3, B3, F#4 (商 open voicing)
    Object.freeze([45, 52, 57, 64]), // A2, E3, A3, E4 (徵 spacious)
    Object.freeze([47, 54, 59, 62]), // B2, F#3, B3, D4 (羽 warm)
    Object.freeze([38, 50, 54, 57, 62]) // D2, D3, F#3, A3, D4 (grand Gong)
  ]);

  function toFreq(midi) {
    if (scoreContract && typeof scoreContract.midiToFreq === 'function') {
      return scoreContract.midiToFreq(midi);
    }
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function clamp(val, min, max) {
    if (val < min) return min;
    if (val > max) return max;
    return val;
  }

  function round3(val) {
    return Math.round(val * 1000) / 1000;
  }

  function makeNote(time, duration, instrument, midi, velocity, pan, articulation, voice, maxDuration) {
    var t = round3(clamp(time, 0, maxDuration));
    var dur = round3(Math.max(0.08, duration));
    var vel = round3(clamp(velocity, 0.02, 1.0));
    var p = round3(clamp(pan === undefined ? 0 : pan, -1, 1));
    var note = {
      time: t,
      duration: dur,
      instrument: instrument,
      midi: midi,
      freq: Number(toFreq(midi).toFixed(4)),
      velocity: vel,
      pan: p
    };
    if (articulation) note.articulation = articulation;
    if (voice) note.voice = voice;
    return note;
  }

  function buildCues(duration, revealTimes) {
    var scale = duration / DEFAULT_DURATION;
    var act1End = timeline ? timeline.ACT_1_END * scale : 55 * scale;
    var act2End = timeline ? timeline.ACT_2_END * scale : 135 * scale;
    var actNames = timeline ? timeline.ACT_NAMES : ['入山', '神游', '归隐'];

    var cues = [
      {
        time: 0,
        type: 'act',
        label: 'act1_rushan_start',
        act: actNames[0],
        payload: { actIndex: 0, mood: 'sparse_entry' }
      },
      {
        time: revealTimes.peaksReveal,
        type: 'camera',
        label: 'peaks_reveal',
        act: actNames[0],
        payload: { reveal: 'peaksReveal', intensity: 0.76 }
      },
      {
        time: round3(act1End),
        type: 'act',
        label: 'act2_shenyou_start',
        act: actNames[1],
        payload: { actIndex: 1, mood: 'expansive_middle' }
      },
      {
        time: revealTimes.spireReveal,
        type: 'camera',
        label: 'spire_reveal',
        act: actNames[1],
        payload: { reveal: 'spireReveal', intensity: 0.92 }
      },
      {
        time: round3(act2End),
        type: 'act',
        label: 'act3_guiyin_start',
        act: actNames[2],
        payload: { actIndex: 2, mood: 'spacious_ending' }
      },
      {
        time: revealTimes.duskArrival,
        type: 'lighting',
        label: 'dusk_arrival',
        act: actNames[2],
        payload: { reveal: 'duskArrival', intensity: 0.52 }
      },
      {
        time: revealTimes.titleEpilogue,
        type: 'hud',
        label: 'title_epilogue',
        act: actNames[2],
        payload: { reveal: 'titleEpilogue', intensity: 0.22 }
      }
    ];

    return scoreContract ? scoreContract.sortEvents(cues) : cues.sort(function (a, b) { return a.time - b.time; });
  }

  function buildAmbience(rootRng, duration) {
    var s = duration / DEFAULT_DURATION;
    var waterRng = rootRng.fork('ambience-water');
    var windRng = rootRng.fork('ambience-wind');

    function kf(t, v) {
      return [round3(t * s), v];
    }

    return {
      water: {
        seed: waterRng.seed,
        gainKeyframes: [
          kf(0, 0.012),
          kf(12, 0.055),
          kf(48, 0.068),
          kf(55, 0.082),
          kf(95, 0.095),
          kf(128, 0.072),
          kf(138, 0.045),
          kf(158, 0.022),
          kf(170, 0.009),
          kf(177, 0.002),
          kf(180, 0.0004)
        ],
        filterHzKeyframes: [
          kf(0, 520),
          kf(55, 760),
          kf(95, 920),
          kf(138, 600),
          kf(170, 440),
          kf(180, 380)
        ]
      },
      wind: {
        seed: windRng.seed,
        gainKeyframes: [
          kf(0, 0.015),
          kf(16, 0.048),
          kf(48, 0.070),
          kf(55, 0.078),
          kf(95, 0.088),
          kf(132, 0.058),
          kf(138, 0.038),
          kf(162, 0.016),
          kf(173, 0.004),
          kf(180, 0.0004)
        ],
        filterHzKeyframes: [
          kf(0, 260),
          kf(48, 390),
          kf(95, 470),
          kf(138, 310),
          kf(170, 230),
          kf(180, 210)
        ]
      }
    };
  }

  function addGuqinLayer(notes, layerRng, duration, act1End, act2End) {
    // Act 1: sparse meditative opening
    var t = 2.4;
    var prevIdx = 2;
    while (t < act1End - 4.5) {
      var step = layerRng.int(-2, 2);
      var pool = t < act1End * 0.45 ? REGISTERS.guqinMid : REGISTERS.guqinLow;
      prevIdx = clamp(prevIdx + step, 0, pool.length - 1);
      var midi = pool[prevIdx];
      var isHarmonic = layerRng.chance(0.32);
      if (isHarmonic) {
        midi = layerRng.pick(REGISTERS.guqinHigh);
      }
      var vel = layerRng.range(0.34, 0.54) * (0.75 + 0.35 * (t / act1End));
      var dur = isHarmonic ? layerRng.range(3.2, 4.6) : layerRng.range(2.6, 4.2);
      var art = isHarmonic ? 'harmonic' : (layerRng.chance(0.28) ? 'slide' : 'pluck');
      notes.push(makeNote(t, dur, 'guqin', midi, vel, layerRng.range(-0.35, -0.05), art, 'guqin-lead', duration));
      t += layerRng.range(3.8, 6.2);
    }

    // Act 2: grounding bass & middle counter-melodies
    t = act1End + 1.8;
    prevIdx = 1;
    while (t < act2End - 3.0) {
      var bassMidi = layerRng.pick(REGISTERS.guqinLow);
      var vel2 = layerRng.range(0.54, 0.74);
      notes.push(makeNote(t, layerRng.range(3.0, 4.8), 'guqin', bassMidi, vel2, layerRng.range(-0.38, -0.10), 'pluck', 'guqin-bass', duration));

      if (layerRng.chance(0.65) && t + 1.6 < act2End - 2.0) {
        var ansMidi = layerRng.pick(REGISTERS.guqinMid);
        notes.push(makeNote(t + layerRng.range(1.2, 2.2), layerRng.range(2.2, 3.6), 'guqin', ansMidi, vel2 * 0.82, layerRng.range(-0.22, 0.08), layerRng.chance(0.3) ? 'slide' : 'pluck', 'guqin-mid', duration));
      }
      t += layerRng.range(4.2, 6.5);
    }

    // Act 3: spacious echoing harmonics fading into stillness
    t = act2End + 4.5;
    while (t < duration - 12.5) {
      var progress = (t - act2End) / Math.max(1, duration - act2End);
      var fade = clamp(1 - progress * 0.75, 0.22, 0.9);
      var m3 = layerRng.chance(0.6) ? layerRng.pick(REGISTERS.guqinHigh) : layerRng.pick(REGISTERS.guqinMid);
      notes.push(makeNote(t, layerRng.range(3.0, 4.5), 'guqin', m3, layerRng.range(0.24, 0.36) * fade, layerRng.range(-0.25, 0.15), 'harmonic', 'guqin-echo', duration));
      t += layerRng.range(6.2, 9.0);
    }
  }

  function addGuzhengLayer(notes, layerRng, duration, act1End, act2End) {
    // Act 1: delicate sparse ripples after 18s
    var t = act1End * 0.35;
    while (t < act1End - 6.0) {
      var startIdx = layerRng.int(2, REGISTERS.guzheng.length - 5);
      var count = layerRng.int(2, 3);
      for (var i = 0; i < count; i += 1) {
        var m = REGISTERS.guzheng[startIdx + i];
        notes.push(makeNote(t + i * 0.24, layerRng.range(2.0, 3.0), 'guzheng', m, layerRng.range(0.26, 0.40), layerRng.range(0.10, 0.42), 'arpeggio', 'guzheng-ripple', duration));
      }
      t += layerRng.range(8.0, 12.5);
    }

    // Act 2: expansive unhurried flowing cascades
    t = act1End + 3.2;
    while (t < act2End - 4.0) {
      var baseIdx = layerRng.int(1, REGISTERS.guzheng.length - 7);
      var dir = layerRng.chance(0.72) ? 1 : -1;
      var arpCount = layerRng.int(4, 6);
      var spacing = layerRng.range(0.16, 0.26);
      for (var k = 0; k < arpCount; k += 1) {
        var idx = clamp(baseIdx + (dir > 0 ? k : (arpCount - 1 - k)), 0, REGISTERS.guzheng.length - 1);
        var vel = layerRng.range(0.46, 0.70) * (1 - k * 0.04);
        var pan = clamp(0.08 + (k / arpCount) * 0.42 * dir, -0.5, 0.55);
        notes.push(makeNote(t + k * spacing, layerRng.range(2.4, 3.8), 'guzheng', REGISTERS.guzheng[idx], vel, pan, 'arpeggio', 'guzheng-cascade', duration));
      }
      t += layerRng.range(5.4, 8.2);
    }

    // Act 3: one quiet descending sigh early in dusk, then silence
    var sighStart = act2End + 7.5;
    if (sighStart + 2.0 < duration - 14) {
      var topIdx = REGISTERS.guzheng.length - 3;
      for (var j = 0; j < 3; j += 1) {
        notes.push(makeNote(sighStart + j * 0.42, 2.8, 'guzheng', REGISTERS.guzheng[topIdx - j * 2], 0.26 - j * 0.04, 0.22 - j * 0.08, 'pluck', 'guzheng-dusk', duration));
      }
    }
  }

  function addXiaoLayer(notes, layerRng, duration, act1End, act2End) {
    function emitPhrase(startTime, noteCount, baseVel, maxEnd) {
      var cursor = startTime;
      var idx = layerRng.int(2, REGISTERS.xiao.length - 3);
      for (var i = 0; i < noteCount; i += 1) {
        if (cursor + 1.4 >= maxEnd) break;
        var dur = (i === noteCount - 1) ? layerRng.range(2.8, 4.2) : layerRng.range(1.4, 2.5);
        var vel = baseVel * (i === noteCount - 1 ? 0.88 : layerRng.range(0.85, 1.05));
        notes.push(makeNote(cursor, dur, 'xiao', REGISTERS.xiao[idx], vel, layerRng.range(-0.18, 0.24), 'breath', 'xiao-melody', duration));
        cursor += dur * layerRng.range(0.88, 1.04);
        idx = clamp(idx + layerRng.int(-2, 2), 0, REGISTERS.xiao.length - 1);
      }
      return cursor;
    }

    // Act 1: one distant introductory phrase around 24s
    emitPhrase(act1End * 0.44, 4, 0.42, act1End - 6);

    // Act 2: expressive lyrical bamboo flute phrases across the panorama
    var t = act1End + 5.5;
    while (t < act2End - 9.0) {
      var count = layerRng.int(4, 6);
      var endT = emitPhrase(t, count, layerRng.range(0.58, 0.74), act2End - 3.0);
      t = endT + layerRng.range(3.5, 6.2);
    }

    // Act 3: one quiet farewell phrase after dusk arrival
    var farewellStart = act2End + 6.0;
    if (farewellStart + 8 < duration - 14) {
      emitPhrase(farewellStart, 3, 0.30, duration - 16);
    }
  }

  function addPadLayer(notes, layerRng, duration, act1End, act2End) {
    function emitChord(time, dur, voicing, velocity) {
      for (var i = 0; i < voicing.length; i += 1) {
        var pan = voicing.length === 1 ? 0 : -0.45 + (i / (voicing.length - 1)) * 0.9;
        var v = velocity * (i === 0 ? 1.0 : 0.82);
        notes.push(makeNote(time, dur, 'pad', voicing[i], v, pan, 'legato', 'strings-pad', duration));
      }
    }

    // Act 1: gentle warm opening swells
    emitChord(7.0, 14.0, PAD_VOICINGS[0], 0.34);
    emitChord(26.0, 16.0, PAD_VOICINGS[1], 0.40);
    emitChord(43.0, 12.5, PAD_VOICINGS[2], 0.52);

    // Act 2: soaring expansive strings/pad progression
    var t = act1End;
    var vIdx = 4;
    while (t < act2End - 8.0) {
      var chordDur = Math.min(13.0, act2End - t + 1.5);
      var voicing = PAD_VOICINGS[vIdx % PAD_VOICINGS.length];
      emitChord(t, chordDur, voicing, layerRng.range(0.62, 0.78));
      t += layerRng.range(10.0, 12.5);
      vIdx += 1;
    }

    // Act 3: settling warm chord that fades early, leaving spacious quiet ending
    emitChord(act2End + 1.0, 13.0, PAD_VOICINGS[3], 0.32);
    if (act2End + 16.0 < duration - 14.0) {
      emitChord(act2End + 16.0, 11.0, [50, 57], 0.18);
    }
  }

  function addRevealAccents(notes, duration, revealTimes) {
    // Peaks reveal (~48s): bright guzheng rising flourish + mountain bell
    var tPeaks = revealTimes.peaksReveal;
    var peaksArp = [50, 57, 62, 66, 69, 74];
    for (var i = 0; i < peaksArp.length; i += 1) {
      notes.push(makeNote(tPeaks - 0.6 + i * 0.12, 3.4, 'guzheng', peaksArp[i], 0.56 + i * 0.03, -0.25 + i * 0.1, 'arpeggio', 'cue-peaks', duration));
    }
    notes.push(makeNote(tPeaks, 5.2, 'bell', 74, 0.50, 0.0, 'chime', 'cue-peaks', duration));

    // Spire reveal (~95s): grand soaring chord + high xiao climax + resonant bell
    var tSpire = revealTimes.spireReveal;
    var spireChord = [38, 50, 57, 66, 74];
    for (var j = 0; j < spireChord.length; j += 1) {
      notes.push(makeNote(tSpire, 9.5, 'pad', spireChord[j], 0.78 - j * 0.05, -0.4 + j * 0.2, 'legato', 'cue-spire', duration));
    }
    notes.push(makeNote(tSpire, 6.0, 'bell', 81, 0.68, 0.05, 'chime', 'cue-spire', duration));
    notes.push(makeNote(tSpire + 0.35, 4.4, 'xiao', 81, 0.74, -0.05, 'breath', 'cue-spire', duration));

    // Dusk arrival (~138s): gentle warm bell + deep guqin fifth
    var tDusk = revealTimes.duskArrival;
    notes.push(makeNote(tDusk, 5.5, 'bell', 74, 0.34, 0.0, 'chime', 'cue-dusk', duration));
    notes.push(makeNote(tDusk + 0.2, 4.5, 'guqin', 50, 0.34, -0.15, 'pluck', 'cue-dusk', duration));

    // Title epilogue (~166s): delicate single guqin harmonic + soft distant bell
    var tTitle = revealTimes.titleEpilogue;
    notes.push(makeNote(tTitle, 5.2, 'guqin', 74, 0.24, 0.0, 'harmonic', 'cue-title', duration));
    notes.push(makeNote(tTitle + 0.15, 5.8, 'bell', 86, 0.18, 0.0, 'chime', 'cue-title', duration));
  }

  function buildSchedule(seed, duration) {
    var dur = duration === undefined ? DEFAULT_DURATION : duration;
    if (typeof dur !== 'number' || !Number.isFinite(dur) || dur <= 0) {
      throw new RangeError('buildSchedule(seed, duration) requires a positive finite duration');
    }

    var rootRng = rng ? rng.createRng(seed === undefined ? DEFAULT_SEED : seed) : null;
    if (!rootRng) {
      throw new Error('contracts/rng.js is required for buildSchedule');
    }

    var scale = dur / DEFAULT_DURATION;
    var act1End = (timeline ? timeline.ACT_1_END : 55) * scale;
    var act2End = (timeline ? timeline.ACT_2_END : 135) * scale;
    var revealTimes = resolveRevealTimes(dur);

    var notes = [];
    addGuqinLayer(notes, rootRng.fork('guqin'), dur, act1End, act2End);
    addGuzhengLayer(notes, rootRng.fork('guzheng'), dur, act1End, act2End);
    addXiaoLayer(notes, rootRng.fork('xiao'), dur, act1End, act2End);
    addPadLayer(notes, rootRng.fork('pad'), dur, act1End, act2End);
    addRevealAccents(notes, dur, revealTimes);

    var sortedNotes = scoreContract ? scoreContract.sortEvents(notes) : notes.sort(function (a, b) { return a.time - b.time; });
    var cues = buildCues(dur, revealTimes);
    var ambience = buildAmbience(rootRng, dur);

    return {
      seed: rootRng.seed,
      duration: dur,
      scale: {
        name: 'D Gong (五声宫调式)',
        root: SCALE_ROOT,
        pitchClasses: PENTATONIC_PITCH_CLASSES,
        degreeNames: PENTATONIC_DEGREE_NAMES
      },
      revealTimes: revealTimes,
      notes: sortedNotes,
      cues: cues,
      ambience: ambience
    };
  }

  return Object.freeze({
    DEFAULT_DURATION: DEFAULT_DURATION,
    DEFAULT_SEED: DEFAULT_SEED,
    SCALE_ROOT: SCALE_ROOT,
    PENTATONIC_PITCH_CLASSES: PENTATONIC_PITCH_CLASSES,
    PENTATONIC_DEGREE_NAMES: PENTATONIC_DEGREE_NAMES,
    DEFAULT_REVEAL_TIMES: DEFAULT_REVEAL_TIMES,
    REVEAL_TIMES: REVEAL_TIMES,
    REVEAL_CUES: REVEAL_CUES,
    isPentatonicMidi: isPentatonicMidi,
    buildSchedule: buildSchedule
  });
});

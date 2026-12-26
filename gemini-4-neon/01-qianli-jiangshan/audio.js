(function (root, factory) {
  var scoreEngine = null;
  var synth = null;

  if (typeof module === 'object' && module.exports) {
    scoreEngine = require('./score.js');
    synth = require('./synth.js');
  } else if (root && root.GeminiNeon) {
    scoreEngine = root.GeminiNeon.scoreEngine || null;
    synth = root.GeminiNeon.synth || null;
  }

  var api = factory(scoreEngine, synth, root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.GeminiNeon = root.GeminiNeon || {};
    root.GeminiNeon.audio = api;
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this, function (scoreEngine, synth, root) {
  'use strict';

  function clamp(val, min, max) {
    if (val < min) return min;
    if (val > max) return max;
    return val;
  }

  function setParamValue(param, value, time) {
    if (!param) return;
    if (typeof param.setValueAtTime === 'function' && typeof time === 'number') {
      param.setValueAtTime(value, time);
    } else {
      param.value = value;
    }
  }

  function linearRamp(param, value, time) {
    if (!param) return;
    if (typeof param.linearRampToValueAtTime === 'function') {
      param.linearRampToValueAtTime(value, time);
    } else {
      param.value = value;
    }
  }

  function expRamp(param, value, time) {
    if (!param) return;
    var safeVal = Math.max(0.0001, value);
    if (typeof param.exponentialRampToValueAtTime === 'function') {
      param.exponentialRampToValueAtTime(safeVal, time);
    } else if (typeof param.linearRampToValueAtTime === 'function') {
      param.linearRampToValueAtTime(safeVal, time);
    } else {
      param.value = safeVal;
    }
  }

  function safeStop(node) {
    if (!node || typeof node.stop !== 'function') return;
    try {
      node.stop();
    } catch (_err) {
      // Ignore InvalidStateError if already stopped or not started
    }
  }

  function safeDisconnect(node) {
    if (!node || typeof node.disconnect !== 'function') return;
    try {
      node.disconnect();
    } catch (_err) {
      // Ignore if already disconnected
    }
  }

  function getDefaultAudioContextClass() {
    if (root && typeof root.AudioContext === 'function') return root.AudioContext;
    if (root && typeof root.webkitAudioContext === 'function') return root.webkitAudioContext;
    return null;
  }

  function createNoiseBuffer(ctx, seed, durationSec, stereoOffset) {
    var sr = ctx.sampleRate || 48000;
    var length = Math.max(1, Math.round(durationSec * sr));
    var buf = ctx.createBuffer(2, length, sr);
    var seedL = (seed >>> 0) || 1;
    var seedR = ((seed ^ (stereoOffset || 0x9e3779b1)) >>> 0) || 2;
    var chL = buf.getChannelData(0);
    var chR = buf.getChannelData(1);
    var noiseFn = synth && synth.seededNoise ? synth.seededNoise : function (s, idx) {
      var h = (s ^ Math.imul(idx | 0, 0x27d4eb2d)) | 0;
      h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
      h = (h ^ (h >>> 16)) >>> 0;
      return (h / 2147483648) - 1;
    };
    for (var i = 0; i < length; i += 1) {
      chL[i] = noiseFn(seedL, i);
      chR[i] = noiseFn(seedR, i);
    }
    return buf;
  }

  function scheduleKeyframeAutomation(param, keyframes, fromScoreTime, anchorCtxTime, fallback) {
    if (!param) return;
    var sampleKf = synth && synth.sampleKeyframes ? synth.sampleKeyframes : function (_kfs, _t, fb) { return fb; };
    var startVal = sampleKf(keyframes, fromScoreTime, fallback);
    if (typeof param.cancelScheduledValues === 'function') {
      param.cancelScheduledValues(anchorCtxTime);
    }
    setParamValue(param, startVal, anchorCtxTime);

    if (!Array.isArray(keyframes)) return;
    for (var i = 0; i < keyframes.length; i += 1) {
      var kfTime = keyframes[i][0];
      var kfVal = keyframes[i][1];
      if (kfTime > fromScoreTime) {
        linearRamp(param, kfVal, anchorCtxTime + (kfTime - fromScoreTime));
      }
    }
  }

  function createAudioPlayer(options) {
    var opts = options || {};
    var schedule = opts.schedule || (scoreEngine ? scoreEngine.buildSchedule(opts.seed, opts.duration) : null);
    if (!schedule || !Array.isArray(schedule.notes)) {
      throw new TypeError('createAudioPlayer requires a schedule or scoreEngine');
    }

    var voiceParams = (synth && synth.VOICE_PARAMS) || {};
    var ambienceParams = (synth && synth.AMBIENCE_PARAMS) || {};
    var masterParams = (synth && synth.MASTER_PARAMS) || {
      masterGain: 0.85,
      compressor: { threshold: -10, knee: 12, ratio: 6, attack: 0.005, release: 0.12 }
    };

    var ctx = opts.audioContext || null;
    var AudioContextClass = opts.AudioContextClass || getDefaultAudioContextClass();
    var lookaheadSec = typeof opts.lookaheadSec === 'number' && opts.lookaheadSec > 0 ? opts.lookaheadSec : 4.0;
    var scheduleIntervalMs = typeof opts.scheduleIntervalMs === 'number' && opts.scheduleIntervalMs > 0 ? opts.scheduleIntervalMs : 250;

    var volume = typeof opts.volume === 'number' && Number.isFinite(opts.volume) ? clamp(opts.volume, 0, 1) : 0.85;
    var muted = Boolean(opts.muted);
    var playing = false;
    var scorePosition = 0;
    var anchorScoreTime = 0;
    var anchorCtxTime = 0;
    var scheduledNoteIndex = 0;
    var schedulerTimer = null;

    var voiceBusGain = null;
    var compressor = null;
    var masterGain = null;
    var noiseBufferCache = {};

    var activeVoices = new Set();
    var ambienceVoices = new Set();

    function applyMasterGain() {
      if (!masterGain || !ctx) return;
      var target = muted ? 0 : volume;
      setParamValue(masterGain.gain, target, ctx.currentTime);
    }

    function ensureContext() {
      if (!ctx) {
        if (!AudioContextClass) {
          throw new Error('No AudioContext available');
        }
        ctx = new AudioContextClass();
      }
      if (!masterGain) {
        voiceBusGain = ctx.createGain();
        setParamValue(voiceBusGain.gain, masterParams.masterGain, ctx.currentTime);

        if (typeof ctx.createDynamicsCompressor === 'function') {
          compressor = ctx.createDynamicsCompressor();
          var comp = masterParams.compressor;
          setParamValue(compressor.threshold, comp.threshold, ctx.currentTime);
          setParamValue(compressor.knee, comp.knee, ctx.currentTime);
          setParamValue(compressor.ratio, comp.ratio, ctx.currentTime);
          setParamValue(compressor.attack, comp.attack, ctx.currentTime);
          setParamValue(compressor.release, comp.release, ctx.currentTime);
        }

        masterGain = ctx.createGain();
        applyMasterGain();

        if (compressor) {
          voiceBusGain.connect(compressor);
          compressor.connect(masterGain);
        } else {
          voiceBusGain.connect(masterGain);
        }
        masterGain.connect(ctx.destination);
      }
      return ctx;
    }

    function cancelVoiceHandle(handle, bucket) {
      if (!handle) return;
      for (var i = 0; i < handle.sources.length; i += 1) {
        safeStop(handle.sources[i]);
      }
      for (var j = 0; j < handle.nodes.length; j += 1) {
        safeDisconnect(handle.nodes[j]);
      }
      if (bucket) {
        bucket.delete(handle);
      }
    }

    function cancelAllVoices() {
      activeVoices.forEach(function (handle) {
        cancelVoiceHandle(handle, null);
      });
      activeVoices.clear();

      ambienceVoices.forEach(function (handle) {
        cancelVoiceHandle(handle, null);
      });
      ambienceVoices.clear();
    }

    function clearSchedulerTimer() {
      if (schedulerTimer !== null) {
        clearInterval(schedulerTimer);
        schedulerTimer = null;
      }
    }

    function findFirstNoteIndexAtOrAfter(t) {
      var notes = schedule.notes;
      var lo = 0;
      var hi = notes.length;
      while (lo < hi) {
        var mid = (lo + hi) >>> 1;
        if (notes[mid].time < t) {
          lo = mid + 1;
        } else {
          hi = mid;
        }
      }
      return lo;
    }

    function startAmbience(fromScoreTime, startCtxTime) {
      if (!schedule.ambience || !ctx || !voiceBusGain) return;
      if (typeof ctx.createBufferSource !== 'function' || typeof ctx.createBuffer !== 'function') return;

      var layers = ['water', 'wind'];
      for (var i = 0; i < layers.length; i += 1) {
        var name = layers[i];
        var spec = schedule.ambience[name];
        var params = ambienceParams[name];
        if (!spec || !params) continue;

        var cacheKey = name + ':' + spec.seed;
        if (!noiseBufferCache[cacheKey]) {
          noiseBufferCache[cacheKey] = createNoiseBuffer(ctx, spec.seed, 4.0, params.stereoOffset);
        }

        var src = ctx.createBufferSource();
        src.buffer = noiseBufferCache[cacheKey];
        src.loop = true;

        var filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        setParamValue(filter.Q, params.q, startCtxTime);
        scheduleKeyframeAutomation(filter.frequency, spec.filterHzKeyframes, fromScoreTime, startCtxTime, params.defaultFilterHz);

        var gainNode = ctx.createGain();
        scheduleKeyframeAutomation(gainNode.gain, spec.gainKeyframes, fromScoreTime, startCtxTime, 0);

        src.connect(filter);
        filter.connect(gainNode);
        gainNode.connect(voiceBusGain);

        var stopCtxTime = startCtxTime + Math.max(0.05, schedule.duration - fromScoreTime);
        src.start(startCtxTime);
        src.stop(stopCtxTime);

        var handle = {
          kind: 'ambience:' + name,
          endCtxTime: stopCtxTime,
          sources: [src],
          nodes: [src, filter, gainNode]
        };
        ambienceVoices.add(handle);
        (function (h) {
          src.onended = function () {
            if (ambienceVoices.has(h)) {
              cancelVoiceHandle(h, ambienceVoices);
            }
          };
        })(handle);
      }
    }

    function scheduleNoteVoice(note, startCtxTime) {
      if (!ctx || !voiceBusGain) return;
      var vp = voiceParams[note.instrument] || voiceParams.guqin;
      var freq = note.freq || (440 * Math.pow(2, (note.midi - 69) / 12));
      var dur = note.duration;
      var release = vp.release || 0.35;
      var endCtxTime = startCtxTime + dur + release;
      var peakGain = Math.max(0.0001, vp.gain * note.velocity);

      var sources = [];
      var nodes = [];

      var envGain = ctx.createGain();
      nodes.push(envGain);

      var outNode = envGain;
      if (typeof ctx.createStereoPanner === 'function' && typeof note.pan === 'number') {
        var panner = ctx.createStereoPanner();
        setParamValue(panner.pan, clamp(note.pan, -1, 1), startCtxTime);
        envGain.connect(panner);
        nodes.push(panner);
        outNode = panner;
      }
      outNode.connect(voiceBusGain);

      var inst = note.instrument;

      if (inst === 'guqin' || inst === 'guzheng') {
        var osc = ctx.createOscillator();
        osc.type = note.articulation === 'harmonic' ? 'sine' : vp.waveform;
        setParamValue(osc.frequency, freq, startCtxTime);
        if (note.articulation === 'slide' && vp.slideCents) {
          var startFreq = freq * Math.pow(2, vp.slideCents / 1200);
          setParamValue(osc.frequency, startFreq, startCtxTime);
          linearRamp(osc.frequency, freq, startCtxTime + (vp.slideTime || 0.16));
        }

        var filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        setParamValue(filter.frequency, vp.filterStartHz, startCtxTime);
        expRamp(filter.frequency, vp.filterEndHz, startCtxTime + dur);

        setParamValue(envGain.gain, 0.0001, startCtxTime);
        linearRamp(envGain.gain, peakGain, startCtxTime + vp.attack);
        expRamp(envGain.gain, Math.max(0.0001, peakGain * 0.04), startCtxTime + dur);
        linearRamp(envGain.gain, 0.0001, endCtxTime);

        osc.connect(filter);
        filter.connect(envGain);
        osc.start(startCtxTime);
        osc.stop(endCtxTime);

        sources.push(osc);
        nodes.push(osc, filter);
      } else if (inst === 'xiao') {
        var xOsc = ctx.createOscillator();
        xOsc.type = 'sine';
        setParamValue(xOsc.frequency, freq, startCtxTime);

        var vibOsc = ctx.createOscillator();
        var vibGain = ctx.createGain();
        setParamValue(vibOsc.frequency, vp.vibratoHz || 5.0, startCtxTime);
        setParamValue(vibGain.gain, freq * (vp.vibratoDepth || 0.006), startCtxTime);
        vibOsc.connect(vibGain);
        vibGain.connect(xOsc.frequency);

        var xFilter = ctx.createBiquadFilter();
        xFilter.type = 'lowpass';
        setParamValue(xFilter.frequency, vp.filterHz || 2600, startCtxTime);

        setParamValue(envGain.gain, 0.0001, startCtxTime);
        linearRamp(envGain.gain, peakGain, startCtxTime + vp.attack);
        setParamValue(envGain.gain, peakGain * 0.92, startCtxTime + dur);
        linearRamp(envGain.gain, 0.0001, endCtxTime);

        xOsc.connect(xFilter);
        xFilter.connect(envGain);
        xOsc.start(startCtxTime);
        xOsc.stop(endCtxTime);
        vibOsc.start(startCtxTime);
        vibOsc.stop(endCtxTime);

        sources.push(xOsc, vibOsc);
        nodes.push(xOsc, vibOsc, vibGain, xFilter);
      } else if (inst === 'pad') {
        var oscA = ctx.createOscillator();
        var oscB = ctx.createOscillator();
        oscA.type = vp.waveform || 'triangle';
        oscB.type = vp.waveform || 'triangle';
        var detuneRatio = vp.detuneRatio || 1.0036;
        setParamValue(oscA.frequency, freq * detuneRatio, startCtxTime);
        setParamValue(oscB.frequency, freq / detuneRatio, startCtxTime);

        var pFilter = ctx.createBiquadFilter();
        pFilter.type = 'lowpass';
        setParamValue(pFilter.frequency, vp.filterHz || 1500, startCtxTime);

        setParamValue(envGain.gain, 0.0001, startCtxTime);
        linearRamp(envGain.gain, peakGain * 0.55, startCtxTime + Math.min(vp.attack, dur * 0.5));
        setParamValue(envGain.gain, peakGain * 0.55, startCtxTime + dur);
        linearRamp(envGain.gain, 0.0001, endCtxTime);

        oscA.connect(pFilter);
        oscB.connect(pFilter);
        pFilter.connect(envGain);
        oscA.start(startCtxTime);
        oscA.stop(endCtxTime);
        oscB.start(startCtxTime);
        oscB.stop(endCtxTime);

        sources.push(oscA, oscB);
        nodes.push(oscA, oscB, pFilter);
      } else {
        // Bell / fallback
        var bOsc = ctx.createOscillator();
        bOsc.type = 'sine';
        setParamValue(bOsc.frequency, freq, startCtxTime);

        setParamValue(envGain.gain, 0.0001, startCtxTime);
        linearRamp(envGain.gain, peakGain, startCtxTime + (vp.attack || 0.005));
        expRamp(envGain.gain, Math.max(0.0001, peakGain * 0.015), endCtxTime);

        bOsc.connect(envGain);
        bOsc.start(startCtxTime);
        bOsc.stop(endCtxTime);

        sources.push(bOsc);
        nodes.push(bOsc);
      }

      var handle = {
        kind: inst,
        noteTime: note.time,
        endCtxTime: endCtxTime,
        sources: sources,
        nodes: nodes
      };
      activeVoices.add(handle);

      var primarySource = sources[0];
      if (primarySource) {
        primarySource.onended = function () {
          if (activeVoices.has(handle)) {
            cancelVoiceHandle(handle, activeVoices);
          }
        };
      }
    }

    function pruneFinishedVoices() {
      if (!ctx) return;
      var now = ctx.currentTime;
      activeVoices.forEach(function (handle) {
        if (handle.endCtxTime <= now) {
          cancelVoiceHandle(handle, activeVoices);
        }
      });
      ambienceVoices.forEach(function (handle) {
        if (handle.endCtxTime <= now) {
          cancelVoiceHandle(handle, ambienceVoices);
        }
      });
    }

    function scheduleWindow() {
      if (!playing || !ctx) return;
      pruneFinishedVoices();

      var pos = getScorePosition();
      var horizon = Math.min(schedule.duration, pos + lookaheadSec);
      var notes = schedule.notes;

      while (scheduledNoteIndex < notes.length && notes[scheduledNoteIndex].time <= horizon) {
        var note = notes[scheduledNoteIndex];
        scheduledNoteIndex += 1;
        if (note.time >= anchorScoreTime) {
          var startCtxTime = anchorCtxTime + (note.time - anchorScoreTime);
          if (startCtxTime >= ctx.currentTime - 0.05) {
            scheduleNoteVoice(note, Math.max(ctx.currentTime, startCtxTime));
          }
        }
      }

      if (pos >= schedule.duration) {
        playing = false;
        scorePosition = schedule.duration;
        clearSchedulerTimer();
      }
    }

    function getScorePosition() {
      if (playing && ctx) {
        var elapsed = ctx.currentTime - anchorCtxTime;
        return clamp(anchorScoreTime + elapsed, 0, schedule.duration);
      }
      return clamp(scorePosition, 0, schedule.duration);
    }

    function start(t) {
      var target = t === undefined ? scorePosition : t;
      if (typeof target !== 'number' || !Number.isFinite(target)) {
        throw new TypeError('start(t) requires a finite time in seconds');
      }
      target = clamp(target, 0, schedule.duration);

      ensureContext();
      if (typeof ctx.resume === 'function' && ctx.state === 'suspended') {
        ctx.resume();
      }

      clearSchedulerTimer();
      cancelAllVoices();

      playing = true;
      scorePosition = target;
      anchorScoreTime = target;
      anchorCtxTime = ctx.currentTime;
      scheduledNoteIndex = findFirstNoteIndexAtOrAfter(target);

      startAmbience(target, anchorCtxTime);
      scheduleWindow();

      schedulerTimer = setInterval(scheduleWindow, scheduleIntervalMs);
      if (schedulerTimer && typeof schedulerTimer.unref === 'function') {
        schedulerTimer.unref();
      }
      return getScorePosition();
    }

    function pause() {
      if (playing) {
        scorePosition = getScorePosition();
      }
      playing = false;
      clearSchedulerTimer();
      cancelAllVoices();
      return scorePosition;
    }

    function stop() {
      playing = false;
      clearSchedulerTimer();
      cancelAllVoices();
      scorePosition = 0;
      anchorScoreTime = 0;
      scheduledNoteIndex = 0;
      return scorePosition;
    }

    function seek(t) {
      if (typeof t !== 'number' || !Number.isFinite(t)) {
        throw new TypeError('seek(t) requires a finite time in seconds');
      }
      var target = clamp(t, 0, schedule.duration);
      cancelAllVoices();
      scorePosition = target;

      if (playing && ctx) {
        anchorScoreTime = target;
        anchorCtxTime = ctx.currentTime;
        scheduledNoteIndex = findFirstNoteIndexAtOrAfter(target);
        startAmbience(target, anchorCtxTime);
        scheduleWindow();
      } else {
        anchorScoreTime = target;
        scheduledNoteIndex = findFirstNoteIndexAtOrAfter(target);
      }
      return getScorePosition();
    }

    function setVolume(v) {
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        throw new TypeError('setVolume(v) requires a finite number in [0, 1]');
      }
      volume = clamp(v, 0, 1);
      applyMasterGain();
      return volume;
    }

    function getVolume() {
      return volume;
    }

    function setMuted(m) {
      muted = Boolean(m);
      applyMasterGain();
      return muted;
    }

    function toggleMute() {
      return setMuted(!muted);
    }

    function isMuted() {
      return muted;
    }

    function isPlaying() {
      return playing;
    }

    function resume() {
      ensureContext();
      if (typeof ctx.resume === 'function') {
        return ctx.resume();
      }
      return Promise.resolve();
    }

    function suspend() {
      if (ctx && typeof ctx.suspend === 'function') {
        return ctx.suspend();
      }
      return Promise.resolve();
    }

    function close() {
      stop();
      safeDisconnect(voiceBusGain);
      safeDisconnect(compressor);
      safeDisconnect(masterGain);
      voiceBusGain = null;
      compressor = null;
      masterGain = null;
      noiseBufferCache = {};
      var closingCtx = ctx;
      ctx = null;
      if (closingCtx && typeof closingCtx.close === 'function') {
        return closingCtx.close();
      }
      return Promise.resolve();
    }

    function getActiveVoiceCount() {
      return activeVoices.size + ambienceVoices.size;
    }

    function getSchedule() {
      return schedule;
    }

    function getContext() {
      return ctx;
    }

    function getMasterNodes() {
      return {
        voiceBusGain: voiceBusGain,
        compressor: compressor,
        masterGain: masterGain
      };
    }

    return Object.freeze({
      start: start,
      stop: stop,
      pause: pause,
      seek: seek,
      setVolume: setVolume,
      getVolume: getVolume,
      setMuted: setMuted,
      toggleMute: toggleMute,
      isMuted: isMuted,
      isPlaying: isPlaying,
      getScorePosition: getScorePosition,
      resume: resume,
      suspend: suspend,
      close: close,
      getActiveVoiceCount: getActiveVoiceCount,
      getSchedule: getSchedule,
      getContext: getContext,
      getMasterNodes: getMasterNodes
    });
  }

  return Object.freeze({
    createAudioPlayer: createAudioPlayer
  });
});

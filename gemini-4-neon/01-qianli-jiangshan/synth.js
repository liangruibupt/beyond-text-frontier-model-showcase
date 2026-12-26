(function (root, factory) {
  var scoreContract = null;
  if (typeof module === 'object' && module.exports) {
    try {
      scoreContract = require('./contracts/score.js');
    } catch (_err) {
      scoreContract = null;
    }
  } else if (root && root.GeminiNeon && root.GeminiNeon.score) {
    scoreContract = root.GeminiNeon.score;
  }

  var api = factory(scoreContract);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.GeminiNeon = root.GeminiNeon || {};
    root.GeminiNeon.synth = api;
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this, function (scoreContract) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var DEFAULT_SAMPLE_RATE = 48000;

  /**
   * Shared synthesis parameter tables used by both offline WAV rendering
   * (synth.js) and live Web Audio playback (audio.js).
   */
  var VOICE_PARAMS = Object.freeze({
    guqin: Object.freeze({
      gain: 0.25,
      attack: 0.008,
      decayRate: 1.05,
      release: 0.45,
      harmonics: Object.freeze([1.0, 0.42, 0.16, 0.06]),
      harmonicDecayMult: 2.3,
      filterStartHz: 2400,
      filterEndHz: 520,
      slideCents: -45,
      slideTime: 0.16,
      waveform: 'triangle'
    }),
    guzheng: Object.freeze({
      gain: 0.21,
      attack: 0.004,
      decayRate: 1.35,
      release: 0.35,
      harmonics: Object.freeze([1.0, 0.56, 0.30, 0.15]),
      harmonicDecayMult: 2.0,
      filterStartHz: 4200,
      filterEndHz: 900,
      waveform: 'sawtooth'
    }),
    xiao: Object.freeze({
      gain: 0.19,
      attack: 0.22,
      release: 0.42,
      harmonics: Object.freeze([1.0, 0.28, 0.09]),
      vibratoHz: 5.0,
      vibratoDepth: 0.006,
      breathMix: 0.075,
      filterHz: 2600,
      waveform: 'sine'
    }),
    pad: Object.freeze({
      gain: 0.14,
      attack: 1.25,
      release: 1.6,
      detuneRatio: 1.0036,
      harmonics: Object.freeze([1.0, 0.34, 0.12]),
      filterHz: 1500,
      waveform: 'triangle'
    }),
    bell: Object.freeze({
      gain: 0.17,
      attack: 0.005,
      decayRate: 0.72,
      release: 0.6,
      partials: Object.freeze([
        Object.freeze({ ratio: 1.0, amp: 1.0, decayMult: 1.0 }),
        Object.freeze({ ratio: 2.002, amp: 0.38, decayMult: 1.6 }),
        Object.freeze({ ratio: 2.998, amp: 0.16, decayMult: 2.4 })
      ]),
      waveform: 'sine'
    })
  });

  var AMBIENCE_PARAMS = Object.freeze({
    water: Object.freeze({
      lfoHz: 0.17,
      lfoDepth: 0.22,
      q: 1.4,
      highpassHz: 240,
      defaultFilterHz: 700,
      stereoOffset: 0x9e3779b1
    }),
    wind: Object.freeze({
      lfoHz: 0.085,
      lfoDepth: 0.30,
      q: 2.2,
      highpassHz: 110,
      defaultFilterHz: 340,
      stereoOffset: 0x85ebca6b
    })
  });

  var MASTER_PARAMS = Object.freeze({
    masterGain: 0.85,
    limiterKnee: 0.78,
    limiterCeiling: 0.94,
    compressor: Object.freeze({
      threshold: -10,
      knee: 12,
      ratio: 6,
      attack: 0.005,
      release: 0.12
    })
  });

  function noteFreq(note) {
    if (typeof note.freq === 'number' && Number.isFinite(note.freq) && note.freq > 0) {
      return note.freq;
    }
    if (scoreContract && typeof scoreContract.midiToFreq === 'function') {
      return scoreContract.midiToFreq(note.midi);
    }
    return 440 * Math.pow(2, (note.midi - 69) / 12);
  }

  /**
   * Stateless deterministic seeded white noise in [-1, 1] for any sample index.
   * Ensures slice renders [startSec, endSec] are 100% deterministic.
   */
  function seededNoise(seed, index) {
    var h = (seed ^ Math.imul(index | 0, 0x27d4eb2d)) | 0;
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h = (h ^ (h >>> 16)) >>> 0;
    return (h / 2147483648) - 1;
  }

  function sampleKeyframes(keyframes, t, fallback) {
    if (!Array.isArray(keyframes) || keyframes.length === 0) {
      return fallback;
    }
    if (t <= keyframes[0][0]) return keyframes[0][1];
    var last = keyframes.length - 1;
    if (t >= keyframes[last][0]) return keyframes[last][1];
    for (var i = 0; i < last; i += 1) {
      var t0 = keyframes[i][0];
      var t1 = keyframes[i + 1][0];
      if (t >= t0 && t <= t1) {
        var span = t1 - t0;
        var frac = span > 0 ? (t - t0) / span : 0;
        return keyframes[i][1] + (keyframes[i + 1][1] - keyframes[i][1]) * frac;
      }
    }
    return keyframes[last][1];
  }

  function softLimit(x) {
    if (!Number.isFinite(x)) return 0;
    var ax = x < 0 ? -x : x;
    var knee = MASTER_PARAMS.limiterKnee;
    var ceil = MASTER_PARAMS.limiterCeiling;
    if (ax <= knee) return x;
    var excess = ax - knee;
    var range = ceil - knee;
    var shaped = knee + range * (excess / (excess + range));
    return x < 0 ? -shaped : shaped;
  }

  function panGains(pan) {
    var p = typeof pan === 'number' && Number.isFinite(pan) ? Math.max(-1, Math.min(1, pan)) : 0;
    var angle = (p + 1) * 0.25 * Math.PI;
    return { left: Math.cos(angle), right: Math.sin(angle) };
  }

  function renderAmbienceLayer(left, right, layerSpec, params, sampleRate, startSample, frameCount) {
    if (!layerSpec || frameCount <= 0) return;
    var seedL = (layerSpec.seed >>> 0) || 1;
    var seedR = ((layerSpec.seed ^ params.stereoOffset) >>> 0) || 2;
    var gainKfs = layerSpec.gainKeyframes;
    var filterKfs = layerSpec.filterHzKeyframes;
    var lfoOmega = TWO_PI * params.lfoHz / sampleRate;
    var lfoDepth = params.lfoDepth;
    var hpAlpha = Math.exp(-TWO_PI * params.highpassHz / sampleRate);

    var lpL = 0;
    var lpR = 0;
    var hpPrevInL = 0;
    var hpPrevInR = 0;
    var hpOutL = 0;
    var hpOutR = 0;

    // Warm up filter state deterministically when rendering from startSample > 0
    var warmup = startSample > 0 ? Math.min(512, startSample) : 0;
    var initialHz = sampleKeyframes(filterKfs, startSample / sampleRate, params.defaultFilterHz);
    var lpAlpha = 1 - Math.exp(-TWO_PI * initialHz / sampleRate);

    for (var w = startSample - warmup; w < startSample; w += 1) {
      var wnL = seededNoise(seedL, w);
      var wnR = seededNoise(seedR, w);
      lpL += lpAlpha * (wnL - lpL);
      lpR += lpAlpha * (wnR - lpR);
      hpOutL = hpAlpha * (hpOutL + lpL - hpPrevInL);
      hpOutR = hpAlpha * (hpOutR + lpR - hpPrevInR);
      hpPrevInL = lpL;
      hpPrevInR = lpR;
    }

    var blockSize = 256;
    for (var i = 0; i < frameCount; i += blockSize) {
      var end = i + blockSize < frameCount ? i + blockSize : frameCount;
      var midSample = startSample + i + ((end - i) >> 1);
      var tMid = midSample / sampleRate;
      var gain = sampleKeyframes(gainKfs, tMid, 0);
      if (gain <= 1e-6) continue;

      var hz = sampleKeyframes(filterKfs, tMid, params.defaultFilterHz);
      lpAlpha = 1 - Math.exp(-TWO_PI * hz / sampleRate);

      for (var k = i; k < end; k += 1) {
        var idx = startSample + k;
        var nL = seededNoise(seedL, idx);
        var nR = seededNoise(seedR, idx);

        lpL += lpAlpha * (nL - lpL);
        lpR += lpAlpha * (nR - lpR);

        hpOutL = hpAlpha * (hpOutL + lpL - hpPrevInL);
        hpOutR = hpAlpha * (hpOutR + lpR - hpPrevInR);
        hpPrevInL = lpL;
        hpPrevInR = lpR;

        var mod = 1 + lfoDepth * Math.sin(idx * lfoOmega);
        var g = gain * mod;
        left[k] += hpOutL * g;
        right[k] += hpOutR * g;
      }
    }
  }

  function renderNote(left, right, note, sampleRate, startSec, endSec, frameCount) {
    var vp = VOICE_PARAMS[note.instrument] || VOICE_PARAMS.guqin;
    var release = vp.release || 0.35;
    var noteStart = note.time;
    var noteDur = note.duration;
    var totalDur = noteDur + release;
    var noteEnd = noteStart + totalDur;

    if (noteEnd <= startSec || noteStart >= endSec) return;

    var s0 = Math.max(0, Math.floor((noteStart - startSec) * sampleRate));
    var s1 = Math.min(frameCount, Math.ceil((noteEnd - startSec) * sampleRate));
    if (s1 <= s0) return;

    var freq = noteFreq(note);
    var amp = vp.gain * note.velocity;
    var pg = panGains(note.pan);
    var ampL = amp * pg.left;
    var ampR = amp * pg.right;
    var invSr = 1 / sampleRate;
    var attack = Math.max(0.001, vp.attack);
    var invAttack = 1 / attack;
    var invRelease = 1 / Math.max(0.001, release);
    var inst = note.instrument;

    if (inst === 'guqin' || inst === 'guzheng') {
      var h = vp.harmonics;
      var isHarmonicArt = note.articulation === 'harmonic';
      var h1 = h[0];
      var h2 = isHarmonicArt ? h[1] * 0.35 : h[1];
      var h3 = isHarmonicArt ? 0 : h[2];
      var h4 = isHarmonicArt ? 0 : h[3];
      var decayRate = isHarmonicArt ? vp.decayRate * 0.72 : vp.decayRate;
      var hDecayRate = decayRate * vp.harmonicDecayMult;
      var isSlide = note.articulation === 'slide' && vp.slideCents;
      var slideRatio = isSlide ? Math.pow(2, vp.slideCents / 1200) : 1;
      var slideTime = vp.slideTime || 0.16;

      var phase = 0;
      var phaseStep = TWO_PI * freq * invSr;
      // Advance phase deterministically if note started before startSec
      var tFirst = startSec + s0 * invSr - noteStart;
      if (tFirst > 0) {
        phase = (TWO_PI * freq * tFirst) % TWO_PI;
      }

      for (var i = s0; i < s1; i += 1) {
        var dt = startSec + i * invSr - noteStart;
        if (dt < 0) continue;

        var env;
        if (dt < attack) {
          env = dt * invAttack;
        } else {
          env = Math.exp(-(dt - attack) * decayRate);
        }
        if (dt > noteDur) {
          var relFrac = 1 - (dt - noteDur) * invRelease;
          if (relFrac <= 0) break;
          env *= relFrac;
        }

        var step = phaseStep;
        if (isSlide && dt < slideTime) {
          var u = dt / slideTime;
          step = phaseStep * (slideRatio + (1 - slideRatio) * u);
        }
        phase += step;

        var s = Math.sin(phase);
        var c = Math.cos(phase);
        var s2 = 2 * s * c;
        var c2 = 2 * c * c - 1;
        var s3 = s * (3 - 4 * s * s);
        var s4 = 2 * s2 * c2;

        var bright = Math.exp(-dt * hDecayRate);
        var sample = env * (h1 * s + bright * (h2 * s2 + h3 * s3 + h4 * s4)) * 0.72;
        left[i] += sample * ampL;
        right[i] += sample * ampR;
      }
      return;
    }

    if (inst === 'xiao') {
      var xh = vp.harmonics;
      var vibOmega = TWO_PI * vp.vibratoHz;
      var vibDepth = vp.vibratoDepth;
      var breathMix = vp.breathMix;
      var breathSeed = ((Math.round(noteStart * 1000) * 2654435761) ^ (note.midi * 40503)) >>> 0;
      var phaseX = 0;
      var baseStep = TWO_PI * freq * invSr;
      var tFirstX = startSec + s0 * invSr - noteStart;
      if (tFirstX > 0) {
        phaseX = (TWO_PI * freq * tFirstX) % TWO_PI;
      }
      var breathLp = 0;

      for (var ix = s0; ix < s1; ix += 1) {
        var dtx = startSec + ix * invSr - noteStart;
        if (dtx < 0) continue;

        var envX = 1;
        if (dtx < attack) {
          envX = dtx * invAttack;
          envX = envX * envX * (3 - 2 * envX); // smoothstep breath entry
        } else if (dtx > noteDur) {
          var rx = 1 - (dtx - noteDur) * invRelease;
          if (rx <= 0) break;
          envX = rx * rx;
        }

        // Gentle vibrato blooming after initial breath
        var vibAmt = dtx > 0.3 ? Math.min(1, (dtx - 0.3) * 1.5) : 0;
        var vib = 1 + vibAmt * vibDepth * Math.sin(vibOmega * dtx);
        phaseX += baseStep * vib;

        var sx = Math.sin(phaseX);
        var cx = Math.cos(phaseX);
        var sx2 = 2 * sx * cx;
        var sx3 = sx * (3 - 4 * sx * sx);

        var bn = seededNoise(breathSeed, ix);
        breathLp += 0.14 * (bn - breathLp);

        var tone = xh[0] * sx + xh[1] * sx2 + xh[2] * sx3;
        var sampleX = envX * (tone * 0.78 + breathLp * breathMix);
        left[ix] += sampleX * ampL;
        right[ix] += sampleX * ampR;
      }
      return;
    }

    if (inst === 'pad') {
      var ph = vp.harmonics;
      var stepA = TWO_PI * freq * vp.detuneRatio * invSr;
      var stepB = TWO_PI * (freq / vp.detuneRatio) * invSr;
      var tFirstP = Math.max(0, startSec + s0 * invSr - noteStart);
      var phaseA = (TWO_PI * freq * vp.detuneRatio * tFirstP) % TWO_PI;
      var phaseB = (TWO_PI * (freq / vp.detuneRatio) * tFirstP) % TWO_PI;

      for (var ip = s0; ip < s1; ip += 1) {
        var dtp = startSec + ip * invSr - noteStart;
        if (dtp < 0) continue;

        var envP = 1;
        if (dtp < attack) {
          var uP = dtp * invAttack;
          envP = uP * uP * (3 - 2 * uP);
        } else if (dtp > noteDur) {
          var rP = 1 - (dtp - noteDur) * invRelease;
          if (rP <= 0) break;
          envP = rP * rP;
        }

        phaseA += stepA;
        phaseB += stepB;
        var sa = Math.sin(phaseA);
        var ca = Math.cos(phaseA);
        var sb = Math.sin(phaseB);
        var cb = Math.cos(phaseB);

        var sigA = ph[0] * sa + ph[1] * (2 * sa * ca) + ph[2] * (sa * (3 - 4 * sa * sa));
        var sigB = ph[0] * sb + ph[1] * (2 * sb * cb);
        var sampleP = envP * (sigA + sigB) * 0.38;
        left[ip] += sampleP * ampL;
        right[ip] += sampleP * ampR;
      }
      return;
    }

    if (inst === 'bell') {
      var partials = vp.partials;
      var p0 = partials[0];
      var p1 = partials[1];
      var p2 = partials[2];
      var bStep0 = TWO_PI * freq * p0.ratio * invSr;
      var bStep1 = TWO_PI * freq * p1.ratio * invSr;
      var bStep2 = TWO_PI * freq * p2.ratio * invSr;
      var tFirstB = Math.max(0, startSec + s0 * invSr - noteStart);
      var bPhase0 = (TWO_PI * freq * p0.ratio * tFirstB) % TWO_PI;
      var bPhase1 = (TWO_PI * freq * p1.ratio * tFirstB) % TWO_PI;
      var bPhase2 = (TWO_PI * freq * p2.ratio * tFirstB) % TWO_PI;
      var bDecay = vp.decayRate;

      for (var ib = s0; ib < s1; ib += 1) {
        var dtb = startSec + ib * invSr - noteStart;
        if (dtb < 0) continue;

        var envB = dtb < attack ? dtb * invAttack : 1;
        if (dtb > noteDur) {
          var rb = 1 - (dtb - noteDur) * invRelease;
          if (rb <= 0) break;
          envB *= rb;
        }

        bPhase0 += bStep0;
        bPhase1 += bStep1;
        bPhase2 += bStep2;

        var sampleB = envB * (
          p0.amp * Math.exp(-dtb * bDecay * p0.decayMult) * Math.sin(bPhase0) +
          p1.amp * Math.exp(-dtb * bDecay * p1.decayMult) * Math.sin(bPhase1) +
          p2.amp * Math.exp(-dtb * bDecay * p2.decayMult) * Math.sin(bPhase2)
        ) * 0.65;
        left[ib] += sampleB * ampL;
        right[ib] += sampleB * ampR;
      }
    }
  }

  function renderPcm(schedule, sampleRate, startSec, endSec) {
    if (!schedule || typeof schedule !== 'object' || !Array.isArray(schedule.notes)) {
      throw new TypeError('renderPcm(schedule, ...) requires a valid schedule object');
    }
    var sr = sampleRate === undefined ? DEFAULT_SAMPLE_RATE : sampleRate;
    if (!Number.isInteger(sr) || sr <= 0) {
      throw new RangeError('sampleRate must be a positive integer');
    }
    var start = startSec === undefined ? 0 : startSec;
    var end = endSec === undefined ? schedule.duration : endSec;
    if (typeof start !== 'number' || typeof end !== 'number' || !Number.isFinite(start) || !Number.isFinite(end) || end < start) {
      throw new RangeError('startSec and endSec must be finite numbers with endSec >= startSec');
    }

    var frameCount = Math.round((end - start) * sr);
    var left = new Float32Array(frameCount);
    var right = new Float32Array(frameCount);
    var startSample = Math.round(start * sr);

    if (schedule.ambience) {
      if (schedule.ambience.water) {
        renderAmbienceLayer(left, right, schedule.ambience.water, AMBIENCE_PARAMS.water, sr, startSample, frameCount);
      }
      if (schedule.ambience.wind) {
        renderAmbienceLayer(left, right, schedule.ambience.wind, AMBIENCE_PARAMS.wind, sr, startSample, frameCount);
      }
    }

    var notes = schedule.notes;
    for (var i = 0; i < notes.length; i += 1) {
      renderNote(left, right, notes[i], sr, start, end, frameCount);
    }

    var masterGain = MASTER_PARAMS.masterGain;
    var peak = 0;
    for (var s = 0; s < frameCount; s += 1) {
      var l = softLimit(left[s] * masterGain);
      var r = softLimit(right[s] * masterGain);
      left[s] = l;
      right[s] = r;
      var al = l < 0 ? -l : l;
      var ar = r < 0 ? -r : r;
      if (al > peak) peak = al;
      if (ar > peak) peak = ar;
    }

    return {
      sampleRate: sr,
      numChannels: 2,
      sampleFrames: frameCount,
      duration: frameCount / sr,
      peak: peak,
      left: left,
      right: right
    };
  }

  function encodeWav(left, right, sampleRate) {
    var frameCount = left.length;
    var numChannels = right ? 2 : 1;
    var bitsPerSample = 16;
    var blockAlign = numChannels * (bitsPerSample / 8);
    var byteRate = sampleRate * blockAlign;
    var dataSize = frameCount * blockAlign;
    var buffer = new ArrayBuffer(44 + dataSize);
    var view = new DataView(buffer);

    function writeAscii(offset, str) {
      for (var i = 0; i < str.length; i += 1) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    }

    writeAscii(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeAscii(8, 'WAVE');
    writeAscii(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM fmt chunk size
    view.setUint16(20, 1, true);  // AudioFormat = 1 (PCM)
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    writeAscii(36, 'data');
    view.setUint32(40, dataSize, true);

    var offset = 44;
    for (var i = 0; i < frameCount; i += 1) {
      var l = left[i];
      if (!Number.isFinite(l)) l = 0;
      if (l > 1) l = 1;
      if (l < -1) l = -1;
      view.setInt16(offset, Math.round(l * 32767), true);
      offset += 2;

      if (right) {
        var r = right[i];
        if (!Number.isFinite(r)) r = 0;
        if (r > 1) r = 1;
        if (r < -1) r = -1;
        view.setInt16(offset, Math.round(r * 32767), true);
        offset += 2;
      }
    }

    if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
      return Buffer.from(buffer);
    }
    return new Uint8Array(buffer);
  }

  function renderWav(schedule, sampleRate, startSec, endSec) {
    var pcm = renderPcm(schedule, sampleRate, startSec, endSec);
    return encodeWav(pcm.left, pcm.right, pcm.sampleRate);
  }

  function parseWav(bytes) {
    var u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (u8.byteLength < 44) {
      throw new Error('WAV buffer too short');
    }
    var view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    var riff = String.fromCharCode(u8[0], u8[1], u8[2], u8[3]);
    var wave = String.fromCharCode(u8[8], u8[9], u8[10], u8[11]);
    if (riff !== 'RIFF' || wave !== 'WAVE') {
      throw new Error('Invalid WAV header');
    }
    var audioFormat = view.getUint16(20, true);
    var numChannels = view.getUint16(22, true);
    var sampleRate = view.getUint32(24, true);
    var bitsPerSample = view.getUint16(34, true);
    var dataSize = view.getUint32(40, true);
    var bytesPerSample = bitsPerSample / 8;
    var sampleFrames = dataSize / (numChannels * bytesPerSample);

    var left = new Float32Array(sampleFrames);
    var right = numChannels === 2 ? new Float32Array(sampleFrames) : null;
    var offset = 44;
    for (var i = 0; i < sampleFrames; i += 1) {
      left[i] = view.getInt16(offset, true) / 32767;
      offset += 2;
      if (right) {
        right[i] = view.getInt16(offset, true) / 32767;
        offset += 2;
      }
    }

    return {
      audioFormat: audioFormat,
      numChannels: numChannels,
      sampleRate: sampleRate,
      bitsPerSample: bitsPerSample,
      dataSize: dataSize,
      sampleFrames: sampleFrames,
      duration: sampleFrames / sampleRate,
      left: left,
      right: right
    };
  }

  return Object.freeze({
    DEFAULT_SAMPLE_RATE: DEFAULT_SAMPLE_RATE,
    VOICE_PARAMS: VOICE_PARAMS,
    AMBIENCE_PARAMS: AMBIENCE_PARAMS,
    MASTER_PARAMS: MASTER_PARAMS,
    seededNoise: seededNoise,
    sampleKeyframes: sampleKeyframes,
    softLimit: softLimit,
    renderPcm: renderPcm,
    encodeWav: encodeWav,
    renderWav: renderWav,
    parseWav: parseWav
  });
});

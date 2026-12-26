(function () {
  const node = typeof module !== 'undefined' && module.exports;
  const { createRng } = node ? require('../contracts/rng.js') : window.ShowcaseRng;
  const { ACTS, DURATION } = node ? require('../contracts/timeline.js') : window.ShowcaseTimeline;
  const [, { start: ascent }, { start: descent }] = ACTS;
  const spire = ascent + 50;
  const epilogue = DURATION - 12;
  const scale = [0, 2, 4, 7, 9];
  const tau = 2 * Math.PI;
  const voices = {
    guqin: { attack: .009, decay: 4, second: .36, third: .19 },
    guzheng: { attack: .004, decay: 5, second: .52, third: .37 },
    xiao: { attack: .24, vibrato: .19, second: .13, third: .05, noise: 3200 },
    strings: { attack: 1.6, vibrato: .07, second: .32, third: .17 },
    water: { attack: 2, noise: 1700 },
    wind: { attack: 3, noise: 210 },
  };

  function createScore(seed = 182) {
    const random = createRng(seed);
    const events = [];
    function play(time, instrument, degree, duration, gain, cue) {
      const semitones = degree == null ? null : scale[degree % 5] + 12 * Math.floor(degree / 5);
      events.push(Object.freeze({
        time, instrument, cue, duration: Math.min(duration, DURATION - time),
        frequency: semitones == null ? 0 : 146.832384 * 2 ** (semitones / 12),
        gain: gain * (.9 + random() * .2), pan: random() * 1.4 - .7,
        seed: Math.floor(random() * 4294967296),
      }));
    }

    for (let t = 0; t < epilogue; t += 8) {
      play(t, 'water', null, 14, .026);
      play(t + 3, 'wind', null, 16, t < ascent ? .024 : .036);
    }
    play(0, 'guqin', 0, 7, .26, 'opening');
    for (let t = 5; t < ascent; t += 10) {
      play(t, 'guqin', Math.floor(random() * 5), 6, .19);
      play(t + 2, 'guqin', 5, 5, .13);
      if (t >= 25) play(t + 3, 'xiao', t === 35 ? 8 : 6, 6, .12);
    }

    play(ascent, 'guzheng', 10, 6, .27, 'ascent');
    play(spire, 'xiao', 13, 8, .23, 'spire');
    const phrase = [0, 3, 5, 8, 6, 5, 3];
    for (let t = ascent; t < descent; t += 10) {
      const root = [0, 3, 1, 0][(t - ascent) / 10 % 4];
      for (const step of [0, 3, 5]) play(t, 'strings', root + step, 12, .095);
      phrase.forEach((step, i) => play(t + .75 * i, 'guzheng', root + step, 4, .15));
      play(t + 5, 'xiao', root + (t < spire ? 8 : 6), 5, .15);
    }

    play(descent, 'guqin', 5, 8, .22, 'descent');
    play(descent + 3, 'xiao', 8, 8, .11);
    play(descent + 12, 'guqin', 3, 8, .16);
    play(descent + 19, 'xiao', 5, 9, .085);
    play(descent + 26, 'guqin', 1, 7, .12);
    play(epilogue, 'guqin', 0, 10, .14, 'epilogue');
    events.sort((a, b) => a.time - b.time);
    return {
      getEvents: (t0, t1) => events.filter(e => e.time >= t0 && e.time < t1),
      render(startFrame, frames) {
        const active = events.filter(e => e.time * rate < startFrame + frames &&
          (e.time + e.duration) * rate > startFrame);
        return { events: active, channels: mix(active, startFrame, frames) };
      },
    };
  }

  const rate = 44100;
  // Interpolate indexed noise so a seek needs no filter or RNG warm-up.
  function noise(index, seed) {
    let x = Math.imul(index ^ seed, 0x45d9f3b);
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
    return x / 2147483648;
  }

  function mix(events, startFrame, frames) {
    const left = new Float32Array(frames);
    const right = new Float32Array(frames);
    for (const e of events) {
      const v = voices[e.instrument];
      const offset = Math.round(e.time * rate) - startFrame;
      const end = Math.min(frames, offset + Math.round(e.duration * rate));
      const l = e.gain * Math.sqrt((1 - e.pan) / 2);
      const r = e.gain * Math.sqrt((1 + e.pan) / 2);
      for (let i = Math.max(0, offset); i < end; i++) {
        const t = (i - offset) / rate;
        const progress = t / e.duration;
        const attack = Math.min(1, t / v.attack);
        const envelope = attack * (v.decay ? Math.exp(-v.decay * progress) *
          Math.min(1, (e.duration - t) * 5) : Math.sin(Math.PI * progress));
        let value = 0;
        if (e.frequency) {
          let phase = tau * e.frequency * t;
          if (v.vibrato) phase += v.vibrato * Math.sin(tau * 5.1 * t);
          const overtones = v.second * Math.sin(2 * phase) + v.third * Math.sin(3 * phase);
          value = Math.sin(phase) + overtones * (v.decay ? envelope : 1);
          if (e.instrument === 'strings') value += .48 * Math.sin(phase * 1.004);
        }
        if (v.noise) {
          const p = t * v.noise;
          const k = Math.floor(p);
          const a = noise(k, e.seed);
          value += (a + (noise(k + 1, e.seed) - a) * (p - k)) * (e.frequency ? .09 : 1);
        }
        left[i] += l * envelope * value;
        right[i] += r * envelope * value;
      }
    }
    for (const channel of [left, right]) {
      for (let i = 0; i < frames; i++) channel[i] = .96 * Math.tanh(channel[i]);
    }
    return [left, right];
  }

  const score = { createScore, rate, ...createScore() };
  if (node) module.exports = score;
  else window.ShowcaseScore = score;
})();

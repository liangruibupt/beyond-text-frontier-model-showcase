(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./contracts/rng.js'), require('./contracts/timeline.js'));
  } else {
    const { rng, timeline } = root.Qianli;
    root.Qianli.score = factory(rng, timeline);
  }
})(globalThis, function ({ createRng }, { DURATION, ACTS, REVEALS, clampTime }) {
  // ---- Voices ----
  // Both back-ends read this table and may only use what it can express.
  // partials: [frequency ratio, gain, decay time constant in seconds (omitted: sustained)]
  // vibrato:  depth in cents, fading in over `onset` seconds
  // noise:    seeded white noise through one biquad filter
  // sway:     slow gain modulation
  const VOICES = Object.freeze({
    guqin: {
      attack: 0.005, release: 0.4, vibrato: { rate: 4.2, cents: 8, onset: 1 },
      partials: [[1, 1, 2.6], [2.001, 0.55, 1.7], [3.004, 0.3, 1.1], [4.01, 0.16, 0.7], [5.02, 0.09, 0.45], [6.03, 0.05, 0.3]]
    },
    guzheng: {
      attack: 0.003, release: 0.3,
      partials: [[1, 0.8, 1.4], [2.001, 0.6, 0.9], [3.003, 0.4, 0.6], [4.008, 0.26, 0.4], [5.015, 0.16, 0.28], [7.03, 0.07, 0.15]]
    },
    xiao: {
      attack: 0.16, release: 0.35, vibrato: { rate: 4.8, cents: 13, onset: 1.1 },
      partials: [[1, 1], [2, 0.22], [3, 0.1], [4, 0.025]],
      noise: { type: 'bandpass', frequency: 1900, Q: 0.9, gain: 0.07 }
    },
    strings: {
      attack: 0.7, release: 1.1, vibrato: { rate: 5.2, cents: 9, onset: 1.4 },
      partials: [[0.998, 0.5], [1.002, 0.5], [1.997, 0.24], [2.003, 0.24], [3, 0.2], [4, 0.11], [5, 0.06], [6, 0.03]]
    },
    pad: {
      attack: 2.5, release: 3.5,
      partials: [[0.997, 0.5], [1.003, 0.5], [2, 0.22], [3.004, 0.1], [4, 0.04]]
    },
    drop: { attack: 0.002, release: 0.1, partials: [[1, 1, 0.16], [2.4, 0.25, 0.06]] },
    water: {
      attack: 5, release: 7, sway: { rate: 0.23, depth: 0.3 },
      noise: { type: 'bandpass', frequency: 850, Q: 0.7, gain: 1 }
    },
    wind: {
      attack: 6, release: 8, sway: { rate: 0.11, depth: 0.45 },
      noise: { type: 'bandpass', frequency: 380, Q: 1.4, gain: 1 }
    }
  });

  // ---- Mix ----
  const MASTER_GAIN = 0.9;
  // Parallel feedback delays: [seconds, feedback]. Damping sits inside each loop.
  const ROOM = Object.freeze({
    gain: 0.09,
    seconds: 3,
    damping: { type: 'lowpass', frequency: 2600, Q: -3 },
    delays: [[0.0613, 0.86], [0.0727, 0.84], [0.0831, 0.82], [0.0947, 0.8], [0.1063, 0.78], [0.1181, 0.76]]
  });
  const LIMIT_KNEE = 0.8;
  const LIMIT_CEILING = 0.98;
  const LIMIT_RANGE = 8;
  const NOISE_SECONDS = 8;

  // Linear up to the knee, then saturating below the ceiling. DynamicsCompressorNode is not used:
  // it adds make-up gain, lets fast peaks through and has no exact offline equivalent.
  function limit(x) {
    const size = Math.abs(x);
    if (size <= LIMIT_KNEE) return x;
    const room = LIMIT_CEILING - LIMIT_KNEE;
    return Math.sign(x) * (LIMIT_KNEE + room * Math.tanh((size - LIMIT_KNEE) / room));
  }

  function createNoise(sampleRate) {
    const random = createRng('score-noise');
    return Float32Array.from({ length: NOISE_SECONDS * sampleRate }, () => random() * 2 - 1);
  }

  const envelopeAt = ({ attack, release }, duration, age) =>
    Math.max(0, Math.min(1, age / attack, (duration - age) / release));

  // ---- Composition ----
  // Degrees index the D-gong pentatonic collection (D E F# A B); 0 is D3 and 5 is D4.
  // The acts share it but rest on different notes: yu mode (B), gong mode (D), then zhi mode (A).
  const STEPS = [0, 2, 4, 7, 9];
  function degreeToHz(degree) {
    const octave = Math.floor(degree / 5);
    return 440 * 2 ** ((50 + 12 * octave + STEPS[degree - 5 * octave] - 69) / 12);
  }

  // [voice, start, seconds per beat, gain, [[beat, degree, beats], ...]]
  const PHRASES = [
    // 入山: single plucks with room around them, then the xiao at the bridge.
    ['guqin', 3, 1.2, 0.12, [[0, -1, 5], [2.5, 4, 4], [4, 3, 3], [5, 4, 5]]],
    ['guqin', REVEALS.bridge, 1.2, 0.12, [[0, -1, 6]]],
    ['xiao', REVEALS.bridge, 1.3, 0.1, [[0, 4, 2.9], [3, 5, 0.9], [4, 6, 3.5], [8, 4, 0.9], [9, 3, 0.9], [10, 4, 4]]],
    ['guqin', 23, 1.2, 0.1, [[0, 1, 4], [2, 2, 4], [5, -1, 5]]],
    ['guqin', 32, 1.2, 0.11, [[0, 4, 3], [1.5, 6, 3], [3, 7, 3], [4, 6, 4], [6, 4, 5]]],
    ['guqin', REVEALS.layeredPeaks, 1.2, 0.12, [[0, -6, 6]]],
    ['guzheng', REVEALS.layeredPeaks, 0.3, 0.09, [[0, -1, 9], [1, 1, 9], [2, 2, 9], [3, 4, 9], [4, 6, 9], [5, 7, 9], [6, 9, 10], [8, 11, 12]]],
    ['xiao', 45, 1.3, 0.1, [[0, 9, 2.9], [3, 8, 0.9], [4, 7, 1.9], [6, 6, 0.9], [7, 7, 3]]],
    // 神游: long string lines over slow chords, answered by the xiao.
    ['guqin', ACTS[1].start, 1.5, 0.12, [[0, -5, 5]]],
    ['strings', REVEALS.cloudSea, 1.5, 0.15, [[0, 7, 3.2], [3, 8, 2.2], [5, 10, 4.2], [9, 9, 2.2], [11, 8, 3.5]]],
    ['guzheng', REVEALS.cloudSea, 0.24, 0.09, [[0, 0, 10], [1, 2, 10], [2, 3, 10], [3, 5, 10], [4, 7, 10], [5, 8, 12], [6, 10, 14]]],
    ['guqin', REVEALS.sheerCliffs, 2, 0.15, [[0, -7, 4], [2, -2, 3], [4, -7, 4]]],
    ['xiao', 82, 1.1, 0.1, [[0, 12, 2.9], [3, 13, 0.9], [4, 14, 2.9], [7, 13, 0.9], [8, 12, 1.9], [10, 10, 3.5]]],
    ['strings', 92, 1.5, 0.15, [[0, 6, 2.2], [2, 8, 2.2], [4, 9, 3.2], [7, 10, 2.8]]],
    ['guqin', REVEALS.spire, 1.5, 0.15, [[0, -5, 5], [4, 0, 4]]],
    ['strings', REVEALS.spire, 1.5, 0.18, [[0, 12, 4.2], [4, 13, 2.2], [6, 14, 3.2], [9, 12, 2.2], [11, 10, 4]]],
    ['guzheng', REVEALS.spire, 0.2, 0.11, [[0, 0, 12], [1, 2, 12], [2, 3, 12], [3, 5, 12], [4, 7, 12], [5, 8, 12], [6, 10, 14], [7, 12, 16]]],
    ['xiao', 120, 1.2, 0.09, [[0, 10, 1.9], [2, 9, 0.9], [3, 8, 1.9], [5, 7, 0.9], [6, 8, 4]]],
    // 归隐: the opening phrase returns, thins out and settles on one last note.
    ['guqin', ACTS[2].start, 1.6, 0.1, [[0, -2, 4], [2, 3, 3], [3.5, 5, 3], [5, 4, 3], [6.5, 3, 3]]],
    ['guqin', REVEALS.cottageLantern, 1.3, 0.1, [[0, 0, 5], [2.5, 5, 4], [4, 4, 3], [5, 3, 5]]],
    ['xiao', 153, 1.4, 0.06, [[0, 8, 2.9], [3, 7, 0.9], [4, 6, 2.5]]],
    ['guzheng', REVEALS.mirrorLake, 1.2, 0.06, [[0, 8, 4], [1, 10, 4], [2, 13, 4], [4.5, 11, 3.5]]],
    ['guqin', REVEALS.stillness, 1, 0.09, [[0, -2, 7.5], [0.06, 3, 7]]]
  ];

  // [start, duration, gain, degrees]
  const CHORDS = [
    [REVEALS.layeredPeaks, 15, 0.035, [-1, 2, 4]],
    [ACTS[1].start, 10, 0.07, [-5, 0, 3]],
    [REVEALS.cloudSea, 12, 0.075, [-5, 0, 3, 5]],
    [71, 12, 0.075, [-6, -1, 2, 5]],
    [REVEALS.sheerCliffs, 12, 0.08, [-7, -2, 1, 3]],
    [89, 12, 0.075, [-4, 1, 3, 6]],
    [98, 11, 0.08, [-6, -1, 2, 5]],
    [REVEALS.spire, 13, 0.1, [-5, 0, 3, 7]],
    [116, 13, 0.075, [-7, -2, 1, 3]],
    [126, 12, 0.06, [-5, 0, 3, 5]],
    [ACTS[2].start, 15, 0.028, [-2, 3, 6]],
    [REVEALS.cottageLantern, 14, 0.024, [-5, 0, 3]],
    [REVEALS.mirrorLake, 13, 0.018, [-2, 3, 5]]
  ];

  // [voice, start, end, gain]
  const AMBIENCE = [
    ['water', 0, 62, 0.11],
    ['wind', 48, 143, 0.22],
    ['wind', 130, DURATION, 0.07],
    ['water', 144, DURATION, 0.055]
  ];

  function createSchedule() {
    const random = createRng('score');
    const events = [];
    const add = (time, duration, voice, frequency, gain) => events.push({ time, duration, voice, frequency, gain });

    for (const [voice, start, end, gain] of AMBIENCE) add(start, end - start, voice, 0, gain);
    for (const [start, duration, gain, degrees] of CHORDS) {
      for (const degree of degrees) add(start, duration, 'pad', degreeToHz(degree), gain);
    }
    for (const [voice, start, beat, gain, notes] of PHRASES) {
      for (const [at, degree, beats] of notes) {
        // First notes stay exact because they carry the cues; the rest breathe a little.
        const drift = at === 0 ? 0 : (random() - 0.5) * 0.05;
        add(start + at * beat + drift, beats * beat, voice, degreeToHz(degree), gain * (0.9 + 0.2 * random()));
      }
    }

    // An unhurried guzheng figure climbs and falls through whichever chord is sounding.
    const figure = [0, 1, 2, 3, 2, 1];
    for (let i = 0, time = 58; time < 131; i++, time += 0.95) {
      if (random() < 0.25) continue;
      const degrees = CHORDS.findLast(([start]) => start <= time)[3];
      const step = figure[i % figure.length];
      const degree = degrees[step % degrees.length] + 5 * (1 + Math.floor(step / degrees.length));
      add(time + (random() - 0.5) * 0.06, 2.6, 'guzheng', degreeToHz(degree), 0.045 + 0.02 * random());
    }
    for (const [start, end, gap] of [[7, 52, 4], [156, 171, 2.5]]) {
      for (let time = start; time < end; time += gap * (0.5 + random())) {
        add(time, 1, 'drop', degreeToHz(15 + Math.floor(random() * 6)), 0.02 + 0.015 * random());
      }
    }
    events.sort((a, b) => a.time - b.time);

    const cues = [
      ...ACTS.map(({ id, start }) => ({ id, time: start })),
      ...Object.entries(REVEALS).map(([id, time]) => ({ id, time }))
    ].sort((a, b) => a.time - b.time);
    return { events, cues };
  }

  // ---- Offline back-end ----
  // Same coefficients as BiquadFilterNode, where low-pass Q is in decibels and band-pass Q is linear.
  function createBiquad({ type, frequency, Q }, sampleRate) {
    const w = 2 * Math.PI * frequency / sampleRate;
    const alpha = Math.sin(w) / (2 * (type === 'lowpass' ? 10 ** (Q / 20) : Q));
    const a0 = 1 + alpha;
    const [b0, b1, b2] = (type === 'lowpass'
      ? [(1 - Math.cos(w)) / 2, 1 - Math.cos(w), (1 - Math.cos(w)) / 2]
      : [alpha, 0, -alpha]).map(value => value / a0);
    const a1 = -2 * Math.cos(w) / a0;
    const a2 = (1 - alpha) / a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    return function filter(x) {
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      return y;
    };
  }

  const audiblePartials = (voice, frequency, sampleRate) =>
    (voice.partials ?? []).filter(([ratio]) => frequency * ratio < sampleRate / 2);

  function mixEvent(mix, event, sampleRate, noise) {
    const voice = VOICES[event.voice];
    const { vibrato, sway } = voice;
    const partials = audiblePartials(voice, event.frequency, sampleRate);
    const levels = partials.map(([, gain]) => gain);
    const decays = partials.map(([, , decay = Infinity]) => Math.exp(-1 / (decay * sampleRate)));
    const filter = voice.noise && createBiquad(voice.noise, sampleRate);
    const end = Math.min(mix.length, Math.ceil((event.time + event.duration) * sampleRate));
    let cycles = 0;
    for (let n = Math.ceil(event.time * sampleRate); n < end; n++) {
      const age = n / sampleRate - event.time;
      let sample = 0;
      for (let i = 0; i < partials.length; i++) {
        sample += levels[i] * Math.sin(2 * Math.PI * cycles * partials[i][0]);
        levels[i] *= decays[i];
      }
      if (filter) sample += voice.noise.gain * filter(noise[n % noise.length]);
      if (sway) sample *= 1 + sway.depth * Math.sin(2 * Math.PI * sway.rate * age);
      mix[n] += sample * event.gain * envelopeAt(voice, event.duration, age);

      const cents = vibrato
        ? vibrato.cents * Math.min(1, age / vibrato.onset) * Math.sin(2 * Math.PI * vibrato.rate * age)
        : 0;
      cycles += event.frequency * 2 ** (cents / 1200) / sampleRate;
    }
  }

  function reverberate(dry, sampleRate) {
    const wet = new Float32Array(dry.length);
    for (const [delay, feedback] of ROOM.delays) {
      const line = new Float32Array(Math.round(delay * sampleRate));
      const damp = createBiquad(ROOM.damping, sampleRate);
      for (let n = 0; n < dry.length; n++) {
        const slot = n % line.length;
        const echo = line[slot];
        wet[n] += ROOM.gain * echo;
        line[slot] = dry[n] + feedback * damp(echo);
      }
    }
    return wet;
  }

  function renderWav(seconds, sampleRate, schedule = createSchedule()) {
    if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('seconds must be finite and not negative');
    if (!Number.isInteger(sampleRate) || sampleRate < 8000) throw new RangeError('sampleRate must be an integer of at least 8000');
    const dry = new Float32Array(Math.round(seconds * sampleRate));
    const noise = createNoise(sampleRate);
    for (const event of schedule.events) mixEvent(dry, event, sampleRate, noise);

    const wet = reverberate(dry, sampleRate);
    return dry.map((sample, n) => limit(MASTER_GAIN * (sample + wet[n])));
  }

  // 16-bit mono PCM.
  function encodeWav(samples, sampleRate) {
    const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
    const text = (offset, value) => [...value].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
    text(0, 'RIFF');
    view.setUint32(4, view.byteLength - 8, true);
    text(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    text(36, 'data');
    view.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) {
      view.setInt16(44 + i * 2, Math.round(Math.min(1, Math.max(-1, samples[i])) * 32767), true);
    }
    return new Uint8Array(view.buffer);
  }

  // ---- Live back-end ----
  const LEAD = 0.05; // seconds between scheduling and sound, so attacks are never already late
  const HORIZON = 2; // how far ahead voices are created
  const TICK_MS = 250;
  const FADE = 0.03; // click-free cancel

  function createPlayer(context, schedule = createSchedule()) {
    const { sampleRate } = context;
    const noise = createBuffer(createNoise(sampleRate));

    function createBuffer(samples) {
      const buffer = context.createBuffer(1, samples.length, sampleRate);
      buffer.copyToChannel(samples, 0);
      return buffer;
    }

    function createGain(value, target) {
      const node = context.createGain();
      node.gain.value = value;
      if (target) node.connect(target);
      return node;
    }

    function createFilter({ type, frequency, Q }) {
      const node = context.createBiquadFilter();
      node.type = type;
      node.frequency.value = frequency;
      node.Q.value = Q;
      return node;
    }

    const output = createGain(1, context.destination);
    const limiter = context.createWaveShaper();
    // The shaper's input range is [-1, 1], so the signal is scaled down into it.
    limiter.curve = Float32Array.from({ length: 8193 }, (_, i) => limit((i / 4096 - 1) * LIMIT_RANGE));
    limiter.connect(output);
    const master = createGain(MASTER_GAIN / LIMIT_RANGE, limiter);
    const bus = createGain(1, master);
    // The room is convolved with its own impulse response. A loop of DelayNodes would be simpler, but
    // Chromium adds a render quantum to every pass, which detunes the echoes from the offline render.
    const impulse = new Float32Array(ROOM.seconds * sampleRate);
    impulse[0] = 1;
    const room = context.createConvolver();
    room.normalize = false; // must be set before the buffer
    room.buffer = createBuffer(reverberate(impulse, sampleRate));
    bus.connect(room);
    room.connect(master);

    const voices = new Set();
    let playing = false;
    let position = 0; // score time to start from, or to hold while stopped
    let origin = null; // context time of score time 0; null until voices can be scheduled
    let next = 0;
    let timer;
    let volume = 1;
    let muted = false;

    function startVoice(event) {
      const voice = VOICES[event.voice];
      const due = origin + event.time;
      const when = Math.max(due, origin + position, context.currentTime);
      const age = when - due; // above 0 when joining a voice that is already sounding
      if (age >= event.duration) return;

      const sources = [];
      const start = (source, ...offset) => { source.start(when, ...offset); sources.push(source); return source; };
      const oscillator = frequency => {
        const node = context.createOscillator();
        node.frequency.value = frequency;
        return node;
      };
      const lfo = rate => {
        const node = oscillator(rate);
        const phase = 2 * Math.PI * rate * age;
        node.setPeriodicWave(context.createPeriodicWave([0, Math.sin(phase)], [0, Math.cos(phase)]));
        return start(node);
      };

      const out = createGain(event.gain, bus);
      const swell = createGain(1, out);
      const envelope = createGain(0, swell);
      envelope.gain.setValueAtTime(envelopeAt(voice, event.duration, age), when);
      for (const [at, level] of [[voice.attack, 1], [event.duration - voice.release, 1], [event.duration, 0]]) {
        if (at > age) envelope.gain.linearRampToValueAtTime(level, due + at);
      }
      if (voice.sway) lfo(voice.sway.rate).connect(createGain(voice.sway.depth, swell.gain));

      let bend;
      if (voice.vibrato) {
        const { rate, cents, onset } = voice.vibrato;
        bend = createGain(0);
        bend.gain.setValueAtTime(cents * Math.min(1, age / onset), when);
        if (age < onset) bend.gain.linearRampToValueAtTime(cents, due + onset);
        lfo(rate).connect(bend);
      }
      for (const [ratio, gain, decay] of audiblePartials(voice, event.frequency, sampleRate)) {
        const node = oscillator(event.frequency * ratio);
        const level = createGain(decay ? gain * Math.exp(-age / decay) : gain, envelope);
        if (decay) level.gain.setTargetAtTime(0, when, decay);
        bend?.connect(node.detune);
        node.connect(level);
        start(node);
      }
      if (voice.noise) {
        const node = context.createBufferSource();
        node.buffer = noise;
        node.loop = true;
        const filter = createFilter(voice.noise);
        node.connect(filter);
        filter.connect(createGain(voice.noise.gain, envelope));
        start(node, (event.time + age) % NOISE_SECONDS);
      }

      const entry = { out, sources, gain: event.gain, cancelled: false };
      voices.add(entry);
      for (const source of sources) source.stop(due + event.duration);
      sources[0].onended = () => {
        out.disconnect();
        voices.delete(entry);
      };
    }

    function currentPosition() {
      if (!playing || origin === null) return position;
      return Math.min(DURATION, Math.max(position, context.currentTime - origin));
    }

    function tick() {
      // Nothing is created while suspended: such voices could not end, so seeks would pile them up.
      if (!playing || context.state !== 'running') return;
      origin ??= context.currentTime + LEAD - position;
      const now = currentPosition();
      if (now >= DURATION) {
        stop();
        return;
      }
      while (next < schedule.events.length && schedule.events[next].time < now + HORIZON) {
        startVoice(schedule.events[next++]);
      }
    }

    function stop() {
      position = currentPosition();
      playing = false;
      clearInterval(timer);
      const now = context.currentTime;
      for (const entry of voices) {
        if (entry.cancelled) continue; // a second cancel must not prolong the fade
        entry.cancelled = true;
        entry.out.gain.setValueAtTime(entry.gain, now);
        entry.out.gain.linearRampToValueAtTime(0, now + FADE);
        for (const source of entry.sources) source.stop(now + FADE);
      }
    }

    function scheduleFrom(t) {
      const target = clampTime(t);
      stop();
      position = target;
      origin = null;
      next = 0;
      playing = true;
      timer = setInterval(tick, TICK_MS);
      tick();
    }

    async function resume() {
      await context.resume();
      tick();
    }

    function applyVolume() {
      output.gain.setTargetAtTime(muted ? 0 : volume, context.currentTime, 0.015);
    }

    function setVolume(value) {
      if (!Number.isFinite(value)) throw new TypeError('volume must be a finite number');
      volume = Math.min(1, Math.max(0, value));
      applyVolume();
    }

    function setMuted(value) {
      muted = Boolean(value);
      applyVolume();
    }

    function getState() {
      return { time: currentPosition(), playing, voices: voices.size, volume, muted };
    }

    return Object.freeze({ scheduleFrom, stop, resume, setVolume, setMuted, getState });
  }

  return Object.freeze({ createSchedule, createPlayer, renderWav, encodeWav });
});

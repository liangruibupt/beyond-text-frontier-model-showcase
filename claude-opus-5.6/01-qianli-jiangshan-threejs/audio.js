(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./contracts/rng.js'), require('./timeline.js'));
  } else {
    root.QJ.audio = factory(root.QJ.rng, root.QJ.timeline);
  }
})(globalThis, function ({ createRng }, { DURATION, ACTS, clampTime }) {
  // ---- Scale ----
  // G-gong pentatonic: gong G, shang A, jue B, zhi D, yu E. Every pitched voice stays inside it.
  // The acts rest on different notes: zhi mode (D), then gong mode (G), then yu mode (E).
  // Degree 0 is G3 (MIDI 55) and each octave is five degrees, so 5 is G4 and -5 is G2.
  const SCALE = Object.freeze([0, 2, 4, 7, 9]); // semitones above gong
  const GONG = 55;

  function degreeToPitch(degree) {
    const octave = Math.floor(degree / 5);
    return GONG + 12 * octave + SCALE[degree - 5 * octave];
  }

  const pitchToHz = pitch => 440 * 2 ** ((pitch - 69) / 12);

  // ---- Instruments ----
  // All sound is synthesized: one oscillator per note through a low-pass filter and an envelope.
  // harmonics: levels of the partials, from the fundamental up
  // decay:     time constant of a plucked or struck note, in seconds (omitted: sustained)
  // cutoff:    [start, end, time constant], the first two as multiples of the fundamental
  // ring:      seconds a note sounds beyond its written length
  // slide:     [cents, seconds] into the note; vibrato fades in over `onset` seconds
  const pluckedAt = (position, count) =>
    Array.from({ length: count }, (_, i) => Math.abs(Math.sin((i + 1) * Math.PI * position)) / (i + 1));
  const INSTRUMENTS = Object.freeze({
    guzheng: { harmonics: pluckedAt(0.13, 16), attack: 0.004, release: 0.6, decay: 1.3, cutoff: [14, 2.5, 0.35], ring: 3 },
    drone: { harmonics: [1, 0.5, 0.3, 0.16, 0.08], attack: 3, release: 5, cutoff: [5, 5, 1], ring: 1.5 },
    pad: { harmonics: [1, 0.35, 0.22, 0.1, 0.06], attack: 2.2, release: 2.5, cutoff: [4, 4, 1], ring: 1.6 },
    flute: {
      harmonics: [1, 0.24, 0.1, 0.03], attack: 0.09, release: 0.18, cutoff: [6, 6, 1], ring: 0.1,
      vibrato: { rate: 4.9, cents: 14, onset: 0.9 }, breath: 0.12
    },
    erhu: {
      harmonics: [1, 0.75, 0.6, 0.5, 0.28, 0.2, 0.14, 0.1, 0.06], attack: 0.11, release: 0.2, cutoff: [6, 6, 1], ring: 0.12,
      vibrato: { rate: 5.6, cents: 20, onset: 0.6 }, slide: [-80, 0.05]
    },
    pulse: { harmonics: [1, 0.3, 0.12], attack: 0.004, release: 0.1, decay: 0.16, cutoff: [8, 1.5, 0.05], ring: 0.7 }
  });

  // ---- Tempo ----
  // The tempo changes evenly through each act, and its last beat ends exactly on the act boundary.
  // [beats in the act, beats per second at its start]
  const TEMPO = Object.freeze([
    [40, 40 / 55], // steady, about 44 bpm
    [96, 0.8], // 48 bpm quickening to 96
    [24, 0.8] // 48 bpm slowing to 16
  ]);

  function beatToTime(act, beat) {
    const { start, end } = ACTS[act];
    const [beats, rate] = TEMPO[act];
    const change = 2 * (beats / (end - start) - rate) / (end - start); // beats per second squared
    // Solves rate * t + change * t^2 / 2 = beat, in the form that also holds for change = 0.
    return start + 2 * beat / (rate + Math.sqrt(rate * rate + 2 * change * beat));
  }

  // ---- Composition ----
  // Original music. [act, first beat, instrument, [gain of first note, of last], pan, [[degree, beats], ...]]
  // A null degree is a rest.
  const run = (from, count, beats) => Array.from({ length: count }, (_, i) => [from + i, beats]);
  const PHRASES = [
    // 入山: single plucks over a low drone, then a rising sweep into the clouds.
    [0, 0, 'drone', [0.05, 0.055], -0.1, [[-7, 20], [-7, 20]]],
    [0, 0, 'drone', [0.022, 0.028], 0.15, [[-4, 20], [-4, 20]]],
    [0, 0, 'guzheng', [0.2, 0.2], -0.25, [[-7, 10], [-4, 10], [-5, 10], [-7, 10]]],
    [0, 0, 'guzheng', [0.17, 0.2], 0.2, [[-2, 2], [3, 2], [6, 1.5], [4, 0.5], [3, 4], [1, 1], [3, 1], [4, 2], [6, 1], [8, 3]]],
    [0, 20, 'guzheng', [0.2, 0.2], 0.2, [[8, 1], [9, 0.5], [8, 0.5], [6, 2], [4, 1], [6, 1], [3, 5], [1, 1], [2, 1], [4, 1.5], [3, 0.5], [1, 2]]],
    [0, 37, 'guzheng', [0.07, 0.17], 0.1, run(-2, 12, 0.25)],
    // 神游: erhu and flute take turns over swelling chords, and meet at the end.
    [1, 0, 'guzheng', [0.24, 0.24], -0.2, [[-5, 8]]],
    [1, 4, 'erhu', [0.075, 0.09], -0.2, [[3, 3], [5, 1], [6, 2], [7, 2], [8, 3], [7, 1], [6, 4]]],
    [1, 20, 'flute', [0.1, 0.11], 0.3, [[10, 2], [9, 1], [8, 1], [9, 2], [7, 2], [8, 4]]],
    [1, 32, 'erhu', [0.09, 0.1], -0.2, [[6, 1], [7, 1], [8, 2], [10, 3], [9, 1], [8, 1], [7, 1], [6, 2], [5, 4]]],
    [1, 48, 'flute', [0.11, 0.13], 0.3, [[8, 1], [9, 1], [10, 2], [12, 3], [11, 1], [10, 1.5], [9, 0.5], [8, 1], [9, 1], [10, 4]]],
    [1, 64, 'erhu', [0.12, 0.12], -0.2, [[10, 3], [11, 1], [12, 2], [10, 2], [9, 1], [10, 1], [8, 2], [7, 4]]],
    [1, 72, 'flute', [0.11, 0.11], 0.3, [[13, 2], [12, 1], [10, 1], [11, 4]]],
    [1, 80, 'erhu', [0.12, 0.1], -0.2, [[8, 1], [9, 1], [10, 2], [11, 1], [10, 1], [9, 2], [8, 2], [6, 2], [4, 4]]],
    [1, 88, 'flute', [0.11, 0.09], 0.3, [[13, 2], [11, 2], [9, 4]]],
    // 归隐: the plucks return alone, ever further apart. The last one is left to ring out.
    [2, 0, 'drone', [0.03, 0.03], 0, [[-6, 15]]],
    [2, 0, 'guzheng', [0.15, 0.15], -0.2, [[-6, 6]]],
    [2, 0, 'guzheng', [0.13, 0.03], 0.15, [[4, 2], [7, 1], [6, 1], [4, 5], [3, 1], [2, 1], [-1, 5], [4, 2], [2, 3], [-1, 1]]],
    [2, 12, 'flute', [0.04, 0.025], 0.3, [[7, 1.5], [6, 0.5], [4, 2]]]
  ];

  // Act 2 harmony, eight beats to a chord, lowest degree first.
  const CHORD_BEATS = 8;
  const G = [-5, 0, 2, 3], E = [-6, -1, 2, 5], D = [-7, -2, 1, 3], A = [-4, 1, 4, 6];
  const CHORDS = [G, D, E, G, A, G, E, G, G, E, G, D];

  function scoreEvents() {
    const random = createRng('v2-score');
    const events = [];
    function add(act, beat, beats, instrument, degree, gain, pan, late = 0) {
      const start = beatToTime(act, beat);
      events.push({
        time: start + late,
        instrument,
        pitch: degreeToPitch(degree), // MIDI note number
        duration: beatToTime(act, beat + beats) - start + INSTRUMENTS[instrument].ring,
        gain,
        pan
      });
    }

    for (const [act, first, instrument, [from, to], pan, notes] of PHRASES) {
      let beat = first;
      notes.forEach(([degree, beats], i) => {
        const gain = from + (to - from) * i / Math.max(1, notes.length - 1);
        // Plucks after the first of a phrase fall a few milliseconds late, as a hand would.
        const late = instrument === 'guzheng' && i > 0 ? 0.02 * random() : 0;
        add(act, beat, beats, instrument, degree, gain, pan, late);
        beat += beats;
      });
    }

    const [beats] = TEMPO[1];
    CHORDS.forEach((chord, i) => {
      const gain = 0.022 + 0.022 * i / (CHORDS.length - 1);
      chord.forEach((degree, j) => add(1, i * CHORD_BEATS, CHORD_BEATS, 'pad', degree, gain, -0.45 + 0.3 * j));
    });
    // The pulse closes up from every other beat to every half beat, on top of the rising tempo.
    for (let beat = 0; beat < beats; beat += beat < 32 ? 2 : beat < 64 ? 1 : 0.5) {
      const accent = beat % 4 === 0 ? 1 : beat % 1 === 0 ? 0.7 : 0.4;
      add(1, beat, 0, 'pulse', beat % 4 === 0 ? -7 : -5, accent * (0.14 + 0.14 * beat / beats), 0);
    }
    // From the second third on, the guzheng ripples through the chord.
    const ripple = [0, 1, 2, 3, 2, 1];
    for (let beat = 32; beat < beats; beat += 0.5) {
      const degree = CHORDS[Math.floor(beat / CHORD_BEATS)][ripple[beat * 2 % ripple.length]] + 5;
      add(1, beat, 0, 'guzheng', degree, 0.05 + 0.03 * beat / beats, 0.35, 0.015 * random());
    }
    return events.sort((a, b) => a.time - b.time);
  }

  // ---- Synthesis, shared by the live player and the offline render ----
  const MASTER_GAIN = 1.4;
  const ROOM = Object.freeze({ seconds: 2.6, decay: 0.5, gain: 0.32 });
  const NOISE_SECONDS = 2;

  function createMixer(context) {
    const { sampleRate } = context;

    function createBuffer(channels, seconds, fill) {
      const length = Math.round(seconds * sampleRate);
      const buffer = context.createBuffer(channels, length, sampleRate);
      for (let channel = 0; channel < channels; channel++) {
        buffer.copyToChannel(Float32Array.from({ length }, fill(channel)), channel);
      }
      return buffer;
    }

    function createGain(value, target) {
      const node = context.createGain();
      node.gain.value = value;
      if (target) node.connect(target);
      return node;
    }

    const output = createGain(1, context.destination);
    const input = createGain(MASTER_GAIN, output);
    const room = context.createConvolver();
    // Decaying noise, smoothed so that the echoes are darker than the notes.
    room.buffer = createBuffer(2, ROOM.seconds, channel => {
      const random = createRng(`v2-room-${channel}`);
      let smooth = 0;
      return (_, i) => (smooth += 0.35 * (random() * 2 - 1 - smooth)) * Math.exp(-i / sampleRate / ROOM.decay);
    });
    input.connect(room);
    room.connect(createGain(ROOM.gain, output));

    const noise = createBuffer(1, NOISE_SECONDS, () => {
      const random = createRng('v2-breath');
      return () => random() * 2 - 1;
    });
    const waves = {};
    for (const [name, { harmonics }] of Object.entries(INSTRUMENTS)) {
      const sines = Float32Array.of(0, ...harmonics);
      waves[name] = context.createPeriodicWave(new Float32Array(sines.length), sines);
    }

    // Starts one event whose time falls at `due` on the context clock, no earlier than `earliest`.
    // An event already under way is joined at the level it would have reached. Returns its sources.
    function startVoice(event, due, earliest, target) {
      const voice = INSTRUMENTS[event.instrument];
      const { duration } = event;
      const { attack, release, decay, vibrato, slide, breath } = voice;
      const when = Math.max(due, earliest);
      const age = when - due;
      if (age >= duration) return [];

      const sources = [];
      function start(source, ...offset) {
        source.start(when, ...offset);
        source.stop(due + duration);
        sources.push(source);
      }

      const frequency = pitchToHz(event.pitch);
      const pan = context.createStereoPanner();
      pan.pan.value = event.pan;
      pan.connect(target);
      const level = createGain(event.gain, pan);
      if (decay) {
        level.gain.setValueAtTime(event.gain * Math.exp(-age / decay), when);
        level.gain.setTargetAtTime(0, when, decay);
      }
      const envelope = createGain(0, level);
      envelope.gain.setValueAtTime(Math.min(1, age / attack, (duration - age) / release), when);
      for (const [at, value] of [[attack, 1], [duration - release, 1], [duration, 0]]) {
        if (at > age) envelope.gain.linearRampToValueAtTime(value, due + at);
      }

      const [bright, dark, dulling] = voice.cutoff.map((value, i) =>
        i < 2 ? Math.min(value * frequency, 0.45 * sampleRate) : value);
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(dark + (bright - dark) * Math.exp(-age / dulling), when);
      filter.frequency.setTargetAtTime(dark, when, dulling);
      filter.connect(envelope);

      const oscillator = context.createOscillator();
      oscillator.setPeriodicWave(waves[event.instrument]);
      oscillator.frequency.value = frequency;
      oscillator.connect(filter);
      if (slide) {
        const [cents, seconds] = slide;
        oscillator.detune.setValueAtTime(cents * Math.exp(-age / seconds), when);
        oscillator.detune.setTargetAtTime(0, when, seconds);
      }
      start(oscillator);

      if (vibrato) {
        const { rate, cents, onset } = vibrato;
        const depth = createGain(0, oscillator.detune);
        depth.gain.setValueAtTime(cents * Math.min(1, age / onset), when);
        if (age < onset) depth.gain.linearRampToValueAtTime(cents, due + onset);
        const lfo = context.createOscillator();
        lfo.frequency.value = rate;
        lfo.connect(depth);
        start(lfo);
      }
      if (breath) {
        const air = context.createBufferSource();
        air.buffer = noise;
        air.loop = true;
        const band = context.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.value = Math.min(2 * frequency, 0.45 * sampleRate);
        air.connect(band);
        band.connect(createGain(breath, envelope));
        start(air, (event.time + age) % NOISE_SECONDS);
      }
      oscillator.onended = () => pan.disconnect();
      return sources;
    }

    return { input, output, createGain, startVoice };
  }

  // ---- Live player ----
  const LEAD = 0.05; // seconds between scheduling and sound, so attacks are never already late
  const TICK_MS = 250;
  const FADE = 0.03; // click-free cut on pause and seek

  // Takes an AudioContext class or an existing context. All times are absolute score seconds.
  // opts: volume 0 to 1, muted, lookahead in seconds, events.
  function createPlayer(AudioContext, { volume = 1, muted = false, lookahead = 2, events = scoreEvents() } = {}) {
    // A shorter lookahead than two ticks would leave gaps.
    if (!(lookahead >= 2 * TICK_MS / 1000)) throw new RangeError('lookahead must be at least 0.5 seconds');
    const context = typeof AudioContext === 'function' ? new AudioContext() : AudioContext;
    const mixer = createMixer(context);
    let playing = false;
    let position = 0; // where to start from, or where playback is held
    let origin = null; // context time of score time 0; null until the context runs
    let next = 0;
    let timer;
    let take; // what has been scheduled since the last play or seek: { bus, sources }

    function currentTime() {
      if (!playing || origin === null) return position;
      return Math.min(DURATION, Math.max(position, context.currentTime - origin));
    }

    function tick() {
      // Nothing is scheduled while suspended: such voices could not end, so seeks would pile them up.
      if (!playing || context.state !== 'running') return;
      if (origin === null) {
        origin = context.currentTime + LEAD - position;
        take = { bus: mixer.createGain(1, mixer.input), sources: new Set() };
        next = 0;
      }
      const now = currentTime();
      if (now >= DURATION) {
        halt();
        return;
      }
      const { bus, sources } = take;
      const earliest = Math.max(origin + position, context.currentTime);
      for (; next < events.length && events[next].time < now + lookahead; next++) {
        for (const source of mixer.startVoice(events[next], origin + events[next].time, earliest, bus)) {
          sources.add(source);
          const { onended } = source;
          source.onended = () => { onended?.(); sources.delete(source); };
        }
      }
    }

    function halt() {
      position = currentTime();
      playing = false;
      origin = null;
      clearInterval(timer);
      if (!take) return;
      const now = context.currentTime;
      take.bus.gain.setValueAtTime(1, now);
      take.bus.gain.linearRampToValueAtTime(0, now + FADE);
      for (const source of take.sources) source.stop(now + FADE);
      take = undefined;
    }

    function begin() {
      playing = true;
      timer = setInterval(tick, TICK_MS);
      tick();
    }

    // Resolves once the context runs; browsers may hold it back until a user gesture.
    // At the end there is nothing left to play: call seek(0) first to hear it again.
    async function play() {
      if (!playing) begin();
      if (context.state === 'running') return;
      await context.resume();
      tick();
    }

    function pause() {
      if (playing) halt();
    }

    function seek(t) {
      const target = clampTime(t);
      const resume = playing;
      pause();
      position = target;
      if (resume) begin();
    }

    function setVolume(value) {
      if (!Number.isFinite(value)) throw new TypeError('volume must be a finite number');
      volume = Math.min(1, Math.max(0, value));
      applyVolume();
    }

    function mute(value = true) {
      muted = Boolean(value);
      applyVolume();
    }

    function applyVolume() {
      mixer.output.gain.setTargetAtTime(muted ? 0 : volume, context.currentTime, 0.015);
    }

    function getState() {
      return { time: currentTime(), playing, volume, muted, voices: take?.sources.size ?? 0 };
    }

    setVolume(volume);
    mute(muted);
    return Object.freeze({ play, pause, seek, setVolume, mute, getState });
  }

  // ---- Offline render ----
  // Resolves to a stereo AudioBuffer of the score between two absolute times. It starts dry: notes
  // already sounding at `from` are joined, but the echo of earlier ones is not. Render the film's
  // sound in one piece rather than joining segments.
  async function renderOffline(OfflineAudioContext, from = 0, to = DURATION, { sampleRate = 48000, events = scoreEvents() } = {}) {
    const start = clampTime(from);
    const end = clampTime(to);
    const length = Math.round((end - start) * sampleRate);
    if (!(length > 0)) throw new RangeError('the range to render must not be empty');
    const context = new OfflineAudioContext(2, length, sampleRate);
    const mixer = createMixer(context);
    for (const event of events) {
      if (event.time < end) mixer.startVoice(event, event.time - start, 0, mixer.input);
    }
    return context.startRendering();
  }

  return Object.freeze({ SCALE, GONG, INSTRUMENTS, scoreEvents, createPlayer, renderOffline });
});

(function (root, factory) {
  const dependencies = typeof module !== 'undefined' && module.exports
    ? { ...require('../contracts/rng.js'), ...require('../contracts/timeline.js') }
    : root.CopilotFleet;
  const api = factory(dependencies);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') {
    window.CopilotFleet = Object.assign(window.CopilotFleet || {}, api);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function ({ createRng, DURATION }) {
  const CUES = Object.freeze([
    Object.freeze({ id: 'crossing', time: 55 }),
    Object.freeze({ id: 'arrival', time: 135 }),
    Object.freeze({ id: 'spire', time: 160 })
  ]);
  const SCALE = [0, 2, 4, 7, 9];
  const PARAMETERS = Object.freeze({
    master: 0.62,
    chunkSeconds: 2,
    lookaheadSeconds: 4
  });

  function makeEvents(seed) {
    const random = createRng(seed);
    const events = [];
    function add(type, time, duration, gain, midi) {
      events.push(Object.freeze({ type, time, duration, gain, midi, color: random() }));
    }
    function note(octave) {
      return 48 + octave * 12 + SCALE[Math.floor(random() * SCALE.length)];
    }
    add('wind', 0, DURATION, 0.07);
    add('water', 0, DURATION, 0.045);
    for (let time = 2; time < 174;) {
      const middle = time >= 55 && time < 135;
      const ending = time >= 135;
      add(random() < 0.5 ? 'guqin' : 'guzheng', time, middle ? 3.5 : 4.5,
        ending ? 0.13 : 0.19, note(random() < 0.35 ? 1 : 0));
      if (middle || random() < 0.4) {
        add('xiao', time + 1.2, middle ? 5 : 4, ending ? 0.07 : 0.11, note(1));
      }
      time += middle ? 3.8 + random() * 2 : 8 + random() * 4;
    }
    for (const time of [12, 38, 55, 75, 96, 116, 135, 160]) {
      add('strings', time, time >= 135 ? 13 : 17, time >= 135 ? 0.065 : 0.095, note(0));
    }
    return Object.freeze(events.sort((a, b) => a.time - b.time));
  }

  function renderRange(events, startFrame, length, sampleRate) {
    const mix = new Float32Array(length);
    for (const event of events) {
      const first = Math.max(0, Math.ceil(event.time * sampleRate) - startFrame);
      const last = Math.min(length, Math.ceil((event.time + event.duration) * sampleRate) - startFrame);
      if (first >= last) continue;
      const frequency = event.midi === undefined ? 0 : 440 * Math.pow(2, (event.midi - 69) / 12);
      for (let i = first; i < last; i++) {
        const absolute = (startFrame + i) / sampleRate;
        const t = absolute - event.time;
        const tail = Math.min(1, (event.duration - t) / (event.type === 'strings' ? 4 : 1));
        let value;
        if (event.type === 'wind' || event.type === 'water') {
          const arc = Math.min(1, absolute / 12, (DURATION - absolute) / 15);
          const motion = event.type === 'wind' ? 0.7 : 1.7;
          value = (Math.sin(t * (17 + event.color * 3)) * Math.sin(t * motion)
            + 0.45 * Math.sin(t * (31 + event.color * 5))) * 0.5 * arc;
        } else if (event.type === 'guqin' || event.type === 'guzheng') {
          const decay = Math.exp(-t * (event.type === 'guqin' ? 1.05 : 1.6));
          const phase = 2 * Math.PI * frequency * t;
          value = Math.min(1, t * 80) * decay
            * (Math.sin(phase) + 0.32 * Math.sin(phase * 2) + 0.13 * Math.sin(phase * 3)) * tail;
        } else if (event.type === 'xiao') {
          const phase = 2 * Math.PI * frequency * t;
          value = Math.min(1, t / 0.65) * tail
            * (Math.sin(phase + 0.12 * Math.sin(t * 5)) + 0.12 * Math.sin(phase * 2));
        } else {
          const phase = 2 * Math.PI * frequency * t;
          value = Math.min(1, t / 3) * tail
            * (Math.sin(phase) + 0.45 * Math.sin(phase * 1.002) + 0.2 * Math.sin(phase * 2)) * 0.6;
        }
        mix[i] += value * event.gain;
      }
    }
    for (let i = 0; i < length; i++) {
      mix[i] = Math.max(-1, Math.min(1, mix[i] * PARAMETERS.master));
    }
    return mix;
  }

  function createScore(options = {}) {
    const events = makeEvents(options.seed === undefined ? 2026 : options.seed);
    let context;
    let timer;
    let generation = 0;
    let closed = false;
    const sources = new Set();

    function stop() {
      generation++;
      clearInterval(timer);
      timer = undefined;
      for (const source of sources) {
        source.onended = null;
        source.stop();
        source.disconnect();
      }
      sources.clear();
    }

    async function startAt(seconds) {
      if (!Number.isFinite(seconds)) throw new TypeError('Time must be a finite number');
      if (closed) throw new Error('Score is closed');
      stop();
      const currentGeneration = generation;
      if (!context) {
        const createContext = options.audioContextFactory || (() => new (window.AudioContext || window.webkitAudioContext)());
        context = createContext();
      }
      if (context.state !== 'running') await context.resume();
      if (closed || currentGeneration !== generation) return;
      const rate = context.sampleRate;
      const startFrame = Math.round(Math.max(0, Math.min(DURATION, seconds)) * rate);
      const endFrame = Math.round(DURATION * rate);
      const origin = context.currentTime;
      let nextFrame = startFrame;
      function schedule() {
        if (nextFrame < startFrame + (context.currentTime - origin) * rate) {
          nextFrame = Math.min(endFrame, Math.ceil(startFrame + (context.currentTime - origin) * rate));
        }
        while (nextFrame < endFrame && origin + (nextFrame - startFrame) / rate < context.currentTime + PARAMETERS.lookaheadSeconds) {
          const length = Math.min(Math.round(PARAMETERS.chunkSeconds * rate), endFrame - nextFrame);
          const buffer = context.createBuffer(1, length, rate);
          buffer.getChannelData(0).set(renderRange(events, nextFrame, length, rate));
          const source = context.createBufferSource();
          source.buffer = buffer;
          source.connect(context.destination);
          sources.add(source);
          source.onended = () => { sources.delete(source); source.disconnect(); };
          source.start(origin + (nextFrame - startFrame) / rate);
          nextFrame += length;
        }
        if (nextFrame >= endFrame) {
          clearInterval(timer);
          timer = undefined;
        }
      }
      schedule();
      if (nextFrame < endFrame) timer = setInterval(schedule, 250);
    }

    function renderSamples(duration, sampleRate) {
      if (!Number.isFinite(duration) || duration < 0 || !Number.isInteger(sampleRate) || sampleRate <= 0) {
        throw new RangeError('Duration and sample rate must be non-negative and positive, respectively');
      }
      return renderRange(events, 0, Math.round(duration * sampleRate), sampleRate);
    }

    async function close() {
      stop();
      closed = true;
      if (context && context.state !== 'closed') await context.close();
    }

    return Object.freeze({ cues: CUES, events, parameters: PARAMETERS, startAt, stop, close, renderSamples });
  }

  return { createScore };
});

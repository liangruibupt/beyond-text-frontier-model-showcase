(function () {
  const node = typeof module !== 'undefined' && module.exports;
  const score = node ? require('./score.js') : window.ShowcaseScore;
  const { rate } = score;
  const { DURATION } = node ? require('../contracts/timeline.js') : window.ShowcaseTimeline;

  function createPlayer(context = new AudioContext(), music = score) {
    const master = context.createGain();
    master.connect(context.destination);
    const sources = new Set();
    let generation = 0;
    let gain = 1;
    let muted = false;

    function stop() {
      generation++;
      for (const source of sources) {
        source.onended = null;
        source.stop();
        source.disconnect();
      }
      sources.clear();
    }

    async function start(seconds = 0) {
      if (!Number.isFinite(seconds)) throw new TypeError('Expected finite seconds');
      stop();
      if (seconds >= DURATION) return;
      const current = generation;
      if (context.state !== 'running') await context.resume();
      if (current !== generation) return;

      const first = Math.round(Math.max(0, seconds) * rate);
      let next = first;
      let origin;
      function schedule() {
        if (current !== generation || next >= DURATION * rate) return;
        const count = Math.min(rate, DURATION * rate - next);
        const { channels } = music.render(next, count);
        const buffer = context.createBuffer(2, count, rate);
        channels.forEach((data, i) => buffer.copyToChannel(data, i));
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(master);
        sources.add(source);
        source.onended = () => {
          sources.delete(source);
          source.disconnect();
          schedule();
        };
        origin ??= context.currentTime;
        source.start(origin + (next - first) / rate);
        next += count;
      }
      // Keep one second queued ahead; each finished buffer replenishes the queue.
      schedule();
      schedule();
      return origin ?? context.currentTime;
    }

    function setGain(value) {
      if (!Number.isFinite(value)) throw new TypeError('Expected finite gain');
      gain = Math.max(0, Math.min(1, value));
      master.gain.value = muted ? 0 : gain;
    }

    function setMuted(value) {
      muted = value;
      setGain(gain);
    }

    return { start, seek: start, stop, setGain, setMuted, resume: () => context.resume() };
  }

  if (node) module.exports = { createPlayer };
  else window.ShowcaseLive = { createPlayer };
})();

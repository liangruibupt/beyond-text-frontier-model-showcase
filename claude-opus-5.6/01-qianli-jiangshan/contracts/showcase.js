(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./timeline.js'));
  else (root.Qianli ??= {}).showcase = factory(root.Qianli.timeline);
})(globalThis, function ({ DURATION, clampTime, actAt }) {
  // Shape of window.__showcase, as typeof strings. Every method returns the state.
  // The integrated page may add state fields and methods, but must keep these.
  const SHOWCASE_API = Object.freeze({
    methods: Object.freeze({
      seek: 'function', // seek(seconds), clamped to [0, DURATION]
      getState: 'function',
      pause: 'function',
      play: 'function'
    }),
    state: Object.freeze({
      time: 'number', // seconds
      duration: 'number',
      act: 'string', // an ACTS id
      playing: 'boolean'
    })
  });

  // Clock-only implementation. Time derives from now() (seconds), never from accumulated deltas,
  // and playback stops at DURATION instead of looping.
  function createShowcase(now = () => performance.now() / 1000) {
    let anchorTime = 0;
    let startedAt = null;

    function getState() {
      if (startedAt !== null) {
        const time = clampTime(anchorTime + now() - startedAt);
        if (time < DURATION) return describe(time, true);
        anchorTime = DURATION;
        startedAt = null;
      }
      return describe(anchorTime, false);
    }

    function describe(time, playing) {
      return { time, duration: DURATION, act: actAt(time).id, playing };
    }

    function seek(seconds) {
      const target = clampTime(seconds);
      const { playing } = getState();
      anchorTime = target;
      startedAt = playing ? now() : null;
      return getState();
    }

    function pause() {
      anchorTime = getState().time;
      startedAt = null;
      return getState();
    }

    function play() {
      if (!getState().playing) startedAt = now();
      return getState();
    }

    return Object.freeze({ seek, getState, pause, play });
  }

  return Object.freeze({ SHOWCASE_API, createShowcase });
});

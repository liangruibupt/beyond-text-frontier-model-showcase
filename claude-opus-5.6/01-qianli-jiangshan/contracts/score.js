(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.Qianli ??= {}).scoreContract = factory();
})(globalThis, function () {
  // What score.js exports (Node) or assigns to Qianli.score (browser), as typeof strings.
  const SCORE_CONTRACT = Object.freeze({
    // createSchedule() -> { events: SCORE_EVENT[], cues: SCORE_CUE[] }, each sorted by time.
    // The live player and the offline renderer both consume this one schedule.
    createSchedule: 'function',
    // createPlayer(audioContext, schedule = createSchedule()) -> SCORE_PLAYER
    createPlayer: 'function',
    // renderWav(seconds, sampleRate, schedule = createSchedule()) -> mono Float32Array from t = 0;
    // repeated calls are byte-identical.
    renderWav: 'function',
    // encodeWav(samples, sampleRate) -> Uint8Array holding a complete WAV file
    encodeWav: 'function'
  });

  const SCORE_EVENT = Object.freeze({
    time: 'number', // absolute seconds
    duration: 'number', // seconds
    voice: 'string', // timbre id
    frequency: 'number', // Hz; 0 for unpitched ambience
    gain: 'number' // linear, 0 to 1
  });

  // One cue per act start and per timeline REVEALS entry.
  const SCORE_CUE = Object.freeze({
    id: 'string', // an ACTS id or a REVEALS key
    time: 'number' // absolute seconds
  });

  const SCORE_PLAYER = Object.freeze({
    scheduleFrom: 'function', // scheduleFrom(t): cancel all voices, then schedule from t
    stop: 'function', // cancel all voices
    resume: 'function', // resume() -> Promise; call from a user gesture
    setVolume: 'function', // setVolume(0 to 1)
    setMuted: 'function', // setMuted(boolean); leaves volume and timeline position alone
    getState: 'function' // getState() -> { time, playing, voices, volume, muted }, time in score seconds
  });

  return Object.freeze({ SCORE_CONTRACT, SCORE_EVENT, SCORE_CUE, SCORE_PLAYER });
});

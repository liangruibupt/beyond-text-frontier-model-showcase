'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const GROUP_DIR = path.resolve(__dirname, '..');
const CASE_DIR = path.join(GROUP_DIR, '01-qianli-jiangshan');
const CONTRACTS_DIR = path.join(CASE_DIR, 'contracts');

const timeline = require(path.join(CONTRACTS_DIR, 'timeline.js'));
const scoreContract = require(path.join(CONTRACTS_DIR, 'score.js'));
const scoreEngine = require(path.join(CASE_DIR, 'score.js'));
const synth = require(path.join(CASE_DIR, 'synth.js'));
const audio = require(path.join(CASE_DIR, 'audio.js'));

function computeRms(left, right, startIdx, endIdx) {
  let sumSq = 0;
  let count = 0;
  for (let i = startIdx; i < endIdx; i += 1) {
    const l = left[i];
    const r = right ? right[i] : l;
    sumSq += l * l + r * r;
    count += 2;
  }
  return count > 0 ? Math.sqrt(sumSq / count) : 0;
}

function createMockAudioContext(initialState = 'suspended') {
  const createdNodes = [];
  const createdSources = [];
  let resumeCalls = 0;
  let suspendCalls = 0;
  let closeCalls = 0;

  function makeParam(initialValue = 0) {
    const events = [];
    const param = {
      value: initialValue,
      events,
      setValueAtTime(v, t) {
        param.value = v;
        events.push({ op: 'set', v, t });
      },
      linearRampToValueAtTime(v, t) {
        param.value = v;
        events.push({ op: 'linear', v, t });
      },
      exponentialRampToValueAtTime(v, t) {
        param.value = v;
        events.push({ op: 'exp', v, t });
      },
      cancelScheduledValues(t) {
        events.push({ op: 'cancel', t });
      }
    };
    return param;
  }

  function makeNode(kind) {
    const node = {
      kind,
      connectedTo: [],
      disconnected: false,
      connect(dest) {
        node.connectedTo.push(dest);
        return dest;
      },
      disconnect() {
        node.disconnected = true;
      }
    };
    createdNodes.push(node);
    return node;
  }

  const ctx = {
    sampleRate: 48000,
    currentTime: 0,
    state: initialState,
    destination: { kind: 'destination' },
    createdNodes,
    createdSources,
    getLifecycleCounts() {
      return { resumeCalls, suspendCalls, closeCalls };
    },
    resume() {
      resumeCalls += 1;
      ctx.state = 'running';
      return Promise.resolve();
    },
    suspend() {
      suspendCalls += 1;
      ctx.state = 'suspended';
      return Promise.resolve();
    },
    close() {
      closeCalls += 1;
      ctx.state = 'closed';
      return Promise.resolve();
    },
    createGain() {
      const n = makeNode('gain');
      n.gain = makeParam(1);
      return n;
    },
    createDynamicsCompressor() {
      const n = makeNode('compressor');
      n.threshold = makeParam(-24);
      n.knee = makeParam(30);
      n.ratio = makeParam(12);
      n.attack = makeParam(0.003);
      n.release = makeParam(0.25);
      return n;
    },
    createBiquadFilter() {
      const n = makeNode('filter');
      n.type = 'lowpass';
      n.frequency = makeParam(350);
      n.Q = makeParam(1);
      return n;
    },
    createStereoPanner() {
      const n = makeNode('panner');
      n.pan = makeParam(0);
      return n;
    },
    createOscillator() {
      const n = makeNode('oscillator');
      n.type = 'sine';
      n.frequency = makeParam(440);
      n.startedAt = null;
      n.stoppedAt = null;
      n.stopped = false;
      n.onended = null;
      n.start = (t = 0) => { n.startedAt = t; };
      n.stop = (t = ctx.currentTime) => {
        n.stopped = true;
        n.stoppedAt = t;
      };
      createdSources.push(n);
      return n;
    },
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData(ch) {
          return data[ch];
        }
      };
    },
    createBufferSource() {
      const n = makeNode('bufferSource');
      n.buffer = null;
      n.loop = false;
      n.startedAt = null;
      n.stoppedAt = null;
      n.stopped = false;
      n.onended = null;
      n.start = (t = 0) => { n.startedAt = t; };
      n.stop = (t = ctx.currentTime) => {
        n.stopped = true;
        n.stoppedAt = t;
      };
      createdSources.push(n);
      return n;
    }
  };

  return ctx;
}

test('buildSchedule is deterministic for the same seed and conforms to T1 score contract', () => {
  const schedA = scoreEngine.buildSchedule(202604, 180);
  const schedB = scoreEngine.buildSchedule(202604, 180);
  const schedDiff = scoreEngine.buildSchedule(999999, 180);

  assert.deepEqual(schedA, schedB);
  assert.notDeepEqual(schedA.notes, schedDiff.notes);

  const validation = scoreContract.validateScore(schedA);
  assert.equal(validation.ok, true, `Score contract errors: ${validation.errors.join('; ')}`);

  // Notes and cues must be sorted by time
  for (let i = 1; i < schedA.notes.length; i += 1) {
    assert.ok(schedA.notes[i].time >= schedA.notes[i - 1].time, `notes[${i}] not sorted`);
  }
  for (let i = 1; i < schedA.cues.length; i += 1) {
    assert.ok(schedA.cues[i].time >= schedA.cues[i - 1].time, `cues[${i}] not sorted`);
  }

  // Both live player and offline synth accept and share the exact same schedule
  const mockCtx = createMockAudioContext('running');
  const player = audio.createAudioPlayer({ schedule: schedA, audioContext: mockCtx });
  assert.strictEqual(player.getSchedule(), schedA);
});

test('all melodic notes strictly use pentatonic pitch classes (五声调式)', () => {
  const sched = scoreEngine.buildSchedule('qianli-jiangshan', 180);
  assert.ok(sched.notes.length > 50, 'expected a rich multi-act score');

  const allowed = new Set(scoreEngine.PENTATONIC_PITCH_CLASSES);
  assert.equal(allowed.size, 5);

  const instrumentsSeen = new Set();
  for (const note of sched.notes) {
    instrumentsSeen.add(note.instrument);
    assert.ok(Number.isInteger(note.midi), `note.midi should be integer: ${note.midi}`);
    const pc = ((note.midi % 12) + 12) % 12;
    assert.ok(
      allowed.has(pc) && scoreEngine.isPentatonicMidi(note.midi),
      `Non-pentatonic MIDI ${note.midi} (pc=${pc}) on ${note.instrument} at t=${note.time}`
    );
  }

  // Verify core timbres are present
  for (const inst of ['guqin', 'guzheng', 'xiao', 'pad', 'bell']) {
    assert.ok(instrumentsSeen.has(inst), `Expected instrument "${inst}" in schedule`);
  }
  assert.ok(sched.ambience && sched.ambience.water && sched.ambience.wind, 'Expected water and wind ambience layers');
});

test('cues are present within each act and near authored reveal times', () => {
  const sched = scoreEngine.buildSchedule(42, 180);
  const acts = timeline.ACTS;

  for (const act of acts) {
    const inAct = sched.cues.filter((c) => c.time >= act.start && (act.index === 2 ? c.time <= act.end : c.time < act.end));
    assert.ok(inAct.length >= 2, `Expected at least 2 cues in Act ${act.number} (${act.name}), got ${inAct.length}`);
  }

  const reveals = scoreEngine.REVEAL_TIMES;
  const expectedReveals = [
    { key: 'peaksReveal', label: 'peaks_reveal', act: '入山' },
    { key: 'spireReveal', label: 'spire_reveal', act: '神游' },
    { key: 'duskArrival', label: 'dusk_arrival', act: '归隐' },
    { key: 'titleEpilogue', label: 'title_epilogue', act: '归隐' }
  ];

  for (const exp of expectedReveals) {
    const cue = sched.cues.find((c) => c.label === exp.label);
    assert.ok(cue, `Missing reveal cue "${exp.label}"`);
    assert.equal(cue.act, exp.act);
    assert.ok(Math.abs(cue.time - reveals[exp.key]) <= 0.5, `Cue "${exp.label}" time ${cue.time} not near ${reveals[exp.key]}`);
  }
});

test('offline WAV synthesis: 3s clip exact length, finite, peak <= 0.98, byte-identical repeat', () => {
  const sched = scoreEngine.buildSchedule(1337, 180);
  const sr = 48000;

  const wav1 = synth.renderWav(sched, sr, 94, 97);
  const wav2 = synth.renderWav(sched, sr, 94, 97);

  // Byte-identical repeated render
  assert.equal(Buffer.compare(wav1, wav2), 0, 'Repeated 3s WAV renders must be byte-identical');

  const parsed = synth.parseWav(wav1);
  assert.equal(parsed.audioFormat, 1);
  assert.equal(parsed.numChannels, 2);
  assert.equal(parsed.sampleRate, sr);
  assert.equal(parsed.bitsPerSample, 16);
  assert.equal(parsed.sampleFrames, 3 * sr);
  assert.equal(wav1.byteLength, 44 + 3 * sr * 2 * 2);

  let peak = 0;
  for (let i = 0; i < parsed.sampleFrames; i += 1) {
    const l = parsed.left[i];
    const r = parsed.right[i];
    assert.ok(Number.isFinite(l) && Number.isFinite(r), `Non-finite sample at ${i}`);
    const m = Math.max(Math.abs(l), Math.abs(r));
    if (m > peak) peak = m;
  }
  assert.ok(peak > 0.01, `Expected audible 3s clip, got peak=${peak}`);
  assert.ok(peak <= 0.98, `Expected peak <= 0.98, got peak=${peak}`);
});

test('offline WAV synthesis: full 180s @ 48kHz exact sample count, finite, peak <= 0.98, Act 3 RMS < Act 2 RMS', () => {
  const sched = scoreEngine.buildSchedule(2026, 180);
  const sr = 48000;

  const wav = synth.renderWav(sched, sr, 0, 180);
  const parsed = synth.parseWav(wav);

  assert.equal(parsed.sampleFrames, 180 * sr);
  assert.equal(wav.byteLength, 44 + 180 * sr * 2 * 2);

  let peak = 0;
  for (let i = 0; i < parsed.sampleFrames; i += 1) {
    const l = parsed.left[i];
    const r = parsed.right[i];
    if (!Number.isFinite(l) || !Number.isFinite(r)) {
      assert.fail(`Non-finite sample at index ${i}`);
    }
    const al = l < 0 ? -l : l;
    const ar = r < 0 ? -r : r;
    if (al > peak) peak = al;
    if (ar > peak) peak = ar;
  }

  assert.ok(peak > 0.05, `Expected audible 180s score, got peak=${peak}`);
  assert.ok(peak <= 0.98, `Expected peak <= 0.98 with headroom, got peak=${peak}`);

  const act2Start = timeline.ACT_1_END * sr;
  const act2End = timeline.ACT_2_END * sr;
  const act3End = timeline.DURATION * sr;

  const act2Rms = computeRms(parsed.left, parsed.right, act2Start, act2End);
  const act3Rms = computeRms(parsed.left, parsed.right, act2End, act3End);
  const tailRms = computeRms(parsed.left, parsed.right, 175 * sr, 180 * sr);

  assert.ok(act2Rms > 0.02, `Expected substantial Act 2 RMS, got ${act2Rms}`);
  assert.ok(act3Rms < act2Rms, `Expected Act 3 RMS (${act3Rms}) < Act 2 RMS (${act2Rms})`);
  assert.ok(tailRms < act3Rms, `Expected final 5s tail RMS (${tailRms}) to settle below Act 3 RMS (${act3Rms})`);
});

test('live Web Audio player: seek cancels previous voices, mute/volume do not change score position, lifecycle works', async () => {
  const sched = scoreEngine.buildSchedule(777, 180);
  const mockCtx = createMockAudioContext('suspended');

  const player = audio.createAudioPlayer({
    schedule: sched,
    audioContext: mockCtx,
    lookaheadSec: 12,
    scheduleIntervalMs: 5000
  });

  // Start from Act 2 (55s) where many notes are active
  player.start(55);
  assert.equal(player.isPlaying(), true);
  assert.equal(mockCtx.state, 'running');
  assert.equal(mockCtx.getLifecycleCounts().resumeCalls, 1);
  assert.equal(player.getScorePosition(), 55);

  const nodes = player.getMasterNodes();
  assert.ok(nodes.compressor, 'Compressor/limiter node must be created');
  assert.ok(nodes.masterGain, 'Master gain node must be created');

  const initialActive = player.getActiveVoiceCount();
  assert.ok(initialActive > 2, `Expected active voices after start(55), got ${initialActive}`);
  const firstBatchSources = mockCtx.createdSources.slice();

  // Advance AudioContext clock by 2.5s
  mockCtx.currentTime += 2.5;
  assert.equal(player.getScorePosition(), 57.5);

  // Mute and volume changes must NOT affect score position
  player.setMuted(true);
  assert.equal(player.isMuted(), true);
  assert.equal(nodes.masterGain.gain.value, 0);
  assert.equal(player.getScorePosition(), 57.5);

  player.setVolume(0.4);
  assert.equal(player.getVolume(), 0.4);
  assert.equal(nodes.masterGain.gain.value, 0, 'Muted master gain stays 0 when volume changes');
  assert.equal(player.getScorePosition(), 57.5);

  player.setMuted(false);
  assert.equal(nodes.masterGain.gain.value, 0.4);
  assert.equal(player.getScorePosition(), 57.5);

  // Seek to 95s: ALL previous voices must be stopped & disconnected (no accumulation)
  player.seek(95);
  assert.equal(player.getScorePosition(), 95);
  for (const src of firstBatchSources) {
    assert.equal(src.stopped, true, `Previous source ${src.kind} must be stopped on seek`);
    assert.equal(src.disconnected, true, `Previous source ${src.kind} must be disconnected on seek`);
  }

  // Repeated seeks must not accumulate active voices
  const afterFirstSeekCount = player.getActiveVoiceCount();
  for (const t of [10, 60, 120, 95]) {
    player.seek(t);
  }
  assert.equal(player.getScorePosition(), 95);
  assert.equal(player.getActiveVoiceCount(), afterFirstSeekCount, 'Repeated seeks must not accumulate voices');

  // Pause preserves position and cancels voices
  mockCtx.currentTime += 1.25;
  player.pause();
  assert.equal(player.isPlaying(), false);
  assert.equal(player.getActiveVoiceCount(), 0);
  assert.equal(player.getScorePosition(), 96.25);

  // Suspend and close lifecycle
  await player.suspend();
  assert.equal(mockCtx.state, 'suspended');
  await player.close();
  assert.equal(mockCtx.state, 'closed');
  assert.equal(player.getActiveVoiceCount(), 0);
  assert.equal(player.getScorePosition(), 0);
});

test('score.js, synth.js, audio.js load as classic scripts onto window.GeminiNeon without overwriting contracts', () => {
  const sandbox = {
    window: {},
    setInterval,
    clearInterval,
    Promise,
    Float32Array,
    Uint8Array,
    ArrayBuffer,
    DataView
  };
  sandbox.globalThis = sandbox.window;
  const context = vm.createContext(sandbox);

  const files = [
    path.join(CONTRACTS_DIR, 'rng.js'),
    path.join(CONTRACTS_DIR, 'timeline.js'),
    path.join(CONTRACTS_DIR, 'score.js'),
    path.join(CASE_DIR, 'score.js'),
    path.join(CASE_DIR, 'synth.js'),
    path.join(CASE_DIR, 'audio.js')
  ];

  for (const file of files) {
    const code = fs.readFileSync(file, 'utf8');
    new vm.Script(code, { filename: path.basename(file) }).runInContext(context);
  }

  const ns = sandbox.window.GeminiNeon;
  assert.ok(ns.score && typeof ns.score.validateScore === 'function', 'T1 contracts/score.js must remain intact');
  assert.ok(ns.scoreEngine && typeof ns.scoreEngine.buildSchedule === 'function');
  assert.ok(ns.synth && typeof ns.synth.renderWav === 'function');
  assert.ok(ns.audio && typeof ns.audio.createAudioPlayer === 'function');

  const sched = ns.scoreEngine.buildSchedule(42, 180);
  assert.equal(ns.score.validateScore(sched).ok, true);
  const wav = ns.synth.renderWav(sched, 8000, 0, 1);
  assert.equal(wav.byteLength, 44 + 8000 * 4);
});

/**
 * Standalone file:// cinema integration for 《千里江山》 (01-qianli-jiangshan).
 *
 * Combines T1 contracts, T2 terrain & scene, T3 camera spline, T4 Web Audio
 * score/player, and the auto-hiding cinema HUD into a single deterministic
 * 16:9 1920x1080 real-time experience exposing `window.__showcase`.
 */
(function (root) {
  'use strict';

  function nowMs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function buildMergedLandmarks(terrain) {
    var lm = terrain.landmarks;
    var h = terrain.heightAt;
    return {
      riverStart: lm.riverStart,
      bridge: lm.bridge,
      pavilion: lm.pavilion,
      peaks: { x: 42, y: Math.max(62, h(42, 72)), z: 72 },
      cloudSea: { x: 48, y: terrain.CLOUD_SEA_Y + 20, z: 18 },
      cliffs: lm.sheerCliff,
      ridges: { x: 76, y: Math.max(72, h(76, -24)), z: -24 },
      spire: lm.spire,
      duskValley: { x: -24, y: Math.max(24, h(-24, -142)), z: -142 },
      cottage: lm.cottage,
      mirrorLake: lm.mirrorLake
    };
  }

  function summarizeScoreAt(schedule, time, actInfo) {
    var notes = schedule.notes;
    var cues = schedule.cues;
    var activeNoteCount = 0;
    var i;

    for (i = 0; i < notes.length; i += 1) {
      var n = notes[i];
      if (n.time > time) break;
      if (n.time + n.duration > time) {
        activeNoteCount += 1;
      }
    }

    var currentCue = null;
    var nextCue = null;
    for (i = 0; i < cues.length; i += 1) {
      var c = cues[i];
      if (c.time <= time) {
        currentCue = { time: c.time, type: c.type, label: c.label, act: c.act || actInfo.name };
      } else {
        nextCue = { time: c.time, type: c.type, label: c.label, act: c.act || actInfo.name };
        break;
      }
    }

    return {
      position: time,
      duration: schedule.duration,
      act: actInfo.name,
      actIndex: actInfo.index,
      totalNotes: notes.length,
      activeNoteCount: activeNoteCount,
      currentCue: currentCue,
      nextCue: nextCue
    };
  }

  function serializePose(pose) {
    if (!pose) return null;
    return {
      position: { x: pose.position.x, y: pose.position.y, z: pose.position.z },
      target: { x: pose.target.x, y: pose.target.y, z: pose.target.z },
      direction: { x: pose.direction.x, y: pose.direction.y, z: pose.direction.z },
      roll: pose.roll,
      fov: pose.fov,
      speed: pose.speed,
      clearance: pose.clearance
    };
  }

  function initCinema() {
    var ns = root.GeminiNeon || {};
    var THREE = root.THREE;
    var timeline = ns.timeline;
    var rngMod = ns.rng;
    var terrainMod = ns.terrain;
    var sceneMod = ns.scene;
    var cameraMod = ns.camera;
    var scoreEngine = ns.scoreEngine;
    var audioMod = ns.audio;
    var hudMod = ns.hud;

    var DURATION = timeline ? timeline.DURATION : 180;
    var DEFAULT_SEED = rngMod ? rngMod.DEFAULT_SEED : 0x514c4a53;

    var stageEl = document.getElementById('stage');
    var canvasEl = document.getElementById('cinema-canvas');

    var currentTime = 0;
    var playing = false;
    var ended = false;
    var ready = false;
    var webglAvailable = false;
    var errorMessage = null;
    var rafId = null;

    var playAnchorTimeline = 0;
    var playAnchorWallMs = 0;

    var renderer = null;
    var threeCamera = null;
    var terrain = null;
    var sceneCtrl = null;
    var cameraTimeline = null;
    var schedule = null;
    var audioPlayer = null;
    var lastPose = null;

    function clampTime(t) {
      if (timeline && typeof timeline.clampTime === 'function') {
        return timeline.clampTime(t);
      }
      if (typeof t !== 'number' || !Number.isFinite(t)) {
        throw new TypeError('Timeline time t must be a finite number (seconds)');
      }
      return t < 0 ? 0 : t > DURATION ? DURATION : t;
    }

    function actAt(t) {
      if (timeline && typeof timeline.actAt === 'function') {
        return timeline.actAt(t);
      }
      var time = clampTime(t);
      if (time < 55) return { index: 0, number: 1, name: '入山' };
      if (time < 135) return { index: 1, number: 2, name: '神游' };
      return { index: 2, number: 3, name: '归隐' };
    }

    var hud = hudMod ? hudMod.createHud({
      document: document,
      stageEl: stageEl,
      onStart: function () {
        play();
      },
      onTogglePlay: function () {
        if (playing) {
          pause();
        } else if (ended || currentTime >= DURATION) {
          replay();
        } else {
          play();
        }
      },
      onSeek: function (t) {
        seek(t);
      },
      onJumpAct: function (t) {
        seek(t);
      },
      onToggleMute: function () {
        if (audioPlayer) {
          audioPlayer.toggleMute();
        }
        if (hud) hud.update(getState());
      },
      onVolumeChange: function (v) {
        if (audioPlayer) {
          audioPlayer.setVolume(v);
          if (v > 0 && audioPlayer.isMuted()) {
            audioPlayer.setMuted(false);
          }
        }
        if (hud) hud.update(getState());
      },
      onReplay: function () {
        replay();
      }
    }) : null;

    function getState() {
      var actInfo = actAt(currentTime);
      var pose = lastPose || (cameraTimeline ? cameraTimeline.cameraPoseAt(currentTime) : null);
      var epOpacity = hudMod ? hudMod.epilogueOpacityAt(currentTime) : 0;
      var scoreSummary = schedule ? summarizeScoreAt(schedule, currentTime, actInfo) : {
        position: currentTime,
        duration: DURATION,
        act: actInfo.name,
        actIndex: actInfo.index,
        totalNotes: 0,
        activeNoteCount: 0,
        currentCue: null,
        nextCue: null
      };

      var audioState = {
        position: audioPlayer ? audioPlayer.getScorePosition() : currentTime,
        playing: audioPlayer ? audioPlayer.isPlaying() : false,
        muted: audioPlayer ? audioPlayer.isMuted() : false,
        volume: audioPlayer ? audioPlayer.getVolume() : 0.85,
        activeVoices: audioPlayer ? audioPlayer.getActiveVoiceCount() : 0
      };

      return {
        time: currentTime,
        duration: DURATION,
        paused: !playing,
        playing: playing,
        ended: ended,
        act: actInfo.name,
        actIndex: actInfo.index,
        progress: currentTime / DURATION,
        ready: ready,
        webglAvailable: webglAvailable,
        error: errorMessage,
        epilogueOpacity: epOpacity,
        terrainClearance: pose ? pose.clearance : null,
        camera: serializePose(pose),
        score: scoreSummary,
        audio: audioState
      };
    }

    function applyCameraPose(pose) {
      if (!threeCamera || !pose) return;
      threeCamera.position.copy(pose.position);
      threeCamera.fov = pose.fov;
      threeCamera.aspect = 16 / 9;
      threeCamera.updateProjectionMatrix();
      threeCamera.up.set(0, 1, 0);
      threeCamera.lookAt(pose.target);
      if (pose.roll !== 0) {
        threeCamera.rotateZ(pose.roll);
      }
      threeCamera.updateMatrixWorld(true);
    }

    function applyTimeAndRender(t) {
      var time = clampTime(t);
      currentTime = time;
      ended = time >= DURATION && !playing;

      if (sceneCtrl) {
        sceneCtrl.setTime(time);
      }
      if (cameraTimeline) {
        lastPose = cameraTimeline.cameraPoseAt(time);
        applyCameraPose(lastPose);
      }
      if (renderer && sceneCtrl && threeCamera) {
        renderer.render(sceneCtrl.scene, threeCamera);
      }
      var st = getState();
      if (hud) {
        hud.update(st);
      }
      return st;
    }

    function stopLoop() {
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function computeAbsoluteTime() {
      if (audioPlayer && audioPlayer.isPlaying()) {
        var ctx = audioPlayer.getContext();
        if (ctx && ctx.state === 'running') {
          return clampTime(audioPlayer.getScorePosition());
        }
      }
      var elapsedSec = (nowMs() - playAnchorWallMs) / 1000;
      return clampTime(playAnchorTimeline + elapsedSec);
    }

    function tick() {
      rafId = null;
      if (!playing) return;

      var nextTime = computeAbsoluteTime();
      if (nextTime >= DURATION) {
        playing = false;
        ended = true;
        if (audioPlayer) {
          audioPlayer.pause();
          audioPlayer.seek(DURATION);
        }
        applyTimeAndRender(DURATION);
        return;
      }

      applyTimeAndRender(nextTime);
      if (playing && typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(tick);
      }
    }

    function startAudioSafely(t) {
      if (!audioPlayer) return;
      try {
        audioPlayer.start(t);
      } catch (_err) {
        // AudioContext may be unavailable or blocked until user gesture; visuals still play cleanly.
      }
    }

    function play() {
      if (!webglAvailable) return getState();
      if (currentTime >= DURATION) {
        currentTime = 0;
        ended = false;
      }
      playing = true;
      ended = false;
      playAnchorTimeline = currentTime;
      playAnchorWallMs = nowMs();

      startAudioSafely(currentTime);
      applyTimeAndRender(currentTime);

      stopLoop();
      if (typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(tick);
      }
      return getState();
    }

    function pause() {
      if (playing) {
        currentTime = computeAbsoluteTime();
      }
      playing = false;
      stopLoop();
      if (audioPlayer) {
        audioPlayer.pause();
        audioPlayer.seek(currentTime);
      }
      return applyTimeAndRender(currentTime);
    }

    function seek(t) {
      var target = clampTime(t);
      currentTime = target;
      playAnchorTimeline = target;
      playAnchorWallMs = nowMs();

      if (target >= DURATION) {
        playing = false;
        ended = true;
        stopLoop();
        if (audioPlayer) {
          audioPlayer.pause();
          audioPlayer.seek(DURATION);
        }
      } else {
        ended = false;
        if (audioPlayer) {
          audioPlayer.seek(target);
        }
      }

      return applyTimeAndRender(target);
    }

    function replay() {
      if (!webglAvailable) return getState();
      currentTime = 0;
      ended = false;
      return play();
    }

    function renderFrame(t, options) {
      var opts = options || {};
      if (hud && typeof opts.hideHud === 'boolean') {
        hud.setForceHidden(opts.hideHud);
      }
      if (typeof t === 'number') {
        var target = clampTime(t);
        if (playing) {
          playing = false;
          stopLoop();
          if (audioPlayer) {
            audioPlayer.pause();
          }
        }
        if (audioPlayer) {
          audioPlayer.seek(target);
        }
        return applyTimeAndRender(target);
      }
      return applyTimeAndRender(currentTime);
    }

    function resize(explicitWidth, explicitHeight) {
      if (!renderer) return;
      var w = typeof explicitWidth === 'number' && explicitWidth > 0
        ? explicitWidth
        : (stageEl && stageEl.clientWidth > 0 ? stageEl.clientWidth : 1920);
      var h = typeof explicitHeight === 'number' && explicitHeight > 0
        ? explicitHeight
        : (stageEl && stageEl.clientHeight > 0 ? stageEl.clientHeight : 1080);

      var dpr = typeof explicitWidth === 'number'
        ? 1
        : Math.min(root.devicePixelRatio || 1, 2);

      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      if (threeCamera) {
        threeCamera.aspect = 16 / 9;
        threeCamera.updateProjectionMatrix();
      }
      if (sceneCtrl && threeCamera) {
        renderer.render(sceneCtrl.scene, threeCamera);
      }
    }

    // ---- Initialize subsystems ----
    try {
      if (!THREE || !terrainMod || !sceneMod || !cameraMod || !scoreEngine || !audioMod) {
        throw new Error('Required showcase scripts failed to load.');
      }

      // Build deterministic score & audio player first (works even without WebGL)
      schedule = scoreEngine.buildSchedule(DEFAULT_SEED, DURATION);
      audioPlayer = audioMod.createAudioPlayer({
        schedule: schedule,
        volume: 0.85,
        muted: false
      });

      // Build terrain and camera spline
      terrain = terrainMod.createTerrain(DEFAULT_SEED);
      var heightAt = function (x, z) {
        return Math.max(terrain.heightAt(x, z), terrain.WATER_LEVEL);
      };
      var mergedLandmarks = buildMergedLandmarks(terrain);
      cameraTimeline = cameraMod.createCameraTimeline({
        heightAt: heightAt,
        landmarks: mergedLandmarks
      });

      // Initialize WebGLRenderer with explicit fallback error handling
      try {
        renderer = new THREE.WebGLRenderer({
          canvas: canvasEl,
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: true
        });
        if (!renderer || !renderer.getContext()) {
          throw new Error('WebGL context could not be created.');
        }
        if (THREE.SRGBColorSpace && 'outputColorSpace' in renderer) {
          renderer.outputColorSpace = THREE.SRGBColorSpace;
        }
        if (THREE.ACESFilmicToneMapping !== undefined && 'toneMapping' in renderer) {
          renderer.toneMapping = THREE.ACESFilmicToneMapping;
          renderer.toneMappingExposure = 1.04;
        }
        webglAvailable = true;
      } catch (glErr) {
        webglAvailable = false;
        renderer = null;
        errorMessage = '无法初始化 WebGL 渲染环境（WebGL is unavailable in this browser）。请启用硬件加速或使用支持 WebGL 的现代浏览器。';
        if (hud) {
          hud.showError(errorMessage + (glErr && glErr.message ? ' [' + glErr.message + ']' : ''));
        }
      }

      if (webglAvailable) {
        threeCamera = new THREE.PerspectiveCamera(46, 16 / 9, 0.5, 1600);
        sceneCtrl = sceneMod.createScene({
          THREE: THREE,
          terrain: terrain,
          timeline: timeline
        });

        resize();
        ready = true;
        applyTimeAndRender(0);
      }
    } catch (initErr) {
      ready = false;
      errorMessage = initErr && initErr.message ? initErr.message : String(initErr);
      if (hud) {
        hud.showError('场景初始化失败：' + errorMessage);
      }
    }

    root.addEventListener('resize', function () {
      resize();
    });

    // Expose contract-compliant window.__showcase handle
    var showcaseHandle = Object.freeze({
      seek: seek,
      getState: getState,
      pause: pause,
      play: play,
      replay: replay,
      renderFrame: renderFrame,
      resize: resize,
      setMuted: function (m) {
        if (audioPlayer) audioPlayer.setMuted(m);
        if (hud) hud.update(getState());
        return getState();
      },
      setVolume: function (v) {
        if (audioPlayer) audioPlayer.setVolume(v);
        if (hud) hud.update(getState());
        return getState();
      }
    });

    root.__showcase = showcaseHandle;
    root.GeminiNeon = root.GeminiNeon || {};
    root.GeminiNeon.main = showcaseHandle;
    return showcaseHandle;
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initCinema);
    } else {
      initCinema();
    }
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);

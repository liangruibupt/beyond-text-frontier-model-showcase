/**
 * Auto-hiding cinema HUD, start overlay, epilogue controller, and error UI
 * for 《千里江山》 (01-qianli-jiangshan).
 *
 * Dual-environment UMD module:
 *   - Browser classic `<script>`: attaches to `window.GeminiNeon.hud`
 *   - Node.js: `require('./hud.js')` for unit testing pure helpers
 */
(function (root, factory) {
  var timeline = null;
  if (typeof module === 'object' && module.exports) {
    try { timeline = require('./contracts/timeline.js'); } catch (_e) { timeline = null; }
  } else if (root && root.GeminiNeon && root.GeminiNeon.timeline) {
    timeline = root.GeminiNeon.timeline;
  }

  var api = factory(timeline);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.GeminiNeon = root.GeminiNeon || {};
    root.GeminiNeon.hud = api;
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this, function (timeline) {
  'use strict';

  var DURATION = timeline ? timeline.DURATION : 180;
  var EPILOGUE_FADE_START = 166;
  var EPILOGUE_FADE_END = 172;
  var ACT_LABELS = Object.freeze({
    0: '第一幕 · 入山',
    1: '第二幕 · 神游',
    2: '第三幕 · 归隐'
  });

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function smoothstep(edge0, edge1, x) {
    if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
    var u = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return u * u * (3 - 2 * u);
  }

  function formatTime(seconds) {
    var safe = typeof seconds === 'number' && Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
    var totalSec = Math.floor(safe + 1e-6);
    var mins = Math.floor(totalSec / 60);
    var secs = totalSec % 60;
    return mins + ':' + (secs < 10 ? '0' : '') + secs;
  }

  function epilogueOpacityAt(t) {
    var time = typeof t === 'number' && Number.isFinite(t) ? clamp(t, 0, DURATION) : 0;
    if (time < EPILOGUE_FADE_START) return 0;
    return smoothstep(EPILOGUE_FADE_START, EPILOGUE_FADE_END, time);
  }

  function createHud(options) {
    var opts = options || {};
    var doc = opts.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) {
      throw new Error('createHud requires a DOM document');
    }

    var stageEl = opts.stageEl || doc.getElementById('stage');
    var hudEl = doc.getElementById('cinema-hud');
    var startOverlayEl = doc.getElementById('start-overlay');
    var btnStartEl = doc.getElementById('btn-start');
    var epilogueEl = doc.getElementById('epilogue-overlay');
    var btnReplayEl = doc.getElementById('btn-replay');
    var errorOverlayEl = doc.getElementById('error-overlay');
    var errorMessageEl = doc.getElementById('error-message');

    var btnPlayPauseEl = doc.getElementById('btn-play-pause');
    var playIconEl = doc.getElementById('icon-play');
    var pauseIconEl = doc.getElementById('icon-pause');
    var timeCurrentEl = doc.getElementById('time-current');
    var timeDurationEl = doc.getElementById('time-duration');
    var actBadgeEl = doc.getElementById('act-badge');
    var scrubberEl = doc.getElementById('timeline-scrubber');
    var btnMuteEl = doc.getElementById('btn-mute');
    var volumeSliderEl = doc.getElementById('volume-slider');
    var actButtons = hudEl ? Array.prototype.slice.call(hudEl.querySelectorAll('[data-act-time]')) : [];

    var onStart = typeof opts.onStart === 'function' ? opts.onStart : function () {};
    var onTogglePlay = typeof opts.onTogglePlay === 'function' ? opts.onTogglePlay : function () {};
    var onSeek = typeof opts.onSeek === 'function' ? opts.onSeek : function () {};
    var onJumpAct = typeof opts.onJumpAct === 'function' ? opts.onJumpAct : function () {};
    var onToggleMute = typeof opts.onToggleMute === 'function' ? opts.onToggleMute : function () {};
    var onVolumeChange = typeof opts.onVolumeChange === 'function' ? opts.onVolumeChange : function () {};
    var onReplay = typeof opts.onReplay === 'function' ? opts.onReplay : function () {};

    var autoHideDelayMs = typeof opts.autoHideDelayMs === 'number' && opts.autoHideDelayMs > 0
      ? opts.autoHideDelayMs
      : 3000;

    var isScrubbing = false;
    var startDismissed = false;
    var forceHidden = false;
    var lastPlaying = false;
    var lastEnded = false;
    var hideTimer = null;

    if (timeDurationEl) {
      timeDurationEl.textContent = formatTime(DURATION);
    }

    function clearHideTimer() {
      if (hideTimer !== null) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
    }

    function setHudHiddenClass(hidden) {
      if (!hudEl) return;
      if (hidden) {
        hudEl.classList.add('is-hidden');
        hudEl.setAttribute('data-hud-visible', 'false');
      } else {
        hudEl.classList.remove('is-hidden');
        hudEl.setAttribute('data-hud-visible', 'true');
      }
    }

    function scheduleAutoHide() {
      clearHideTimer();
      if (forceHidden) {
        setHudHiddenClass(true);
        return;
      }
      if (!lastPlaying || lastEnded || !startDismissed || isScrubbing) {
        setHudHiddenClass(false);
        return;
      }
      hideTimer = setTimeout(function () {
        hideTimer = null;
        if (lastPlaying && !lastEnded && startDismissed && !isScrubbing && !forceHidden) {
          setHudHiddenClass(true);
        }
      }, autoHideDelayMs);
    }

    function revealHud() {
      if (forceHidden) return;
      setHudHiddenClass(false);
      scheduleAutoHide();
    }

    function dismissStartOverlay() {
      startDismissed = true;
      if (startOverlayEl) {
        startOverlayEl.classList.add('is-hidden');
        startOverlayEl.setAttribute('aria-hidden', 'true');
      }
      revealHud();
    }

    function setForceHidden(hidden) {
      forceHidden = Boolean(hidden);
      clearHideTimer();
      if (forceHidden) {
        setHudHiddenClass(true);
        if (hudEl) hudEl.classList.add('is-force-hidden');
        if (startOverlayEl) {
          startOverlayEl.classList.add('is-hidden', 'is-force-hidden');
          startOverlayEl.setAttribute('aria-hidden', 'true');
        }
      } else {
        if (hudEl) hudEl.classList.remove('is-force-hidden');
        if (startOverlayEl) startOverlayEl.classList.remove('is-force-hidden');
        if (!startDismissed && startOverlayEl) {
          startOverlayEl.classList.remove('is-hidden');
          startOverlayEl.setAttribute('aria-hidden', 'false');
        }
        revealHud();
      }
    }

    function showError(message) {
      clearHideTimer();
      if (startOverlayEl) {
        startOverlayEl.classList.add('is-hidden');
        startOverlayEl.setAttribute('aria-hidden', 'true');
      }
      if (hudEl) {
        hudEl.classList.add('is-hidden');
      }
      if (errorMessageEl && typeof message === 'string') {
        errorMessageEl.textContent = message;
      }
      if (errorOverlayEl) {
        errorOverlayEl.classList.add('is-visible');
        errorOverlayEl.setAttribute('aria-hidden', 'false');
      }
    }

    function update(state) {
      if (!state) return;
      var time = clamp(typeof state.time === 'number' ? state.time : 0, 0, DURATION);
      var playing = Boolean(state.playing);
      var ended = Boolean(state.ended);
      var actIndex = typeof state.actIndex === 'number' ? state.actIndex : 0;

      if ((playing || ended) && !startDismissed) {
        dismissStartOverlay();
      }

      if (btnPlayPauseEl) {
        btnPlayPauseEl.setAttribute('aria-pressed', playing ? 'true' : 'false');
        btnPlayPauseEl.setAttribute('aria-label', playing ? '暂停 (Pause)' : '播放 (Play)');
        btnPlayPauseEl.setAttribute('data-state', ended ? 'ended' : playing ? 'playing' : 'paused');
      }
      if (playIconEl && pauseIconEl) {
        playIconEl.style.display = playing ? 'none' : 'block';
        pauseIconEl.style.display = playing ? 'block' : 'none';
      }

      if (timeCurrentEl) {
        timeCurrentEl.textContent = formatTime(time);
      }

      if (actBadgeEl) {
        actBadgeEl.textContent = ACT_LABELS[actIndex] || state.act || '';
      }

      if (scrubberEl && !isScrubbing) {
        scrubberEl.value = time.toFixed(2);
      }
      if (scrubberEl) {
        var pct = ((time / DURATION) * 100).toFixed(3) + '%';
        scrubberEl.style.setProperty('--progress', pct);
      }

      for (var i = 0; i < actButtons.length; i += 1) {
        var btn = actButtons[i];
        var btnIdx = Number(btn.getAttribute('data-act-index'));
        var active = btnIdx === actIndex;
        if (active) {
          btn.classList.add('is-active');
          btn.setAttribute('aria-current', 'true');
        } else {
          btn.classList.remove('is-active');
          btn.removeAttribute('aria-current');
        }
      }

      if (state.audio) {
        var muted = Boolean(state.audio.muted);
        var vol = typeof state.audio.volume === 'number' ? clamp(state.audio.volume, 0, 1) : 0.85;
        if (btnMuteEl) {
          btnMuteEl.setAttribute('aria-pressed', muted ? 'true' : 'false');
          btnMuteEl.setAttribute('data-muted', muted ? 'true' : 'false');
          btnMuteEl.setAttribute('aria-label', muted ? '取消静音 (Unmute)' : '静音 (Mute)');
          btnMuteEl.textContent = muted ? '静音中' : '音效';
        }
        if (volumeSliderEl && doc.activeElement !== volumeSliderEl) {
          volumeSliderEl.value = vol.toFixed(2);
        }
      }

      // Epilogue opacity is a pure deterministic function of absolute timeline time
      var epOpacity = epilogueOpacityAt(time);
      if (epilogueEl) {
        epilogueEl.style.opacity = epOpacity.toFixed(4);
        if (epOpacity > 0.001) {
          epilogueEl.classList.add('is-visible');
          epilogueEl.setAttribute('aria-hidden', 'false');
        } else {
          epilogueEl.classList.remove('is-visible');
          epilogueEl.setAttribute('aria-hidden', 'true');
        }
        if (ended) {
          epilogueEl.classList.add('is-ended');
        } else {
          epilogueEl.classList.remove('is-ended');
        }
      }

      if (btnReplayEl) {
        var showReplay = ended && !forceHidden;
        btnReplayEl.style.display = showReplay ? 'inline-flex' : 'none';
        btnReplayEl.setAttribute('aria-hidden', showReplay ? 'false' : 'true');
      }

      var playStateChanged = playing !== lastPlaying || ended !== lastEnded;
      lastPlaying = playing;
      lastEnded = ended;
      if (playStateChanged) {
        if (playing && !ended) {
          scheduleAutoHide();
        } else if (!forceHidden) {
          clearHideTimer();
          setHudHiddenClass(false);
        }
      }
    }

    // ---- Event bindings ----
    if (btnStartEl) {
      btnStartEl.addEventListener('click', function () {
        dismissStartOverlay();
        onStart();
      });
    }

    if (btnPlayPauseEl) {
      btnPlayPauseEl.addEventListener('click', function () {
        if (!startDismissed) dismissStartOverlay();
        onTogglePlay();
        revealHud();
      });
    }

    if (scrubberEl) {
      scrubberEl.addEventListener('pointerdown', function () {
        isScrubbing = true;
        clearHideTimer();
      });
      scrubberEl.addEventListener('input', function () {
        var val = parseFloat(scrubberEl.value);
        if (Number.isFinite(val)) {
          onSeek(val);
        }
      });
      scrubberEl.addEventListener('change', function () {
        isScrubbing = false;
        var val = parseFloat(scrubberEl.value);
        if (Number.isFinite(val)) {
          onSeek(val);
        }
        scheduleAutoHide();
      });
      scrubberEl.addEventListener('pointerup', function () {
        isScrubbing = false;
        scheduleAutoHide();
      });
    }

    for (var j = 0; j < actButtons.length; j += 1) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var targetTime = parseFloat(btn.getAttribute('data-act-time'));
          if (Number.isFinite(targetTime)) {
            if (!startDismissed) dismissStartOverlay();
            onJumpAct(targetTime);
            revealHud();
          }
        });
      })(actButtons[j]);
    }

    if (btnMuteEl) {
      btnMuteEl.addEventListener('click', function () {
        onToggleMute();
        revealHud();
      });
    }

    if (volumeSliderEl) {
      volumeSliderEl.addEventListener('input', function () {
        var vol = parseFloat(volumeSliderEl.value);
        if (Number.isFinite(vol)) {
          onVolumeChange(vol);
        }
        revealHud();
      });
    }

    if (btnReplayEl) {
      btnReplayEl.addEventListener('click', function () {
        dismissStartOverlay();
        onReplay();
        revealHud();
      });
    }

    if (stageEl) {
      stageEl.addEventListener('pointermove', revealHud, { passive: true });
      stageEl.addEventListener('pointerdown', revealHud, { passive: true });
    }

    if (hudEl) {
      hudEl.addEventListener('mouseenter', function () {
        if (!forceHidden) {
          clearHideTimer();
          setHudHiddenClass(false);
        }
      });
      hudEl.addEventListener('mouseleave', scheduleAutoHide);
    }

    // Keyboard shortcuts for cinema playback
    doc.addEventListener('keydown', function (ev) {
      if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA')) {
        return;
      }
      if (ev.code === 'Space') {
        ev.preventDefault();
        if (!startDismissed) {
          dismissStartOverlay();
          onStart();
        } else {
          onTogglePlay();
        }
        revealHud();
      } else if (ev.key === 'm' || ev.key === 'M') {
        onToggleMute();
        revealHud();
      } else if (ev.key === '1') {
        if (!startDismissed) dismissStartOverlay();
        onJumpAct(0);
        revealHud();
      } else if (ev.key === '2') {
        if (!startDismissed) dismissStartOverlay();
        onJumpAct(55);
        revealHud();
      } else if (ev.key === '3') {
        if (!startDismissed) dismissStartOverlay();
        onJumpAct(135);
        revealHud();
      }
    });

    function dispose() {
      clearHideTimer();
    }

    return Object.freeze({
      update: update,
      revealHud: revealHud,
      dismissStartOverlay: dismissStartOverlay,
      setForceHidden: setForceHidden,
      showError: showError,
      dispose: dispose
    });
  }

  return Object.freeze({
    EPILOGUE_FADE_START: EPILOGUE_FADE_START,
    EPILOGUE_FADE_END: EPILOGUE_FADE_END,
    formatTime: formatTime,
    epilogueOpacityAt: epilogueOpacityAt,
    createHud: createHud
  });
});

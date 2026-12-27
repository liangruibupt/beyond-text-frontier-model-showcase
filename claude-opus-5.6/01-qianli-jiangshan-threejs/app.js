(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./timeline.js'), require('./camera.js'), require('./terrain.js'),
      require('./shaders.js'), require('./audio.js'), require('./scene.js'));
  } else {
    const { timeline, camera, terrain, shaders, audio, scene } = root.QJ;
    root.QJ.app = factory(timeline, camera, terrain, shaders, audio, scene);
  }
})(globalThis, function ({ DURATION, clampTime, actAt, actStart }, { cameraAt }, { heightAt }, shaders, audioModule, scene) {
  const MAX_DRIFT = 0.15; // seconds the score may stray from the clock before it is moved

  function openPlayer() {
    const context = new AudioContext();
    return { context, player: audioModule.createPlayer(context) };
  }

  // The film without its page. The clock is the master; picture and score both follow it.
  // view is what scene.createView returns, now() is in seconds and openAudio() waits for a user gesture.
  function createFilm({ view, now, openAudio = openPlayer }) {
    let anchor = 0;
    let startedAt = null; // null while paused
    let stepping = false;
    let audio = null;
    let volume = 0.8;
    let muted = false;
    let drawn = null; // the time on the canvas, or null to force a draw
    let shown = []; // when the latest frames of live playback were drawn

    function readClock() {
      if (startedAt !== null) {
        const time = clampTime(anchor + now() - startedAt);
        if (time < DURATION) return { time, playing: true };
        anchor = DURATION;
        startedAt = null;
      }
      return { time: anchor, playing: false };
    }

    // Everything but lastFrameMs and the sound depends only on the time and the settings.
    function getState() {
      const { time, playing } = readClock();
      const { position, target, fov } = cameraAt(time, heightAt);
      const { id, index } = actAt(time);
      const { quality, terrain, lastFrameMs } = view.describe();
      return {
        time, duration: DURATION, act: id, actIndex: index, playing, stepping, quality,
        camera: { position: { ...position }, target: { ...target }, fov },
        clearance: position.y - heightAt(position.x, position.z),
        terrainVertices: terrain.vertices, lastFrameMs, volume, muted, audio: audio?.context.state ?? 'locked'
      };
    }

    // Also called every frame, to recover when the browser interrupts or delays the sound.
    function syncScore(moved = false) {
      if (!audio) return;
      const { time, playing } = readClock();
      const { player, context } = audio;
      if (!playing) return player.pause();
      if (context.state !== 'running') return;
      const score = player.getState();
      if (moved || !score.playing || Math.abs(score.time - time) > MAX_DRIFT) player.seek(time);
      if (!score.playing) player.play();
    }

    function draw() {
      drawn = readClock().time;
      view.renderAt(drawn);
      return getState();
    }

    function seek(t) {
      anchor = clampTime(t);
      if (startedAt !== null) startedAt = now();
      stepping = false;
      syncScore(true);
      return getState();
    }

    // From the end, plays again from the start.
    function play() {
      if (readClock().time >= DURATION) anchor = 0;
      if (startedAt === null) {
        startedAt = now();
        shown = [];
      }
      stepping = false;
      syncScore();
      return getState();
    }

    function pause() {
      anchor = readClock().time;
      startedAt = null;
      syncScore();
      return getState();
    }

    // Step mode: pauses, then moves by whole frames on the grid of fps and draws. Negative steps go
    // back and 0 snaps to the grid. play() and seek() leave the mode.
    function step(frames = 1, fps = 30) {
      pause();
      seek((Math.round(anchor * fps) + frames) / fps);
      stepping = true;
      return draw();
    }

    function setQuality(quality) {
      view.setQuality(quality);
      shown = [];
      return draw();
    }

    function applySound() {
      audio?.player.setVolume(volume);
      audio?.player.mute(muted);
      return getState();
    }

    function setVolume(value) {
      volume = Math.min(1, Math.max(0, Number(value) || 0));
      return applySound();
    }

    function setMuted(value) {
      muted = Boolean(value);
      return applySound();
    }

    async function unlockAudio() {
      audio ??= openAudio();
      applySound();
      if (audio.context.state !== 'running') await audio.context.resume();
      syncScore();
    }

    // One display frame of the live page.
    function tick() {
      syncScore();
      const { time, playing } = readClock();
      if (time === drawn) return;
      draw();
      if (playing) shown = [...shown.slice(-120), now()];
    }

    // Throughput covers up to 120 frames of the latest live playback; fps is null until there are two.
    function report() {
      const frames = Math.max(0, shown.length - 1);
      const seconds = frames ? shown.at(-1) - shown[0] : 0;
      return {
        ...view.describe(),
        toneMapping: 'ACES Filmic',
        features: [...shaders.FEATURES],
        approximations: [...shaders.APPROXIMATIONS],
        throughput: { frames, seconds, fps: frames ? frames / seconds : null }
      };
    }

    // For scripts: seek also draws, so the frame is on the canvas when it returns.
    const hooks = Object.freeze({
      seek: t => { seek(t); return draw(); }, getState, play, pause, step, setQuality, setVolume, setMuted, report
    });
    return Object.freeze({ ...hooks, seek, unlockAudio, tick, redraw() { drawn = null; }, hooks });
  }

  const clockText = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

  // Wires the film to index.html. window.__qj appears once the first frame is drawn.
  function mount({ createView = scene.createView } = {}) {
    const [canvas, status, hud, scrubber, playButton, clock, muteButton, volumeSlider, qualityButton, info, stats] =
      ['view', 'status', 'hud', 'scrubber', 'play', 'clock', 'mute', 'volume', 'quality', 'info', 'stats']
        .map(id => document.getElementById(id));
    const actButtons = [...document.getElementById('acts').children];
    // Lets the page paint its message before work that blocks it.
    const afterPaint = action => requestAnimationFrame(() => setTimeout(action));

    let film;
    // Every control counts as the gesture that browsers require before sound.
    const onGesture = action => event => {
      film.unlockAudio().catch(error => console.warn('Playing without sound:', error));
      action(event);
    };
    const togglePlay = onGesture(() => (film.getState().playing ? film.pause() : film.play()));
    const toggleMute = onGesture(() => film.setMuted(!film.getState().muted));
    const jumpTo = index => onGesture(() => film.seek(actStart(index)));
    const skip = seconds => onGesture(() => film.seek(film.getState().time + seconds));
    const toggleQuality = onGesture(() => {
      if (status.textContent) return; // already rebuilding
      status.textContent = '正在重建画面…';
      afterPaint(() => {
        film.setQuality(film.getState().quality === 'high' ? 'low' : 'high');
        status.textContent = '';
      });
    });

    function updateControls() {
      const { time, actIndex, playing, quality, muted, volume } = film.getState();
      document.body.classList.toggle('playing', playing);
      playButton.textContent = playing ? '暂停' : time === DURATION ? '重播' : '播放';
      clock.textContent = `${clockText(time)} / ${clockText(DURATION)}`;
      if (!scrubber.matches(':active')) scrubber.value = time; // else the clock would pull it from the hand
      scrubber.setAttribute('aria-valuetext', `${clockText(time)} ${actAt(time).name}`);
      actButtons.forEach((button, index) => button.setAttribute('aria-current', String(index === actIndex)));
      muteButton.setAttribute('aria-pressed', String(muted));
      volumeSlider.value = volume;
      qualityButton.setAttribute('aria-pressed', String(quality === 'high'));
      if (info.parentElement.open) {
        const { terrain: { resolution, vertices }, width, height, antialiasing, throughput: { fps } } = film.report();
        stats.textContent = [`地形 ${resolution.x} × ${resolution.z} 格，${vertices.toLocaleString('en')} 顶点`, `${width} × ${height}`,
          antialiasing, fps ? `${fps.toFixed(1)} 帧/秒` : '播放后显示帧率'].join(' · ');
      }
    }

    function bindControls() {
      actButtons.forEach((button, index) => button.addEventListener('click', jumpTo(index)));
      playButton.addEventListener('click', togglePlay);
      muteButton.addEventListener('click', toggleMute);
      qualityButton.addEventListener('click', toggleQuality);
      volumeSlider.addEventListener('input', onGesture(() => {
        film.setVolume(volumeSlider.valueAsNumber);
        film.setMuted(false);
      }));
      scrubber.addEventListener('input', onGesture(() => film.seek(scrubber.valueAsNumber)));

      const keys = {
        ' ': togglePlay, m: toggleMute, q: toggleQuality, ArrowLeft: skip(-5), ArrowRight: skip(5),
        1: jumpTo(0), 2: jumpTo(1), 3: jumpTo(2),
        ',': onGesture(() => film.step(-1)), '.': onGesture(() => film.step(1))
      };
      document.addEventListener('keydown', event => {
        const action = keys[event.key.length === 1 ? event.key.toLowerCase() : event.key];
        if (!action || event.ctrlKey || event.metaKey || event.altKey) return;
        // Leave a focused button its Space and the volume slider its arrows.
        if (event.key === ' ' && ['BUTTON', 'SUMMARY'].includes(event.target.tagName)) return;
        if (event.key.startsWith('Arrow') && event.target === volumeSlider) return;
        event.preventDefault();
        action(event);
      });
      window.addEventListener('resize', film.redraw);
    }

    afterPaint(() => {
      try {
        film = createFilm({ view: createView(canvas), now: () => performance.now() / 1000 });
        film.hooks.seek(0);
      } catch (error) {
        status.textContent = `无法显示：${error.message}`;
        return console.error(error);
      }
      bindControls();
      status.textContent = '';
      hud.hidden = false;
      window.__qj = window.__showcase = film.hooks; // the second name is the repository's convention
      (function frame() {
        film.tick();
        updateControls();
        requestAnimationFrame(frame);
      })();
    });
  }

  return Object.freeze({ createFilm, mount });
});

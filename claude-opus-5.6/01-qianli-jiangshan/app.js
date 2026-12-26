(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./contracts/timeline.js'), require('./contracts/showcase.js'));
  } else {
    root.Qianli.app = factory(root.Qianli.timeline, root.Qianli.showcase);
  }
})(globalThis, function ({ DURATION, ACTS, actAt }, { createShowcase }) {
  // The picture is always drawn at this size and scaled by CSS, so every window shows the same frame.
  const WIDTH = 1920;
  const HEIGHT = 1080;
  const MAX_DRIFT = 0.15; // seconds the score may stray from the clock before it is restarted
  const IDLE_MS = 2500;

  const xyz = ({ x, y, z }) => ({ x, y, z });

  // The film without its page. The clock is the master; picture and score both follow it.
  // openAudio() returns { context, player } and is first called from a user gesture.
  function createCinema({ cameraPose, sampleHeight, openAudio, now }) {
    const clock = createShowcase(now);
    let audio = null;
    let volume = 0.8;
    let muted = false;

    function getState() {
      const state = clock.getState();
      const { position, target, roll, fov } = cameraPose(state.time);
      const score = audio?.player.getState();
      const sounding = state.playing && audio?.context.state === 'running' && score.playing;
      return {
        ...state,
        camera: { position: xyz(position), target: xyz(target), roll, fov },
        clearance: position.y - sampleHeight(position.x, position.z),
        // While silent, the score's position is where it would start from.
        score: { time: sounding ? score.time : state.time, playing: sounding, audio: audio?.context.state ?? 'locked' },
        volume,
        muted
      };
    }

    // Call once per frame as well: it recovers when the browser interrupts or delays the audio.
    function syncScore(restart = false) {
      if (!audio) return;
      const { time, playing } = clock.getState();
      const score = audio.player.getState();
      if (!playing) {
        if (score.playing) audio.player.stop();
      } else if (audio.context.state === 'running'
        && (restart || !score.playing || Math.abs(score.time - time) > MAX_DRIFT)) {
        audio.player.scheduleFrom(time);
      }
    }

    function seek(seconds) {
      clock.seek(seconds);
      syncScore(true);
      return getState();
    }

    function pause() {
      clock.pause();
      syncScore();
      return getState();
    }

    // From the end, plays again from the start.
    function play() {
      if (clock.getState().time >= DURATION) clock.seek(0);
      clock.play();
      syncScore();
      return getState();
    }

    function setVolume(value) {
      if (!Number.isFinite(value)) throw new TypeError('volume must be a finite number');
      volume = Math.min(1, Math.max(0, value));
      audio?.player.setVolume(volume);
      return getState();
    }

    function setMuted(value) {
      muted = Boolean(value);
      audio?.player.setMuted(muted);
      return getState();
    }

    async function unlockAudio() {
      if (!audio) {
        audio = openAudio();
        audio.player.setVolume(volume);
        audio.player.setMuted(muted);
      }
      await audio.player.resume();
      syncScore();
    }

    return Object.freeze({ seek, getState, pause, play, setVolume, setMuted, unlockAudio, syncScore });
  }

  function createStage(canvas) {
    const { THREE, Qianli } = globalThis;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(WIDTH, HEIGHT, false);
    renderer.autoClear = false;
    const world = Qianli.scene.createScene();
    const epilogue = Qianli.epilogue.createEpilogue();
    const camera = new THREE.PerspectiveCamera(50, WIDTH / HEIGHT, 1, 3000);
    const gl = renderer.getContext();
    let fence = null;

    function draw(t) {
      const { position, target, roll, fov } = Qianli.camera.cameraPose(t);
      camera.position.copy(position);
      camera.lookAt(target);
      camera.rotateZ(roll);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      world.update(t);
      epilogue.update(t);
      renderer.clear();
      renderer.render(world.scene, camera);
      renderer.render(epilogue.scene, epilogue.camera);
      gl.deleteSync(fence);
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    }

    // Whether the GPU is still working on the last frame. Live playback waits for it: on a slow GPU
    // queued frames would otherwise pile up and the picture would fall behind the score.
    const isBusy = () => fence !== null && gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.UNSIGNALED;

    return { draw, isBusy, isReady: () => !gl.isContextLost() };
  }

  const clockText = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

  // Wires the film to index.html and returns window.__showcase.
  function mount() {
    const { terrain, camera, score } = globalThis.Qianli;
    const cinema = createCinema({
      cameraPose: camera.cameraPose,
      sampleHeight: terrain.sampleHeight,
      openAudio() {
        const context = new AudioContext();
        return { context, player: score.createPlayer(context) };
      }
    });
    const element = id => document.getElementById(id);
    const [view, start, hint, hud, acts, scrubber, playButton, clock, muteButton, volumeSlider] =
      ['view', 'start', 'hint', 'hud', 'acts', 'scrubber', 'play', 'clock', 'mute', 'volume'].map(element);

    let stage = null;
    let drawnTime = null;
    let loaded = false;
    let gestured = false;
    let stepping = false;
    let resumeAfterScrub = false;
    let activeAt = performance.now();

    function draw(time) {
      stage ??= createStage(view);
      stage.draw(time);
      drawnTime = time;
    }

    // Draws t before returning, pauses the film and hides the controls, for frame-by-frame capture.
    // Playing or seeking brings the controls back.
    function renderFrameAt(t) {
      cinema.pause();
      const state = cinema.seek(t);
      stepping = true;
      draw(state.time);
      updateControls(state);
      return { ...state, ready: stage.isReady(), width: WIDTH, height: HEIGHT };
    }

    function interactive(action) {
      return (...args) => {
        stepping = false;
        return action(...args);
      };
    }
    const seek = interactive(cinema.seek);
    const play = interactive(cinema.play);

    // Every control counts as the gesture that browsers require before sound.
    function onGesture(action) {
      return event => {
        if (!loaded) return;
        gestured = true;
        cinema.unlockAudio().catch(error => console.warn('Playing without sound:', error));
        action(event);
      };
    }
    const togglePlay = onGesture(() => (cinema.getState().playing ? cinema.pause() : play()));
    const toggleMute = onGesture(() => cinema.setMuted(!cinema.getState().muted));

    function updateControls({ time, act, playing, volume, muted }) {
      const covering = !gestured && !playing && time === 0;
      const ended = time === DURATION;
      const idle = (playing || ended) && performance.now() - activeAt > IDLE_MS;
      document.body.classList.toggle('stepping', stepping);
      document.body.classList.toggle('idle', idle);
      start.hidden = gestured;
      start.classList.toggle('prompt', !covering);
      hud.hidden = covering;
      if (loaded) hint.textContent = covering ? '点击展卷 · 有声播放' : '点击开启声音';

      playButton.textContent = playing ? '暂停' : ended ? '重播' : '播放';
      clock.textContent = `${clockText(time)} / ${clockText(DURATION)}`;
      scrubber.value = time;
      scrubber.setAttribute('aria-valuetext', `${clockText(time)} ${actAt(time).name}`);
      for (const button of acts.children) button.setAttribute('aria-current', String(button.dataset.act === act));
      muteButton.textContent = muted ? '取消静音' : '静音';
      volumeSlider.value = volume;
    }

    for (const { id, name, start: from, end } of ACTS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = name;
      button.dataset.act = id;
      button.style.flexGrow = end - from; // lines the buttons up with the scrubber below
      button.addEventListener('click', onGesture(() => { seek(from); play(); }));
      acts.append(button);
    }
    start.addEventListener('click', onGesture(play));
    playButton.addEventListener('click', togglePlay);
    muteButton.addEventListener('click', toggleMute);
    volumeSlider.addEventListener('input', onGesture(() => {
      cinema.setVolume(volumeSlider.valueAsNumber);
      cinema.setMuted(false);
    }));
    // Silent while dragging, then carries on from where the handle is released.
    scrubber.addEventListener('input', onGesture(() => {
      const target = scrubber.valueAsNumber;
      if (cinema.getState().playing) {
        resumeAfterScrub = true;
        cinema.pause();
      }
      seek(target);
    }));
    scrubber.addEventListener('change', () => {
      if (resumeAfterScrub && cinema.getState().time < DURATION) play();
      resumeAfterScrub = false;
    });

    // A control clicked with the mouse would keep the focus, and Space would then press it again.
    hud.addEventListener('click', event => {
      if (event.detail > 0) document.activeElement.blur();
    });

    const keys = {
      ' ': togglePlay,
      m: toggleMute,
      ArrowLeft: onGesture(() => seek(cinema.getState().time - 5)),
      ArrowRight: onGesture(() => seek(cinema.getState().time + 5))
    };
    // Takes effect at once: idle controls ignore the mouse, so waiting for the next frame could lose a click.
    function wake() {
      activeAt = performance.now();
      document.body.classList.remove('idle');
    }
    document.addEventListener('keydown', event => {
      wake();
      const action = keys[event.key];
      if (!action || event.ctrlKey || event.metaKey || event.altKey) return;
      // Leave a focused button its Space and the volume slider its arrows.
      if (event.key === ' ' ? event.target.tagName === 'BUTTON' : event.target === volumeSlider && event.key !== 'm') return;
      event.preventDefault();
      action(event);
    });
    for (const type of ['pointermove', 'pointerdown']) {
      document.addEventListener(type, wake);
    }
    view.addEventListener('webglcontextrestored', () => { drawnTime = null; });

    function frame() {
      cinema.syncScore();
      const state = cinema.getState();
      if (state.time !== drawnTime && !stage.isBusy()) draw(state.time);
      updateControls(state);
      requestAnimationFrame(frame);
    }

    // Building the scene blocks for a moment, so let the page paint its loading text first.
    updateControls(cinema.getState());
    requestAnimationFrame(() => setTimeout(() => {
      try {
        draw(cinema.getState().time);
      } catch (error) {
        hint.textContent = '无法显示：此浏览器不支持 WebGL 2';
        throw error;
      }
      loaded = true;
      start.disabled = false;
      frame();
    }));

    const { getState, pause, setVolume, setMuted } = cinema;
    return Object.freeze({ seek, getState, pause, play, setVolume, setMuted, renderFrameAt });
  }

  return Object.freeze({ createCinema, mount });
});

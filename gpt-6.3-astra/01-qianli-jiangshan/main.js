(function () {
  const T = window.THREE;
  const { ACTS, DURATION } = window.ShowcaseTimeline;
  const find = selector => document.querySelector(selector);
  const start = find('#start'), hud = find('footer'), playButton = find('#play');
  const timeline = find('#timeline'), volume = find('#volume'), mute = find('#mute');
  const acts = document.querySelectorAll('nav button');
  const title = find('aside'), seal = find('aside b'), counter = find('output');
  const renderer = new T.WebGLRenderer({ canvas: find('canvas'), antialias: true });
  const camera = new T.PerspectiveCamera(55, 16 / 9, .2, 1000);
  const world = window.ShowcaseScene.buildScene(T, 42);

  let context, player, origin, pending, frame, hideTimer;
  let muted = false;
  // Freeze at the requested second until the first buffer has a scheduled origin.
  const clock = window.ShowcaseClock.createShowcase(() =>
    origin == null ? 0 : context.currentTime - origin);

  function getState() {
    const state = clock.getState();
    const pose = window.ShowcaseCamera.cameraAt(state.time);
    return {
      ...state, playing: !state.paused, camera: pose,
      clearance: window.ShowcaseTerrain.clearance(...pose.position),
      audio: { position: state.time, muted, volume: volume.valueAsNumber },
    };
  }

  function stamp(t) {
    return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  }

  function draw() {
    cancelAnimationFrame(frame);
    const canvas = renderer.domElement;
    const width = hud.hidden && start.hidden ? 1920 :
      Math.min(1920, Math.max(16, Math.round(canvas.clientWidth * devicePixelRatio / 16) * 16));
    if (canvas.width !== width) renderer.setSize(width, width * 9 / 16, false);
    const { time, playing, act, camera: pose } = getState();
    world.update(time);
    camera.position.copy(pose.position);
    camera.lookAt(pose.target);
    camera.rotateZ(pose.roll);
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    renderer.render(world.scene, camera);
    title.style.opacity = T.MathUtils.smoothstep(time, DURATION - 10, DURATION - 5);
    seal.style.opacity = T.MathUtils.smoothstep(time, DURATION - 5, DURATION - 2);
    timeline.value = time;
    counter.value = `${stamp(time)} / ${stamp(DURATION)}`;
    playButton.textContent = playing ? '暂停' : time === DURATION ? '重播' : '播放';
    acts.forEach((button, i) => button.setAttribute('aria-current', act === ACTS[i]));
    if (playing) frame = requestAnimationFrame(draw);
  }

  function reveal() {
    hud.classList.add('visible');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => hud.classList.remove('visible'), 2800);
  }

  function pause() {
    clock.pause();
    pending = origin = undefined;
    player?.stop();
    draw();
  }

  function play() {
    const { paused, time } = clock.getState();
    if (!paused) return;
    if (!player) {
      context = new AudioContext();
      player = window.ShowcaseLive.createPlayer(context);
      player.setGain(volume.valueAsNumber);
      player.setMuted(muted);
    }
    if (time === DURATION) clock.seek(0);
    start.hidden = true;
    hud.hidden = false;
    reveal();
    origin = undefined;
    clock.play();
    const request = pending = player.start(clock.getState().time);
    request.then(at => {
      if (pending === request) origin = at;
    }, () => {
      if (pending === request) pause();
    });
    draw();
  }

  function seek(seconds, offline = false) {
    if (!Number.isFinite(seconds)) throw new TypeError('Expected finite seconds');
    const { paused } = clock.getState();
    clock.pause();
    clock.seek(seconds);
    start.hidden = true;
    hud.hidden = offline;
    if (!offline && !paused && seconds < DURATION) play();
    else pause();
  }

  function renderFrame(seconds) {
    seek(seconds, true);
  }

  start.onclick = play;
  playButton.onclick = () => clock.getState().paused ? play() : pause();
  timeline.max = DURATION;
  timeline.oninput = () => seek(timeline.valueAsNumber);
  acts.forEach((button, i) => button.onclick = () => seek(ACTS[i].start));
  volume.oninput = () => player?.setGain(volume.valueAsNumber);
  mute.onclick = () => {
    muted = !muted;
    player?.setMuted(muted);
    mute.textContent = muted ? '取消静音' : '静音';
  };
  for (const event of ['pointermove', 'pointerdown', 'keydown']) {
    window.addEventListener(event, reveal);
  }
  window.addEventListener('resize', draw);
  draw();
  window.__showcase = { ready: true, getState, play, pause, seek, renderFrame };
})();

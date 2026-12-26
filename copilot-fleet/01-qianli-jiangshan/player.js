(function () {
  const { THREE } = window.SHOWCASE_THREE;
  const { createScene, createCameraFlight, createScore, getActAt, DURATION } = window.CopilotFleet;
  const film = document.getElementById('film');
  const start = document.getElementById('start');
  const hud = document.getElementById('hud');
  const toggle = document.getElementById('toggle');
  const scrub = document.getElementById('scrub');
  const timeLabel = document.getElementById('time');
  const epilogue = document.getElementById('epilogue');
  const mute = document.getElementById('mute');
  const volume = document.getElementById('volume');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  film.prepend(renderer.domElement);
  const scene = createScene(THREE);
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
  const flight = createCameraFlight({ terrain: scene });
  let audioGain;
  let audioEnabled = false;
  let muted = false;
  let playing = false;
  let time = 0;
  let origin = 0;
  let originTime = 0;
  let hideTimer;
  const score = createScore({
    audioContextFactory() {
      const context = new (window.AudioContext || window.webkitAudioContext)();
      audioGain = context.createGain();
      audioGain.gain.value = muted ? 0 : Number(volume.value);
      audioGain.connect(context.destination);
      return {
        get state() { return context.state; },
        get currentTime() { return context.currentTime; },
        get sampleRate() { return context.sampleRate; },
        destination: audioGain,
        resume: () => context.resume(),
        close: () => context.close(),
        createBuffer: (...args) => context.createBuffer(...args),
        createBufferSource: () => context.createBufferSource()
      };
    }
  });

  function resize() {
    const width = film.clientWidth;
    const height = film.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.render(scene.scene, camera);
  }

  function format(seconds) {
    const whole = Math.floor(seconds);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
  }

  function draw() {
    const pose = flight.samplePose(time);
    camera.position.copy(pose.position);
    camera.quaternion.copy(pose.quaternion);
    scene.update(time);
    renderer.render(scene.scene, camera);
    scrub.value = time;
    timeLabel.textContent = `${format(time)} / 3:00`;
    toggle.textContent = playing ? '暂停' : '播放';
    epilogue.hidden = time < DURATION;
  }

  function syncClock() {
    if (playing) {
      time = Math.min(DURATION, originTime + (performance.now() - origin) / 1000);
      if (time >= DURATION) {
        playing = false;
        score.stop();
      }
    }
  }

  function startAudio() {
    if (audioEnabled && playing && time < DURATION) {
      score.startAt(time).catch(error => console.error('Audio unavailable:', error));
    }
  }

  function anchorClock() {
    originTime = time;
    origin = performance.now();
  }

  const showcase = {
    seek(seconds) {
      if (!Number.isFinite(seconds)) throw new TypeError('Time must be a finite number');
      time = Math.max(0, Math.min(DURATION, seconds));
      score.stop();
      if (time === DURATION) playing = false;
      anchorClock();
      startAudio();
      draw();
      return this.getState();
    },
    getState() {
      const pose = flight.samplePose(time);
      return {
        t: time, time, duration: DURATION, act: getActAt(time).id, playing,
        camera: { position: pose.position.toArray(), target: pose.target.toArray(), quaternion: pose.quaternion.toArray(), bank: pose.bank },
        clearance: pose.position.y - scene.sampleAt(pose.position.x, pose.position.z).height,
        audioPosition: time,
        audioEnabled, muted, volume: Number(volume.value)
      };
    },
    pause() {
      syncClock();
      playing = false;
      score.stop();
      draw();
      return this.getState();
    },
    play() {
      if (time < DURATION && !playing) {
        playing = true;
        anchorClock();
        startAudio();
      }
      draw();
      return this.getState();
    }
  };
  window.__showcase = Object.freeze(showcase);

  function showHud() {
    hud.classList.remove('idle');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (playing && !hud.contains(document.activeElement)) hud.classList.add('idle');
    }, 3000);
  }
  document.getElementById('begin').addEventListener('click', () => {
    audioEnabled = true;
    start.hidden = true;
    if (playing) {
      syncClock();
      startAudio();
    }
    else showcase.play();
    showHud();
  });
  toggle.addEventListener('click', () => {
    if (playing) showcase.pause();
    else showcase.play();
    showHud();
  });
  scrub.addEventListener('input', () => showcase.seek(Number(scrub.value)));
  document.querySelectorAll('[data-jump]').forEach(button => {
    button.addEventListener('click', () => showcase.seek(Number(button.dataset.jump)));
  });
  mute.addEventListener('click', () => {
    muted = !muted;
    mute.textContent = muted ? '取消静音' : '静音';
    if (audioGain) audioGain.gain.value = muted ? 0 : Number(volume.value);
  });
  volume.addEventListener('input', () => {
    if (audioGain) audioGain.gain.value = muted ? 0 : Number(volume.value);
  });
  film.addEventListener('pointermove', showHud);
  film.addEventListener('pointerdown', showHud);
  film.addEventListener('focusin', showHud);
  film.addEventListener('focusout', showHud);
  window.addEventListener('resize', resize);
  resize();
  draw();
  function frame() {
    if (playing) {
      syncClock();
      draw();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

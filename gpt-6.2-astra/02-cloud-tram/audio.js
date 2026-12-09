(() => {
  const button = document.querySelector('#mute');
  const { tram, stations } = window.__showcase;
  let context, master;
  let muted = false;
  function activate() {
    if (!context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      context = new Audio();
      master = context.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(context.destination);
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
  }
  addEventListener('keydown', activate);
  addEventListener('pointerdown', activate);
  addEventListener('pointerup', activate);
  button.addEventListener('click', () => {
    muted = !muted;
    activate();
    if (master) master.gain.value = muted ? 0 : 1;
    button.setAttribute('aria-pressed', String(muted));
    button.textContent = muted ? '已静音' : '静音';
  });

  function tone(hz, seconds, volume, type = 'sine', delay = 0) {
    if (!context || context.state !== 'running' || muted) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = hz;
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(envelope).connect(master);
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
    oscillator.start(start);
    oscillator.stop(start + seconds);
  }

  let metres = 0, awaitingDeparture = true, phase = stations.phase;
  window.CloudTramGame.registerSystem(dt => {
    if (phase !== stations.phase) {
      phase = stations.phase;
      if (phase === 'opening') {
        tone(880, 0.65, 0.14);
        awaitingDeparture = true;
        metres = 0;
      }
      if (phase === 'opening' || phase === 'closing') {
        tone(660, 0.18, 0.09, 'sine', 0.24);
        tone(495, 0.28, 0.09, 'sine', 0.43);
      }
    }
    if (phase !== 'driving' || tram.speedKmh <= 0) return;
    if (awaitingDeparture && (muted || context?.state === 'running')) {
      tone(1046, 0.6, 0.12);
      awaitingDeparture = false;
    }
    // Each four metres of travel crosses another rail joint.
    metres += tram.speedKmh / 3.6 * dt;
    if (metres >= 4) {
      metres %= 4;
      tone(150, 0.045, 0.09, 'triangle');
    }
  });
})();

(function (root) {
  function create() {
    const state = { comfort: 100, tips: 0, streak: 0, road: 'Steady', message: '' };
    let previousAcceleration = 0, smoothSeconds = 0, messageSeconds = 0;
    function update(dt, tram, section, safeSpeed) {
      const jerk = Math.abs(tram.acceleration - previousAcceleration) / dt;
      previousAcceleration = tram.acceleration;
      state.road = section === 'sea-bridge' ? 'Crosswind' : 'Steady';
      messageSeconds = Math.max(0, messageSeconds - dt);
      if (!messageSeconds) state.message = '';
      if (tram.speedKmh <= 0) return;

      const braking = Math.max(0, -tram.acceleration - 3);
      const excessSpeed = section === 'banked-curve' ? Math.max(0, tram.speedKmh - safeSpeed) : 0;
      const loss = Math.max(0, jerk - 6) + braking * 2 + excessSpeed * 0.4
        + (state.road === 'Crosswind' ? 1.5 : 0);
      state.comfort = Math.max(0, Math.min(100, state.comfort + (loss ? -loss : 0.75) * dt));
      if (loss) {
        smoothSeconds = 0;
        if (loss >= 4 && state.streak > 0) {
          state.streak = 0;
          state.message = 'Streak broken. Find your balance to rebuild your tips.';
          messageSeconds = 4;
        }
      } else {
        smoothSeconds += dt;
        if (smoothSeconds + 1e-9 >= 2) {
          smoothSeconds -= 2;
          state.streak++;
          state.tips += state.streak;
        }
      }
    }
    return { state, update };
  }
  if (typeof module === 'object') module.exports = { create };
  else {
    const ride = create();
    const { track, registerSystem } = root.CloudTramGame;
    root.__showcase.comfort = ride.state;
    registerSystem(dt => {
      const tram = root.__showcase.tram;
      const section = track.sectionAt(tram.distance);
      ride.update(dt, tram, section, section === 'banked-curve' ? track.safeSpeedAt(tram.distance) : Infinity);
    });
  }
})(globalThis);

window.registerFeature(({ parts, setFramingScale }) => {
  const { Box3, Vector3 } = window.SHOWCASE_THREE.THREE;
  const $ = id => document.getElementById(id);
  const steps = [
    ['短舱与唇口', ['inlet-lip', 'nacelle'], [-1, 1]],
    ['外部管线与附件齿轮箱', ['plumbing', 'wiring-harness', 'gearbox']],
    ['整流锥', ['spinner'], -1],
    ['风扇模块', ['fan', 'fan-case', 'outlet-guide-vanes'], -1],
    ['增压级', ['booster'], -1],
    ['高压压气机', ['hpc'], -1],
    ['核心喷管', ['core-nozzle'], 1],
    ['排气锥', ['exhaust-cone'], 1],
    ['低压涡轮', ['lpt'], 1],
    ['高压涡轮', ['hpt'], 1],
    ['燃烧室', ['combustor'], -1]
  ];
  const names = new Map(window.TURBOFAN_SPEC.parts.map(p => [p.id, p.zh]));
  const records = new Map([...parts].map(([id, part]) => [id, {
    part, origin: part.position.clone(), bounds: new Box3().setFromObject(part), offset: new Vector3()
  }]));
  // Pack the core in streamwise order, leaving a gap between adjacent axial bounds.
  const core = ['inlet-lip','nacelle','spinner','fan','fan-case','outlet-guide-vanes','booster','hpc','combustor','hpt','lpt','exhaust-cone','core-nozzle'];
  let edge = 0;
  for (const id of core) {
    const r = records.get(id);
    r.offset.x = edge - r.bounds.min.x;
    edge += r.bounds.max.x - r.bounds.min.x + .14;
  }
  const assembled = new Box3();
  for (const r of records.values()) assembled.union(r.bounds);
  const center = assembled.getCenter(new Vector3());
  for (const id of core) records.get(id).offset.x += center.x - (edge - .14) / 2;
  // Separate concentric shafts and external runs into parallel inspection lanes.
  for (const [axis, sign, ids] of [['y',1,['hp-shaft','lp-shaft']], ['z',1,['gearbox','plumbing']], ['z',-1,['wiring-harness']]]) {
    let limit = sign > 0 ? assembled.max[axis] : assembled.min[axis];
    for (const id of ids) {
      const r = records.get(id);
      r.offset[axis] = limit + sign * .18 - (sign > 0 ? r.bounds.min : r.bounds.max)[axis];
      limit = (sign > 0 ? r.bounds.max : r.bounds.min)[axis] + r.offset[axis];
    }
  }
  const extent = Math.max(...[...records.values()].flatMap(r => ['min','max'].map(key =>
    r.bounds[key].clone().add(r.offset).distanceTo(center))));
  const scale = extent / assembled.getSize(new Vector3()).length() * 2;
  const select = $('steps'), scrub = $('scrub'), slider = $('explode');
  ['完整发动机', ...steps.map(s => s[0])].forEach((name, i) => select.add(new Option(`${i} · ${name}`, i)));
  scrub.max = steps.length;
  let progress = 0, factor = 0, frame = 0, playing = false, target = 0;
  function stop() {
    cancelAnimationFrame(frame);
    playing = false;
    $('play').textContent = '播放';
  }
  let captionKey;
  function render(f, p) {
    if (factor !== f) setFramingScale(1 + (scale - 1) * f);
    factor = f; progress = p;
    for (const r of records.values()) {
      r.part.position.copy(r.origin).addScaledVector(r.offset, f);
      r.part.visible = true;
    }
    for (const [i, [, ids, direction]] of steps.entries()) {
      const t = Math.min(1, Math.max(0, p - i));
      for (const [j,id] of ids.entries()) {
        const r = records.get(id);
        r.part.visible = t < 1;
        if (direction) r.part.position.x += (direction[j] ?? direction) * t * 2.6;
        else r.part.position.z += t * 1.5;
      }
    }
    const step = Math.ceil(p);
    select.value = step;
    const key = `${step}/${f > 0}`;
    if (key !== captionKey) {
      captionKey = key;
      $('caption').textContent = step ? `移出${steps[step-1][1].map(id => names.get(id)).join('、')}。${step === steps.length ? '露出高压轴和低压轴。' : ''}` : f ? '沿轴向查看各组件，外部附件径向分开。' : '完整装配。选择步骤开始拆解。';
    }
    slider.value = f; scrub.value = p; $('percent').value = `${Math.round(f*100)}%`;
    $('prev').disabled = !p; $('next').disabled = p === steps.length;
  }
  function animate(end, auto = false) {
    stop(); target = Math.max(0, Math.min(steps.length, end)); playing = auto;
    $('play').textContent = auto ? '暂停' : '播放';
    const start = progress, time = performance.now();
    const duration = Math.max(1, Math.abs(target - start) * (auto ? 2100 : 480));
    function tick(now) {
      const t = Math.min(1, (now-time)/duration);
      render(0, t === 1 ? target : start + (target-start)*t);
      if (t < 1) frame = requestAnimationFrame(tick); else stop();
    }
    frame = requestAnimationFrame(tick);
  }
  function toggle() {
    if (playing) return stop();
    if (progress === steps.length) render(0, 0);
    animate(steps.length, true);
  }
  slider.oninput = () => { stop(); render(+slider.value, 0); };
  scrub.oninput = () => { stop(); render(0, +scrub.value); };
  select.onchange = () => animate(+select.value);
  $('next').onclick = () => animate(Math.floor(progress)+1);
  $('prev').onclick = () => animate(Math.ceil(progress)-1);
  $('play').onclick = toggle;
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.toLowerCase() === 'r') {
      stop(); render(0, 0);
      if ($('principle').getAttribute('aria-pressed') === 'true') $('principle').click();
      $('part-panel').querySelector('button').click();
      window.__showcase.hover(-1, -1);
      window.__showcase.view('isometric');
      e.preventDefault();
      return;
    }
    if (e.target.matches('input,select')) return;
    if (e.key === 'ArrowRight') $('next').click();
    else if (e.key === 'ArrowLeft') $('prev').click();
    else if (e.code === 'Space' && !e.target.matches('button')) toggle();
    else return;
    e.preventDefault();
  });
  window.__showcase.disassembly = () => ({factor, progress, playing});
  render(0, 0);
});

(() => {
  const { THREE } = window.SHOWCASE_THREE;
  const { scene, camera, controls, registerSystem } = window.CloudTramGame;
  const { comfort, stations } = window.__showcase;
  const car = scene.getObjectByName('Coastal Line tram');
  const parts = [
    ['roof', '青瓷顶棚', 30], ['rack', '黄铜行李架', 25],
    ['lanterns', '琥珀车灯', 20], ['vines', '垂花藤架', 15]
  ];
  const state = window.__showcase.workshop = { phase: 'driving', caption: '', installed: [] };
  const box = new THREE.BoxGeometry();
  const leaf = new THREE.IcosahedronGeometry(0.5);
  function piece(parent, color, x, y, z, w, h, d, geometry = box) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color }));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  }

  const bench = new THREE.Group();
  bench.position.set(-7, 6.15, -26.8);
  scene.add(bench);
  piece(bench, 0x8e654b, 0, 0, 0, 17, .3, 3.8);
  for (let x = -8; x <= 8; x += .65) piece(bench, 0xb78c62, x, .2, 0, .24, .15, 2.45);
  for (const z of [-.78, .78]) piece(bench, 0x56635d, 0, .32, z, 17, .14, .11);

  function makePart(id) {
    const group = new THREE.Group();
    group.name = 'Cloudworks ' + id;
    if (id === 'roof') {
      for (let i = -3; i <= 3; i++) {
        piece(group, i % 2 ? 0x438b71 : 0x71ae89, i * .34, 2.99 - .006 * i * i,
          0, .35, .23, 5.7 - .05 * i * i);
      }
    } else if (id === 'rack') {
      for (const x of [-1, 1]) {
        for (const z of [-2.4, 0, 2.4]) piece(group, 0xb68d4b, x, 3.4, z, .09, .7, .09);
        piece(group, 0xe4b872, x, 3.73, 0, .12, .12, 5);
      }
      for (const z of [-2.4, 2.4]) piece(group, 0xd8ac65, 0, 3.72, z, 2, .11, .11);
    } else if (id === 'lanterns') {
      for (const x of [-1.37, 1.37]) for (const z of [-2.1, 2.1]) {
        piece(group, 0x71533b, x, 2.85, z, .34, .1, .34);
        const lamp = piece(group, 0xffca72, x, 2.61, z, .33, .42, .33);
        lamp.material.emissive.setHex(0xea9234);
        piece(group, 0x71533b, x, 2.38, z, .34, .08, .34);
      }
    } else {
      for (const x of [-1.44, 1.44]) for (let i = 0; i < 23; i++) {
        const y = 2.63 - .34 * Math.abs(Math.sin(i * .33));
        piece(group, i % 4 ? 0x52824f : 0xd58679, x, y, -2.2 + .2 * i,
          .18, .34, .27, leaf).rotation.x = i % 2 ? .6 : -.6;
      }
    }
    car.add(group);
    return group;
  }

  const panel = document.createElement('section');
  panel.id = 'cloudworks';
  panel.hidden = true;
  panel.setAttribute('aria-label', "Oliver's Cloudworks");
  panel.innerHTML = `<small>Oliver’s Cloudworks</small><h2>奥利弗的云端工坊</h2>
    <p class="balance"></p><div class="parts"></div><button class="leave">返回海岸线</button>
    <p class="caption" role="status"></p><progress max="1" aria-label="安装进度"></progress>
    <small class="watch">Sit back and watch the workshop.</small>`;
  const style = document.createElement('style');
  style.textContent = `
    body:has(#cloudworks:not([hidden])) :is(header,footer,.ride) {display:none}
    #cloudworks {position:absolute;left:clamp(12px,3vw,48px);bottom:4vh;width:min(320px,92vw);
      background:#fff5df;color:#254c41;border-top:4px solid #a95d3c;border-radius:8px;padding:16px 20px;
      box-shadow:0 6px 30px #243d4529}
    #cloudworks h2 {font: bold 23px Georgia,serif;margin:4px 0}
    #cloudworks p {margin:8px 0}
    #cloudworks .parts {display:grid;grid-template-columns:1fr 1fr;gap:6px}
    #cloudworks [hidden] {display:none}
    #cloudworks .parts button {background:#285c4c;color:#fff4d8}
    #cloudworks button:disabled {opacity:.52}
    #cloudworks .leave {margin-top:8px}
    #cloudworks .caption:empty {display:none}
    #cloudworks small {letter-spacing:.06em}`;
  document.head.append(style);
  document.body.append(panel);
  const find = selector => panel.querySelector(selector);
  const saved = {};
  let elapsed = 0, upgrade, outgoingRoof;
  function caption(text) {
    state.caption = text;
    find('.caption').textContent = text;
  }
  function depart() {
    state.phase = 'rollout';
    elapsed = 0;
    find('.parts').hidden = true;
    for (const selector of ['.leave', '.balance', 'progress', '.watch']) find(selector).hidden = true;
    caption('All aboard.');
  }
  find('.leave').onclick = depart;
  function enter() {
    state.phase = 'shop';
    saved.camera = camera.position.clone();
    saved.angle = camera.quaternion.clone();
    saved.orbit = controls.enabled;
    saved.car = car.position.clone();
    saved.heading = car.quaternion.clone();
    controls.enabled = false;
    car.position.copy(bench.position);
    car.position.y += .4;
    car.rotation.set(0, -Math.PI / 2, 0);
    camera.position.copy(car.position).add(new THREE.Vector3(10, 10, 12));
    camera.lookAt(car.position.x - 1, car.position.y + 1.4, car.position.z);
    panel.hidden = false;
    caption('');
    find('.balance').textContent = '可用小费　' + comfort.tips;
    for (const selector of ['.leave', '.balance', '.parts']) find(selector).hidden = false;
    find('.parts').replaceChildren();
    find('progress').hidden = find('.watch').hidden = true;
    for (const [id, name, cost] of parts) {
      const button = document.createElement('button');
      const owned = state.installed.includes(id);
      button.textContent = name + (owned ? ' · 已安装' : ' · ' + cost);
      button.disabled = owned || comfort.tips < cost;
      button.dataset.part = id;
      button.onclick = () => {
        if (state.phase !== 'shop' || button.disabled) return;
        comfort.tips -= cost;
        find('.balance').textContent = '剩余小费　' + comfort.tips;
        elapsed = 0;
        state.phase = 'install';
        upgrade = makePart(id);
        outgoingRoof = id === 'roof' ? car.getObjectByName('Factory roof') : null;
        upgrade.visible = !outgoingRoof;
        upgrade.position.y = 2;
        find('.parts').hidden = true;
        find('.leave').hidden = true;
        find('progress').hidden = find('.watch').hidden = false;
        find('progress').value = 0;
        caption('Hearth leaves · Lifting the old part');
      };
      find('.parts').append(button);
    }
  }

  // Key releases still reach the driving controls if a pedal was held on arrival.
  const driveKeys = new Set(['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  addEventListener('keydown', event => {
    if (state.phase !== 'driving' && driveKeys.has(event.code)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  let direction = stations.direction;
  registerSystem(() => {
    if (direction === -1 && stations.direction === 1) enter();
    direction = stations.direction;
  });
  window.CloudTramWorkshop = {
    get active() { return state.phase !== 'driving'; },
    update(dt) {
      if (state.phase === 'shop') return;
      elapsed += dt;
      if (state.phase === 'install') {
        const progress = Math.min(1, elapsed / 4);
        find('progress').value = progress;
        if (outgoingRoof) {
          outgoingRoof.position.y = 4 * progress;
          if (progress >= .5) {
            outgoingRoof.removeFromParent();
            upgrade.visible = true;
            upgrade.position.y = 4 * (1 - progress);
          }
        } else {
          upgrade.position.y = 2 * (1 - progress);
        }
        if (progress >= .5 && state.caption.startsWith('Hearth')) caption('Little Companion · Preparing the tram');
        if (progress >= 1) {
          outgoingRoof = null;
          state.installed.push(upgrade.name.slice('Cloudworks '.length));
          depart();
        }
      } else {
        car.position.x = bench.position.x + .45 * elapsed * elapsed;
        if (elapsed > 1.6 && state.caption === 'All aboard.') caption('Next stop: the Coastal Line.');
        if (elapsed < 4) return;
        panel.hidden = true;
        car.position.copy(saved.car);
        car.quaternion.copy(saved.heading);
        camera.position.copy(saved.camera);
        camera.quaternion.copy(saved.angle);
        controls.enabled = saved.orbit;
        state.phase = 'driving';
        caption('');
      }
    }
  };
})();
